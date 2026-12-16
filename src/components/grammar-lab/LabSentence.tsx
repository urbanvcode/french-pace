// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import {
  Fragment,
  createContext,
  useContext,
  type CSSProperties,
  type ReactNode,
} from "react";
import GrammarInteractiveText from "@/components/grammar/GrammarInteractiveText";
import TranslationPopover from "@/components/grammar/TranslationPopover";
import ControlButton from "@/components/ui/ControlButton";
import { ListenIcon, iconSize } from "@/components/ui/icons";
import { useState } from "react";
import { playFrenchAudio } from "@/lib/audioSettings";
import { type LabSentence, type LabPlan } from "@/lib/grammar-lab/schema";
import {
  clauseStyle,
  conceptRoles,
  sentenceRanges,
  type ConceptRole,
} from "@/lib/grammar-lab/concept-roles";
export { clauseStyle, conceptRoles, type ConceptRole };
import s from "./GrammarLab.module.css";

export const CONCEPT_COLOURS = [
  "var(--skill-listening)",
  "var(--skill-grammar)",
  "var(--tone-sand)",
  "var(--skill-vocabulary)",
  "var(--skill-reading)",
  "var(--tone-clay)",
  "var(--tone-indigo)",
  "var(--tone-teal)",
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
/** Lesson-wide roles and the legend's focused notion, shared by every sentence. */
export const ConceptDisplay = createContext<{
  roles?: Map<string, ConceptRole>;
  focus?: string | null;
}>({});

export function LabText({
  sentence,
  concepts,
  highlight = true,
}: {
  sentence: LabSentence;
  concepts: LabPlan["concepts"];
  highlight?: boolean;
}) {
  const display = useContext(ConceptDisplay);
  const ranges = highlight ? sentenceRanges(sentence) : [];
  const roles = display.roles || conceptRoles([sentence], concepts);
  const focus = display.focus || null;
  const label = (id: string) => concepts.find((c) => c.id === id)?.label || id;
  const forms = ranges.filter((r) => (roles.get(r.conceptId) || "form") === "form");
  // Clause and meaning notes on the same words form one underlined group.
  const groups: { start: number; end: number; ids: string[] }[] = [];
  for (const range of ranges
    .filter((r) => (roles.get(r.conceptId) || "form") !== "form")
    .sort((a, b) => a.start - b.start || b.end - a.end)) {
    const same = groups.find((g) => g.start === range.start && g.end === range.end);
    if (same) same.ids.push(range.conceptId);
    else if (!groups.some((g) => range.start < g.end && g.start < range.end))
      groups.push({ start: range.start, end: range.end, ids: [range.conceptId] });
  }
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
      ...forms.flatMap((r) => [r.start, r.end]),
      ...groups.flatMap((g) => [g.start, g.end]),
      ...quotes.flatMap((q) => [q.start, q.end, q.contentStart, q.contentEnd]),
    ]),
  ].sort((a, b) => a - b);
  const pieces = cuts.slice(0, -1).flatMap((start, i) => {
    const end = cuts[i + 1],
      quote = quotes.find((q) => start >= q.start && start < q.end);
    if (quote && (start < quote.contentStart || start >= quote.contentEnd))
      return [];
    const covering = forms.filter((r) => start >= r.start && end <= r.end);
    const conceptIds = [...new Set(covering.map((r) => r.conceptId))];
    let content = (
      <GrammarInteractiveText
        text={sentence.text.slice(start, end)}
        contextText={sentence.text}
      />
    );
    if (quote)
      content = <strong className="inline-quoted-term">{content}</strong>;
    const range = covering[0];
    // A focused notion stays coloured; the other forms step back to plain text.
    const faded = !!focus && !conceptIds.includes(focus);
    return [
      {
        start,
        node: range ? (
          <mark
            key={i}
            data-concept={range.conceptId}
            data-concepts={conceptIds.join(" ")}
            title={conceptIds.map(label).join(" · ")}
            className={`${s.highlight} ${faded ? s.highlightFaded : ""}`}
            style={
              {
                "--concept": conceptColour(concepts, range.conceptId),
              } as CSSProperties
            }
          >
            {content}
          </mark>
        ) : (
          <Fragment key={i}>{content}</Fragment>
        ),
      },
    ];
  });
  const out: ReactNode[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const group = groups.find((g) => g.start === pieces[i].start);
    if (!group) {
      out.push(pieces[i].node);
      continue;
    }
    const inner: ReactNode[] = [];
    while (i < pieces.length && pieces[i].start < group.end) inner.push(pieces[i++].node);
    i--;
    const clause = group.ids.find((id) => roles.get(id) === "clause");
    const focused = !!focus && group.ids.includes(focus);
    out.push(
      <span
        key={`group-${group.start}`}
        className={`${s.clauseGroup} ${focused ? s.clauseFocused : ""}`}
        data-line={clause ? clauseStyle(roles, concepts, clause) : "none"}
        data-concepts={group.ids.join(" ")}
        title={group.ids.map(label).join(" · ")}
        style={
          {
            "--concept": conceptColour(concepts, focused ? focus! : clause || group.ids[0]),
          } as CSSProperties
        }
      >
        {inner}
      </span>,
    );
  }
  return <span className={s.sentenceText}>{out}</span>;
}
/** Meaning notes (hypothèse, condition ouverte) of a sentence, shown as tags. */
export function MeaningTags({
  sentence,
  concepts,
  exclude,
}: {
  sentence: LabSentence;
  concepts: LabPlan["concepts"];
  exclude?: string;
}) {
  const display = useContext(ConceptDisplay);
  const roles = display.roles || conceptRoles([sentence], concepts);
  const ids = [
    ...new Set(
      sentence.annotations
        .map((a) => a.conceptId)
        .filter((id) => roles.get(id) === "meaning" && id !== exclude),
    ),
  ];
  if (!ids.length) return null;
  return (
    <span className={s.meaningTags}>
      {ids.map((id) => (
        <span
          key={id}
          className={`${s.meaningTag} ${display.focus === id ? s.meaningFocused : ""}`}
          style={{ "--concept": conceptColour(concepts, id) } as CSSProperties}
        >
          {concepts.find((c) => c.id === id)?.label || id}
        </span>
      ))}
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
          <ControlButton
            variant="icon"
            size="inline"
            tooltip="Écouter la phrase"
            aria-label="Écouter la phrase"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await playFrenchAudio(sentence.text, { source: { title: "Laboratoire de grammaire" } });
              } catch (e) {
                setError(
                  e instanceof Error ? e.message : "Lecture impossible.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <ListenIcon size={iconSize.sm} />
          </ControlButton>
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
