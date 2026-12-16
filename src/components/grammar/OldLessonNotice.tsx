// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useRef, useState } from "react";
import { post } from "@/components/ui";
import ControlButton from "@/components/ui/ControlButton";
import { LoadingIcon, RefreshIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import { useAIProvider } from "@/lib/use-ai-provider";
import s from "./OldLessonNotice.module.css";
import { ReportFailureButton } from "@/components/ui/ProblemReport";

/**
 * An original grammar lesson says it is an old version (12.11, the user: "please make sure old
 * versions of grammar lessons are tagged with please regenerate, it has old UI and old grammar
 * generation rules") and offers to regenerate it, which replaces it with a Studio lesson.
 */
export default function OldLessonNotice({
  id,
  title,
  level,
}: {
  id: string;
  title: string;
  level: string;
}) {
  const { provider, ready } = useAIProvider();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    requestId = useRef<string | null>(null);
  async function regenerate() {
    setBusy(true);
    setError("");
    requestId.current ??= crypto.randomUUID();
    try {
      const data = await post<{ lesson: { id: string } }>(
        "/api/grammar-lab/studio/lessons/generate",
        {
          topic: title,
          level,
          context: "",
          provider,
          replacementSource: { id, format: "original" },
          requestId: requestId.current,
        },
      );
      window.location.assign(`/grammar?lesson=${encodeURIComponent(data.lesson.id)}`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "La nouvelle version n’a pas pu être créée. Cette leçon reste disponible.",
      );
      setBusy(false);
    }
  }
  return (
    <aside className={`${s.notice} material-panel`} data-old-lesson aria-label="Ancienne version">
      <span className={s.mark} aria-hidden="true">
        <WarningIcon size={iconSize.md} />
      </span>
      <div className={s.copy}>
        <strong className={s.title}>Ancienne version : à régénérer</strong>
        <p className={s.text}>
          Cette leçon garde l’ancienne présentation et les anciennes règles de génération.
          Régénérez-la pour retrouver la nouvelle leçon, ses étapes visuelles et ses exercices.
        </p>
        {error && (
          <p role="alert" className={s.error}>
            {error}
            <ReportFailureButton where="Grammar: regenerate an old lesson" error={error} />
          </p>
        )}
      </div>
      <ControlButton
        variant="secondary"
        size="row"
        icon={
          busy ? (
            <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" />
          ) : (
            <RefreshIcon size={iconSize.md} aria-hidden="true" />
          )
        }
        disabled={busy || !ready}
        onClick={() => void regenerate()}
      >
        {busy ? "Préparation…" : "Régénérer"}
      </ControlButton>
    </aside>
  );
}
