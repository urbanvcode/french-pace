// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { Fragment } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import { JumpIcon, ReturnIcon, iconSize } from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import type { AnalysisBlock, AnalysisDocument, AnalysisEvidence, AnalysisQuestion } from "@/lib/quiz/answer-analysis";
import { mergeRanges, splitAtRanges, type NumberedRange, type TextRange } from "@/lib/text-ranges";
import { marksFrom, type EvidenceLinks } from "./AnalysisEvidenceMarks";
import s from "./AnswerAnalysis.module.css";

/** The saved words of a block, with the evidence marked and every word still open to the word card. */
export function MarkedText({
  text,
  ranges = [],
  marks = [],
  questionId,
  lit = [],
  onLight,
}: {
  text: string;
  /** Plain highlights, saved with the question. */
  ranges?: TextRange[];
  /** The analysis's quotes: each shows its number, and lights its step. */
  marks?: NumberedRange[];
  questionId?: string;
  lit?: number[];
  onLight?: (numbers: number[] | null) => void;
}) {
  const merged = mergeRanges([...ranges, ...marks]);
  let at = -1;
  return (
    <>
      {splitAtRanges(text, merged).map((piece, index) => {
        if (piece.marked) at++;
        const numbers = piece.marked ? merged[at].numbers : [];
        return piece.marked ? (
          <mark
            key={index}
            className={s.evidenceMark}
            data-evidence
            data-evidence-of={numbers.length ? questionId : undefined}
            data-evidence-numbers={numbers.join(" ") || undefined}
            data-lit={numbers.some((number) => lit.includes(number)) || undefined}
            onPointerEnter={numbers.length && onLight ? () => onLight(numbers) : undefined}
            onPointerLeave={numbers.length && onLight ? () => onLight(null) : undefined}
          >
            <InteractiveText text={piece.text} contextText={text} />
            {numbers.length > 0 && (
              <sup className={s.markNumber} aria-label={`Passage ${numbers.join(", ")}`}>
                {numbers.join(",")}
              </sup>
            )}
          </mark>
        ) : (
          <Fragment key={index}>
            <InteractiveText text={piece.text} contextText={text} />
          </Fragment>
        );
      })}
    </>
  );
}

const blockOf = (documents: AnalysisDocument[], evidence: AnalysisEvidence) => {
  const location = evidence.location;
  if (!location) return null;
  return documents.find((document) => document.id === location.documentId)?.blocks.find((block) => block.id === location.blockId) ?? null;
};

