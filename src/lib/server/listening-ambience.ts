// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readdir } from "node:fs/promises";
import path from "node:path";
import { sceneLabels, sceneAudioNames, type ListeningScene } from "../listening-scene";

export async function availableListeningAmbience(directory = path.join(process.cwd(), "public", "audio", "ambience")) {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
  const files = new Set(entries.filter(entry => entry.isFile()).map(entry => entry.name));
  const result: Partial<Record<ListeningScene, string>> = {};
  for (const scene of Object.keys(sceneLabels) as ListeningScene[]) {
    const filename = (sceneAudioNames[scene] || [scene]).flatMap(name => ["wav", "mp3", "ogg"].map(extension => `${name}.${extension}`)).find(name => files.has(name));
    if (filename) result[scene] = `/audio/ambience/${filename}`;
  }
  return result;
}
