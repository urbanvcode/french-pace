import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile, rename, unlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import {
  defaultListeningVoices,
  frenchListeningVoice,
  listeningVoices,
  type ListeningAudio,
  type ListeningAudioProgress,
  type ListeningWorkerProgress,
} from "../listening-audio";
import type { ListeningExercise } from "../schedule/listening-content";
import {
  conversationPause,
  turnDelivery,
  turnEmotion,
  listeningChannel,
  type ListeningChannel,
} from "../listening-scene";
import { applyListeningEffect } from "./listening-effects";
import { dataPath } from "@/lib/runtime-paths";

export const listeningAudioDir = dataPath("audio", "listening");
const sampleRate = 24000,
  byteRate = sampleRate * 2;
const convert = promisify(execFile);
type Voice = (typeof listeningVoices)[number];
type Delivery = ReturnType<typeof turnDelivery>;
type RenderTurn = (
  text: string,
  voice: Voice,
  delivery: Delivery,
  onProgress?: (progress: ListeningWorkerProgress) => void,
) => Promise<Buffer>;
const globalCache = globalThis as typeof globalThis & {
  listeningAudioPending?: Map<string, Promise<ListeningAudio>>;
  listeningAudioProgress?: Map<
    string,
    {
      latest: ListeningAudioProgress;
      listeners: Set<(progress: ListeningAudioProgress) => void>;
    }
  >;
};
const pending = (globalCache.listeningAudioPending ??= new Map());
const preparationProgress = (globalCache.listeningAudioProgress ??= new Map());
const hash = (data: unknown) =>
  createHash("sha256").update(JSON.stringify(data)).digest("hex");

export function readListeningPcm(buffer: Buffer) {
  if (
    buffer.length < 44 ||
    buffer.toString("ascii", 0, 4) !== "RIFF" ||
    buffer.toString("ascii", 8, 12) !== "WAVE"
  )
    throw new Error("Audio WAV invalide.");
  let valid = false;
  let data: Buffer | undefined;
  for (let pos = 12; pos + 8 <= buffer.length;) {
    const size = buffer.readUInt32LE(pos + 4);
    if (pos + 8 + size > buffer.length) throw new Error("Audio WAV incomplet.");
    const kind = buffer.toString("ascii", pos, pos + 4);
    if (kind === "fmt ")
      valid =
        size >= 16 &&
        buffer.readUInt16LE(pos + 8) === 1 &&
        buffer.readUInt16LE(pos + 10) === 1 &&
        buffer.readUInt32LE(pos + 12) === sampleRate &&
        buffer.readUInt16LE(pos + 22) === 16;
    if (kind === "data") data = buffer.subarray(pos + 8, pos + 8 + size);
    pos += 8 + size + (size % 2);
  }
  if (!valid || !data?.length || data.length % 2)
    throw new Error("Audio PCM mono 24 kHz requis.");
  return data;
}
export function listeningWav(pcm: Buffer) {
  const header = Buffer.alloc(44);
  header.write("RIFF");
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
function ffmpeg() {
  const binary = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const configured = process.env.FFMPEG_PATH;
  if (configured)
    return existsSync(path.join(configured, binary))
      ? path.join(configured, binary)
      : configured;
  const candidates = [
    process.env.TTS_PYTHON_PATH,
    process.env.KOKORO_TTS_PYTHON_PATH,
    process.env.QWEN_TTS_PYTHON_PATH,
  ]
    .filter((p): p is string => !!p)
    .map((p) => path.join(path.dirname(p), "Library", "bin", binary));
  if (process.env.LOCALAPPDATA)
    candidates.push(
      path.join(
        process.env.LOCALAPPDATA,
        "Miniconda3",
        "envs",
        "UmeAiRT",
        "Library",
        "bin",
        binary,
      ),
      path.join(
        process.env.LOCALAPPDATA,
        "Miniconda3",
        "Library",
        "bin",
        binary,
      ),
    );
  return candidates.find((p) => existsSync(p)) || binary;
}
export async function synthesizeListeningTurn(
  text: string,
  voice: { id: string; name: string; engine: string },
  delivery: Delivery,
  onProgress?: (progress: ListeningWorkerProgress) => void,
  options: {
    directory?: string;
    audioPrompt?: string;
    scope?: "lab";
    labControl?: { steady: boolean; take: number };
  } = {},
): Promise<Buffer> {
  const directory = options.directory || listeningAudioDir;
  await mkdir(directory, { recursive: true });
  const file = path.join(
      directory,
      `${randomUUID()}.${["edge", "google"].includes(voice.engine) ? "mp3" : "wav"}`,
    ),
    normalized = `${file}.pcm.wav`;
  try {
    if (voice.engine === "google") {
      const buffers: Buffer[] = [];
      for (const chunk of text.match(/.{1,170}(?:\s|$)|.{1,170}/gu) || [text]) {
        const response = await fetch(
          `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=fr&q=${encodeURIComponent(chunk.trim())}`,
          { signal: AbortSignal.timeout(30000) },
        );
        if (!response.ok) throw new Error("Cette voix est indisponible.");
        buffers.push(Buffer.from(await response.arrayBuffer()));
      }
      await writeFile(file, Buffer.concat(buffers));
    } else {
      const { synthesizeWithWorker } = await import("./ttsWorker");
      const result = await synthesizeWithWorker(
        {
          text,
          engine: voice.engine,
          voice: voice.id,
          speed: delivery.rate,
          exaggeration: delivery.exaggeration,
          pitch: delivery.pitch,
          instruct: delivery.instruction,
          device: "auto",
          language: "fr",
          output: file,
          audioPrompt: options.audioPrompt,
          scope: options.scope,
          labControl: options.scope === "lab" ? options.labControl : undefined,
        },
        onProgress,
      );
      if (result.success !== true) {
        const detail =
          typeof result.error === "string" ? result.error.trim() : "";
        console.error("Speech synthesis failed", {
          engine: voice.engine,
          voice: voice.id,
          error: detail || "Worker returned no error detail",
        });
        throw new Error(
          options.scope === "lab" && detail
            ? `Échec de ${voice.name} (${voice.engine}) : ${detail.slice(0, 500)}`
            : `Voix ${voice.name} indisponible. Choisissez une autre voix et réessayez.`,
        );
      }
    }
    const trim =
      "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-48dB,areverse,silenceremove=start_periods=1:start_duration=0.02:start_threshold=-48dB,areverse";
    await convert(
      ffmpeg(),
      [
        "-y",
        "-i",
        file,
        "-ac",
        "1",
        "-ar",
        String(sampleRate),
        "-af",
        trim,
        "-c:a",
        "pcm_s16le",
        normalized,
      ],
      { windowsHide: true, timeout: 60000, maxBuffer: 1024 * 1024 },
    );
    const wav = await readFile(normalized);
    readListeningPcm(wav);
    return wav;
  } finally {
    await Promise.allSettled([unlink(file), unlink(normalized)]);
  }
}
async function atomicWrite(file: string, content: Buffer | string) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, content);
    await rename(temporary, file);
  } finally {
    await unlink(temporary).catch(() => {});
  }
}

