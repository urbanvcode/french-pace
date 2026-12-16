// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { sceneLabels, type ListeningScene } from "../listening-scene";

const sceneFamily: Partial<Record<ListeningScene, ListeningScene>> = {
  busycafe: "cafe", busyrestaurant: "restaurant", busystation: "station",
  busystreet: "street", heavyrain: "rain", seaside: "beach",
};

/** Suggest fresh settings without forcing a location that contradicts the task.
 * Busy/quiet versions count as one family, not a completely new situation. */
export function preferredListeningScenes(
  recent: unknown[],
  available: ListeningScene[],
  requestId: string,
) {
  const family = (scene: ListeningScene) => sceneFamily[scene] || scene;
  const counts = new Map<ListeningScene, number>();
  for (const item of recent) {
    if (!item || typeof item !== "object") continue;
    const exercise = "exercise" in item ? item.exercise : item;
    if (!exercise || typeof exercise !== "object" || !("scene" in exercise)) continue;
    const scene = exercise.scene;
    if (!scene || typeof scene !== "object" || !("setting" in scene) || typeof scene.setting !== "string" || !Object.hasOwn(sceneLabels, scene.setting)) continue;
    const key = family(scene.setting as ListeningScene);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const choices = [...new Set(available)].filter(scene => scene !== "studio");
  if (!choices.length) return available.slice(0, 1);
  const offset = [...requestId].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 0) % choices.length;
  const ordered = [...choices.slice(offset), ...choices.slice(0, offset)]
    .sort((a, b) => (counts.get(family(a)) || 0) - (counts.get(family(b)) || 0));
  const seen = new Set<ListeningScene>();
  return ordered.filter(scene => {
    const key = family(scene);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 6);
}
