// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { playSound } from "@/lib/sound-effects";
import { worthANotice } from "@/lib/job-events";
import WordContextResultDialog from "./vocabulary/WordContextResultDialog";
import type { WordContextResult } from "@/lib/word-context-result";
import JobNotice from "./JobNotice";
import WordQueuePanel, { type QueueItem } from "./WordQueuePanel";
import queueStyles from "./WordQueuePanel.module.css";
import {
  jobEventsBetween,
  publishJobEvents,
  strongerJobEvent,
  subscribeJobEvents,
  withJobTitle,
  withoutJobTitle,
  type JobEvent,
  type KnownJobs,
} from "@/lib/job-events";
import { jobListItems, type JobSnapshot } from "@/lib/job-list";
import { queueBarShows, readQueueChoices } from "@/lib/job-queue-settings";
import { changeQueue } from "@/lib/job-queue-client";
import { ShelfPiece } from "./shelf/ShelfProvider";
import { useCallback, useEffect, useRef, useState } from "react";

/** The learner's own choice to open the bar, kept for the browser session (survives a reload). */
const OPEN_KEY = "frenchprep:job-bar-open";
function readOpenChoice(): boolean {
  try {
    return sessionStorage.getItem(OPEN_KEY) === "true";
  } catch {
    return false;
  }
}
function storeOpenChoice(value: boolean) {
  try {
    sessionStorage.setItem(OPEN_KEY, String(value));
  } catch {
    /* storage unavailable: the choice just lasts until the next reload */
  }
}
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

export default function AIJobBar() {
  const [data, setData] = useState<JobSnapshot>({
    jobs: [],
    words: [],
    settings: { paused: false, autoClose: false },
  });
  const [readAt, setReadAt] = useState(0);
  const [contextResult, setContextResult] = useState<WordContextResult | null>(
    null,
  );
  // Always collapsed after a reload unless the learner themselves left it open. Running or
  // failed work shows in the pill (see WordQueuePanel); it never opens over the page by itself.
  const [expanded, setExpandedState] = useState(false);
  const setExpanded = useCallback((value: boolean) => {
    setExpandedState(value);
    storeOpenChoice(value);
  }, []);
  // Asked by the shelf's buttons (U.9): one panel at a time here, and a word's result opens below.
  useEffect(() => {
    const closed = () => setExpanded(false);
    const opened = (event: Event) => setContextResult((event as CustomEvent<WordContextResult>).detail);
    window.addEventListener("frenchprep:shelf-panel-opened", closed);
    window.addEventListener("frenchprep:open-job-result", opened);
    return () => {
      window.removeEventListener("frenchprep:shelf-panel-opened", closed);
      window.removeEventListener("frenchprep:open-job-result", opened);
    };
  }, [setExpanded]);
  const polling = useRef(false);
  const lastPoll = useRef(0);
  const anyUnfinished = useRef(false);
  const knownCompleted = useRef<Set<string> | null>(null);
  const knownJobs = useRef<KnownJobs | null>(null);
  const firstSnapshot = useRef(true);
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
    if (firstSnapshot.current) {
      firstSnapshot.current = false;
      // Restored here, not on mount, so the bar never flashes open before its content exists.
      if (readOpenChoice()) setExpandedState(true);
    }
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
  const items: QueueItem[] = jobListItems(data).map((item) =>
    item.contextResult
      ? {
          ...item,
          onOpen: () => {
            setContextResult(item.contextResult!);
            setExpanded(false);
          },
        }
      : item,
  );
  const visible = queueBarShows(choices, items.map((job) => job.status));
  useEffect(() => {
    // Nothing left to show: close it, so later work appears as the quiet pill.
    if (!visible && !firstSnapshot.current) setExpanded(false);
  }, [visible, setExpanded]);
  return (
    <>
      {contextResult && (
        <WordContextResultDialog
          result={contextResult}
          onClose={() => setContextResult(null)}
        />
      )}
      <ShelfPiece slot="job">
        {visible && (
          <div className={`ai-job-bar ${queueStyles.dock}`} data-floating-piece>
            <WordQueuePanel
              jobs={items}
              now={readAt}
              expanded={expanded}
              onExpand={() => setExpanded(!expanded)}
              settings={data.settings}
              choices={choices}
              onChange={refresh}
              onSnapshot={apply}
            />
          </div>
        )}
        <JobNotice
          silent={expanded}
          kinds={choices.notice ? (choices.show === "hidden" ? "failures" : "all") : "none"}
          onOpen={(event) => event.contextResult && setContextResult(event.contextResult)}
          onRetry={(event) =>
            void changeQueue({ action: "retry", id: event.id, target: event.target })
              .then(apply)
              .catch(() => {
                /* the row stays in the list with its own Retry */
              })
          }
        />
      </ShelfPiece>
    </>
  );
}
