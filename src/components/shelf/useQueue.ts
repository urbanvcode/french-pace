// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  jobEventsBetween,
  publishJobEvents,
  strongerJobEvent,
  subscribeJobEvents,
  withJobTitle,
  withoutJobTitle,
  worthANotice,
  type JobEvent,
  type KnownJobs,
} from "@/lib/job-events";
import { changeQueue, type QueueChange } from "@/lib/job-queue-client";
import { queueBarShows, readQueueChoices } from "@/lib/job-queue-settings";
import { jobListItems, type JobListItem, type JobSnapshot } from "@/lib/job-list";
import { playSound } from "@/lib/sound-effects";

const POLL_MS = 1800;
/** In another tab, a job can still end and say so in the title, so the list is still read. */
const HIDDEN_POLL_MS = 15_000;
const unfinished = ["queued", "processing", "paused", "pausing", "waiting_input"];

/** While the tab is out of sight, its title says a job has ended. It goes once the tab is seen. */
function useJobTabTitle(enabled: boolean) {
  const allowed = useRef(enabled);
  allowed.current = enabled;
  useEffect(() => {
    let shown: JobEvent["kind"] | null = null;
    const stop = subscribeJobEvents((event) => {
      if (!document.hidden || !allowed.current) return;
      shown = strongerJobEvent(shown, event.kind);
      document.title = withJobTitle(document.title, shown);
    });
    const seen = () => {
      if (document.hidden) return;
      shown = null;
      document.title = withoutJobTitle(document.title);
    };
    document.addEventListener("visibilitychange", seen);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", seen);
      document.title = withoutJobTitle(document.title);
    };
  }, []);
}

/** Every job of the app: the list, kept fresh, what the learner chose for it, and how to change it. */
export function useQueue() {
  const [data, setData] = useState<JobSnapshot>({ jobs: [], words: [], settings: { paused: false, autoClose: false } });
  const [readAt, setReadAt] = useState(0);
  /** Whether the list was ever read. */
  const [read, setRead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const polling = useRef(false);
  const lastPoll = useRef(0);
  const anyUnfinished = useRef(false);
  const knownCompleted = useRef<Set<string> | null>(null);
  const knownJobs = useRef<KnownJobs | null>(null);
  const choices = readQueueChoices(data.settings);
  useJobTabTitle(choices.tabTitle);
  const apply = useCallback((next: JobSnapshot) => {
    const now = Date.now();
    window.dispatchEvent(
      new CustomEvent("frenchprep:ai-queue-status", { detail: next.jobs }),
    );
    window.dispatchEvent(
      new CustomEvent("frenchprep:word-queue-status", { detail: next.words }),
    );
    const completed = new Set(
      next.words
        .filter((job) => job.status === "completed")
        .map((job) => job.id),
    );
    if (
      knownCompleted.current &&
      [...completed].some((id) => !knownCompleted.current!.has(id))
    )
      window.dispatchEvent(new Event("frenchprep:vocabulary-changed"));
    knownCompleted.current = completed;
    const listed = jobListItems(next);
    const { known, events } = jobEventsBetween(knownJobs.current, listed, now);
    knownJobs.current = known;
    anyUnfinished.current = listed.some((job) => unfinished.includes(job.status));
    publishJobEvents(events);
    // One sound per batch: a plan or a preparation ready (if it took a while), or a failure.
    const worth = events.filter(worthANotice);
    if (worth.some((event) => event.kind === "failed")) playSound("notification");
    else if (worth.some((event) => event.target === "generation")) playSound("plan-ready");
    else if (worth.length) playSound("ai-ready");
    setRead(true);
    setData(next);
    setReadAt(now);
  }, []);
  const refresh = useCallback(async () => {
    if (polling.current) return;
    if (document.hidden && (!anyUnfinished.current || Date.now() - lastPoll.current < HIDDEN_POLL_MS)) return;
    polling.current = true;
    lastPoll.current = Date.now();
    try {
      const response = await fetch("/api/ai/queue", { cache: "no-store" });
      if (response.ok) apply(await response.json());
    } catch {
      /* retry on the next poll */
    } finally {
      polling.current = false;
    }
  }, [apply]);
  useEffect(() => {
    void refresh();
    const added = () => {
      // New work stays in the quiet activity pill until explicitly opened.
      void refresh();
    };
    const focused = () => {
      void refresh();
    };
    window.addEventListener("frenchprep:word-queued", added);
    window.addEventListener("focus", focused);
    document.addEventListener("visibilitychange", focused);
    const timer = window.setInterval(refresh, POLL_MS);
    return () => {
      clearInterval(timer);
      window.removeEventListener("frenchprep:word-queued", added);
      window.removeEventListener("focus", focused);
      document.removeEventListener("visibilitychange", focused);
    };
  }, [refresh]);
  const ask = useCallback(
    async (work: () => Promise<JobSnapshot | void>) => {
      setBusy(true);
      setError("");
      try {
        const next = await work();
        if (next) apply(next);
        return true;
      } catch (cause) {
        setError((cause as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [apply],
  );
  const change = useCallback((update: QueueChange) => ask(() => changeQueue(update)), [ask]);
  /** The answer a job waits for, pasted from the learner's own assistant. */
  const respond = useCallback(
    (job: JobListItem, response: string) =>
      ask(async () => {
        const result = await fetch("/api/vocabulary/queue", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "respond", id: job.id, response }),
        });
        const answer = await result.json();
        if (!result.ok) throw new Error(answer.error);
        await refresh();
      }),
    [ask, refresh],
  );
  const items = jobListItems(data);
  const has = (...statuses: string[]) => items.some((job) => statuses.includes(job.status));
  /** What the row's mark says. */
  const state: QueueState = has("failed") ? "failed" : data.settings.paused && has(...unfinished) ? "paused" : has(...unfinished) ? "working" : has("stopped") ? "stopped" : "idle";
  // The moment the last job ends well, once: a list already done when the page opens stays still.
  const working = useRef(false);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (state === "working" || state === "paused") {
      working.current = true;
      setFresh(false);
    } else if (working.current) {
      working.current = false;
      setFresh(state === "idle");
    }
  }, [state]);
  return { items, now: readAt, read, settings: data.settings, choices, state, fresh, settle: () => setFresh(false), shows: queueBarShows(choices, items.map((job) => job.status)), busy, error, apply, change, respond };
}
export type QueueState = "idle" | "working" | "paused" | "failed" | "stopped";
export type Queue = ReturnType<typeof useQueue>;
