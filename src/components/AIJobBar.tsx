"use client";
import WordContextResultDialog from "./vocabulary/WordContextResultDialog";
import type { WordContextResult } from "@/lib/word-context-result";
import WordQueuePanel, { type QueueItem } from "./WordQueuePanel";
import queueStyles from "./WordQueuePanel.module.css";
import { jobListItems, type JobSnapshot } from "@/lib/job-list";
import { createPortal } from "react-dom";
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
  const [host, setHost] = useState<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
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
  useEffect(() => {
    // Modal dialogs make the rest of the document inert. Portal into the active
    // modal, then use a manual popover to sit above its backdrop and clipping.
    let stack: HTMLDialogElement[] = [];
    const syncHost = (mutations: MutationRecord[] = []) => {
      const dialogs = [
        ...document.querySelectorAll<HTMLDialogElement>("dialog:modal"),
      ];
      stack = stack.filter((dialog) => dialogs.includes(dialog));
      for (const dialog of dialogs)
        if (!stack.includes(dialog)) stack.push(dialog);
      // Track opening order, since DOM order can differ from modal layer order.
      for (const mutation of mutations) {
        const dialog = mutation.target;
        if (
          mutation.attributeName === "open" &&
          dialog instanceof HTMLDialogElement &&
          dialogs.includes(dialog)
        )
          stack = [...stack.filter((item) => item !== dialog), dialog];
      }
      setHost(stack.at(-1) || document.body);
    };
    syncHost();
    const observer = new MutationObserver(syncHost);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = panel.current;
    if (
      visible &&
      element &&
      typeof element.showPopover === "function" &&
      !element.matches(":popover-open")
    )
      element.showPopover();
    return () => {
      if (element?.matches(":popover-open")) element.hidePopover();
    };
  }, [visible, host]);

  return (
    <>
      {contextResult && (
        <WordContextResultDialog
          result={contextResult}
          onClose={() => setContextResult(null)}
        />
      )}
      {visible &&
        host &&
        createPortal(
          <div
            ref={panel}
            popover="manual"
            className={`ai-job-bar material-frost ${queueStyles.dock}`}
          >
            <WordQueuePanel
              jobs={items}
              expanded={expanded}
              onExpand={() => setExpanded(!expanded)}
              settings={data.settings}
              onChange={refresh}
              onSnapshot={apply}
            />
          </div>,
          host,
        )}
    </>
  );
}
