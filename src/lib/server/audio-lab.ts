import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import {
  mkdir,
  readFile,
  readdir,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { z } from "zod";
import {
  emptyLabRating,
  labCast,
  labDirection,
  labPlannedDirection,
  labGenerationOrder,
  labProfiles,
  labScenarios,
  labTurnDirection,
  validateLabPerformance,
  type LabAvailability,
  type LabRating,
  type LabRun,
} from "../audio-lab";
import {
  listeningWav,
  readListeningPcm,
  synthesizeListeningTurn,
} from "./listening-audio";
import { prepareLabAnchors } from "./audio-lab-anchors";
import { localApiKey } from "./local-api-keys";
import {
  quoteEleven,
  elevenClient,
  elevenError,
  decodeElevenAudio,
} from "./elevenlabs-lab";
import type { ElevenLabConfig } from "../audio-lab-elevenlabs";
import {
  labPace,
  labPhraseDirection,
  labSpeechUnits,
} from "../audio-lab-phrasing";
import { dataPath } from "@/lib/runtime-paths";

export const audioLabDirectory = dataPath("audio", "lab");
const execute = promisify(execFile);
const uuid = z.string().uuid();
type Options = {
  directory?: string;
  renderTurn?: typeof synthesizeListeningTurn;
  elevenClient?: typeof elevenClient;
  availability?: LabAvailability[];
};
const globalLab = globalThis as typeof globalThis & {
  audioLabState?: {
    tail: Promise<void>;
    active: Set<string>;
    capabilities?: { at: number; value: LabAvailability[] };
  };
};
const state = (globalLab.audioLabState ??= {
  tail: Promise.resolve(),
  active: new Set(),
});
const admissions = new Map<string, Promise<LabRun>>();
const key = (id: string, directory: string) => `${directory}:${id}`;
/** Windows refuses to replace a file while anything has it open, such as a page poll
 * reading this run. Those reads are short, so the save waits for them to finish. */
async function replaceFile(temporary: string, file: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(temporary, file);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? "";
      if (attempt >= 20 || !["EPERM", "EACCES", "EBUSY"].includes(code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 10));
    }
  }
}
async function atomic(file: string, content: string | Buffer) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, content);
    await replaceFile(temporary, file);
  } finally {
    await unlink(temporary).catch(() => {});
  }
}
const runPath = (directory: string, id: string) =>
  path.join(directory, "runs", `${uuid.parse(id)}.json`);
