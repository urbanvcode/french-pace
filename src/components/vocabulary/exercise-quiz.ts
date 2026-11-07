import {
  answerToStored,
  toActivityQuizQuestion,
  type ActivityQuizAnswer,
  type ActivityQuizGrade,
  type ActivityQuizQuestion,
  type PublicActivityQuestion,
} from "@/components/flashcards/activity-quiz";
import { toReviewItem, type ReviewItem } from "@/components/quiz-system/results";
import { fromActivityQuestion, type ActivityQuestion } from "@/lib/quiz/activity-adapter";
import { analyseItem, type RawAnswer } from "@/lib/quiz/answer-analysis";
import { gradeOfItem } from "@/lib/schedule/activity-results";
import type { InteractiveQuestion } from "@/lib/interactive-practice";

/**
 * One generated word exercise on the quiz shell. The route sends an exercise with its answer in it, as
 * it always has; everything here keeps that answer out of the question the shell is given, and builds
 * the key from it only once the correction has come back. No React and no fetch.
 */
export type ExerciseChoice = { french: string; english: string };
export type Exercise = {
  sentenceTemplate?: string;
  blanks?: InteractiveQuestion["blanks"];
  turns?: InteractiveQuestion["turns"];
  gaps?: InteractiveQuestion["gaps"];
  matchLeftLanguage?: "fr" | "en";
  matchRightLanguage?: "fr" | "en";
  type: string;
  title: string;
  question: string;
  questionEnglish: string;
  choices: ExerciseChoice[];
  answer: string;
  answerEnglish: string;
  explanation: string;
  explanationEnglish: string;
  targetWord: string;
  hint: string;
  audioText: string;
  pairs?: { left: string; right: string }[];
};
export type Correction = {
  verdict: "correct" | "partial" | "incorrect";
  corrected: string;
  correctedEnglish: string;
  explanation: string;
  explanationEnglish: string;
  mistakes: { original: string; corrected: string; reason: string; reasonEnglish: string }[];
  naturalAlternative: string;
  naturalAlternativeEnglish: string;
};

export const exerciseQuestionId = "exercise";

/** Formats the learner can answer by clicking. Any other type is an old typed exercise, read only. */
export const choiceTypes = ["blank", "collocation", "connector", "paraphrase", "register", "dialogue_choice"] as const;
const clickTypes = [...choiceTypes, "order", "listen_order", "matching", "conversation_gaps", "listen_repeat"] as const;
export const isClickExercise = (exercise: Pick<Exercise, "type">) => (clickTypes as readonly string[]).includes(exercise.type);

const responseTypeOf = (type: string): InteractiveQuestion["responseType"] => {
  if ((choiceTypes as readonly string[]).includes(type)) return "choice";
  if (type === "order" || type === "listen_order") return "tiles";
  if (type === "matching") return "matching";
  if (type === "conversation_gaps") return "conversation";
  if (type === "listen_repeat") return "repeat";
  return "text";
};

/** The cards of a match, one place along from their clues, so none sits beside its own. */
const matchRights = (pairs: { right: string }[]) => [...pairs.slice(1), pairs[0]].map((pair) => pair.right);

/** What the exercise is called above its question: its kind and its word, once when they are the same. */
export const exerciseSection = (exercise: Exercise) =>
  exercise.targetWord && exercise.targetWord.trim().toLocaleLowerCase("fr") !== exercise.title.trim().toLocaleLowerCase("fr")
    ? `${exercise.title} · ${exercise.targetWord}`
    : exercise.title;

/** The public question: no answer, no explanation. */
function publicQuestion(exercise: Exercise): PublicActivityQuestion {
  const responseType = responseTypeOf(exercise.type);
  const hint = exercise.hint?.trim();
  return {
    id: exerciseQuestionId,
    question: exercise.question,
    ...(exercise.questionEnglish ? { questionEnglish: exercise.questionEnglish } : {}),
    section: exerciseSection(exercise),
    responseType,
    ...(responseType === "choice"
      ? {
          options: exercise.choices.map((choice) => choice.french),
          optionsEnglish: exercise.choices.map((choice) => choice.english),
          ...(hint ? { hint } : {}),
        }
      : {}),
    // Only a choice question has a hint button; the other formats keep the hint as their instruction.
    ...(responseType !== "choice" && hint ? { instruction: `Indice : ${hint}` } : {}),
    ...(["order", "listen_order", "listen_repeat"].includes(exercise.type) && exercise.audioText
      ? { audioText: exercise.audioText }
      : {}),
    ...(responseType === "tiles" ? { tokens: exercise.choices.map((choice) => choice.french) } : {}),
    ...(responseType === "matching" && exercise.pairs
      ? {
          matchLeft: exercise.pairs.map((pair) => pair.left),
          matchRight: matchRights(exercise.pairs),
          matchLeftLanguage: exercise.matchLeftLanguage ?? "fr",
          matchRightLanguage: exercise.matchRightLanguage ?? "en",
        }
      : {}),
    ...(responseType === "conversation"
      ? { turns: exercise.turns, gaps: exercise.gaps?.map(({ id, options }) => ({ id, options })) }
      : {}),
  };
}

