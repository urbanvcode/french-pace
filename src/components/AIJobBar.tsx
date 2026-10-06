"use client";

import { LoaderCircle, Square } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Job = {
  running: boolean;
  provider: string | null;
  model: string | null;
  startedAt: number | null;
};

export default function AIJobBar() {
  const [job, setJob] = useState<Job | null>(null);
  const [stopping, setStopping] = useState(false);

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

  if (!job?.running) return null;
  const seconds = job.startedAt
    ? Math.max(0, Math.floor((Date.now() - job.startedAt) / 1000))
    : 0;

  return (
    <div className="ai-job-bar" role="status" aria-live="polite">
      <span className="ai-job-copy">
        <LoaderCircle className="spin" size={16} />
        <span>
          <b>Génération en cours</b>
          <small>{job.model || job.provider} · {seconds} s</small>
        </span>
      </span>
      <button className="button small danger" onClick={stop} disabled={stopping}>
        <Square size={12} fill="currentColor" />
        {stopping ? "Arrêt…" : "Arrêter"}
      </button>
    </div>
  );
}
