// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import GenerationProgress from "@/components/competence/GenerationProgress";
import PartialState from "@/components/competence/PartialState";
import type { ShellPart } from "@/components/competence/shell-logic";
import ControlButton from "@/components/ui/ControlButton";
import { AddIcon, RestartIcon } from "@/components/ui/icons";
import Surface from "@/components/ui/Surface";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  buildStageLabels,
  learnerSourceFallback,
  lessonDepthKey,
  orderedForProgress,
  stagesToDo,
  type LessonBuildView,
} from "@/lib/lesson-build-view";
import s from "./LessonBuildStatus.module.css";

const POLL_MS = 1500;
function savedDepth(lessonId: string) {
  try {
    const value = Number(localStorage.getItem(lessonDepthKey(lessonId)));
    return Number.isInteger(value) && value > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A lesson that is still filling in, or that stopped with parts missing (7.6). It reads the
 * state the server keeps, so leaving and coming back shows what is really happening. Each time
 * something new is saved the page re-reads the lesson, and the text, questions and the rest
 * appear in place. A retry asks for one part, or for what isn't done; nothing finished is redone.
 */
export default function LessonBuildStatus({
  initial,
  canRetrySource,
}: {
  initial: LessonBuildView;
  /** The lesson has a link or an audio file to read again. */
  canRetrySource: boolean;
}) {
  const router = useRouter();
  const { provider } = useAIProvider();
  const [view, setView] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");
  const seen = useRef(initial.version);

  const take = useCallback(
    (next: LessonBuildView) => {
      setView(next);
      // The page shows the lesson itself, so it reads it again whenever something was saved.
      if (next.version !== seen.current) {
        seen.current = next.version;
        router.refresh();
      }
      if (!next.building) setStopping(false);
    },
    [router],
  );

  useEffect(() => {
    if (!view.building) return;
    const timer = setInterval(async () => {
      try {
        const response = await fetch(`/api/lessons/${view.lessonId}/build`, { cache: "no-store" });
        if (response.ok) take(await response.json());
      } catch {}
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [view.building, view.lessonId, take]);

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    setProblem("");
    try {
      const response = await fetch(`/api/lessons/${view.lessonId}/build`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Cette action n’a pas abouti.");
      take(data);
      return true;
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Cette action n’a pas abouti.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const retry = (part?: string) => void send({ action: "retry", part, provider, questionCount: savedDepth(view.lessonId) });
  const manual = provider === "manual";
  const todo = stagesToDo(view);
  if (!view.building && todo.length === 0) return null;

  if (view.building)
    return (
      <div className={s.stack} data-testid="lesson-build">
        <GenerationProgress
          job={{
            status: "processing",
            stages: orderedForProgress(view.stages).map(({ key, state }) => ({
              key,
              label: buildStageLabels[key],
              status: state === "done" ? "done" : state === "running" ? "running" : "pending",
            })),
          }}
          title={stopping ? "Arrêt en cours…" : view.hasText ? "Le reste de la leçon se prépare" : "Votre leçon se prépare"}
          labels={buildStageLabels}
          onStop={
            stopping
              ? undefined
              : () => {
                  setStopping(true);
                  void send({ action: "stop" });
                }
          }
        />
      </div>
    );

  if (!view.hasText)
    return (
      <Surface padding="roomy" className={`${s.empty} motion-enter`} data-lesson-empty>
        <div className={s.head}>
          <h3 className={s.title}>Cette leçon n’a pas encore de texte</h3>
          <p className={s.note}>{view.message ?? learnerSourceFallback}</p>
        </div>
        <label className={`field ${s.paste}`}>
          <span>Texte de la leçon</span>
          <textarea
            rows={6}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Collez ici le texte français de la leçon."
          />
        </label>
        <div className={s.actions}>
          <ControlButton
            variant="primary"
            size="comfortable"
            icon={<AddIcon size={16} />}
            disabled={busy || manual || text.trim().length < 20}
            onClick={() => void send({ action: "text", text, provider, questionCount: savedDepth(view.lessonId) })}
          >
            Ajouter le texte
          </ControlButton>
          {canRetrySource && (
            <ControlButton
              size="comfortable"
              icon={<RestartIcon size={16} />}
              disabled={busy || manual}
              onClick={() => retry()}
            >
              Réessayer la source
            </ControlButton>
          )}
        </div>
        {manual && <p className={s.problem}>Choisissez une connexion automatique dans les réglages pour préparer la leçon.</p>}
        {problem && <p className={s.problem} role="alert">{problem}</p>}
      </Surface>
    );

  const parts: ShellPart[] = view.stages
    .filter((stage) => stage.key !== "source")
    .map(({ key, state }) => ({ id: key, label: buildStageLabels[key], status: state === "done" ? "ready" : "missing" }));
  return (
    <div className={s.stack}>
      <PartialState
        parts={parts}
        note={manual ? "Choisissez une connexion automatique dans les réglages pour terminer la leçon." : undefined}
        onRetry={manual ? undefined : () => retry()}
        onRetryPart={manual ? undefined : retry}
        retrying={busy}
      />
      {problem && <p className={s.problem} role="alert">{problem}</p>}
    </div>
  );
}
