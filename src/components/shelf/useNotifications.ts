// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { playSound } from "@/lib/sound-effects";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { changeQueue } from "@/lib/job-queue-client";
import { jobEventsBetween, subscribeJobEvents, worthANotice } from "@/lib/job-events";
import { jobListItems, type JobSnapshot } from "@/lib/job-list";
import {
  addJobEvents,
  allNotices,
  dismissNotices,
  knownJobs,
  markOneRead,
  markRead,
  NOTICE_HANDLED,
  noticeHandledId,
  UPDATE_WAITS,
  updateWaits,
  readNoticeStore,
  saveNoticeStore,
  unreadOf,
  withoutJob,
  type Notice,
  type NoticeHandled,
  type NoticeStore,
  type ServerNotice,
} from "@/lib/notifications";

/** Read again on coming back to the window, at most this often. */
const REFRESH_MS = 60_000;
/** A plan or a review can come due while the app stays open. Nothing here moves on screen. */
const POLL_MS = 5 * 60_000;

/** What the bell shows. Everything it reads is free: its own list, and the queue the bar reads too. */
export function useNotifications() {
  const [store, setStoreState] = useState<NoticeStore>({ read: [], jobs: [], known: null });
  const [server, setServer] = useState<ServerNotice[]>([]);
  const [arrivals, setArrivals] = useState(0);
  const lastRead = useRef(0);
  const seenServer = useRef<Set<string> | null>(null);

  const change = useCallback((update: (now: NoticeStore) => NoticeStore) => {
    // From what's saved, so another tab's changes aren't overwritten.
    const next = update(readNoticeStore());
    saveNoticeStore(next);
    setStoreState(next);
  }, []);

  const readServer = useCallback(async () => {
    lastRead.current = Date.now();
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (response.ok) {
        const notices = ((await response.json()) as { notices: ServerNotice[] }).notices;
        // A notice from the server that wasn't there on the last read (never on the first one).
        if (seenServer.current && notices.some((notice) => !seenServer.current!.has(notice.id))) playSound("notification");
        seenServer.current = new Set(notices.map((notice) => notice.id));
        setServer(notices);
        window.dispatchEvent(new CustomEvent(UPDATE_WAITS, { detail: updateWaits(notices) }));
      }
    } catch {
      /* it says what it knew, until the next read */
    }
  }, []);

  useEffect(() => {
    setStoreState(readNoticeStore());
    void readServer();
    // What ended while the app was away. The first ever read only learns the list, as the bar's does.
    void fetch("/api/ai/queue", { cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<JobSnapshot>) : null))
      .then((snapshot) => {
        if (!snapshot) return;
        change((now) => {
          const { known, events } = jobEventsBetween(knownJobs(now), jobListItems(snapshot), Date.now());
          return { ...addJobEvents(now, events), known: [...known] };
        });
      })
      .catch(() => {});
    const live = subscribeJobEvents((event) => {
      change((now) => {
        const known = new Map(now.known ?? []);
        known.set(event.id, event.status);
        return { ...addJobEvents(now, [event]), known: [...known] };
      });
      if (worthANotice(event)) setArrivals((count) => count + 1);
    });
    const focused = () => {
      if (Date.now() - lastRead.current > REFRESH_MS) void readServer();
    };
    const timer = window.setInterval(() => {
      if (!document.hidden) void readServer();
    }, POLL_MS);
    const otherTab = (event: StorageEvent) => {
      if (event.key === "frenchprep:notifications") setStoreState(readNoticeStore());
    };
    const handled = (event: Event) => {
      const detail = (event as CustomEvent<NoticeHandled>).detail;
      // Retried, it's back in the queue: its row goes, as Réessayer in the panel does.
      change((now) => (detail.retried ? withoutJob(now, detail.id) : markOneRead(now, noticeHandledId(detail))));
    };
    window.addEventListener("focus", focused);
    window.addEventListener("storage", otherTab);
    window.addEventListener(NOTICE_HANDLED, handled);
    return () => {
      live();
      clearInterval(timer);
      window.removeEventListener("focus", focused);
      window.removeEventListener("storage", otherTab);
      window.removeEventListener(NOTICE_HANDLED, handled);
    };
  }, [change, readServer]);

  const notices = useMemo(() => allNotices(store, server), [store, server]);
  const unread = useMemo(() => unreadOf(notices, store.read), [notices, store.read]);

  return {
    notices,
    unread,
    arrivals,
    refresh: readServer,
    /** Everything listed has now been seen. */
    readAll: useCallback(
      (seen: Notice[]) => change((now) => markRead(now, seen)),
      [change],
    ),
    /** Off the bell only: see dismissNotices. */
    dismiss: useCallback(
      (gone: Notice[]) => change((now) => dismissNotices(now, gone, server)),
      [change, server],
    ),
    /** Throws if the queue refuses, so the row can say so. On success the row goes: the job's back. */
    retry: useCallback(
      async (notice: Notice) => {
        await changeQueue({ action: "retry", id: notice.job!.id, target: notice.job!.target });
        change((now) => withoutJob(now, notice.job!.id));
      },
      [change],
    ),
  };
}
