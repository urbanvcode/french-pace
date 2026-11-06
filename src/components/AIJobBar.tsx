"use client";
import WordContextResultDialog from "./vocabulary/WordContextResultDialog";
import type { WordContextResult } from "@/lib/word-context-result";
import WordQueuePanel, { type QueueItem } from "./WordQueuePanel";
import queueStyles from "./WordQueuePanel.module.css";
import type { WordAddJob } from "@/lib/server/word-add-queue";
import type { AIQueueJob } from "@/lib/ai/request-queue";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import type { JobView } from "@/lib/generation/api/client";

type Snapshot = {
  jobs: AIQueueJob[];
  words: WordAddJob[];
  settings: { paused: boolean; autoClose: boolean };
};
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
  const [data, setData] = useState<Snapshot>({
    jobs: [],
    words: [],
    settings: { paused: false, autoClose: false },
  });
  const [contextResult, setContextResult] = useState<WordContextResult | null>(
    null,
  );
  // Staged generations (the job API). Only what the learner may see: no provider or model.
  const [staged, setStaged] = useState<JobView[]>([]);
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
  const apply = useCallback((next: Snapshot) => {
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
      const [response, generation] = await Promise.all([
        fetch("/api/ai/queue", { cache: "no-store" }),
        fetch("/api/generation/jobs", { cache: "no-store" }).catch(() => null),
      ]);
      if (generation?.ok) setStaged((await generation.json()).jobs ?? []);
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
  const wordIds = new Set(data.words.map((job) => job.id));
  const items: QueueItem[] = data.words.map((word) => {
    const child = [...data.jobs]
      .reverse()
      .find(
        (job) =>
          job.owner === word.id &&
          !["deleted", "completed"].includes(job.status),
      );
    return {
      id: word.id,
      target: "word",
      title: word.saved?.french || word.word,
      status:
        word.status === "processing" && child ? child.status : word.status,
      createdAt: word.createdAt,
      detail: child?.model
        ? `${child.model}${child.reasoning ? ` · ${child.reasoning}` : ""}${child.startedAt ? ` · ${Math.max(0, Math.floor((Date.now() - child.startedAt) / 1000))} s` : ""}`
        : undefined,
      error: word.error || child?.error,
      prompt: word.prompt,
      href: word.saved
        ? `/vocabulary?mode=dictionary&view=collection&open=${encodeURIComponent(word.saved.id)}`
        : undefined,
    };
  });
  for (const job of data.jobs) {
    if (job.owner && wordIds.has(job.owner)) continue;
    // Child jobs belonging to removed word cards stay hidden with their owner.
    if (job.owner) continue;
    items.push({
      id: job.id,
      target: "ai",
      title: job.label,
      status: job.status,
      createdAt: job.createdAt,
      error: job.error,
      href: job.href,
      onOpen: job.contextResult
        ? () => {
            setContextResult(job.contextResult!);
            setExpanded(false);
          }
        : undefined,
      detail: [
        job.model || job.provider,
        job.reasoning,
        job.startedAt && job.status === "processing"
          ? `${Math.max(0, Math.floor((Date.now() - job.startedAt) / 1000))} s`
          : null,
      ]
        .filter(Boolean)
        .join(" · "),
    });
  }
  for (const job of staged) {
    const done = job.stages.filter((stage) => stage.status === "done").length;
    const current = job.stages.find((stage) => stage.status === "running");
    const count = `${done} sur ${job.stages.length}`;
    items.push({
      id: job.id,
      target: "generation",
      title: job.title,
      status: job.status,
      createdAt: job.updatedAt,
      error: job.error?.message,
      progress: current
        ? `${current.label} · ${count}`
        : job.status === "processing"
          ? count
          : undefined,
    });
  }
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
