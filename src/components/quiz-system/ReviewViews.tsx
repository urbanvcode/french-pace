// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { type ComponentType, type ReactNode } from "react";
import { CorrectIcon, PartialIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import type { AnalysisCompareRow, AnalysisVerdict } from "@/lib/quiz/answer-analysis";
import { French } from "./ChoiceQuestion";
import { BuildReview, ClassifyReview, GapTextReview, LegacyTypedReview, MatchReview, OrderReview, RepeatReview } from "./FormatReview";
import type { QuizVerdict } from "./quiz-session";
import type { ReviewBody } from "./results";
import s from "./QuizResults.module.css";

export type ReviewTone = "right" | "partial" | "wrong" | "plain";
export type ReviewBodyKind = ReviewBody["kind"];
export type ReviewViewProps<K extends ReviewBodyKind = ReviewBodyKind> = {
  body: Extract<ReviewBody, { kind: K }>;
  verdict: AnalysisVerdict;
  /** Words for an answer that isn't there: left empty, or not kept. They are never the same. */
  emptyLabel: string;
};
/** Each format's small view. A new format adds its data to `AnalysisBody` and its view here. */
export type ReviewViews = { [K in ReviewBodyKind]: ComponentType<ReviewViewProps<K>> };

const toneOfVerdict = (verdict: AnalysisVerdict): ReviewTone =>
  verdict === "correct" ? "right" : verdict === "partial" ? "partial" : verdict === "incorrect" ? "wrong" : "plain";

/** Results also know "not kept" and "no verdict". Neither is a mistake, so neither may read as one: `partial` draws no mark. */
const gradeVerdict = (verdict: AnalysisVerdict): QuizVerdict =>
  verdict === "correct" || verdict === "incorrect" ? verdict : "partial";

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
 * Your choice next to the right one. A right answer needs no second cell. An answer that isn't there
 * has no colour, because nothing can be said about it.
 */
function ChoiceView({ body, verdict, emptyLabel }: ReviewViewProps<"choice">) {
  const yours = body.options.find((option) => option.yours);
  const correct = body.options.find((option) => option.correct);
  const given = yours?.text ?? body.otherAnswer;
  const tone = toneOfVerdict(verdict);
  return (
    <div className={s.pair} data-single={tone === "right" || undefined}>
      <Cell
        label="Votre réponse"
        tone={given ? tone : "plain"}
        note={body.otherAnswer ? "Cette réponse ne figure pas parmi les options." : yours?.reason}
      >
        {given ? <French text={given} /> : <Quiet>{emptyLabel}</Quiet>}
      </Cell>
      {tone !== "right" && (
        <Cell label="Bonne réponse" tone={correct ? "right" : "plain"} note={correct?.reason}>
          {correct ? <French text={correct.text} /> : <Quiet>Non enregistrée</Quiet>}
        </Cell>
      )}
    </div>
  );
}

/*
 * The other formats are chunk 10.3's read-only views. Those take a question, an answer and a grade;
 * the results hold the stored attempt's analysis, so each view below only translates one into the
 * other. Nothing here reaches the page before the attempt is finished, keys included.
 */
const blankQuestion = { id: "", prompt: { text: "" } };

/** The analysis has already judged each row, kinder to case and spacing than an exact match. */
const givenOf = (row: AnalysisCompareRow) => (row.right && row.correct ? row.correct : row.yours);

function OrderView({ body, verdict, emptyLabel }: ReviewViewProps<"order">) {
  return (
    <OrderReview
      question={{ ...blankQuestion, kind: "order", items: body.correct }}
      answer={body.yours?.map((row) => row.id)}
      grade={{ verdict: gradeVerdict(verdict), correctOrder: body.correct.map((row) => row.id) }}
      emptyLabel={emptyLabel}
    />
  );
}

function PairsView({ body, verdict, emptyLabel }: ReviewViewProps<"pairs">) {
  const answer: Record<string, string> = {};
  for (const row of body.rows) {
    const given = givenOf(row);
    if (given) answer[row.label] = given;
  }
  const pairs = body.rows.flatMap((row) => (row.correct ? [{ left: row.label, right: row.correct }] : []));
  return (
    <MatchReview
      question={{
        ...blankQuestion,
        kind: "match",
        lefts: body.rows.map((row) => row.label),
        rights: [],
        leftLanguage: "fr",
        rightLanguage: "fr",
      }}
      answer={answer}
      grade={{ verdict: gradeVerdict(verdict), pairs }}
      emptyLabel={emptyLabel}
    />
  );
}

function ClassifyView({ body, verdict, emptyLabel }: ReviewViewProps<"classify">) {
  const labels = [...new Set(body.rows.flatMap((row) => [row.yours, row.correct]).filter((label): label is string => !!label))];
  const answer: Record<string, string> = {};
  const correctCategories: Record<string, string> = {};
  for (const row of body.rows) {
    const given = givenOf(row);
    if (given) answer[row.id] = given;
    if (row.correct) correctCategories[row.id] = row.correct;
  }
  return (
    <ClassifyReview
      question={{
        ...blankQuestion,
        kind: "classify",
        items: body.rows.map((row) => ({ id: row.id, text: row.label })),
        categories: labels.map((label) => ({ id: label, label })),
      }}
      answer={answer}
      grade={{ verdict: gradeVerdict(verdict), correctCategories }}
      emptyLabel={emptyLabel}
    />
  );
}

/** The text with what the learner put in each gap, then each gap on its own line. */
function GapsView({ body, verdict, emptyLabel }: ReviewViewProps<"gaps">) {
  const rightGap = (gap: (typeof body.gaps)[number]) => gap.options.some((option) => option.yours && option.correct);
  const answer: Record<string, number> = {};
  const correct: Record<string, number> = {};
  for (const gap of body.gaps) {
    const given = gap.options.findIndex((option) => option.yours);
    const key = gap.options.findIndex((option) => option.correct);
    if (given >= 0) answer[gap.id] = given;
    if (key >= 0) correct[gap.id] = key;
  }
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
      <GapTextReview
        question={{
          ...blankQuestion,
          kind: "gapText",
          turns: [],
          gaps: body.gaps.map((gap) => ({ id: gap.id, options: gap.options.map((option) => option.text) })),
        }}
        answer={answer}
        grade={{ verdict: gradeVerdict(verdict), correct }}
        emptyLabel={emptyLabel}
      />
    </div>
  );
}

