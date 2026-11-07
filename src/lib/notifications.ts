import { worthANotice, type JobEvent, type KnownJobs } from "@/lib/job-events";
import { formatElapsed, jobReason, type JobTarget } from "@/lib/job-list";
import type { WordContextResult } from "@/lib/word-context-result";

/**
 * One notification, whatever it comes from. Jobs come from U.4's job events, on this device. The
 * plan, reviews and updates are worked out on the server each time (lib/server/notifications.ts),
 * so what's no longer true just stops being there. In-app only: no system notifications, no AI.
 */
export type NoticeKind = "ready" | "failed" | "plan" | "missed" | "review" | "mistakes" | "update";
export type Notice = {
  /** Also what read state is kept by, so a new day or a new version is new again. */
  id: string;
  kind: NoticeKind;
  title: string;
  line: string;
  /** One click goes here. */
  href?: string;
  /** An update opens in place. */
  details?: string[];
  job?: { id: string; target: JobTarget; contextResult?: WordContextResult };
  at?: number;
};
export type ServerNotice = Omit<Notice, "job" | "at">;

/** Kept on this device, like the mark look. 15.1's profiles can key it by profile. */
export type NoticeStore = {
  read: string[];
  jobs: Notice[];
  /** What each job's status was at the last read, so what ended while away is still announced. */
  known: [string, string][] | null;
};
const KEY = "frenchprep:notifications";
/** What a device keeps: the newest jobs. Older ones are in the queue's own history. */
const MAX_JOBS = 30;
const EMPTY: NoticeStore = { read: [], jobs: [], known: null };

export function readNoticeStore(): NoticeStore {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    return saved && Array.isArray(saved.read) && Array.isArray(saved.jobs)
      ? { read: saved.read, jobs: saved.jobs, known: Array.isArray(saved.known) ? saved.known : null }
      : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function saveNoticeStore(store: NoticeStore) {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* storage unavailable: it lasts until the next reload */
  }
}

export const knownJobs = (store: NoticeStore): KnownJobs | null => (store.known ? new Map(store.known) : null);

export function jobNotice(event: JobEvent): Notice {
  const failed = event.kind === "failed";
  return {
    id: `job:${event.id}:${event.kind}`,
    kind: event.kind,
    title: failed ? `${event.title} n’a pas abouti` : event.title,
    line: failed
      ? jobReason(event.error ?? "")
      : event.elapsedMs === undefined
        ? "Prêt · enregistré"
        : `Prêt · terminé en ${formatElapsed(event.elapsedMs)}`,
    ...(event.href ? { href: event.href } : {}),
    job: {
      id: event.id,
      target: event.target,
      ...(event.contextResult ? { contextResult: event.contextResult } : {}),
    },
    at: event.at,
  };
}

/**
 * The same rule as the small notice: a job over 15 s or any failure. A job has one notification,
 * so one that fails and then succeeds on Retry says only the latest.
 */
export function addJobEvents(store: NoticeStore, events: JobEvent[]): NoticeStore {
  const worth = events.filter(worthANotice).map(jobNotice);
  if (!worth.length) return store;
  const ids = new Set(worth.map((notice) => notice.job!.id));
  const kept = store.jobs.filter((notice) => !ids.has(notice.job!.id));
  return { ...store, jobs: [...worth.reverse(), ...kept].slice(0, MAX_JOBS) };
}

export const withoutJob = (store: NoticeStore, jobId: string): NoticeStore => ({
  ...store,
  jobs: store.jobs.filter((notice) => notice.job?.id !== jobId),
});

/** Newest job first, then what the day asks for, and updates last. */
export const allNotices = (store: NoticeStore, server: ServerNotice[]): Notice[] => [...store.jobs, ...server];

export const unreadOf = (notices: Notice[], read: string[]) => {
  const seen = new Set(read);
  return notices.filter((notice) => !seen.has(notice.id));
};

/** Reading keeps only what's still listed, so the list can't grow for ever. */
export const markRead = (store: NoticeStore, notices: Notice[]): NoticeStore => ({
  ...store,
  read: notices.map((notice) => notice.id),
});

// ---- App updates, in French, from app-updates.json --------------------------------------------

export type AppUpdates = Record<string, string[]>;

/** Only the version running now, and only if it has lines: most versions have nothing to tell. */
export function updateNotice(version: string, updates: AppUpdates): ServerNotice | null {
  const lines = updates[version];
  if (!lines?.length) return null;
  return {
    id: `update:${version}`,
    kind: "update",
    title: "FrenchPrep a changé",
    line: "Découvrez ce qui est nouveau",
    details: lines,
  };
}

/** What the small notice was doing when the learner dealt with it, so the bell needn't say it again. */
export const NOTICE_HANDLED = "frenchprep:job-notice-handled";
export type NoticeHandled = { id: string; kind: JobEvent["kind"]; retried: boolean };
export const noticeHandledId = ({ id, kind }: NoticeHandled) => `job:${id}:${kind}`;
export const markOneRead = (store: NoticeStore, id: string): NoticeStore =>
  store.read.includes(id) ? store : { ...store, read: [...store.read, id] };
