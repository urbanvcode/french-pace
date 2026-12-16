// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { Fragment, type ReactNode } from "react";
import PracticeAnswerDiff from "@/components/PracticeAnswerDiff";
import FormatStem, { French, FormatFeedback, MarkIcon } from "./FormatStem";
import {
  classifyMark,
  gapMark,
  legacyBlankAnswers,
  matchMark,
  orderMarks,
  readableSentence,
  toStoredBuild,
  type BuildAnswer,
  type BuildGrade,
  type BuildQuestionData,
  type ClassifyAnswer,
  type ClassifyGrade,
  type ClassifyQuestionData,
  type FormatQuestionData,
  type GapTextAnswer,
  type GapTextGrade,
  type GapTextQuestionData,
  type ItemMark,
  type LegacyTypedAnswer,
  type LegacyTypedGrade,
  type LegacyTypedQuestionData,
  type MatchAnswer,
  type MatchGrade,
  type MatchQuestionData,
  type OrderAnswer,
  type OrderGrade,
  type OrderQuestionData,
  type RepeatAnswer,
  type RepeatGrade,
  type RepeatQuestionData,
} from "./formats";
import type { QuizQuestionContext } from "./QuizShell";
import s from "./FormatQuestion.module.css";

/**
 * Read-only views of an answer next to the right one, one per format, for a results screen or a
 * review. They draw only what they are given: the learner's answer and, from the grade, the right
 * one. Nothing here changes an answer, and none needs the shell.
 */

