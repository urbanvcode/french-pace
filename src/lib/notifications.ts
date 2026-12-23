// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { worthANotice, type JobEvent, type KnownJobs } from "@/lib/job-events";
import { formatElapsed, jobReason, type JobTarget } from "@/lib/job-list";
import type { JobSubject } from "@/lib/job-subject";
import type { WordContextResult } from "@/lib/word-context-result";

/**
 * One notification, whatever it comes from. Jobs come from U.4's job events, on this device. The
 * plan, reviews and updates are worked out on the server each time (lib/server/notifications.ts),
 * so what's no longer true just stops being there. In-app only: no system notifications, no AI.
 */
export type NoticeKind = "ready" | "failed" | "plan" | "missed" | "review" | "mistakes" | "update" | "streak" | "recap" | "milestone";
export type Notice = {
  /** Also what read state is kept by, so a new day or a new version is new again. */
  id: string;
  kind: NoticeKind;
  title: string;
  line: string;
  /** What a job was about, for its icon. */
  subject?: JobSubject;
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
  /** Notices taken off the bell (plan, reviews, updates): a job's notice just leaves `jobs`. */
  dismissed?: string[];
};
const KEY = "frenchprep:notifications";
/** What a device keeps: the newest jobs. Older ones are in the queue's own history. */
const MAX_JOBS = 30;
const EMPTY: NoticeStore = { read: [], jobs: [], known: null };

export function readNoticeStore(): NoticeStore {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    return saved && Array.isArray(saved.read) && Array.isArray(saved.jobs)
      ? {
          read: saved.read,
          jobs: saved.jobs,
          known: Array.isArray(saved.known) ? saved.known : null,
          dismissed: Array.isArray(saved.dismissed) ? saved.dismissed : [],
        }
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

/** What a job that ended well says under its name, in the bell and in the small notice. */
export const readyLine = (event: Pick<JobEvent, "about" | "ready" | "elapsedMs">) =>
  event.ready
    ? `${event.about ? `${event.about} · ` : ""}${event.ready}`
    : event.elapsedMs === undefined
      ? "Prêt · enregistré"
      : `Prêt · terminé en ${formatElapsed(event.elapsedMs)}`;

export function jobNotice(event: JobEvent): Notice {
  const failed = event.kind === "failed";
  return {
    id: `job:${event.id}:${event.kind}`,
    kind: event.kind,
    title: failed ? `${event.title} n’a pas abouti` : event.title,
    line: failed
      ? jobReason(event.error ?? "")
      : readyLine(event),
    ...(event.subject ? { subject: event.subject } : {}),
    ...(event.href ? { href: event.href } : {}),
    job: {
      id: event.id,
      target: event.target,
      ...(event.contextResult ? { contextResult: event.contextResult } : {}),
    },
    at: event.at,
  };
}

const isActivity = (href?: string) => !!href?.startsWith("/flashcards?tab=activities&");

/**
 * The same rule as the small notice: a job over 15 s or any failure. A job has one notification,
 * so one that fails and then succeeds on Retry says only the latest. An activity has one too: a
 * second try or its correction takes the place of what was said before.
 */
export function addJobEvents(store: NoticeStore, events: JobEvent[]): NoticeStore {
  const worth = events.filter(worthANotice).map(jobNotice);
  if (!worth.length) return store;
  const ids = new Set(worth.map((notice) => notice.job!.id));
  const activities = new Set(worth.flatMap((notice) => (isActivity(notice.href) ? [notice.href] : [])));
  const kept = store.jobs.filter((notice) => !ids.has(notice.job!.id) && !activities.has(notice.href));
  return { ...store, jobs: [...worth.reverse(), ...kept].slice(0, MAX_JOBS) };
}

export const withoutJob = (store: NoticeStore, jobId: string): NoticeStore => ({
  ...store,
  jobs: store.jobs.filter((notice) => notice.job?.id !== jobId),
});

/** Newest job first, then what the day asks for, and updates last; less what was taken off. */
export const allNotices = (store: NoticeStore, server: ServerNotice[]): Notice[] => {
  const dismissed = new Set(store.dismissed ?? []);
  return [...store.jobs, ...server.filter((notice) => !dismissed.has(notice.id))];
};

/**
 * Takes notices off the bell, and only the bell: a job stays in the generations' history, nothing
 * running stops and nothing made is deleted (the user's pick, 11 Nov). A day's notice keeps its id
 * only for that day, so the list of what was taken off stays short.
 */
export function dismissNotices(store: NoticeStore, notices: Notice[], server: ServerNotice[]): NoticeStore {
  const jobs = new Set(notices.flatMap((notice) => (notice.job ? [notice.job.id] : [])));
  const others = notices.filter((notice) => !notice.job).map((notice) => notice.id);
  const listed = new Set(server.map((notice) => notice.id));
  return {
    ...store,
    jobs: store.jobs.filter((notice) => !jobs.has(notice.job!.id)),
    dismissed: [...new Set([...(store.dismissed ?? []).filter((id) => listed.has(id)), ...others])],
  };
}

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
    title: "FrenchPace a changé",
    line: "Découvrez ce qui est nouveau",
    details: lines,
  };
}

/**
 * A newer release is out on GitHub (server/update-check.ts). Opens in place with its notes and
 * how to update for this kind of install; the learner's data is kept either way.
 */
export function availableUpdateNotice(info: {
  latest: string | null;
  newer: boolean;
  current: string;
  notes: string[];
  install: "installed" | "source";
}): ServerNotice | null {
  if (!info.newer || !info.latest) return null;
  const how =
    info.install === "installed"
      ? "Pour mettre à jour : téléchargez la nouvelle version depuis GitHub et lancez-la. Vos données sont conservées."
      : "Pour mettre à jour : dans le dossier de FrenchPace, lancez « npm run update ». Vos données sont conservées.";
  return {
    id: `available:${info.latest}`,
    kind: "update",
    title: `Nouvelle version : ${info.latest}`,
    line: `Vous avez la ${info.current.replace("+", ".")}. Découvrez ce qui change.`,
    details: [...info.notes, how],
  };
}

/** A newer version is out: Aide carries a small dot in the menu until it is installed. */
export const UPDATE_WAITS = "frenchprep:update-waits";
export const updateWaits = (notices: ServerNotice[]) => notices.some((notice) => notice.id.startsWith("available:"));

/** What the small notice was doing when the learner dealt with it, so the bell needn't say it again. */
export const NOTICE_HANDLED = "frenchprep:job-notice-handled";
export type NoticeHandled = { id: string; kind: JobEvent["kind"]; retried: boolean };
export const noticeHandledId = ({ id, kind }: NoticeHandled) => `job:${id}:${kind}`;
export const markOneRead = (store: NoticeStore, id: string): NoticeStore =>
  store.read.includes(id) ? store : { ...store, read: [...store.read, id] };