/** One question's evidence: the sentence it sits in, what it shows, and a way to the whole document. */
export function QuestionEvidence({
  question,
  documents,
  onJump,
}: {
  question: AnalysisQuestion;
  documents: AnalysisDocument[];
  onJump: (questionId: string, blockId: string) => void;
}) {
  if (!question.evidence.length)
    return question.documentIds.length && question.body.kind !== "unreadable" ? (
      <p className={s.quiet}>Aucun passage n’a été enregistré pour cette question.</p>
    ) : null;
  return (
    <section className={s.section} aria-label="Dans le document">
      <h3 className={s.sectionTitle}>Dans le document</h3>
      <ul className={s.evidenceList}>
        {question.evidence.map((evidence, index) => {
          const block = blockOf(documents, evidence);
          const location = evidence.location;
          return (
            <li key={index} className={s.evidenceItem}>
              {evidence.itemLabel && <span className={s.fieldLabel}>{evidence.itemLabel}</span>}
              {block && location ? (
                <p className={s.evidenceBlock}>
                  {block.speaker && <span className={s.speaker}>{block.speaker}</span>}
                  <span>
                    <MarkedText text={block.text} ranges={[location]} />
                  </span>
                </p>
              ) : (
                <>
                  <p className={s.evidenceBlock}>{evidence.quote}</p>
                  {question.documentIds.length > 0 && (
                    <p className={s.quiet}>Ce passage ne figure pas tel quel dans le document.</p>
                  )}
                </>
              )}
              {evidence.reasoning && (
                <p className={s.evidenceReason}>
                  <InteractiveText text={evidence.reasoning} />
                </p>
              )}
              {location && (
                <ControlButton
                  size="comfortable"
                  variant="quiet"
                  icon={<JumpIcon size={iconSize.md} aria-hidden="true" />}
                  data-evidence-jump={location.blockId}
                  onClick={() => onJump(question.id, location.blockId)}
                >
                  {location.turnNumber ? `Aller à la réplique ${location.turnNumber}` : "Voir dans le texte"}
                </ControlButton>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const blockDomId = (id: string) => `analysis-block-${id}`;

function DocumentBlock({
  block,
  index,
  dialogue,
  ranges,
  marks,
  links,
  jumped,
}: {
  block: AnalysisBlock;
  index: number;
  dialogue: boolean;
  ranges: TextRange[];
  marks: NumberedRange[];
  links: EvidenceLinks | null;
  jumped: boolean;
}) {
  return (
    <p
      id={blockDomId(block.id)}
      className={s.documentBlock}
      data-marked={ranges.length + marks.length > 0 || undefined}
      data-jumped={jumped || undefined}
      data-turn={dialogue ? index + 1 : undefined}
      tabIndex={-1}
    >
      {dialogue && (
        <span className={s.turnHead}>
          <span className={s.turnNumber}>{index + 1}</span>
          {block.speaker && <span className={s.speaker}>{block.speaker}</span>}
        </span>
      )}
      <span>
        <MarkedText text={block.text} ranges={ranges} marks={marks} questionId={links?.questionId} lit={links?.lit} onLight={links?.light} />
      </span>
    </p>
  );
}

/** The source beside the questions, with the active question's evidence marked in place. */
export default function AnalysisDocuments({
  documents,
  question,
  jumpedBlock,
  links,
  onReturn,
}: {
  documents: AnalysisDocument[];
  question: AnalysisQuestion | null;
  jumpedBlock: string | null;
  /** The active question's analysis, whose quotes are numbered here too. */
  links: EvidenceLinks | null;
  onReturn: () => void;
}) {
  const shown = question ? documents.filter((document) => question.documentIds.includes(document.id)) : documents;
  const rangesIn = (blockId: string) =>
    (question?.evidence ?? []).flatMap((evidence) =>
      evidence.location?.blockId === blockId ? [{ start: evidence.location.start, end: evidence.location.end }] : [],
    );
  return (
    <Surface as="aside" padding="regular" className={s.documents} aria-label="Le document" data-analysis-documents>
      <header className={s.documentsHead}>
        <h2 className={s.documentsTitle}>{shown.some((document) => document.kind === "dialogue") ? "Le dialogue" : "Le texte"}</h2>
        {question && <span className={s.quiet}>Question {question.number}</span>}
      </header>
      {jumpedBlock && question && (
        <ControlButton
          size="comfortable"
          variant="secondary"
          className={s.returnButton}
          icon={<ReturnIcon size={iconSize.md} aria-hidden="true" />}
          onClick={onReturn}
        >
          Revenir à la question {question.number}
        </ControlButton>
      )}
      {shown.map((document) => (
        <section key={document.id} className={s.document}>
          {document.title && <h3 className={s.documentTitle}>{document.title}</h3>}
          {document.blocks.map((block, index) => (
            <DocumentBlock
              key={block.id}
              block={block}
              index={index}
              dialogue={document.kind === "dialogue"}
              ranges={rangesIn(block.id)}
              marks={marksFrom(links?.evidence ?? [], (location) => location.target === "document" && location.blockId === block.id)}
              links={links}
              jumped={jumpedBlock === block.id}
            />
          ))}
        </section>
      ))}
    </Surface>
  );
}

/** Brings a block into view: inside the side panel where it scrolls on its own, else on the page. */
export function scrollToBlock(blockId: string) {
  const block = document.getElementById(blockDomId(blockId));
  if (!block) return;
  const panel = block.closest<HTMLElement>("[data-analysis-documents]");
  const behavior: ScrollBehavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  if (panel && getComputedStyle(panel).position === "sticky" && panel.scrollHeight > panel.clientHeight) {
    const offset = block.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
    panel.scrollTo({ top: offset - panel.clientHeight / 3, behavior });
  } else block.scrollIntoView({ block: "center", behavior });
  block.focus({ preventScroll: true });
}
