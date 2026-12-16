// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import "server-only";
import { z } from "zod";
import { existsSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { AudioSettings } from "../audioSettings";
import { dataPath } from "@/lib/runtime-paths";
export const examAudioSettingsSchema = z.object({
  engine: z.enum([
    "chatterbox",
    "kokoro",
    "piper",
    "edge",
    "google",
    "qwen-0.6b",
    "qwen-1.7b",
  ]),
  voice: z.string().min(1).max(150),
  speed: z.number().min(0.5).max(2),
  device: z.enum(["auto", "gpu", "cpu"]),
  exaggeration: z.number().min(0).max(1).optional(),
  cfgWeight: z.number().min(0).max(1).optional(),
});
const convertAudio = promisify(execFile);
function ffmpegExecutable() {
  const binary = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const configured = process.env.FFMPEG_PATH;
  if (configured) {
    const nested = path.join(configured, binary);
    return existsSync(nested) ? nested : configured;
  }
  const pythonPaths = [
    process.env.TTS_PYTHON_PATH,
    process.env.KOKORO_TTS_PYTHON_PATH,
    process.env.QWEN_TTS_PYTHON_PATH,
  ].filter((p): p is string => Boolean(p));
  const candidates = pythonPaths.map((p) =>
    path.join(path.dirname(p), "Library", "bin", binary),
  );
  if (process.env.LOCALAPPDATA) {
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
    );
    candidates.push(
      path.join(
        process.env.LOCALAPPDATA,
        "Miniconda3",
        "Library",
        "bin",
        binary,
      ),
    );
  }
  return candidates.find((p) => existsSync(p)) ?? "ffmpeg";
}
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { synthesizeWithWorker } from "./ttsWorker";
import type { Unit } from "../competency-exam";
export const examAssetDir = dataPath("exams");
function pcm(buffer: Buffer) {
  if (buffer.toString("ascii", 0, 4) !== "RIFF")
    throw new Error("Audio WAV requis.");
  let format: Buffer | undefined, data: Buffer | undefined;
  for (let pos = 12; pos + 8 <= buffer.length;) {
    const size = buffer.readUInt32LE(pos + 4);
    const id = buffer.toString("ascii", pos, pos + 4);
    if (id === "fmt ") format = buffer.subarray(pos + 8, pos + 8 + size);
    if (id === "data") data = buffer.subarray(pos + 8, pos + 8 + size);
    pos += 8 + size + (size % 2);
  }
  if (!format || !data || format.readUInt16LE(0) !== 1)
    throw new Error("Format PCM non pris en charge.");
  return { format, data, rate: format.readUInt32LE(8) };
}
export async function renderAudio(
  unit: Unit,
  settings: AudioSettings,
): Promise<Unit> {
  await mkdir(examAssetDir, { recursive: true });
  const turns = [...unit.turns];
  if (unit.plan.presentation === "spoken") {
    turns.push({ speaker: "a", text: unit.spokenPrompt });
    unit.questions[0].options.forEach((text, i) =>
      turns.push({
        speaker: "a",
        text: `${String.fromCharCode(65 + i)}. ${text}`,
      }),
    );
  } else if (unit.plan.presentation === "written") {
    unit.questions.forEach((q) => turns.push({ speaker: "a", text: q.prompt }));
  }
  let format: Buffer | undefined,
    rate = 0;
  const chunks: Buffer[] = [];
  const segments: { text: string; start: number; end: number }[] = [];
  let offset = 0;
  for (const turn of turns) {
    const file = path.join(examAssetDir, `${randomUUID()}.wav`);
    try {
      if (settings.engine === "google") {
        const buffers: Buffer[] = [];
        const chunks = turn.text.match(/.{1,180}(?:\s|$)|.{1,180}/g) ?? [
          turn.text,
        ];
        for (const chunk of chunks) {
          const response = await fetch(
            `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=fr&q=${encodeURIComponent(chunk.trim())}`,
          );
          if (!response.ok) throw new Error(`Google TTS: ${response.status}`);
          buffers.push(Buffer.from(await response.arrayBuffer()));
        }
        await writeFile(file, Buffer.concat(buffers));
      } else {
        const result = await synthesizeWithWorker({
          text: turn.text,
          engine: settings.engine,
          voice: settings.voice,
          speed: settings.speed,
          device: settings.device,
          exaggeration: settings.exaggeration,
          cfgWeight: settings.cfgWeight,
          language: "fr",
          output: file,
        });
        if (result.success !== true)
          throw new Error(
            String(result.error || "Speech synthesis unavailable."),
          );
      }
      const normalized = `${file}.pcm.wav`;
      let item: ReturnType<typeof pcm>;
      try {
        await convertAudio(
          ffmpegExecutable(),
          [
            "-y",
            "-i",
            file,
            "-ac",
            "1",
            "-ar",
            "24000",
            "-c:a",
            "pcm_s16le",
            ...(settings.engine === "google"
              ? ["-af", `atempo=${settings.speed}`]
              : []),
            normalized,
          ],
          { windowsHide: true },
        );
        item = pcm(await readFile(normalized));
      } finally {
        await unlink(normalized).catch(() => {});
      }
      format = item.format;
      rate = item.rate;
      chunks.push(item.data);
      const end = offset + item.data.length / rate;
      segments.push({ text: turn.text, start: offset, end });
      offset = end;
      const pause = Buffer.alloc(Math.floor(rate * 0.3));
      chunks.push(pause);
      offset += pause.length / rate;
    } finally {
      await unlink(file).catch(() => {});
    }
  }
  if (!format || !rate) throw new Error("Audio vide.");
  const data = Buffer.concat(chunks),
    header = Buffer.alloc(12),
    fmtHeader = Buffer.alloc(8),
    dataHeader = Buffer.alloc(8);
  header.write("RIFF");
  header.writeUInt32LE(4 + 8 + format.length + 8 + data.length, 4);
  header.write("WAVE", 8);
  fmtHeader.write("fmt ");
  fmtHeader.writeUInt32LE(format.length, 4);
  dataHeader.write("data");
  dataHeader.writeUInt32LE(data.length, 4);
  const name = `${randomUUID()}.wav`;
  await writeFile(
    path.join(examAssetDir, name),
    Buffer.concat([header, fmtHeader, format, dataHeader, data]),
  );
  return {
    ...unit,
    audio: { url: `/api/exams/assets/${name}`, duration: offset, segments },
  };
}
const icons: Record<string, string> = {
  person:
    '<circle cx="20" cy="8" r="7"/><path d="M20 16v23m-14-16 14-7 14 7M20 39 7 55m13-16 13 16"/>',
  house: '<path d="M0 25 25 3 50 25v33H0zM20 58V35h12v23"/>',
  car: '<path d="M0 20h50v20H0zM8 20l8-16h20l8 16"/><circle cx="10" cy="43" r="6"/><circle cx="40" cy="43" r="6"/>',
  bus: '<rect width="52" height="38" rx="5"/><path d="M4 8h42v12H4zM36 25v13"/><circle cx="10" cy="40" r="5"/><circle cx="42" cy="40" r="5"/>',
  book: '<path d="M25 8Q10 0 0 8v40q12-8 25 0 13-8 25 0V8Q37 0 25 8v40"/>',
  tree: '<path d="M25 0 2 36h16v20h14V36h16z"/>',
  phone: '<rect width="25" height="44" rx="4"/><path d="M4 8h17v27H4z"/>',
  clock: '<circle cx="25" cy="25" r="24"/><path d="M25 8v17l13 8"/>',
  table: '<path d="M0 18h56v8H0zm8 8v30m40-30v30"/>',
  bag: '<rect y="14" width="38" height="40" rx="3"/><path d="M8 14V7q11-14 22 0v7"/>',
};
export async function renderVisuals(unit: Unit): Promise<Unit> {
  const urls: string[] = [];
  for (const scene of unit.visualOptions) {
    const drawing = scene.drawing
      .map(
        (s) =>
          `<g transform="translate(${s.x} ${s.y})" fill="none" stroke="#5b5b5b" stroke-width="3" stroke-linecap="round">${icons[s.icon]}</g>`,
      )
      .join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 220"><rect width="340" height="220" rx="18" fill="#f5f5f5"/><path d="M0 200h340" stroke="#dbdbdb"/>${drawing}</svg>`;
    const name = `${randomUUID()}.svg`;
    await writeFile(path.join(examAssetDir, name), svg);
    urls.push(`/api/exams/assets/${name}`);
  }
  return {
    ...unit,
    visualUrls:
      unit.plan.type === "spoken_propositions"
        ? [urls[unit.questions[0].answer]]
        : urls,
  };
}
