// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import ControlButton from "@/components/ui/ControlButton";
import { Spinner } from "@/components/ui/Progress";
import Tabs from "@/components/ui/Tabs";
import { AiIcon, CorrectIcon, HintIcon, ModelAnswerIcon, RefreshIcon, TaskIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { markedCorrection, sameText } from "@/lib/answer-diff";
import type { ProductionReview } from "@/lib/atelier/engine";
import { WordsInText, findWord } from "./AtelierStepView";
import s from "./WritingHelp.module.css";

export const VERDICT: Record<ProductionReview["verdict"], string> = { good: "C’est juste et naturel", almost: "Presque", retry: "À reprendre" };
export type HelpTab = "check" | "correction" | "example";

/** The learner's own text with each mistake struck out and its correction beside it. */
export function MarkedText({ before, after }: { before: string; after: string }) {
  const parts = useMemo(() => markedCorrection(before, after), [before, after]);
  if (!parts) return <French text={after} />;
  return (
    <span className={s.marked}>
      {parts.map((part, index) =>
        part.kind === "removed" ? <del key={index}>{part.text}</del> : part.kind === "added" ? <ins key={index}><French text={part.text} context={after} /></ins> : <French key={index} text={part.text} context={after} />,
      )}
    </span>
  );
}

/**
 * Everything under the writing page, one thing at a time (the user, 21 Dec 2026: the checks, the
 * correction and the example piled up). The correction stays while the learner rewrites.
 */
export default function WritingHelp({
  tab, onTab, checklist, text, review, reviewed, reviewing, canReview, example,
}: {
  tab: HelpTab;
  onTab: (next: HelpTab) => void;
  checklist: string[];
  text: string;
  review?: ProductionReview;
  /** The text the correction is about. */
  reviewed: string;
  reviewing: boolean;
  /** Off once the workshop is finished: a text never corrected then has no such tab. */
  canReview: boolean;
  example: { model: string; words: string[]; prompt: string; loading: boolean; rewriting: boolean; error: string; onAnother?: () => void };
}) {
  const toFix = review && review.verdict !== "good" ? review.notes.length : 0;
  return (
    <div className={s.help}>
      <Tabs
        label="Aide à l’écriture"
        size="row"
        idPrefix="writing-help"
        value={tab}
        onChange={onTab}
        items={[
          { id: "check" as const, label: "Vérifier", icon: <TaskIcon />, count: checklist.length },
          ...(canReview || review ? [{ id: "correction" as const, label: "Correction", icon: <AiIcon />, marked: !!review }] : []),
          { id: "example" as const, label: "Exemple", icon: <ModelAnswerIcon /> },
        ]}
      />
      <section key={tab} className={`${s.panel} motion-fade-in`} role="tabpanel" id={`writing-help-panel-${tab}`} aria-labelledby={`writing-help-tab-${tab}`}>
        {tab === "check" && (
          <>
            <span className={t.label}><French text="Avant de corriger, vérifiez" /></span>
            <ul className={s.list}>
              {checklist.map((item) => (
                <li key={item}><French text={item} /></li>
              ))}
            </ul>
          </>
        )}
        {tab === "correction" && (
          <div className={s.panelBody} role="status">
            {reviewing ? (
              <p className={s.waiting}><Spinner /> Correction en cours…</p>
            ) : review ? (
              <>
                <span className={s.verdict} data-right={review.verdict === "good" || undefined}>
                  {review.verdict === "good" ? <CorrectIcon size={iconSize.md} aria-hidden="true" /> : <HintIcon size={iconSize.md} aria-hidden="true" />}
                  <French text={VERDICT[review.verdict]} />
                  {toFix > 0 && <span className={t.meta}>{toFix} point{toFix > 1 ? "s" : ""} à corriger</span>}
                </span>
                <p className={s.text}><MarkedText before={reviewed} after={review.corrected} /></p>
                {review.notes.length > 0 && (
                  <ol className={s.notes}>
                    {review.notes.map((note) => (
                      <li key={note}><French text={note} /></li>
                    ))}
                  </ol>
                )}
                {!sameText(text, reviewed) && canReview && <p className={t.meta}><French text="Vous avez changé votre texte depuis. Cette correction reste là pendant que vous réécrivez." /></p>}
              </>
            ) : (
              <p className={t.body}><French text="Écrivez vos phrases, puis demandez la correction : chaque erreur sera marquée ici, dans votre texte." /></p>
            )}
          </div>
        )}
        {tab === "example" && <Example {...example} checklist={checklist} />}
      </section>
    </div>
  );
}

/** The writing task's example: one sentence a line with the words of the day tinted, then why it works. */
function Example({ model, words, checklist, prompt, loading, rewriting, error, onAnother }: { model: string; words: string[]; checklist: string[]; prompt: string; loading: boolean; rewriting: boolean; error: string; onAnother?: () => void }) {
  const sentences = model.match(/[^.!?…]+[.!?…]+["»”]?\s*|[^.!?…]+$/gu)?.map((line) => line.trim()).filter(Boolean) ?? [model];
  const used = words.filter((word) => findWord(model, word));
  return (
    <section className={s.panelBody} aria-label="Un exemple possible">
      <div className={s.exampleHead}>
        <span className={t.label}><French text="Un exemple possible" /></span>
        {onAnother && (
          <ControlButton variant="icon" tooltip={rewriting ? "Un autre exemple arrive…" : "Un autre exemple"} aria-disabled={rewriting || undefined} aria-busy={rewriting} onClick={onAnother}>
            {rewriting ? <Spinner /> : <RefreshIcon size={iconSize.md} />}
          </ControlButton>
        )}
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
      {loading && !model && <p className={s.waiting}><Spinner /> L’exemple arrive…</p>}
      {model && (
        <>
          <ol key={model} className={`${s.lines} motion-fade-in`} aria-live="polite">
            {sentences.map((line, index) => (
              <li key={index}><WordsInText text={line} words={words} /></li>
            ))}
          </ol>
          <div className={s.why}>
            <span className={t.label}><French text="Pourquoi il marche" /></span>
            <ul className={s.reasons}>
              <li>
                <CorrectIcon size={iconSize.sm} aria-hidden="true" />
                <span>
                  Il répond à la consigne en {sentences.length} phrase{sentences.length > 1 ? "s" : ""} : <French text={prompt.replace(/\s*Écrivez.*$/u, "").trim() || prompt} />
                </span>
              </li>
              {used.length > 0 && (
                <li>
                  <CorrectIcon size={iconSize.sm} aria-hidden="true" />
                  <span>Il emploie {used.length} mot{used.length > 1 ? "s" : ""} du jour, en couleur : {used.join(", ")}.</span>
                </li>
              )}
              {checklist.map((item) => (
                <li key={item}>
                  <CorrectIcon size={iconSize.sm} aria-hidden="true" />
                  <span><French text={item.replace(/^Avez-vous\s+/u, "Il a ").replace(/\s*\?$/u, ".")} /></span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
