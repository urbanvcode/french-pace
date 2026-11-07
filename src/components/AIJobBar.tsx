"use client";
import WordContextResultDialog from "./vocabulary/WordContextResultDialog";
import type { WordContextResult } from "@/lib/word-context-result";
import WordQueuePanel, { type QueueItem } from "./WordQueuePanel";
import queueStyles from "./WordQueuePanel.module.css";
import { jobListItems, type JobSnapshot } from "@/lib/job-list";
import FloatingLayer from "./ui/FloatingLayer";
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
export default function AIJobBar() {
  const [data, setData] = useState<JobSnapshot>({
    jobs: [],
    words: [],
    settings: { paused: false, autoClose: false },
  });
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
  const polling = useRef(false);
  const knownCompleted = useRef<Set<string> | null>(null);
  const firstSnapshot = useRef(true);
  const apply = useCallback((next: JobSnapshot) => {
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
    if (firstSnapshot.current) {
      firstSnapshot.current = false;
      // Restored here, not on mount, so the bar never flashes open before its content exists.
      if (readOpenChoice()) setExpandedState(true);
    }
    setData(next);
  }, []);
  const refresh = useCallback(async () => {
    if (polling.current || document.hidden) return;
    polling.current = true;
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
    const timer = window.setInterval(refresh, 1800);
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
  const visible =
    items.length > 0 &&
    !(
      data.settings.autoClose &&
      items.every((job) => job.status === "completed")
    );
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
      {visible && (
        <FloatingLayer>
          <div className={`ai-job-bar material-frost ${queueStyles.dock}`} data-floating-piece>
            <WordQueuePanel
              jobs={items}
              expanded={expanded}
              onExpand={() => setExpanded(!expanded)}
              settings={data.settings}
              onChange={refresh}
              onSnapshot={apply}
            />
          </div>
        </FloatingLayer>
      )}
    </>
  );
}
