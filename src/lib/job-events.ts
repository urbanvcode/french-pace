// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { JobListItem, JobTarget } from "@/lib/job-list";
import type { WordContextResult } from "@/lib/word-context-result";

/**
 * A job finishing or failing, as one event in one place. The job bar publishes them from what
 * `/api/ai/queue` answers; the small notice and the tab title each read them, and U.9's
 * notifications can read the same ones. Nothing here knows who is listening.
 */
export type JobEvent = {
  id: string;
  kind: "ready" | "failed";
  title: string;
  /** What it is about, for its icon, and in words: see JobListItem. */
  subject?: JobListItem["subject"];
  about?: string;
  ready?: string;
  target: JobTarget;
  status: string;
  href?: string;
  contextResult?: WordContextResult;
  error?: string;
  /** How long it took, when that's known. */
  elapsedMs?: number;
  at: number;
};

const KINDS: Record<string, JobEvent["kind"]> = { completed: "ready", failed: "failed" };
/** What each job's status was, the last time the list was read. */
export type KnownJobs = Map<string, string>;

/**
 * What changed between two reads. The first read only learns the list, so a reload never announces
 * old work again. A job seen for the first time already ended did end since the last read.
 */
export function jobEventsBetween(known: KnownJobs | null, items: JobListItem[], now: number) {
  const next: KnownJobs = new Map(items.map((item) => [item.id, item.status]));
  if (!known) return { known: next, events: [] as JobEvent[] };
  const events: JobEvent[] = [];
  for (const item of items) {
    const kind = KINDS[item.status];
    // A row from before Q.1 can only be read: it can't have just ended.
    if (!kind || item.archived || known.get(item.id) === item.status) continue;
    events.push({
      id: item.id,
      kind,
      title: item.title,
      ...(item.subject ? { subject: item.subject } : {}),
      ...(item.kind ? { about: item.kind } : {}),
      ...(item.ready ? { ready: item.ready } : {}),
      target: item.target,
      status: item.status,
      ...(item.href ? { href: item.href } : {}),
      ...(item.contextResult ? { contextResult: item.contextResult } : {}),
      ...(item.error ? { error: item.error } : {}),
      ...(item.startedAt === undefined ? {} : { elapsedMs: (item.endedAt ?? now) - item.startedAt }),
      at: now,
    });
  }
  return { known: next, events };
}

type Listener = (event: JobEvent) => void;
const listeners = new Set<Listener>();
const RECENT = 30;
const recent: JobEvent[] = [];

export function publishJobEvents(events: JobEvent[]) {
  for (const event of events) {
    recent.unshift(event);
    recent.length = Math.min(recent.length, RECENT);
    for (const listener of listeners) listener(event);
  }
}
export function subscribeJobEvents(listener: Listener) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
/** What has happened since the page opened, newest first. */
export const recentJobEvents = () => [...recent];

/**
 * A lookup or a translation ends in a moment, on the screen that asked for it, so it says nothing
 * more. A longer job has probably been left to run. A failure always says so.
 */
export const NOTICE_AFTER_MS = 15_000;
export const worthANotice = (event: JobEvent) =>
  event.kind === "failed" || (event.elapsedMs ?? 0) >= NOTICE_AFTER_MS;

// ---- The tab's title ---------------------------------------------------------------------

const TITLE_MARKS: Record<JobEvent["kind"], string> = { ready: "✓ Prêt · ", failed: "⚠ À reprendre · " };
export const withoutJobTitle = (title: string) =>
  Object.values(TITLE_MARKS).reduce((text, mark) => (text.startsWith(mark) ? text.slice(mark.length) : text), title);
export const withJobTitle = (title: string, kind: JobEvent["kind"]) => TITLE_MARKS[kind] + withoutJobTitle(title);
/** A failure says so until it's seen, even if another job is ready after it. */
export const strongerJobEvent = (now: JobEvent["kind"] | null, next: JobEvent["kind"]): JobEvent["kind"] =>
  now === "failed" ? "failed" : next;
