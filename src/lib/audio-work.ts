// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** A recording under way, as its popup and its place at the foot follow it, whatever it belongs to. */
export type AudioWork = { id: string; status: "quoted" | "queued" | "running" | "ready" | "failed"; provider?: string; stage?: string; completed?: number; total?: number; error?: string };

const MARK = "audio|";
/** The name of this work for the row at the foot: where its versions are read, and which one it is. */
export const audioRequestId = (url: string, id: string) => `${MARK}${id}|${url}`;
export function audioRequest(requestId: string) {
  if (!requestId.startsWith(MARK)) return null;
  const [id, ...url] = requestId.slice(MARK.length).split("|");
  return { id, url: url.join("|") };
}
/** Reads where it is. Null when it can't be read now, or is gone. */
export async function readAudioWork(requestId: string): Promise<AudioWork | null> {
  const asked = audioRequest(requestId);
  // Only ever this app's own addresses: the name is kept in the browser's storage.
  if (!asked?.url.startsWith("/api/")) return null;
  const reply = await fetch(asked.url, { cache: "no-store" }).catch(() => null);
  const data = reply?.ok ? ((await reply.json().catch(() => null)) as { versions?: AudioWork[] } | null) : null;
  const found = data?.versions?.find((one) => one.id === asked.id);
  if (!found) return null;
  const { id, status, provider, stage, completed, total, error } = found;
  return { id, status, provider, stage, completed, total, error };
}
/** How many parts are recorded. The news only says it in its stage: « … · 2/3 » is the part being made. */
export function audioParts(work: AudioWork) {
  if (work.total) return { done: Math.min(work.completed ?? 0, work.total), total: work.total };
  const said = /(\d+)\/(\d+)\s*$/.exec(work.stage ?? "");
  return said ? { done: Number(said[1]) - 1, total: Number(said[2]) } : null;
}
export const audioState = (work: AudioWork | null) => (work?.status === "ready" || work?.status === "failed" ? work.status : "working");
export const audioTitle = (work: AudioWork | null) =>
  work?.status === "ready" ? "Votre audio est prêt" : work?.status === "failed" ? "L’audio s’est arrêté" : !work || work.status === "running" ? "On enregistre les voix" : "L’audio attend son tour";
/** From 0 to 1, never quite nothing nor quite all before it is ready. */
export function audioShare(work: AudioWork | null) {
  const parts = work && audioParts(work);
  return work?.status === "ready" ? 1 : parts ? Math.min(0.96, Math.max(0.04, parts.done / parts.total)) : 0.04;
}
