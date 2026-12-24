// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Who writes the scripts of listening and speaking. Astra is the app's recommendation (the user, 24 Dec 2026). */
export type ScriptWriter = "astra" | "luna";
export const DEFAULT_WRITER: ScriptWriter = "astra";
/** The most scripts Astra writes in seven days; after that Luna does. */
export const WEEKLY_ASTRA = 15;
/** Under this share of the week's Codex allowance, Astra is left alone. */
export const LEAST_WEEK_LEFT = 20;
export type WriterReason = "chosen" | "cap" | "allowance" | "refused";
export type WriterState = { writer: ScriptWriter; told: boolean; used: number; cap: number; /** Why the last script was Luna's although Astra is chosen. */ last: { reason: Exclude<WriterReason, "chosen">; at: string } | null };

const WEEK = 7 * 86_400_000;
export const recentUses = (uses: string[], now: number) => uses.filter((at) => { const when = Date.parse(at); return Number.isFinite(when) && when <= now && now - when < WEEK; });

/** Astra or Luna for the next script, and why. */
export function pickWriter(state: { writer: ScriptWriter; uses: string[] }, weekLeft: number | null, now: number): { writer: ScriptWriter; reason: WriterReason } {
  if (state.writer === "luna") return { writer: "luna", reason: "chosen" };
  if (recentUses(state.uses, now).length >= WEEKLY_ASTRA) return { writer: "luna", reason: "cap" };
  if (weekLeft !== null && weekLeft < LEAST_WEEK_LEFT) return { writer: "luna", reason: "allowance" };
  return { writer: "astra", reason: "chosen" };
}