type ListeningInput = Pick<ListeningExercise, "speakers" | "turns"> &
  Partial<Pick<ListeningExercise, "dialoguePlan">>;
function listeningPreparationIdentity(
  exercise: ListeningInput,
  overrides: Record<string, string> = {},
  options: {
    renderTurn?: RenderTurn;
    channels?: Record<string, ListeningChannel>;
  } = {},
) {
  if (
    Object.keys(options.channels || {}).some(
      (id) => !exercise.speakers.some((s) => s.id === id),
    )
  )
    throw new Error("Interlocuteur inconnu pour l’effet sonore.");
  const selected = {
    // Match the app's standard French Edge voices. Installed local models are
    // explicit choices and never override the automatic male/female defaults.
    ...defaultListeningVoices(exercise.speakers),
    ...overrides,
  };
  const resolved = exercise.speakers.map((speaker) => {
    const voice = listeningVoices.find(
      (item) => item.id === frenchListeningVoice(selected[speaker.id]),
    );
    if (!voice) throw new Error("Voix d’écoute inconnue.");
    return [speaker.id, voice] as const;
  });
  if (
    Object.keys(overrides).some(
      (id) => !exercise.speakers.some((speaker) => speaker.id === id),
    )
  )
    throw new Error("Interlocuteur inconnu.");
  const voices = new Map(resolved);
  const deliveries = exercise.turns.map((turn, index) => {
    const goal = exercise.dialoguePlan?.speakerGoals.find(
      (goal) => goal.speakerId === turn.speakerId,
    );
    const previous = exercise.turns
      .slice(0, index)
      .findLast((item) => item.speakerId === turn.speakerId);
    return turnDelivery(turn, {
      personality: goal?.personality,
      intention: goal?.intention,
      baselineEmotion: goal?.baselineEmotion,
      previousEmotion: previous ? turnEmotion(previous) : goal?.baselineEmotion,
      situation: exercise.dialoguePlan?.situation,
    });
  });
  const id = hash([
    "listening-pcm-v6-coherent-direction",
    deliveries,
    exercise.turns,
    exercise.speakers.map((speaker) => [
      speaker.id,
      speaker.channel || "direct",
    ]),
    options.channels || {},
    resolved.map(([speaker, voice]) => [speaker, voice.id]),
  ]);
  return { id, voices, resolved, deliveries };
}