/** A built sentence, or an old typed answer. Other accepted wordings follow, if there are any. */
function SentenceView({ body, verdict, emptyLabel }: ReviewViewProps<"sentence">) {
  const others = body.others.filter((other) => other !== body.yours);
  const grade = gradeVerdict(verdict);
  return (
    <div className={s.stack}>
      {body.built ? (
        <BuildReview
          question={{ ...blankQuestion, kind: "build", tokens: body.yours ? [body.yours] : [] }}
          answer={body.yours ? [0] : undefined}
          grade={{ verdict: grade, ...(body.expected ? { answer: body.expected } : {}) }}
          emptyLabel={emptyLabel}
        />
      ) : (
        <LegacyTypedReview
          question={{ ...blankQuestion, kind: "legacyTyped" }}
          answer={body.yours ?? undefined}
          grade={{ verdict: grade, ...(body.expected ? { expectedAnswer: body.expected } : {}) }}
          compare={body.compared}
          emptyLabel={emptyLabel}
        />
      )}
      {others.length > 0 && (
        <div lang="fr" className={s.quiet}>
          {others.length > 1 ? "Aussi acceptées" : "Aussi acceptée"} : {others.join(" · ")}
        </div>
      )}
    </div>
  );
}

function RepeatView({ body, verdict, emptyLabel }: ReviewViewProps<"repeat">) {
  return (
    <RepeatReview
      question={{ ...blankQuestion, kind: "repeat", audioText: body.text }}
      answer={verdict === "correct"}
      emptyLabel={emptyLabel}
    />
  );
}

/** How well a card came back, then the card. A rating isn't right or wrong, so neither cell has a colour. */
function FlashcardView({ body, emptyLabel }: ReviewViewProps<"flashcard">) {
  return (
    <div className={s.stack}>
      <div className={s.pair}>
        <Cell label="Votre rappel" tone="plain">
          {body.recall ?? <Quiet>{emptyLabel}</Quiet>}
        </Cell>
        <Cell label="Réponse" tone="plain">
          {body.back ?? <Quiet>Non enregistrée</Quiet>}
        </Cell>
      </div>
      {body.context && (
        <div lang="fr" className={s.quiet}>
          <French text={body.context} />
        </div>
      )}
      {body.notes && <div className={s.quiet}>{body.notes}</div>}
    </div>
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
  flashcard: FlashcardView,
  unreadable: UnreadableView,
};
