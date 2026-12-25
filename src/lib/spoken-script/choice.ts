// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Who writes the scripts of listening and speaking. Astra is the app's recommendation (the user, 24 Dec 2026). */
export type ScriptWriter = "astra" | "luna";
/** What is written: the days of the programme, a grammar lesson, then what is heard, said, read or answered. Each has its own choice. */
export const SCRIPT_AREAS = ["plan", "grammar", "listening", "speaking", "reading", "writing"] as const;
export type ScriptArea = (typeof SCRIPT_AREAS)[number];
export type ScriptSettings = Record<ScriptArea, ScriptWriter> & {
  /** The most scripts Astra writes in seven days; after that Luna does. */
  cap: number;
  /** The share of the week's Codex allowance kept for everything else: under it, Astra is left alone. */
  keep: number;
};
/** What the app recommends. In reading and writing Astra is an option: the learner turns it on (their choice, 24 Dec 2026). The learner may change any of it, and come back to it in one press. */
export const RECOMMENDED: ScriptSettings = { plan: "astra", grammar: "astra", listening: "astra", speaking: "astra", reading: "luna", writing: "luna", cap: 15, keep: 20 };
export const CAP_RANGE = { min: 5, max: 60, step: 5 }, KEEP_RANGE = { min: 0, max: 50, step: 5 };
export const isRecommended = (settings: ScriptSettings) => (Object.keys(RECOMMENDED) as (keyof ScriptSettings)[]).every((key) => settings[key] === RECOMMENDED[key]);

export type WriterReason = "chosen" | "cap" | "allowance" | "refused";
export type WriterState = { settings: ScriptSettings; told: boolean; used: number; /** Why the last script was Luna's although Astra is chosen. */ last: { reason: Exclude<WriterReason, "chosen">; at: string } | null };

const WEEK = 7 * 86_400_000;
export const recentUses = (uses: string[], now: number) => uses.filter((at) => { const when = Date.parse(at); return Number.isFinite(when) && when <= now && now - when < WEEK; });

/** Astra or Luna for the next script, and why. */
export function pickWriter(area: ScriptArea, settings: ScriptSettings, uses: string[], weekLeft: number | null, now: number): { writer: ScriptWriter; reason: WriterReason } {
  if (settings[area] === "luna") return { writer: "luna", reason: "chosen" };
  if (recentUses(uses, now).length >= settings.cap) return { writer: "luna", reason: "cap" };
  if (weekLeft !== null && weekLeft < settings.keep) return { writer: "luna", reason: "allowance" };
  return { writer: "astra", reason: "chosen" };
}