/** One line of a review: what was asked, the learner's answer with its mark, and the right one. */
function Line({ mark, label, children, right }: { mark: ItemMark; label?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <li className={s.reviewLine} data-state={mark === "none" ? "idle" : mark}>
      <span className={s.reviewMark}>
        <MarkIcon mark={mark} />
      </span>
      <div className={s.reviewBody}>
        {label && <span className={s.reviewLabel}>{label}</span>}
        <div className={s.reviewPair} data-single={!right || undefined}>
          <span className={s.reviewAnswer} data-review-answer>
            <span className={s.reviewWho}>Votre réponse</span>
            {children}
          </span>
          {right && (
            <span className={s.reviewRight} data-review-right>
              <span className={s.reviewWho}>Bonne réponse</span>
              {right}
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

/** How a missing answer is worded. A results screen also has answers that weren't kept, which are not blank ones. */
type EmptyLabel = { emptyLabel?: string };
const None = ({ label = "Sans réponse" }: { label?: string }) => <span className={s.reviewNone}>{label}</span>;
const fr = (text: string, context?: string) => (
  <span lang="fr">
    <French text={text} context={context} />
  </span>
);

export function OrderReview({ question, answer, grade, emptyLabel }: { question: OrderQuestionData; answer: OrderAnswer | undefined; grade: OrderGrade | null } & EmptyLabel) {
  const text = new Map(question.items.map((item) => [item.id, item.text]));
  const marks = orderMarks(answer, grade?.correctOrder);
  return (
    <ol className={s.reviewList} data-review="order">
      {question.items.map((_, index) => {
        const id = answer?.[index];
        const right = grade?.correctOrder?.[index];
        const mark = marks[index] ?? "none";
        return (
          <Line key={index} mark={answer ? mark : "none"} label={`Position ${index + 1}`} right={mark !== "right" && right ? fr(text.get(right) ?? "") : undefined}>
            {id ? fr(text.get(id) ?? "") : <None label={emptyLabel} />}
          </Line>
        );
      })}
    </ol>
  );
}

export function ClassifyReview({ question, answer, grade, emptyLabel }: { question: ClassifyQuestionData; answer: ClassifyAnswer | undefined; grade: ClassifyGrade | null } & EmptyLabel) {
  const label = (id: string | undefined) => question.categories.find((category) => category.id === id)?.label;
  return (
    <ul className={s.reviewList} data-review="classify">
      {question.items.map((item) => {
        const mark = classifyMark(item.id, answer, grade?.correctCategories);
        return (
          <Line key={item.id} mark={mark} label={fr(item.text)} right={mark !== "right" ? label(grade?.correctCategories?.[item.id]) : undefined}>
            {answer?.[item.id] ? label(answer[item.id]) : <None label={emptyLabel} />}
          </Line>
        );
      })}
    </ul>
  );
}

export function MatchReview({ question, answer, grade, emptyLabel }: { question: MatchQuestionData; answer: MatchAnswer | undefined; grade: MatchGrade | null } & EmptyLabel) {
  const french = (side: "fr" | "en", text: string) => (side === "fr" ? fr(text) : text);
  return (
    <ul className={s.reviewList} data-review="match">
      {question.lefts.map((left) => {
        const mark = matchMark(left, answer, grade?.pairs);
        const expected = grade?.pairs?.find((pair) => pair.left === left)?.right;
        return (
          <Line key={left} mark={mark} label={french(question.leftLanguage, left)} right={mark !== "right" && expected ? french(question.rightLanguage, expected) : undefined}>
            {answer?.[left] ? french(question.rightLanguage, answer[left]) : <None label={emptyLabel} />}
          </Line>
        );
      })}
    </ul>
  );
}

export function GapTextReview({ question, answer, grade, emptyLabel }: { question: GapTextQuestionData; answer: GapTextAnswer | undefined; grade: GapTextGrade | null } & EmptyLabel) {
  return (
    <ul className={s.reviewList} data-review="gapText">
      {question.gaps.map((gap, index) => {
        const mark = gapMark(gap.id, answer, grade?.correct);
        const right = grade?.correct?.[gap.id];
        return (
          <Line key={gap.id} mark={mark} label={`Lacune ${index + 1}`} right={mark !== "right" && right !== undefined ? fr(gap.options[right]) : undefined}>
            {answer?.[gap.id] !== undefined ? fr(gap.options[answer[gap.id]]) : <None label={emptyLabel} />}
          </Line>
        );
      })}
    </ul>
  );
}

export function BuildReview({ question, answer, grade, emptyLabel }: { question: BuildQuestionData; answer: BuildAnswer | undefined; grade: BuildGrade | null } & EmptyLabel) {
  const text = answer?.length ? readableSentence(toStoredBuild(question, answer)) : "";
  const expected = grade?.verdict && grade.verdict !== "correct" && grade.answer;
  return (
    <ul className={s.reviewList} data-review="build">
      <Line mark={!grade || !text ? "none" : grade.verdict === "correct" ? "right" : grade.verdict === "incorrect" ? "wrong" : "none"} right={expected ? fr(expected) : undefined}>
        {text ? (
          <span lang="fr">{text}</span>
        ) : (
          <None label={emptyLabel} />
        )}
      </Line>
    </ul>
  );
}

export function RepeatReview({ question, answer, emptyLabel }: { question: RepeatQuestionData; answer: RepeatAnswer | undefined; grade?: RepeatGrade | null } & EmptyLabel) {
  return (
    <ul className={s.reviewList} data-review="repeat">
      <Line mark={answer ? "right" : "none"} label={fr(question.audioText)}>
        {answer ? "Phrase répétée à voix haute" : <None label={emptyLabel} />}
      </Line>
    </ul>
  );
}

/** The old typed answer, readable: the learner's words, with the right ones beside them if known. */
export function LegacyTypedReview({
  question,
  answer,
  grade,
  emptyLabel,
  compare = true,
}: {
  question: LegacyTypedQuestionData;
  answer: LegacyTypedAnswer | undefined;
  grade: LegacyTypedGrade | null;
  /** Leave off when the two sentences have too little in common for a word-by-word mark to mean anything. */
  compare?: boolean;
} & EmptyLabel) {
  const typed = answer ?? "";
  if (question.sentenceTemplate && question.blankIds?.length) {
    const given = legacyBlankAnswers(typed);
    return (
      <ul className={s.reviewList} data-review="legacyTyped">
        {question.blankIds.map((id, index) => {
          const expected = grade?.blanks?.find((blank) => blank.id === id)?.expectedAnswer;
          const mark: ItemMark = expected === undefined || !given[id] ? "none" : given[id].trim() === expected ? "right" : "wrong";
          return (
            <Line key={id} mark={mark} label={`Lacune ${index + 1}`} right={mark !== "right" && expected !== undefined ? fr(expected) : undefined}>
              {given[id] ? (
                <span lang="fr">{mark === "wrong" ? <PracticeAnswerDiff submitted={given[id]} corrected={expected!} side="submitted" /> : given[id]}</span>
              ) : (
                <None label={emptyLabel} />
              )}
            </Line>
          );
        })}
      </ul>
    );
  }
  const expected = grade?.expectedAnswer;
  const mark: ItemMark = !grade || !typed.trim() ? "none" : grade.verdict === "correct" ? "right" : grade.verdict === "incorrect" ? "wrong" : "none";
  return (
    <ul className={s.reviewList} data-review="legacyTyped">
      <Line mark={mark} right={mark !== "right" && expected ? fr(expected) : undefined}>
        {typed.trim() ? (
          <span lang="fr" className={s.typedText}>
            {compare && mark !== "right" && expected ? <PracticeAnswerDiff submitted={typed} corrected={expected} side="submitted" /> : typed}
          </span>
        ) : (
          <None label={emptyLabel} />
        )}
      </Line>
    </ul>
  );
}

/** Every format's review behind one call, for a results screen that holds questions of any kind. */
export type FormatReviewInput =
  | { question: OrderQuestionData; answer: OrderAnswer | undefined; grade: OrderGrade | null }
  | { question: ClassifyQuestionData; answer: ClassifyAnswer | undefined; grade: ClassifyGrade | null }
  | { question: MatchQuestionData; answer: MatchAnswer | undefined; grade: MatchGrade | null }
  | { question: GapTextQuestionData; answer: GapTextAnswer | undefined; grade: GapTextGrade | null }
  | { question: BuildQuestionData; answer: BuildAnswer | undefined; grade: BuildGrade | null }
  | { question: RepeatQuestionData; answer: RepeatAnswer | undefined; grade: RepeatGrade | null }
  | { question: LegacyTypedQuestionData; answer: LegacyTypedAnswer | undefined; grade: LegacyTypedGrade | null };

export function FormatReview(input: FormatReviewInput) {
  switch (input.question.kind) {
    case "order":
      return <OrderReview {...(input as Extract<FormatReviewInput, { question: OrderQuestionData }>)} />;
    case "classify":
      return <ClassifyReview {...(input as Extract<FormatReviewInput, { question: ClassifyQuestionData }>)} />;
    case "match":
      return <MatchReview {...(input as Extract<FormatReviewInput, { question: MatchQuestionData }>)} />;
    case "gapText":
      return <GapTextReview {...(input as Extract<FormatReviewInput, { question: GapTextQuestionData }>)} />;
    case "build":
      return <BuildReview {...(input as Extract<FormatReviewInput, { question: BuildQuestionData }>)} />;
    case "repeat":
      return <RepeatReview {...(input as Extract<FormatReviewInput, { question: RepeatQuestionData }>)} />;
    case "legacyTyped":
      return <LegacyTypedReview {...(input as Extract<FormatReviewInput, { question: LegacyTypedQuestionData }>)} />;
  }
}

type LegacyContext = QuizQuestionContext<LegacyTypedQuestionData, LegacyTypedAnswer, LegacyTypedGrade>;

/**
 * An old typed question in the shell: the question and the typed answer kept for it. The learner
 * can't answer it, so it is for review only; `grade` brings the right answer once it exists.
 */
export function LegacyTypedQuestion({
  question,
  answer,
  grade,
  assist = true,
  englishAtStart = false,
}: Pick<LegacyContext, "question" | "answer" | "grade"> & { assist?: boolean; englishAtStart?: boolean }) {
  return (
    <div className={s.question} data-format="legacyTyped">
      <FormatStem prompt={question.prompt} assist={assist} englishAtStart={englishAtStart} />
      {question.sentenceTemplate && (
        <p lang="fr" className={s.sentence} data-legacy-template>
          {question.sentenceTemplate.split(/(\{\{[a-zA-Z0-9_-]+\}\})/g).map((part, index) => {
            const id = part.match(/^\{\{([a-zA-Z0-9_-]+)\}\}$/)?.[1];
            if (!id) return <Fragment key={index}>{part}</Fragment>;
            return (
              <span key={index} className={s.blank} role="img" aria-label={`Lacune ${(question.blankIds?.indexOf(id) ?? 0) + 1}`} />
            );
          })}
        </p>
      )}
      <p className={s.legacyNote}>Question à réponse écrite : seules les réponses déjà enregistrées se relisent ici.</p>
      <LegacyTypedReview question={question} answer={answer} grade={grade} />
    </div>
  );
}

export function LegacyTypedFeedback({ grade, answer, assist = true }: { grade: LegacyTypedGrade; answer: LegacyTypedAnswer | undefined; assist?: boolean }) {
  return <FormatFeedback grade={grade} answered={!!answer?.trim()} assist={assist} />;
}
