// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Fake speech for the audio tests: the same text always gives the same audio. Imports nothing from the app. */
import { createHash } from "node:crypto";
import { listeningWav } from "./audio-golden-wav";

const sha = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");

/** Stands in for the app's speech worker: the same text gives the same audio. */
export function fakeRender(calls: unknown[]) {
  return async (
    text: string,
    voice: { id: string; name: string; engine: string },
    delivery: unknown,
    onProgress: unknown,
    options: unknown,
  ) => {
    calls.push({ text, voice, delivery, onProgress: onProgress ?? null, options });
    return listeningWav(pcmFor(text, 24000 + (sha(text).charCodeAt(0) % 7) * 2400));
  };
}
export function pcmFor(text: string, bytes: number) {
  const seed = createHash("sha256").update(text).digest();
  const pcm = Buffer.alloc(bytes);
  for (let index = 0; index < bytes / 2; index++)
    pcm.writeInt16LE(
      Math.round(9000 * Math.sin(index / (3 + (seed[index % 32] % 40)))),
      index * 2,
    );
  return pcm;
}