async function save(run: LabRun, directory: string) {
  await atomic(runPath(directory, run.id), JSON.stringify(run));
}
export async function readLabRun(
  id: string,
  directory = audioLabDirectory,
): Promise<LabRun> {
  return JSON.parse(await readFile(runPath(directory, id), "utf8"));
}
export async function listLabRuns(
  directory = audioLabDirectory,
): Promise<LabRun[]> {
  const names = await readdir(path.join(directory, "runs")).catch(
    () => [] as string[],
  );
  const results = await Promise.all(
    names
      .filter((name) => /^[a-f0-9-]{36}\.json$/.test(name))
      .map(async (name) => {
        try {
          const run = await readLabRun(name.slice(0, -5), directory);
          if (
            ["running", "queued"].includes(run.status) &&
            !state.active.has(key(run.id, directory))
          ) {
            run.status = "failed";
            run.error =
              "Essai interrompu par un redémarrage. Relancez cet échantillon pour reprendre les tests.";
          }
          return run;
        } catch {
          return null;
        }
      }),
  );
  return results
    .filter((run): run is LabRun => !!run)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function labCapabilities(
  refresh = false,
): Promise<LabAvailability[]> {
  if (
    !refresh &&
    state.capabilities &&
    Date.now() - state.capabilities.at < 30000
  )
    return state.capabilities.value;
  const { speechPythonExecutable } = await import("./ttsWorker");
  const probes = new Map<string, Promise<Record<string, boolean>>>();
  const probe = (engine: string) => {
    const python = speechPythonExecutable(engine);
    if (!probes.has(python))
      probes.set(
        python,
        execute(
          python,
          [
            "-c",
            "import importlib.util,json,shutil,os,sys; names=['edge_tts','chatterbox','qwen_tts','kokoro','piper','transformers']; data={n:importlib.util.find_spec(n) is not None for n in names}; data['piper_cli']=bool(shutil.which('piper') or os.path.isfile(os.path.join(os.path.dirname(sys.executable),'piper.exe'))); print(json.dumps(data))",
          ],
          { timeout: 15000, windowsHide: true },
        )
          .then(({ stdout }) => JSON.parse(stdout.trim()))
          .catch(() => ({})),
      );
    return probes.get(python)!;
  };
  const value = await Promise.all(
    labProfiles.map(async (profile) => {
      if (profile.id === "elevenlabs-v4") {
        const available = !!(await localApiKey("ELEVENLABS_API_KEY"));
        return {
          id: profile.id,
          available,
          reason: available
            ? "Clé configurée · vérifiez le compte et l’estimation"
            : "Connectez ElevenLabs dans l’atelier",
        };
      }
      const modules = await probe(profile.engine);
      let available =
        !!modules[
          (
            {
              edge: "edge_tts",
              chatterbox: "chatterbox",
              "qwen-1.7b": "qwen_tts",
              piper: "piper",
              kokoro: "kokoro",
              bark: "transformers",
            } as Record<string, string>
          )[profile.engine]
        ];
      let reason = available
        ? "Runtime disponible · chargement possible au premier essai"
        : "Runtime non installé ou indisponible";
      if (profile.engine === "piper")
        available =
          available &&
          modules.piper_cli &&
          profile.voices.every(
            (v) =>
              existsSync(
                path.join(process.cwd(), `data/models/piper/${v.id}.onnx`),
              ) &&
              existsSync(
                path.join(process.cwd(), `data/models/piper/${v.id}.onnx.json`),
              ),
          );
      if (
        profile.voices.some((v) => v.reference) &&
        !profile.voices.every(
          (v) => !v.reference || existsSync(referencePath(v.reference)),
        )
      ) {
        available = false;
        reason = "Références françaises à préparer";
      }
      const markers: Record<string, string> = {
        "qwen-reference": "qwen3-tts/french-voices-ready.json",
        "qwen-custom": "qwen3-tts/custom-voice-ready.json",
        "qwen-custom-natural": "qwen3-tts/custom-voice-ready.json",
        "qwen-design-anchored": "qwen3-tts/french-voices-ready.json",
        "qwen-design": "qwen3-tts/voice-design-ready.json",
        bark: "bark/ready.json",
      };
      if (
        markers[profile.id] &&
        !existsSync(
          path.join(process.cwd(), "data/models", markers[profile.id]),
        )
      ) {
        available = false;
        reason = "Modèle à préparer et vérifier";
      }
      if (!available && reason.startsWith("Runtime disponible"))
        reason = "Modèle ou exécutable à préparer";
      if (available && profile.id === "qwen-design-anchored") {
        const saved = await listLabRuns();
        const hasReference =
          profile.voices.some((voice) =>
            existsSync(
              path.join(audioLabDirectory, "voices", `${voice.id}.json`),
            ),
          ) ||
          saved.some(
            (run) => run.profile.id === "qwen-design" && run.status === "ready",
          );
        if (!hasReference) {
          available = false;
          reason = "Préparez d’abord un échantillon VoiceDesign";
        }
      }
      return { id: profile.id, available: !!available, reason };
    }),
  );
  state.capabilities = { at: Date.now(), value };
  return value;
}
function referencePath(id: string) {
  if (!/^qwen-fr-[a-z]+$/.test(id))
    throw new Error("Référence audio inconnue.");
  return path.join(
    process.cwd(),
    "data/models/qwen3-tts/french-voices",
    `${id}.mp3`,
  );
}

export async function createLabRun(
  input: Parameters<typeof admitLabRun>[0],
  options: Options = {},
): Promise<LabRun> {
  const admissionKey = JSON.stringify([
    options.directory || audioLabDirectory,
    input,
  ]);
  const pending = admissions.get(admissionKey);
  if (pending) return pending;
  const task = admitLabRun(input, options);
  admissions.set(admissionKey, task);
  try {
    return await task;
  } finally {
    if (admissions.get(admissionKey) === task) admissions.delete(admissionKey);
  }
}
async function admitLabRun(
  input: {
    profileId: string;
    scenarioId: string;
    order: "speaker" | "dialogue";
    replacesId?: string;
    elevenlabs?: ElevenLabConfig;
  },
  options: Options = {},
): Promise<LabRun> {
  const directory = options.directory || audioLabDirectory;
  const profile = labProfiles.find((item) => item.id === input.profileId);
  const scenario = labScenarios.find((item) => item.id === input.scenarioId);
  if (!profile || !scenario)
    throw new Error("Moteur ou scénario de test inconnu.");
  if (profile.id === "elevenlabs-v4") input = { ...input, order: "dialogue" };
  validateLabPerformance(scenario);
  const direction = scenario.scene?.performance
    ? labPlannedDirection
    : labDirection;
  const performanceDirections = scenario.scene?.performance
    ? scenario.turns.map((_, index) =>
        labTurnDirection(scenario, index, profile.delivery === "natural"),
      )
    : undefined;
  const guided = scenario.scene?.performance?.rendering === "guided-v1";
  const phraseDirections = guided
    ? scenario.turns.map((_, index) =>
        labSpeechUnits(scenario, index).map((_, unit) =>
          labPhraseDirection(scenario, index, unit),
        ),
      )
    : undefined;
  const eleven =
    profile.id === "elevenlabs-v4"
      ? await quoteEleven(
          scenario,
          input.elevenlabs!,
          options.elevenClient ? await options.elevenClient() : undefined,
        )
      : undefined;
  const cast = eleven?.cast ?? labCast(profile, scenario);
  const available = (options.availability || (await labCapabilities())).find(
    (item) => item.id === profile.id,
  );
  if (!eleven && !available?.available)
    throw new Error(available?.reason || "Ce moteur n’est pas disponible.");
  const existing = (await listLabRuns(directory)).find(
    (run) =>
      run.profile.id === profile.id &&
      run.scenario.id === scenario.id &&
      run.order === input.order &&
      run.direction === direction &&
      JSON.stringify(run.performanceDirections) ===
        JSON.stringify(performanceDirections) &&
      JSON.stringify(run.phraseDirections) ===
        JSON.stringify(phraseDirections) &&
      JSON.stringify(run.scenario) === JSON.stringify(scenario) &&
      JSON.stringify(run.cast) === JSON.stringify(cast) &&
      JSON.stringify(run.elevenlabs?.config) ===
        JSON.stringify(eleven?.config) &&
      (run.status === "queued" ||
        run.status === "running" ||
        (!input.replacesId && run.status === "ready")),
  );
  if (existing) return existing;
  if (input.replacesId) await readLabRun(input.replacesId, directory);
  const run: LabRun = {
    id: randomUUID(),
    profile,
    scenario,
    cast,
    order: input.order,
    direction,
    ...(performanceDirections ? { performanceDirections } : {}),
    ...(phraseDirections ? { phraseDirections, pacing: [] } : {}),
    status: "queued",
    createdAt: new Date().toISOString(),
    progress: {
      completed: 0,
      total: scenario.turns.length,
      stage: "En attente du moteur",
    },
    rating: emptyLabRating(),
    ...(eleven
      ? { elevenlabs: { config: eleven.config, quote: eleven.quote } }
      : {}),
    ...(input.replacesId ? { replacesId: input.replacesId } : {}),
  };
  state.active.add(key(run.id, directory));
  try {
    await save(run, directory);
  } catch (error) {
    state.active.delete(key(run.id, directory));
    throw error;
  }
  state.tail = state.tail
    .catch(() => {})
    .then(async () => {
      const started = Date.now();
      const working = path.join(directory, "clips");
      let lastProgressWrite = Promise.resolve();
      const persist = () => {
        const snapshot = structuredClone(run);
        lastProgressWrite = lastProgressWrite.then(() =>
          save(snapshot, directory),
        );
      };
      try {
        if (!options.renderTurn && !eleven)
          (await import("./ttsWorker")).releaseIdleSpeechWorkers();
        run.status = "running";
        run.progress.stage = "Préparation des voix";
        await save(run, directory);
        if (eleven && run.elevenlabs) {
          // Recheck balance when the serialized job starts, immediately before the paid call.
          const client = await (options.elevenClient || elevenClient)();
          const checked = await quoteEleven(scenario, eleven.config, client);
          run.elevenlabs.quote = checked.quote;
          run.progress = {
            completed: 0,
            total: 1,
            stage: "Eleven v4 · création du dialogue complet",
            device: "ElevenLabs · en ligne",
          };
          await save(run, directory);
          let result;
          try {
            result = await client.textToDialogue
              .convertWithTimestamps({
                modelId: eleven.config.modelId,
                languageCode: "fr",
                outputFormat: "pcm_24000",
                inputs: checked.quote.inputs,
                settings: {
                  stability: eleven.config.stability,
                  similarity: 0.8,
                },
              })
              .withRawResponse();
          } catch (error) {
            throw elevenError(error);
          }
          // Persist the paid response before local validation/assembly. Never repeat the cloud call automatically.
          await atomic(
            path.join(directory, "receipts", `${run.id}.json`),
            JSON.stringify(result.data),
          );
          run.elevenlabs.requestId =
            result.rawResponse.headers.get("request-id") || undefined;
          const cost = result.rawResponse.headers.get("character-cost");
          if (cost !== null && Number.isFinite(Number(cost)))
            run.elevenlabs.chargedCredits = Number(cost);
          try {
            const balance = await client.user.subscription.get();
            run.elevenlabs.balanceAfter = Math.max(
              0,
              balance.characterLimit - balance.characterCount,
            );
          } catch {
            /* A balance refresh cannot invalidate paid audio. */
          }
          run.progress = {
            completed: 1,
            total: 1,
            stage: "Audio reçu · vérification des repères",
            device: "ElevenLabs · en ligne",
          };
          await save(run, directory);
          const decoded = decodeElevenAudio(
            scenario,
            eleven.config,
            result.data,
          );
          await atomic(
            path.join(directory, "audio", `${run.id}.wav`),
            listeningWav(decoded.pcm),
          );
          for (const segment of decoded.segments) {
            await atomic(
              path.join(working, `${run.id}-${segment.turnIndex}.wav`),
              listeningWav(
                decoded.pcm.subarray(
                  Math.round(segment.start * 24000) * 2,
                  Math.round(segment.end * 24000) * 2,
                ),
              ),
            );
          }
          run.audio = {
            url: `/api/audio-lab/audio/${run.id}`,
            duration: decoded.duration,
            segments: decoded.segments,
          };
          run.status = "ready";
          run.progress.stage = "Prêt à écouter";
          run.completedAt = new Date().toISOString();
          run.generationSeconds = (Date.now() - started) / 1000;
          await save(run, directory);
          // Once playable audio and metadata are durable, do not retain a duplicate base64 audio copy.
          await unlink(
            path.join(directory, "receipts", `${run.id}.json`),
          ).catch(() => {});
          // ElevenLabs takes remain available even after an explicit new take.
          return;
        }
        const clips = new Map<number, Buffer>();
        if (profile.id === "qwen-design-anchored") {
          run.progress.stage = "Enregistrement des références VoiceDesign";
          await save(run, directory);
          run.anchors = await prepareLabAnchors(
            directory,
            await listLabRuns(directory),
            Object.values(cast),
          );
          await save(run, directory);
        }
        for (const index of labGenerationOrder(scenario, run.order)) {
          const turn = scenario.turns[index],
            speaker = scenario.speakers.find(
              (item) => item.id === turn.speakerId,
            )!;
          const selected = cast[speaker.id];
          run.progress.speaker = speaker.name;
          run.progress.stage = "Création de la voix";
          await lastProgressWrite;
          await save(run, directory);
          const units = guided
            ? labSpeechUnits(scenario, index)
            : [{ text: turn.text, pauseMs: 0 }];
          const turnChunks: Buffer[] = [];
          for (const [unitIndex, unit] of units.entries()) {
            const steady = guided && profile.delivery === "natural";
            let best:
              { pcm: Buffer; pace: ReturnType<typeof labPace> } | undefined;
            let attempts = 0;
            for (let take = 0; take < (steady ? 2 : 1); take++) {
              attempts++;
              const wav = await (options.renderTurn || synthesizeListeningTurn)(
                unit.text,
                selected,
                {
                  pitch: 0,
                  rate: 1,
                  exaggeration: 0.4,
                  instruction:
                    run.phraseDirections?.[index]?.[unitIndex] ??
                    run.performanceDirections?.[index] ??
                    labTurnDirection(
                      scenario,
                      index,
                      profile.delivery === "natural",
                    ),
                },
                (progress) => {
                  run.progress.stage =
                    progress.stage === "loading_model"
                      ? "Chargement du modèle"
                      : `${take > 0 ? "Nouvel essai du rythme" : "Création de la voix"}${guided ? ` · groupe ${unitIndex + 1}/${units.length}` : ""}`;
                  run.progress.device =
                    progress.deviceName ||
                    (progress.device === "remote"
                      ? "Synthèse en ligne"
                      : progress.device === "gpu"
                        ? "GPU"
                        : progress.device === "cpu"
                          ? "CPU"
                          : "Périphérique non confirmé");
                  persist();
                },
                {
                  directory: working,
                  scope: "lab",
                  ...(steady ? { labControl: { steady: true, take } } : {}),
                  ...(selected.reference
                    ? { audioPrompt: referencePath(selected.reference) }
                    : {}),
                },
              );
              const pcm = readListeningPcm(wav);
              if (pcm.length < 2400 || pcm.length > 24000 * 2 * 45)
                throw new Error(
                  "Le passage généré est vide ou anormalement long. L’ancien essai est conservé.",
                );
              const beat = scenario.scene?.performance?.beats.find(
                (item) => item.start <= index && index <= item.end,
              );
              const pace = labPace(
                unit.text,
                pcm,
                beat?.channel === "quiet",
                (unitIndex === 0 && !!turn.cue) || /…|\.{3}/.test(unit.text),
              );
              if (!best || pace.penalty < best.pace.penalty)
                best = { pcm, pace };
              if (!steady || pace.penalty === 0) break;
            }
            turnChunks.push(best!.pcm);
            if (unit.pauseMs) turnChunks.push(Buffer.alloc(unit.pauseMs * 48));
            if (guided)
              run.pacing!.push({
                turnIndex: index,
                unitIndex,
                wpm: Math.round(best!.pace.wpm),
                attempts,
                review: best!.pace.penalty > 0,
              });
          }
          const pcm = Buffer.concat(turnChunks);
          clips.set(index, pcm);
          await atomic(
            path.join(working, `${run.id}-${index}.wav`),
            listeningWav(pcm),
          );
          run.progress.completed++;
          persist();
        }
        const chunks: Buffer[] = [],
          segments: NonNullable<LabRun["audio"]>["segments"] = [];
        let duration = 0;
        for (let index = 0; index < scenario.turns.length; index++) {
          const turn = scenario.turns[index],
            pcm = clips.get(index)!;
          segments.push({
            turnIndex: index,
            speakerId: turn.speakerId,
            start: duration,
            end: duration + pcm.length / 48000,
          });
          chunks.push(pcm);
          duration += pcm.length / 48000;
          if (turn.pauseMs > 0) {
            const pause = Buffer.alloc(turn.pauseMs * 48);
            chunks.push(pause);
            duration += turn.pauseMs / 1000;
          }
        }
        run.progress.stage = "Assemblage de l’enregistrement";
        persist();
        await lastProgressWrite;
        await atomic(
          path.join(directory, "audio", `${run.id}.wav`),
          listeningWav(Buffer.concat(chunks)),
        );
        run.audio = {
          url: `/api/audio-lab/audio/${run.id}`,
          duration,
          segments,
        };
        run.status = "ready";
        run.progress.stage = "Prêt à écouter";
        run.completedAt = new Date().toISOString();
        run.generationSeconds = (Date.now() - started) / 1000;
        await save(run, directory);
        if (input.replacesId)
          await deleteLabRun(input.replacesId, directory).catch(async () => {
            run.error =
              "Le nouvel audio est prêt ; l’ancien essai n’a pas pu être nettoyé. Vous pouvez le supprimer séparément.";
            await save(run, directory);
          });
      } catch (error) {
        await lastProgressWrite.catch(() => {});
        run.status = "failed";
        run.error =
          error instanceof Error ? error.message : "La génération a échoué.";
        await save(run, directory).catch(() => {});
      } finally {
        state.active.delete(key(run.id, directory));
        if (!options.renderTurn && !eleven)
          (await import("./ttsWorker")).releaseIdleSpeechWorkers();
      }
    });
  return structuredClone(run);
}
export async function waitForLabRuns() {
  await state.tail;
}
export async function deleteLabRun(id: string, directory = audioLabDirectory) {
  uuid.parse(id);
  if (state.active.has(key(id, directory)))
    throw new Error("Attendez la fin de cet essai avant de le supprimer.");
  await readLabRun(id, directory);
  const clips = await readdir(path.join(directory, "clips")).catch(
    () => [] as string[],
  );
  const files = [
    runPath(directory, id),
    path.join(directory, "audio", `${id}.wav`),
    path.join(directory, "receipts", `${id}.json`),
    ...clips
      .filter(
        (name) => name.startsWith(`${id}-`) && /^[-a-f0-9]+\.wav$/.test(name),
      )
      .map((name) => path.join(directory, "clips", name)),
  ];
  await Promise.all(
    files.map((file) =>
      unlink(file).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      }),
    ),
  );
}
const ratingSchema = z.object({
  scores: z.object({
    accent: z.number().int().min(1).max(5).optional(),
    identity: z.number().int().min(1).max(5).optional(),
    naturalness: z.number().int().min(1).max(5).optional(),
    fidelity: z.number().int().min(1).max(5).optional(),
  }),
  englishAccent: z.boolean(),
  notes: z.string().max(2000),
  verdict: z.enum(["unreviewed", "keep", "reject"]),
});
export async function rateLabRun(
  id: string,
  input: LabRating,
  directory = audioLabDirectory,
) {
  const rating = ratingSchema.parse(input),
    run = await readLabRun(id, directory);
  if (run.status !== "ready")
    throw new Error("Écoutez l’enregistrement terminé avant de l’évaluer.");
  if (
    rating.verdict === "keep" &&
    (rating.englishAccent || Object.keys(rating.scores).length < 4)
  )
    throw new Error(
      "Pour retenir une voix, renseignez les quatre critères et ne signalez aucun accent anglais.",
    );
  run.rating = rating;
  await save(run, directory);
  return run;
}