export async function listeningAudioProgressSnapshot(
  exercise: ListeningInput,
  startedAt = Date.now(),
): Promise<ListeningAudioProgress> {
  const { id, voices, deliveries } = listeningPreparationIdentity(exercise);
  const latest = preparationProgress.get(`${listeningAudioDir}:${id}`)?.latest;
  if (latest) return latest;
  const initial: ListeningAudioProgress = {
    stage: "queued",
    completed: 0,
    total: exercise.turns.length,
    cachedTurns: 0,
    startedAt,
  };
  if (
    existsSync(path.join(listeningAudioDir, `${id}.json`)) &&
    existsSync(path.join(listeningAudioDir, `${id}.wav`))
  )
    return {
      ...initial,
      stage: "ready",
      completed: exercise.turns.length,
      cachedTurns: exercise.turns.length,
    };
  const complete = exercise.turns.map((turn, index) => {
    const voice = voices.get(turn.speakerId)!;
    const turnId = hash([
      "listening-turn-v5-coherent-direction",
      turn.text,
      voice.engine,
      voice.id,
      deliveries[index],
    ]);
    return existsSync(
      path.join(listeningAudioDir, "segments", `${turnId}.wav`),
    );
  });
  const index = complete.indexOf(false),
    turn = exercise.turns[index];
  const voice = turn ? voices.get(turn.speakerId) : undefined;
  const running = pending.has(`${listeningAudioDir}:${id}`);
  return {
    ...initial,
    stage: running ? (index < 0 ? "assembling" : "synthesizing") : "queued",
    completed: complete.filter(Boolean).length,
    turnIndex: index < 0 ? undefined : index,
    speakerName: turn
      ? exercise.speakers.find((speaker) => speaker.id === turn.speakerId)?.name
      : undefined,
    voiceName: voice?.name,
    engine: voice?.engine,
    device: "unknown",
  };
}

