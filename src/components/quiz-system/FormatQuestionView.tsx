// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import BuildQuestion, { BuildFeedback } from "./BuildQuestion";
import ClassifyQuestion, { ClassifyFeedback } from "./ClassifyQuestion";
import { LegacyTypedFeedback, LegacyTypedQuestion } from "./FormatReview";
import GapTextQuestion, { GapTextFeedback } from "./GapTextQuestion";
import MatchQuestion, { MatchFeedback } from "./MatchQuestion";
import OrderQuestion, { OrderFeedback } from "./OrderQuestion";
import RepeatQuestion, { RepeatFeedback } from "./RepeatQuestion";
import type {
  BuildAnswer,
  BuildGrade,
  BuildQuestionData,
  ClassifyAnswer,
  ClassifyGrade,
  ClassifyQuestionData,
  FormatAnswer,
  FormatGrade,
  FormatQuestionData,
  GapTextAnswer,
  GapTextGrade,
  GapTextQuestionData,
  LegacyTypedAnswer,
  LegacyTypedGrade,
  LegacyTypedQuestionData,
  MatchAnswer,
  MatchGrade,
  MatchQuestionData,
  OrderAnswer,
  OrderGrade,
  OrderQuestionData,
  RepeatAnswer,
  RepeatGrade,
  RepeatQuestionData,
} from "./formats";
import type { QuizQuestionContext } from "./QuizShell";

type Context = QuizQuestionContext<FormatQuestionData, FormatAnswer, FormatGrade>;
type Options = { assist?: boolean; englishAtStart?: boolean };

/**
 * `renderQuestion` for a quiz that holds questions of several formats: it picks the renderer by the
 * question's `kind`. The shell is generic over one question, answer and grade type, so a mixed quiz
 * uses the unions from `formats.ts`; each renderer is still typed for its own format.
 */
export default function FormatQuestionView({ question, answer, setAnswer, locked, revealed, grade, assist, englishAtStart }: Context & Options) {
  const common = { locked, revealed, assist, englishAtStart };
  switch (question.kind) {
    case "order":
      return <OrderQuestion {...common} question={question as OrderQuestionData} answer={answer as OrderAnswer | undefined} setAnswer={setAnswer as (a: OrderAnswer) => void} grade={grade as OrderGrade | null} />;
    case "classify":
      return <ClassifyQuestion {...common} question={question as ClassifyQuestionData} answer={answer as ClassifyAnswer | undefined} setAnswer={setAnswer as (a: ClassifyAnswer) => void} grade={grade as ClassifyGrade | null} />;
    case "match":
      return <MatchQuestion {...common} question={question as MatchQuestionData} answer={answer as MatchAnswer | undefined} setAnswer={setAnswer as (a: MatchAnswer) => void} grade={grade as MatchGrade | null} />;
    case "gapText":
      return <GapTextQuestion {...common} question={question as GapTextQuestionData} answer={answer as GapTextAnswer | undefined} setAnswer={setAnswer as (a: GapTextAnswer) => void} grade={grade as GapTextGrade | null} />;
    case "build":
      return <BuildQuestion {...common} question={question as BuildQuestionData} answer={answer as BuildAnswer | undefined} setAnswer={setAnswer as (a: BuildAnswer) => void} grade={grade as BuildGrade | null} />;
    case "repeat":
      return <RepeatQuestion {...common} question={question as RepeatQuestionData} answer={answer as RepeatAnswer | undefined} setAnswer={setAnswer as (a: RepeatAnswer) => void} grade={grade as RepeatGrade | null} />;
    case "legacyTyped":
      return <LegacyTypedQuestion question={question as LegacyTypedQuestionData} answer={answer as LegacyTypedAnswer | undefined} grade={grade as LegacyTypedGrade | null} assist={assist} englishAtStart={englishAtStart} />;
  }
}

/** `renderFeedback` for the same mixed quiz. */
export function FormatFeedbackView({ question, answer, grade, assist }: { question: FormatQuestionData; answer: FormatAnswer | undefined; grade: FormatGrade; assist?: boolean }) {
  switch (question.kind) {
    case "order":
      return <OrderFeedback grade={grade as OrderGrade} answer={answer as OrderAnswer | undefined} assist={assist} />;
    case "classify":
      return <ClassifyFeedback grade={grade as ClassifyGrade} answer={answer as ClassifyAnswer | undefined} assist={assist} />;
    case "match":
      return <MatchFeedback grade={grade as MatchGrade} answer={answer as MatchAnswer | undefined} assist={assist} />;
    case "gapText":
      return <GapTextFeedback grade={grade as GapTextGrade} answer={answer as GapTextAnswer | undefined} assist={assist} />;
    case "build":
      return <BuildFeedback grade={grade as BuildGrade} answer={answer as BuildAnswer | undefined} assist={assist} />;
    case "repeat":
      return <RepeatFeedback grade={grade as RepeatGrade} answer={answer as RepeatAnswer | undefined} assist={assist} />;
    case "legacyTyped":
      return <LegacyTypedFeedback grade={grade as LegacyTypedGrade} answer={answer as LegacyTypedAnswer | undefined} assist={assist} />;
  }
}
