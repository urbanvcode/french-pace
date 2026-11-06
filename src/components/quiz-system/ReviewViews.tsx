"use client";

import { Fragment, type ComponentType, type ReactNode } from "react";
import { CorrectIcon, PartialIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import { answerWordDiff } from "@/lib/answer-diff";
import type { AnalysisBody, AnalysisCompareRow, AnalysisVerdict } from "@/lib/quiz/answer-analysis";
import { splitAtRanges, type TextRange } from "@/lib/text-ranges";
import { French } from "./ChoiceQuestion";
import s from "./QuizResults.module.css";

export type ReviewTone = "right" | "partial" | "wrong" | "plain";
export type ReviewBodyKind = AnalysisBody["kind"];
export type ReviewViewProps<K extends ReviewBodyKind = ReviewBodyKind> = {
  body: Extract<AnalysisBody, { kind: K }>;
  verdict: AnalysisVerdict;
  /** Words for an answer that isn't there: left empty, or not kept. They are never the same. */
  emptyLabel: string;
};
/** Each format's small view. A new format adds its data to `AnalysisBody` and its view here. */
export type ReviewViews = { [K in ReviewBodyKind]: ComponentType<ReviewViewProps<K>> };

const toneOfVerdict = (verdict: AnalysisVerdict): ReviewTone =>
  verdict === "correct" ? "right" : verdict === "partial" ? "partial" : verdict === "incorrect" ? "wrong" : "plain";

function ToneIcon({ tone }: { tone: ReviewTone }) {
  if (tone === "right") return <CorrectIcon size={iconSize.sm} aria-hidden="true" />;
  if (tone === "partial") return <PartialIcon size={iconSize.sm} aria-hidden="true" />;
  if (tone === "wrong") return <WrongIcon size={iconSize.sm} aria-hidden="true" />;
  return null;
}

function Cell({
  label,
  tone,
  note,
  children,
}: {
  label: string;
  tone: ReviewTone;
  note?: string | null;
  children: ReactNode;
}) {
  return (
    <div className={s.cell} data-tone={tone} data-review-cell={label}>
      <span className={s.cellLabel}>{label}</span>
      <span className={s.cellValue}>
        <ToneIcon tone={tone} />
        <span lang="fr" className={s.cellText}>
          {children}
        </span>
      </span>
      {note && (
        <span lang="fr" className={s.cellNote}>
          <French text={note} />
        </span>
      )}
    </div>
  );
}

const Quiet = ({ children }: { children: ReactNode }) => <span className={s.quiet}>{children}</span>;

/**
 * Your answer next to the right one. A right answer needs no second cell. An answer that isn't there
 * has no colour, because nothing can be said about it.
 */
function Pair({
  yours,
  correct,
  tone,
  emptyLabel,
  yoursLabel = "Votre réponse",
  correctLabel = "Bonne réponse",
  yoursNote,
  correctNote,
}: {
  yours: ReactNode | null;
  correct: ReactNode | null;
  tone: ReviewTone;
  emptyLabel: string;
  yoursLabel?: string;
  correctLabel?: string;
  yoursNote?: string | null;
  correctNote?: string | null;
}) {
  return (
    <div className={s.pair} data-single={tone === "right" || undefined}>
      <Cell label={yoursLabel} tone={yours === null ? "plain" : tone} note={yoursNote}>
        {yours ?? <Quiet>{emptyLabel}</Quiet>}
      </Cell>
      {tone !== "right" && (
        <Cell label={correctLabel} tone={correct === null ? "plain" : "right"} note={correctNote}>
          {correct ?? <Quiet>Non enregistrée</Quiet>}
        </Cell>
      )}
    </div>
  );
}

function ChoiceView({ body, verdict, emptyLabel }: ReviewViewProps<"choice">) {
  const yours = body.options.find((option) => option.yours);
  const correct = body.options.find((option) => option.correct);
  const given = yours?.text ?? body.otherAnswer;
  return (
    <Pair
      yours={given ? <French text={given} /> : null}
      correct={correct ? <French text={correct.text} /> : null}
      tone={toneOfVerdict(verdict)}
      emptyLabel={emptyLabel}
      yoursNote={body.otherAnswer ? "Cette réponse ne figure pas parmi les options." : yours?.reason}
      correctNote={correct?.reason}
    />
  );
}

function CompareRows({
  rows,
  name,
  yoursLabel,
  correctLabel,
  emptyLabel,
}: {
  rows: AnalysisCompareRow[];
  name: string;
  yoursLabel?: string;
  correctLabel?: string;
  emptyLabel: string;
}) {
  return (
    <ul className={s.rows} aria-label={name}>
      {rows.map((row) => (
        <li key={row.id} className={s.row}>
          <div lang="fr" className={s.rowLabel}>
            <French text={row.label} />
          </div>
          <Pair
            yours={row.yours ? <French text={row.yours} /> : null}
            correct={row.correct ? <French text={row.correct} /> : null}
            tone={row.right === true ? "right" : row.right === false ? "wrong" : "plain"}
            emptyLabel={emptyLabel}
            yoursLabel={yoursLabel}
            correctLabel={correctLabel}
          />
        </li>
      ))}
    </ul>
  );
}

function PairsView({ body, emptyLabel }: ReviewViewProps<"pairs">) {
  return <CompareRows rows={body.rows} name={body.labelTitle} emptyLabel={emptyLabel} />;
}

function ClassifyView({ body, emptyLabel }: ReviewViewProps<"classify">) {
  return (
    <CompareRows
      rows={body.rows}
      name="Classement"
      yoursLabel="Votre catégorie"
      correctLabel="Bonne catégorie"
      emptyLabel={emptyLabel}
    />
  );
}

/** The text with what the learner put in each gap, then the gaps that weren't right. */
function GapsView({ body, emptyLabel }: ReviewViewProps<"gaps">) {
  const rightGap = (gap: (typeof body.gaps)[number]) => gap.options.some((option) => option.yours && option.correct);
  const toFix = body.gaps.filter((gap) => !rightGap(gap));
  return (
    <div className={s.stack}>
      <div lang="fr" className={s.passage}>
        {body.passage.map((turn, turnIndex) => (
          <p key={turnIndex} className={s.passageTurn}>
            {turn.speaker && <span className={s.speaker}>{turn.speaker}</span>}
            <span>
              {turn.parts.map((part, partIndex) => {
                if ("text" in part) return <French key={partIndex} text={part.text} />;
                const gap = body.gaps.find((entry) => entry.id === part.gapId);
                const tone: ReviewTone = !gap?.yours ? "plain" : rightGap(gap) ? "right" : "wrong";
                return (
                  <span key={partIndex} className={s.gapSlot} data-tone={tone} data-review-gap={gap?.id}>
                    <ToneIcon tone={tone} />
                    {gap?.yours ?? "…"}
                  </span>
                );
              })}
            </span>
          </p>
        ))}
      </div>
      {toFix.length > 0 && (
        <ul className={s.rows} aria-label="Lacunes à revoir">
          {toFix.map((gap) => (
            <li key={gap.id} className={s.row}>
              <div className={s.rowLabel}>{gap.label}</div>
              <Pair
                yours={gap.yours ? <French text={gap.yours} /> : null}
                correct={gap.correct ? <French text={gap.correct} /> : null}
                tone={gap.yours ? "wrong" : "plain"}
                emptyLabel={emptyLabel}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Marked({ text, ranges, tone }: { text: string; ranges: TextRange[]; tone: "wrong" | "right" }) {
  return splitAtRanges(text, ranges).map((piece, index) =>
    piece.marked ? (
      <mark key={index} className={s.diffMark} data-tone={tone}>
        {piece.text}
      </mark>
    ) : (
      <Fragment key={index}>{piece.text}</Fragment>
    ),
  );
}

/** A built sentence, or an old typed answer: the words that differ are struck and underlined. */
function SentenceView({ body, verdict, emptyLabel }: ReviewViewProps<"sentence">) {
  const tone = toneOfVerdict(verdict);
  const diff =
    tone !== "right" && body.compared && body.yours && body.expected
      ? answerWordDiff(body.yours, body.expected)
      : { submitted: [], corrected: [] };
  const others = body.others.filter((other) => other !== body.yours);
  return (
    <div className={s.stack}>
      <Pair
        yours={body.yours ? <Marked text={body.yours} ranges={diff.submitted} tone="wrong" /> : null}
        correct={body.expected ? <Marked text={body.expected} ranges={diff.corrected} tone="right" /> : null}
        tone={tone}
        emptyLabel={emptyLabel}
        correctLabel="Réponse attendue"
      />
      {others.length > 0 && (
        <div lang="fr" className={s.quiet}>
          {others.length > 1 ? "Aussi acceptées" : "Aussi acceptée"} : {others.join(" · ")}
        </div>
      )}
    </div>
  );
}

function OrderView({ body, verdict, emptyLabel }: ReviewViewProps<"order">) {
  const allRight = verdict === "correct" && body.yours;
  return (
    <div className={s.pair} data-single={allRight || undefined}>
      <div className={s.orderColumn}>
        <span className={s.cellLabel}>Votre ordre</span>
        {body.yours ? (
          <ol className={s.orderList}>
            {body.yours.map((row, index) => (
              <li key={row.id} className={s.orderRow} data-tone={row.right ? "right" : "wrong"}>
                <span className={s.orderKey}>{index + 1}</span>
                <span lang="fr" className={s.cellText}>
                  <French text={row.text} />
                </span>
                <ToneIcon tone={row.right ? "right" : "wrong"} />
                <span className="sr-only">{row.right ? "Bien placé" : "Mal placé"}</span>
              </li>
            ))}
          </ol>
        ) : (
          <Quiet>{emptyLabel}</Quiet>
        )}
      </div>
      {!allRight && (
        <div className={s.orderColumn}>
          <span className={s.cellLabel}>Le bon ordre</span>
          <ol className={s.orderList}>
            {body.correct.map((row, index) => (
              <li key={row.id} className={s.orderRow} data-tone="plain">
                <span className={s.orderKey}>{index + 1}</span>
                <span lang="fr" className={s.cellText}>
                  <French text={row.text} />
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function RepeatView({ body, verdict }: ReviewViewProps<"repeat">) {
  const tone = toneOfVerdict(verdict);
  return (
    <Cell label={tone === "right" ? "Phrase répétée" : "Phrase à répéter"} tone={tone}>
      <French text={body.text} />
    </Cell>
  );
}

const UnreadableView = () => null;

export const reviewViews: ReviewViews = {
  choice: ChoiceView,
  gaps: GapsView,
  pairs: PairsView,
  classify: ClassifyView,
  sentence: SentenceView,
  order: OrderView,
  repeat: RepeatView,
  unreadable: UnreadableView,
};