export async function prepareListeningAudio(
  exercise: Pick<ListeningExercise, "speakers" | "turns"> &
    Partial<Pick<ListeningExercise, "dialoguePlan">>,
  overrides: Record<string, string> = {},
  options: {
    directory?: string;
    renderTurn?: RenderTurn;
    channels?: Record<string, ListeningChannel>;
    onProgress?: (progress: ListeningAudioProgress) => void;
  } = {},
): Promise<ListeningAudio> {
  const directory = options.directory || listeningAudioDir;
  const initialProgress: ListeningAudioProgress = {
    stage: "checking",
    completed: 0,
    total: exercise.turns.length,
    cachedTurns: 0,
    startedAt: Date.now(),
  };
  const notify = (progress: ListeningAudioProgress) => {
    try {
      options.onProgress?.(progress);
    } catch {}
  };
  notify(initialProgress);
  const { id, voices, resolved, deliveries } = listeningPreparationIdentity(
    exercise,
    overrides,
    options,
  );
  const manifestPath = path.join(directory, `${id}.json`),
    wavPath = path.join(directory, `${id}.wav`);
  try {
    const manifest = JSON.parse(
      await readFile(manifestPath, "utf8"),
    ) as ListeningAudio;
    if (
      manifest.id === id &&
      manifest.segments.length === exercise.turns.length
    ) {
      readListeningPcm(await readFile(wavPath));
      notify({
        ...initialProgress,
        stage: "ready",
        completed: exercise.turns.length,
        cachedTurns: exercise.turns.length,
      });
      return manifest;
    }
  } catch {}
  const key = `${directory}:${id}`;
  const existing = pending.get(key);
  if (existing) {
    const state = preparationProgress.get(key);
    let legacyTimer: ReturnType<typeof setInterval> | undefined;
    if (state) {
      state.listeners.add(notify);
      notify(state.latest);
    } else {
      // An older development render may already be using the GPU. Observe its
      // atomically published passages instead of restarting that ongoing work.
      const observe = () => {
        const complete = exercise.turns.map((turn, index) => {
          const voice = voices.get(turn.speakerId)!;
          const turnId = hash([
            "listening-turn-v5-coherent-direction",
            turn.text,
            voice.engine,
            voice.id,
            deliveries[index],
          ]);
          return existsSync(path.join(directory, "segments", `${turnId}.wav`));
        });
        const index = complete.indexOf(false);
        const turn = exercise.turns[index];
        const voice = turn ? voices.get(turn.speakerId) : undefined;
        notify({
          ...initialProgress,
          stage: index < 0 ? "assembling" : "synthesizing",
          completed: complete.filter(Boolean).length,
          turnIndex: index < 0 ? undefined : index,
          speakerName: turn
            ? exercise.speakers.find((speaker) => speaker.id === turn.speakerId)
                ?.name
            : undefined,
          voiceName: voice?.name,
          engine: voice?.engine,
          device: "unknown",
        });
      };
      observe();
      legacyTimer = setInterval(observe, 1000);
    }
    try {
      return await existing;
    } finally {
      state?.listeners.delete(notify);
      if (legacyTimer) clearInterval(legacyTimer);
    }
  }
  const state = { latest: initialProgress, listeners: new Set([notify]) };
  preparationProgress.set(key, state);
  const publish = (patch: Partial<ListeningAudioProgress>) => {
    state.latest = { ...state.latest, ...patch };
    for (const listener of state.listeners) listener(state.latest);
  };
  const job = (async () => {
    await mkdir(path.join(directory, "segments"), { recursive: true });
    const chunks: Buffer[] = [],
      segments: ListeningAudio["segments"] = [];
    let offset = 0;
    for (const [index, turn] of exercise.turns.entries()) {
      const voice = voices.get(turn.speakerId);
      if (!voice)
        throw new Error("Interlocuteur inconnu dans le document sonore.");
      const turnId = hash([
        "listening-turn-v5-coherent-direction",
        turn.text,
        voice.engine,
        voice.id,
        deliveries[index],
      ]);
      const segmentPath = path.join(directory, "segments", `${turnId}.wav`);
      const speakerName = exercise.speakers.find(
        (speaker) => speaker.id === turn.speakerId,
      )!.name;
      publish({
        stage: "checking",
        turnIndex: index,
        speakerName,
        voiceName: voice.name,
        engine: voice.engine,
        device: ["edge", "google"].includes(voice.engine)
          ? "remote"
          : "unknown",
        deviceName: undefined,
      });
      let pcm: Buffer;
      let cachedTurn = false;
      try {
        pcm = readListeningPcm(await readFile(segmentPath));
        cachedTurn = true;
      } catch {
        publish({ stage: "queued" });
        const wav = await (options.renderTurn || synthesizeListeningTurn)(
          turn.text,
          voice,
          deliveries[index],
          (progress) => publish(progress),
        );
        pcm = readListeningPcm(wav);
        await atomicWrite(segmentPath, wav);
      }
      publish({ stage: "processing" });
      const speaker = exercise.speakers.find(
        (speaker) => speaker.id === turn.speakerId,
      )!;
      pcm = applyListeningEffect(
        pcm,
        options.channels?.[speaker.id] || listeningChannel(speaker, turn),
      );
      const end = offset + pcm.length / byteRate;
      segments.push({
        turnIndex: index,
        speakerId: turn.speakerId,
        start: offset,
        end,
      });
      chunks.push(pcm);
      offset = end;
      publish({
        completed: index + 1,
        cachedTurns: state.latest.cachedTurns + (cachedTurn ? 1 : 0),
      });
      if (index < exercise.turns.length - 1) {
        const pause = Buffer.alloc(
          Math.round(
            byteRate * conversationPause(turn, exercise.turns[index + 1]),
          ),
        );
        chunks.push(pause);
        offset += pause.length / byteRate;
      }
    }
    publish({
      stage: "assembling",
      speakerName: undefined,
      voiceName: undefined,
    });
    const manifest: ListeningAudio = {
      voices: Object.fromEntries(resolved.map(([id, voice]) => [id, voice.id])),
      channels: Object.fromEntries(
        exercise.speakers.map((speaker) => [
          speaker.id,
          options.channels?.[speaker.id] || listeningChannel(speaker),
        ]),
      ),
      id,
      url: `/api/scheduled-activities/audio/${id}`,
      duration: offset,
      segments,
    };
    await atomicWrite(wavPath, listeningWav(Buffer.concat(chunks)));
    await atomicWrite(manifestPath, JSON.stringify(manifest));
    publish({ stage: "ready" });
    return manifest;
  })();
  pending.set(key, job);
  try {
    return await job;
  } finally {
    if (pending.get(key) === job) {
      pending.delete(key);
      preparationProgress.delete(key);
    }
  }
}
