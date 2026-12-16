// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { isRfiAudio } from "./rfi";
import { dataPath } from "@/lib/runtime-paths";
export const audioDir = dataPath("audio");
export async function saveAudio(file: File) {
  if (file.size > 25 * 1024 * 1024 || !file.size)
    throw new Error("Upload a nonempty audio file up to 25 MB.");
  const ext = path.extname(file.name).toLowerCase();
  if (![".mp3", ".wav", ".m4a"].includes(ext))
    throw new Error("Supported audio formats: MP3, WAV, M4A.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const valid =
    ext === ".wav"
      ? bytes.toString("ascii", 0, 4) === "RIFF" &&
        bytes.toString("ascii", 8, 12) === "WAVE"
      : ext === ".m4a"
        ? bytes.toString("ascii", 4, 8) === "ftyp"
        : bytes.toString("ascii", 0, 3) === "ID3" ||
          (bytes[0] === 255 && (bytes[1] & 224) === 224);
  if (!valid)
    throw new Error("The audio contents do not match the file extension.");
  await mkdir(audioDir, { recursive: true });
  const name = randomUUID() + ext;
  await writeFile(path.join(audioDir, name), bytes);
  return `/api/audio/${name}`;
}
export async function cacheRfiAudio(url: string) {
  if (!isRfiAudio(url)) throw new Error("Unsupported remote audio source.");
  const r = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok || !r.body)
    throw new Error("Could not retrieve RFI audio. Upload the file instead.");
  const reader = r.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 25 * 1024 * 1024) {
      await reader.cancel();
      throw new Error("Audio exceeds the 25 MB limit.");
    }
    chunks.push(value);
  }
  return saveAudio(
    new File([Buffer.concat(chunks)], "rfi.mp3", { type: "audio/mpeg" }),
  );
}
