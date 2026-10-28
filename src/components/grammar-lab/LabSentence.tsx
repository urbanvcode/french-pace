"use client";
import { Fragment, type CSSProperties } from "react";
import GrammarInteractiveText from "@/components/grammar/GrammarInteractiveText";
import TranslationPopover from "@/components/grammar/TranslationPopover";
import TooltipButton from "@/components/ui/TooltipButton";
import { Volume2 } from "lucide-react";
import { useState } from "react";
import { playFrenchAudio } from "@/lib/audioSettings";
import {
  annotationRange,
  type LabSentence,
  type LabPlan,
} from "@/lib/grammar-lab/schema";
import s from "./GrammarLab.module.css";

export const CONCEPT_COLOURS = [
  "#356ac3",
  "#8560bb",
  "#a5681b",
  "#bd526c",
  "#217a8b",
  "#766045",
  "#6357a3",
  "#397284",
];
export function conceptColour(concepts: LabPlan["concepts"], id: string) {
  if (id === "passe-compose") return CONCEPT_COLOURS[0];
  if (id === "imparfait") return CONCEPT_COLOURS[1];
  return CONCEPT_COLOURS[
    Math.max(
      0,
      concepts.findIndex((c) => c.id === id),
    ) % CONCEPT_COLOURS.length
  ];
}
export function ConceptTag({
  id,
  concepts,
}: {
  id: string;
  concepts: LabPlan["concepts"];
}) {
  return (
    <span
      className={s.conceptTag}
      style={{ "--concept": conceptColour(concepts, id) } as CSSProperties}
    >
      <i aria-hidden="true" />
      {concepts.find((c) => c.id === id)?.label || id}
    </span>
  );
}
export function LabText({
  sentence,
  concepts,
  highlight = true,
}: {
  sentence: LabSentence;
  concepts: LabPlan["concepts"];
  highlight?: boolean;
}) {
  const ranges = highlight
    ? sentence.annotations.flatMap((a) => {
        const range = annotationRange(sentence, a);
        return range ? [range] : [];
      })
    : [];
  const quotes = [
    ...sentence.text.matchAll(/«\s*([^«»]*?\S)\s*»|<<\s*([^<>]*?\S)\s*>>/gu),
  ].map((m) => {
    const content = m[1] ?? m[2],
      start = m.index!,
      contentStart = start + m[0].indexOf(content);
    return {
      start,
      end: start + m[0].length,
      contentStart,
      contentEnd: contentStart + content.length,
    };
  });
  const cuts = [
    ...new Set([
      0,
      sentence.text.length,
      ...ranges.flatMap((r) => [r.start, r.end]),
      ...quotes.flatMap((q) => [q.start, q.end, q.contentStart, q.contentEnd]),
    ]),
  ].sort((a, b) => a - b);
  return (
    <span className={s.sentenceText}>
      {cuts.slice(0, -1).map((start, i) => {
        const end = cuts[i + 1],
          quote = quotes.find((q) => start >= q.start && start < q.end);
        if (quote && (start < quote.contentStart || start >= quote.contentEnd))
          return null;
        const covering = ranges.filter((r) => start >= r.start && end <= r.end);
        const range = covering[0];
        const conceptIds = [...new Set(covering.map((r) => r.conceptId))];
        let content = (
          <GrammarInteractiveText
            text={sentence.text.slice(start, end)}
            contextText={sentence.text}
          />
        );
        if (quote)
          content = <strong className="inline-quoted-term">{content}</strong>;
        return range ? (
          <mark
            key={i}
            data-concept={range.conceptId}
            data-concepts={conceptIds.join(" ")}
            title={conceptIds
              .map((id) => concepts.find((c) => c.id === id)?.label || id)
              .join(" · ")}
            className={s.highlight}
            style={
              {
                "--concept": conceptColour(concepts, range.conceptId),
                backgroundImage:
                  conceptIds.length > 1
                    ? `linear-gradient(to bottom, ${conceptIds.map((id, index) => `color-mix(in srgb, ${conceptColour(concepts, id)} 15%, transparent) ${(index * 100) / conceptIds.length}% ${((index + 1) * 100) / conceptIds.length}%`).join(", ")})`
                    : undefined,
              } as CSSProperties
            }
          >
            {content}
          </mark>
        ) : (
          <Fragment key={i}>{content}</Fragment>
        );
      })}
    </span>
  );
}
export default function Sentence({
  sentence,
  concepts,
  highlight = true,
  tools = true,
}: {
  sentence: LabSentence;
  concepts: LabPlan["concepts"];
  highlight?: boolean;
  tools?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div className={s.sentence}>
      <p lang="fr">
        <LabText
          sentence={sentence}
          concepts={concepts}
          highlight={highlight}
        />
      </p>
      {tools && (
        <div className={s.sentenceTools}>
          {sentence.english && (
            <TranslationPopover>
              <p lang="en">{sentence.english}</p>
            </TranslationPopover>
          )}
          <TooltipButton
            tooltip="Écouter la phrase"
            aria-label="Écouter la phrase"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await playFrenchAudio(sentence.text);
              } catch (e) {
                setError(
                  e instanceof Error ? e.message : "Lecture impossible.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <Volume2 size={15} />
          </TooltipButton>
        </div>
      )}
      {error && (
        <small role="alert" className={s.error}>
          {error}
        </small>
      )}
    </div>
  );
}
