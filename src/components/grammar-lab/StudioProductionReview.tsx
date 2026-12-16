// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState } from "react";
import { AiIcon, HintIcon, LoadingIcon, SelectedIcon } from "@/components/ui/icons";
import { post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import GrammarUsageText from "@/components/grammar/GrammarUsageText";
import type { StudioWritingReview } from "@/lib/grammar-lab/studio-writing";
import e from "./StudioExercises.module.css";
import SurfaceButton from "@/components/ui/SurfaceButton";
export default function StudioProductionReview({
  lessonId,
  text,
}: {
  lessonId: string;
  text: string;
}) {
  const { provider, ready } = useAIProvider(),
    [review, setReview] = useState<StudioWritingReview | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    sequence = useRef(0);
  useEffect(() => {
    const seq = ++sequence.current;
    setReview(null);
    setError("");
    setBusy(false);
    if (!ready || text.trim().length < 3) return;
    const timer = setTimeout(() => {
      void post<{ review: StudioWritingReview | null }>(
        "/api/grammar-lab/studio/writing",
        { lessonId, text: text.trim(), provider, lookup: true },
      )
        .then((data) => {
          if (sequence.current === seq) setReview(data.review || null);
        })
        .catch(() => {});
    }, 450);
    return () => clearTimeout(timer);
  }, [lessonId, text, provider, ready]);
  async function request() {
    if (!ready || busy) return;
    const seq = ++sequence.current;
    setBusy(true);
    setError("");
    try {
      const data = await post<{ review: StudioWritingReview }>(
        "/api/grammar-lab/studio/writing",
        { lessonId, text: text.trim(), provider },
      );
      if (seq === sequence.current) setReview(data.review);
    } catch (cause) {
      if (seq === sequence.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "Relecture indisponible. Votre brouillon est conservé.",
        );
    } finally {
      if (seq === sequence.current) setBusy(false);
    }
  }
  return (
    <section
      className={e.productionReview}
      aria-label="Relecture de votre texte"
    >
      <SurfaceButton
        type="button"
        className={e.primary}
        disabled={busy || !ready || text.trim().length < 3}
        onClick={() => void request()}
      >
        {busy ? (
          <LoadingIcon size={15} className={e.spin} />
        ) : (
          <AiIcon size={15} />
        )}{" "}
        {busy
          ? "Relecture en cours…"
          : review
            ? "Relire à nouveau"
            : "Faire relire mon texte"}
      </SurfaceButton>
      {error && <p role="alert">{error} Votre brouillon reste disponible.</p>}
      {review && (
        <div className={e.productionFeedback} aria-live="polite">
          <h4>
            {review.status === "target_met" ? (
              <SelectedIcon size={17} />
            ) : (
              <HintIcon size={17} />
            )}
            {
              {
                target_met: "La notion est bien utilisée",
                revise: "Quelques ajustements utiles",
                try_target: "Essayez de montrer la notion",
                uncertain: "Un point à préciser",
              }[review.status]
            }
          </h4>
          <p>
            <GrammarUsageText text={review.summary} />
          </p>
          {review.checks.map((check, i) => (
            <div key={i}>
              <strong>{check.target}</strong>
              {check.evidence && <blockquote>{check.evidence}</blockquote>}
              <p>
                <GrammarUsageText text={check.explanation} />
              </p>
            </div>
          ))}
          {review.changes.map((change, i) => (
            <div key={i} className={e.writingChange}>
              <span>{change.before}</span>
              <span aria-hidden>→</span>
              <strong>{change.after}</strong>
              <p>
                <GrammarUsageText text={change.reason} />
              </p>
            </div>
          ))}
          <p>
            <b>Pour le prochain essai</b>
            <br />
            <GrammarUsageText text={review.nextStep} />
          </p>
          <small>
            Relecture par IA de ce texte précis, sans note de maîtrise. Modifier
            votre texte demande une nouvelle relecture.
          </small>
        </div>
      )}
    </section>
  );
}