/** The question the shell shows. An old typed exercise, or one that can't be read, can only be read. */
export function toExerciseQuestion(exercise: Exercise): ActivityQuizQuestion {
  if (!isClickExercise(exercise)) {
    return {
      id: exerciseQuestionId,
      kind: "legacyTyped",
      prompt: { text: exercise.question, ...(exercise.questionEnglish ? { textEnglish: exercise.questionEnglish } : {}), section: exerciseSection(exercise) },
    };
  }
  return toActivityQuizQuestion(publicQuestion(exercise), 0);
}

/** The exercise as the stored question the answer analysis reads, key included. Null when it can't be read. */
export function exerciseAsStored(exercise: Exercise) {
  const responseType = responseTypeOf(exercise.type);
  const correctIndex = exercise.choices.findIndex((choice) => choice.french === exercise.answer);
  const stored = {
    id: exerciseQuestionId,
    question: exercise.question,
    questionEnglish: exercise.questionEnglish,
    section: exerciseSection(exercise),
    responseType,
    options: responseType === "choice" ? exercise.choices.map((choice) => choice.french) : [],
    optionsEnglish: responseType === "choice" ? exercise.choices.map((choice) => choice.english) : undefined,
    correctIndex: correctIndex >= 0 ? correctIndex : 0,
    explanation: exercise.explanation,
    explanationEnglish: exercise.explanationEnglish,
    ...(responseType === "tiles"
      ? { tokens: exercise.choices.map((choice) => choice.french), expectedAnswer: exercise.answer }
      : {}),
    ...(exercise.audioText && ["order", "listen_order", "listen_repeat"].includes(exercise.type) ? { audioText: exercise.audioText } : {}),
    ...(responseType === "matching"
      ? { pairs: exercise.pairs, matchLeftLanguage: exercise.matchLeftLanguage, matchRightLanguage: exercise.matchRightLanguage }
      : {}),
    ...(responseType === "conversation" ? { turns: exercise.turns, gaps: exercise.gaps } : {}),
  } as unknown as ActivityQuestion;
  try {
    return fromActivityQuestion(stored);
  } catch {
    return null;
  }
}

/** The answer in the form `/api/vocabulary/exercise` has always taken. */
export const answerForRoute = (question: ActivityQuizQuestion, answer: ActivityQuizAnswer) => answerToStored(question, answer);

export type ExerciseOutcome = { grade: ActivityQuizGrade; review: ReviewItem | null };

/**
 * The grade of one correction, with the key of this format, and the review line for the results. The
 * correction's own explanation leads: it is the one that speaks of this answer.
 */
export function toExerciseOutcome(
  exercise: Exercise,
  question: ActivityQuizQuestion,
  answer: ActivityQuizAnswer,
  correction: Correction,
): ExerciseOutcome {
  const item = exerciseAsStored(exercise);
  const verdict = correction.verdict;
  const comment = correction.explanation?.trim() || undefined;
  const base = item ? gradeOfItem(item, { verdict, comment: comment ?? null }) : null;
  const grade = {
    ...(base ?? { verdict }),
    ...(correction.explanationEnglish?.trim() || exercise.explanationEnglish?.trim()
      ? { whyEnglish: correction.explanationEnglish?.trim() || exercise.explanationEnglish.trim() }
      : {}),
    ...(!base && comment ? { why: comment } : {}),
  } as ActivityQuizGrade;
  if (!item) return { grade, review: null };
  const text = answerForRoute(question, answer);
  const raw: RawAnswer = question.kind === "choice" ? { index: answer as number } : { text };
  try {
    const analysed = analyseItem({
      item,
      number: 1,
      raw,
      graded: verdict,
      stored: { verdict, explanation: comment, correction: correction.corrected },
    });
    return { grade, review: toReviewItem(analysed) };
  } catch {
    return { grade, review: null };
  }
}

/** Counts for the line above the screen, as before. */
const recognition = new Set([
  "blank",
  "collocation",
  "order",
  "connector",
  "paraphrase",
  "register",
  "dialogue_choice",
  "matching",
  "conversation_gaps",
  "listen_repeat",
  "listening_gaps",
  "listen_order",
]);
const production = new Set(["typed", "dialogue", "repair", "sentence", "listen", "translation", "transform"]);

export type ExerciseHistoryEntry = { targetWord: string; question: string; type?: string; verdict: Correction["verdict"] };

export function historyCounts(history: ExerciseHistoryEntry[]) {
  return {
    analysed: history.length,
    recognised: history.filter((entry) => recognition.has(entry.type || "") && entry.verdict !== "incorrect").length,
    produced: history.filter((entry) => production.has(entry.type || "") && entry.verdict !== "incorrect").length,
    toWork: history.filter((entry) => entry.verdict === "incorrect").length,
  };
}

export const historyKey = "frenchprep-exercise-history";
export const libraryKey = "frenchprep-exercise-library";
