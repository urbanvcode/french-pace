// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Popups tucked away beside the row at the foot (23 Dec 2026). One that makes something goes on when the page is left. */
import type { ActivityPreparation } from "@/lib/activity-preparation";
import type { AudioWork } from "@/lib/audio-work";
import type { SkillId } from "@/lib/skill-appearance";

export type TuckedState = "still" | "working" | "ready" | "failed";
export type Tucked = {
  id: string;
  title: string;
  text?: string;
  tone?: string;
  state: TuckedState;
  /** Its drawing, going on in the pill as in the popup. */
  skill?: SkillId;
  /** Where the work is, once its popup is gone. */
  preparation?: ActivityPreparation;
  /** The same, for a recording. */
  audio?: AudioWork;
  /** How far, from 0 to 1. */
  share?: number;
  startedAt?: number;
  /** The work it follows, and the page it belongs to, once its popup is gone. */
  job?: { requestId: string; href: string };
  /** Brings the popup back, while its page is open. */
  open?: () => void;
};
const KEPT = "frenchprep:tucked-work";
const sameWork = (a: Tucked, b: Tucked) => a.id === b.id || (!!a.job && a.job.requestId === b.job?.requestId);
let list: Tucked[] = [];
const listeners = new Set<() => void>();
const tell = (next: Tucked[]) => {
  list = next;
  listeners.forEach((listen) => listen());
  // Work in progress keeps its place through a reload of the page.
  try {
    sessionStorage.setItem(KEPT, JSON.stringify(list.filter((one) => one.job).map((one) => ({ ...one, open: undefined }))));
  } catch {}
};
/** What a reload interrupted: called once, by the row that shows it. */
export function restoreTucked() {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEPT) || "[]") as Tucked[];
    const fresh = kept.filter((one) => one.job?.requestId && !list.some((item) => sameWork(item, one)));
    if (fresh.length) tell([...list, ...fresh]);
  } catch {}
}
export const readTucked = () => list;
const none: Tucked[] = [];
export const readNoneTucked = () => none;
export function subscribeTucked(listen: () => void) {
  listeners.add(listen);
  return () => void listeners.delete(listen);
}
export function tuck(one: Tucked) {
  tell(list.some((item) => sameWork(item, one)) ? list.map((item) => (sameWork(item, one) ? { ...item, ...one } : item)) : [...list, one]);
}
/** The work is over and on the page: its place at the foot goes. */
export const untuckWork = (requestId: string) => list.some((one) => one.job?.requestId === requestId) && tell(list.filter((one) => one.job?.requestId !== requestId));
export const untuck = (id: string) => list.some((item) => item.id === id) && tell(list.filter((item) => item.id !== id));
