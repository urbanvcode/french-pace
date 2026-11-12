"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import { LoadingIcon, RefreshIcon, iconSize } from "@/components/ui/icons";
import Sentence, { conceptColour } from "./LabSentence";
import GrammarUsageText from "@/components/grammar/GrammarUsageText";
import type { StudioLesson } from "@/lib/grammar-lab/studio-fixtures";
import {
  initialStudioExamples,
  type StudioWorkedExample,
} from "@/lib/grammar-lab/studio-examples";
import { useAIProvider } from "@/lib/use-ai-provider";
import { post } from "@/components/ui";
import s from "./StudioExamples.module.css";
import ControlButton from "@/components/ui/ControlButton";
export default function StudioExamples({ lesson }: { lesson: StudioLesson }) {
  const { provider, ready } = useAIProvider(),
    [examples, setExamples] = useState(() => initialStudioExamples(lesson)),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    sequence = useRef(0),
    requestId = useRef<string | null>(null);
  useEffect(() => {
    const version = ++sequence.current;
    setExamples(initialStudioExamples(lesson));
    setError("");
    void fetch(
      `/api/grammar-lab/studio/examples?lessonId=${encodeURIComponent(lesson.id)}`,
      { cache: "no-store" },
    )
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        if (version === sequence.current) setExamples(data.examples);
      })
      .catch((cause) => {
        if (version === sequence.current) setError(cause.message);
      });
    return () => {
      sequence.current++;
    };
  }, [lesson]);
  async function refresh() {
    if (busy || !ready) return;
    const version = ++sequence.current;
    requestId.current ??= crypto.randomUUID();
    setBusy(true);
    setError("");
    try {
      const data = await post<{ examples: StudioWorkedExample[] }>(
        "/api/grammar-lab/studio/examples",
        { lessonId: lesson.id, provider, requestId: requestId.current },
      );
      if (sequence.current === version) {
        setExamples(data.examples);
        requestId.current = null;
      }
    } catch (cause) {
      if (sequence.current === version)
        setError(
          cause instanceof Error
            ? cause.message
            : "Impossible de renouveler les exemples.",
        );
    } finally {
      if (sequence.current === version) setBusy(false);
    }
  }
  return (
    <section className={s.examples} aria-label="Exemples expliqués">
      <header>
        <p>Trois situations pour voir comment la règle fonctionne.</p>
        <ControlButton
          size="row"
          icon={
            busy ? (
              <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" />
            ) : (
              <RefreshIcon size={iconSize.md} aria-hidden="true" />
            )
          }
          tooltip="Générer trois nouveaux exemples"
          disabled={busy || !ready}
          onClick={() => void refresh()}
        >
          {busy ? "Préparation…" : "Nouveaux exemples"}
        </ControlButton>
      </header>
      {error && (
        <div className={s.error} role="alert">
          {error}
          <small>Les exemples affichés restent disponibles.</small>
        </div>
      )}
      <div className={s.cards} aria-busy={busy}>
        {examples.map((example, index) => (
          <article className={`${s.card} motion-enter`} key={`${example.sentence.text}-${index}`}>
            <div className={s.exampleMain}>
              <span className={s.context}>
                <i>{String(index + 1).padStart(2, "0")}</i>
                <GrammarUsageText text={example.context} />
              </span>
              <div className={s.sentence}>
                <Sentence
                  sentence={example.sentence}
                  concepts={lesson.concepts}
                />
              </div>
            </div>
            <div
              className={s.breakdown}
              aria-label={`Découpage de l’exemple ${index + 1}`}
            >
              {example.breakdown.map((part, i) => (
                <div
                  key={i}
                  className={s.part}
                  style={
                    {
                      "--part-colour": part.conceptId
                        ? conceptColour(lesson.concepts, part.conceptId)
                        : "var(--muted)",
                    } as CSSProperties
                  }
                >
                  <span className={s.role}>
                    <i />
                    {part.role}
                  </span>
                  <strong>
                    <GrammarUsageText text={part.text} />
                  </strong>
                  <ArrowRight size={13} />
                  <p>
                    <GrammarUsageText text={part.explanation} />
                  </p>
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
      {busy && (
        <p className={s.status} role="status">
          Création et vérification des trois exemples. Vous pouvez continuer à
          lire ceux-ci.
        </p>
      )}
    </section>
  );
}
