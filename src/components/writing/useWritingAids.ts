// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { assistResultSchema, type AssistAction, type AssistVersion } from "@/lib/writing/assistance";
import { ACTIVITY_AID_VERSION } from "@/lib/writing/activity-assistance";

export const AID_ACTIONS: AssistAction[] = ["ideas", "outline", "model_answer", "formulas"];
const LOAD_FAILED = "Les aides enregistrées n’ont pas pu être chargées.";
const messageOf = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);

/** The four aids of one exercise: what is kept, what is being made, what could not be. Each on its own, so several can be made together. */
export function useWritingAids({ promptId, text, provider, activityMode, off }: { promptId: string; text: string; provider: string; activityMode: boolean; off: boolean }) {
  const [versions, setVersions] = useState<AssistVersion[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [making, setMaking] = useState<AssistAction[]>([]);
  const [failed, setFailed] = useState<Partial<Record<AssistAction, string>>>({});
  const [picked, setPicked] = useState<Partial<Record<AssistAction, string>>>({});
  const live = useRef(true);
  const inFlight = useRef(new Set<AssistAction>());

  const load = useCallback(async () => {
    const response = await fetch(`/api/writing/assist?promptId=${encodeURIComponent(promptId)}`);
    if (!response.ok) throw new Error(LOAD_FAILED);
    const data = (await response.json()) as { versions: AssistVersion[] };
    if (live.current) {
      setVersions(data.versions);
      setLoaded(true);
      setLoadError("");
    }
    return data.versions;
  }, [promptId]);
  const reload = () => void load().catch((cause) => live.current && setLoadError(messageOf(cause, LOAD_FAILED)));

  useEffect(() => {
    live.current = true;
    if (off) return;
    void load()
      .then(async (saved) => {
        // Aids an older version kept in the browser join the others, once.
        for (const action of ["ideas", "outline", "model_answer"] as const) {
          if (saved.some((item) => item.action === action)) continue;
          let raw: unknown = null;
          try {
            raw = JSON.parse(sessionStorage.getItem(`frenchprep:ai-session:v1:writing:${promptId}:${action}`) || (action === "model_answer" ? localStorage.getItem(`frenchprep:writing-model:${promptId}`) : null) || "null");
          } catch {}
          const parsed = assistResultSchema.safeParse(raw);
          if (!parsed.success) continue;
          const response = await fetch("/api/writing/assist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ promptId, action, provider: "manual", mode: "import", imported: parsed.data }) });
          if (!response.ok) continue;
          const version = (await response.json()) as AssistVersion;
          if (live.current) setVersions((current) => (current.some((item) => item.id === version.id) ? current : [version, ...current]));
        }
      })
      .catch((cause) => live.current && setLoadError(messageOf(cause, LOAD_FAILED)));
    return () => {
      live.current = false;
    };
  }, [load, promptId, off]);

  const all = (action: AssistAction) => versions.filter((item) => item.action === action);
  /** The version in view; in an activity, one made for an older form of it only shows when it is chosen. */
  const version = (action: AssistAction) => {
    const kept = all(action);
    return kept.find((item) => item.id === picked[action]) ?? (activityMode ? kept.find((item) => item.result.activityContextVersion === ACTIVITY_AID_VERSION) : kept[0]);
  };

  async function make(action: AssistAction, ask?: { refinement?: string }) {
    if (inFlight.current.has(action)) return;
    inFlight.current.add(action);
    setMaking((now) => [...now, action]);
    setFailed((now) => ({ ...now, [action]: undefined }));
    const before = version(action)?.result;
    try {
      const response = await fetch("/api/writing/assist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ promptId, action, userText: text, provider, mode: ask ? "refresh" : "generate", requestId: crypto.randomUUID(), refinement: ask?.refinement?.trim() || undefined, previousResult: ask && before ? JSON.stringify(before) : undefined }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Génération impossible.");
      if (live.current) {
        setVersions((current) => [data, ...current.filter((item) => item.id !== data.id)]);
        setPicked((now) => ({ ...now, [action]: data.id }));
      }
    } catch (cause) {
      if (live.current) setFailed((now) => ({ ...now, [action]: messageOf(cause, "Génération impossible.") }));
    } finally {
      inFlight.current.delete(action);
      if (live.current) setMaking((now) => now.filter((one) => one !== action));
    }
  }
  return { loaded, loadError, reload, making, failed, all, version, make, pick: (action: AssistAction, id: string) => setPicked((now) => ({ ...now, [action]: id })) };
}
export type WritingAids = ReturnType<typeof useWritingAids>;
