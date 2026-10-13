"use client";

import { createPortal } from "react-dom";
import { LoaderCircle, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

type Job = {
  running: boolean;
  provider: string | null;
  model: string | null;
  reasoning?: "low" | "medium" | "high" | null;
  startedAt: number | null;
};

export default function AIJobBar() {
  const [job, setJob] = useState<Job | null>(null);
  const [stopping, setStopping] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);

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
      job?.running &&
      element &&
      typeof element.showPopover === "function" &&
      !element.matches(":popover-open")
    )
      element.showPopover();
    return () => {
      if (element?.matches(":popover-open")) element.hidePopover();
    };
  }, [job?.running, host]);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/providers/local-request", {
        cache: "no-store",
      });
      if (response.ok) setJob(await response.json());
    } catch {
      // The development server may be restarting; the next poll will recover.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(refresh, 1200);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function stop() {
    setStopping(true);
    try {
      await fetch("/api/providers/local-request", { method: "DELETE" });
      await refresh();
    } finally {
      setStopping(false);
    }
  }

  if (!job?.running || !host) return null;
  const seconds = job.startedAt
    ? Math.max(0, Math.floor((Date.now() - job.startedAt) / 1000))
    : 0;

  return createPortal(
    <div
      ref={panel}
      popover="manual"
      className="ai-job-bar"
      role="status"
      aria-live="polite"
    >
      <span className="ai-job-copy">
        <LoaderCircle className="spin" size={16} />
        <span>
          <b>Génération en cours</b>
          <small>
            {job.model || job.provider}{job.reasoning ? ` · ${job.reasoning}` : ""} · {seconds} s
          </small>
        </span>
      </span>
      <button
        className="button small danger"
        onClick={stop}
        disabled={stopping}
      >
        <Square size={12} fill="currentColor" />
        {stopping ? "Arrêt…" : "Arrêter"}
      </button>
    </div>,
    host,
  );
}
