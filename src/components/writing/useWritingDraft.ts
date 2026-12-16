// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useCallback, useEffect, useRef, useState } from "react";
type Snapshot = { text: string; createdAt: string };
type Draft = {
  text: string;
  revision: number;
  snapshotsJson: string;
  updatedAt: string;
};
export function useWritingDraft(promptId: string) {
  const [text, setValue] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState("Chargement du brouillon…");
  const [error, setError] = useState("");
  const [recovery, setRecovery] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const revision = useRef(0),
    saved = useRef(""),
    current = useRef(""),
    blocked = useRef(false),
    mounted = useRef(true);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const recoveryKey = `frenchprep:writing-recovery:${promptId}`;
  const remember = useCallback(
    (value: string) => {
      current.current = value;
      setValue(value);
      try {
        localStorage.setItem(
          recoveryKey,
          JSON.stringify({
            text: value,
            revision: revision.current,
            baseText: saved.current,
          }),
        );
      } catch {
        setError(
          "La copie de secours du navigateur n’est pas disponible. Vérifiez le statut d’enregistrement.",
        );
      }
    },
    [recoveryKey],
  );
  const persist = useCallback(
    (value: string, snapshot = false) => {
      const job = queue.current
        .catch(() => {})
        .then(async () => {
          if (blocked.current)
            throw new Error("Résolvez le conflit avant de continuer.");
          if (value === saved.current && !snapshot) return;
          if (mounted.current) setStatus("Enregistrement…");
          const response = await fetch("/api/writing/draft", {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              promptId,
              text: value,
              revision: revision.current,
              snapshot,
            }),
          });
          const result = await response.json();
          if (!response.ok) {
            if (response.status === 409) blocked.current = true;
            throw new Error(result.error || "Enregistrement impossible.");
          }
          const draft = result.draft as Draft;
          revision.current = draft.revision;
          saved.current = value;
          if (mounted.current) {
            setSnapshots(JSON.parse(draft.snapshotsJson));
            setStatus(
              current.current === value
                ? "Enregistré avec cet exercice"
                : "Modifications à enregistrer",
            );
            setError("");
          }
          try {
            localStorage.setItem(
              recoveryKey,
              JSON.stringify({
                text: current.current,
                revision: draft.revision,
                baseText: value,
              }),
            );
          } catch {}
        });
      queue.current = job;
      return job.catch((cause) => {
        if (mounted.current) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Enregistrement impossible.",
          );
          setStatus("Non enregistré · copie locale conservée");
        }
        throw cause;
      });
    },
    [promptId, recoveryKey],
  );
  useEffect(() => {
    mounted.current = true;
    let live = true;
    fetch(`/api/writing/draft?promptId=${encodeURIComponent(promptId)}`)
      .then(async (response) => {
        if (!response.ok)
          throw new Error("Impossible de charger le brouillon.");
        return response.json();
      })
      .then(({ draft }: { draft: Draft | null }) => {
        if (!live) return;
        let browser: {
          text: string;
          revision?: number;
          baseText?: string;
        } | null = null;
        try {
          browser = JSON.parse(localStorage.getItem(recoveryKey) || "null");
          if (browser && typeof browser.text !== "string") browser = null;
          if (!browser) {
            const legacy = localStorage.getItem(
              `frenchprep:writing:${promptId}`,
            );
            if (legacy) browser = { text: legacy };
          }
        } catch {}
        revision.current = draft?.revision || 0;
        saved.current = draft?.text || "";
        const canRestore =
          browser &&
          (!draft ||
            browser.revision === draft.revision ||
            browser.baseText === draft.text);
        const initial =
          canRestore && browser ? browser.text : draft?.text || "";
        current.current = initial;
        setValue(initial);
        setSnapshots(JSON.parse(draft?.snapshotsJson || "[]"));
        if (draft && browser && browser.text !== draft.text && !canRestore)
          setRecovery(browser.text);
        setLoaded(true);
        setStatus(
          initial !== saved.current
            ? "Brouillon récupéré · enregistrement en cours"
            : draft
              ? "Enregistré avec cet exercice"
              : "Brouillon prêt",
        );
      })
      .catch((cause) => {
        if (live) {
          setError(cause.message);
          setStatus("Chargement impossible");
        }
      });
    return () => {
      live = false;
      mounted.current = false;
    };
  }, [promptId, recoveryKey]);
  useEffect(() => {
    if (!loaded || text === saved.current || blocked.current) return;
    setStatus("Modifications à enregistrer");
    const timer = setTimeout(() => {
      void persist(text).catch(() => {});
    }, 700);
    return () => clearTimeout(timer);
  }, [text, loaded, persist]);
  useEffect(() => {
    if (!loaded) return;
    const flush = () => {
      if (current.current !== saved.current && !blocked.current)
        void persist(current.current).catch(() => {});
    };
    const visibility = () => {
      if (document.hidden) flush();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [loaded, persist]);
  async function replace(value: string) {
    await persist(current.current);
    await persist(value, true);
    remember(value);
    setRecovery(null);
  }
  async function resolveConflict(keepLocal: boolean) {
    const response = await fetch(
      `/api/writing/draft?promptId=${encodeURIComponent(promptId)}`,
    );
    if (!response.ok) throw new Error("Impossible de recharger le brouillon.");
    const { draft } = (await response.json()) as { draft: Draft | null };
    revision.current = draft?.revision || 0;
    saved.current = draft?.text || "";
    blocked.current = false;
    if (keepLocal) await persist(current.current, true);
    else {
      setRecovery(current.current);
      remember(draft?.text || "");
      setStatus("Enregistré avec cet exercice");
      setError("");
    }
  }
  return {
    text,
    setText: remember,
    loaded,
    status,
    error,
    recovery,
    dismissRecovery: () => {
      setRecovery(null);
      remember(current.current);
    },
    snapshots,
    replace,
    save: () => persist(current.current),
    resolveConflict,
    conflict: blocked.current,
  };
}
