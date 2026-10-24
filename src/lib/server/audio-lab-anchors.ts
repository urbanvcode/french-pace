import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { LabRun, LabVoice } from "../audio-lab";
import { readListeningPcm } from "./listening-audio";

type Anchor = {
  voiceId: string;
  sourceVoiceId: string;
  sourceRunId: string;
  sourceTurnIndex: number;
  text: string;
};
async function atomic(file: string, data: Buffer | string) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, data);
    await rename(temporary, file);
  } finally {
    await unlink(temporary).catch(() => {});
  }
}

/** Copy a reference out of a saved lab sample so deleting that sample cannot recast it. */
export async function prepareLabAnchors(
  directory: string,
  runs: LabRun[],
  voices: LabVoice[],
) {
  const folder = path.join(directory, "voices");
  await mkdir(folder, { recursive: true });
  const anchors: Record<string, Anchor> = {};
  for (const voice of voices) {
    if (!/^qwen-anchor-(claire|thomas|ines)$/.test(voice.id))
      throw new Error("Voix VoiceDesign à ancrer inconnue.");
    const stem = path.join(folder, voice.id);
    let saved: Anchor | undefined;
    try {
      saved = JSON.parse(await readFile(`${stem}.json`, "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const sourceVoiceId = voice.id.replace("qwen-anchor-", "qwen-design-");
    if (saved) {
      if (
        saved.voiceId !== voice.id ||
        saved.sourceVoiceId !== sourceVoiceId ||
        !saved.text?.trim()
      )
        throw new Error("La référence VoiceDesign enregistrée est invalide.");
      readListeningPcm(await readFile(`${stem}.wav`));
      anchors[voice.id] = saved;
      continue;
    }
    // Use the most recently saved original design, then its FIRST passage for
    // this identity. Never mix lines from different takes into one reference.
    const source = [...runs]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .find(
        (run) =>
          run.status === "ready" &&
          run.profile.id === "qwen-design" &&
          Object.values(run.cast).some((item) => item.id === sourceVoiceId),
      );
    if (!source)
      throw new Error(
        `Préparez d’abord un échantillon VoiceDesign avec ${voice.name} pour enregistrer sa référence.`,
      );
    const index = source.scenario.turns.findIndex(
      (turn) => source.cast[turn.speakerId]?.id === sourceVoiceId,
    );
    const wav = await readFile(
      path.join(directory, "clips", `${source.id}-${index}.wav`),
    );
    if (readListeningPcm(wav).length < 2400)
      throw new Error("La référence VoiceDesign est trop courte.");
    const anchor: Anchor = {
      voiceId: voice.id,
      sourceVoiceId,
      sourceRunId: source.id,
      sourceTurnIndex: index,
      text: source.scenario.turns[index].text,
    };
    await atomic(`${stem}.wav`, wav);
    await atomic(`${stem}.json`, JSON.stringify(anchor));
    anchors[voice.id] = anchor;
  }
  return anchors;
}
