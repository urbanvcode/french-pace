// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  formatIsAnswered,
  fromStoredBuild,
  fromStoredClassify,
  fromStoredGapText,
  fromStoredMatch,
  fromStoredOrder,
  fromStoredRepeat,
  toStoredBuild,
  toStoredClassify,
  toStoredGapText,
  toStoredMatch,
  toStoredOrder,
  toStoredRepeat,
  type BuildAnswer,
  type ClassifyAnswer,
  type FormatAnswer,
  type FormatGrade,
  type FormatPrompt,
  type FormatQuestionData,
  type GapTextAnswer,
  type GapTextQuestionData,
  type MatchAnswer,
  type OrderAnswer,
  type RepeatAnswer,
} from "@/components/quiz-system/formats";
import type { ChoiceAnswer, ChoiceGrade, ChoiceQuestionData } from "@/components/quiz-system/choice";

/**
 * A scheduled activity's questions on the quiz shell. The server sends public questions with answers
 * as strings; the shell's renderers take typed data and answers. Everything between the two lives
 * here, with no React and no fetch. Nothing here knows a key: a key only arrives with a grade.
 */
export type PublicActivityQuestion = {
  id?: string;
  question: string;
  questionEnglish?: string;
  instruction?: string;
  sourceText?: string;
  errorSpan?: string;
  section?: string;
  options?: string[];
  optionsEnglish?: string[];
  responseType?: string;
  audioText?: string;
  hint?: string;
  matchLeft?: string[];
  matchRight?: string[];
  matchLeftLanguage?: "fr" | "en";
  matchRightLanguage?: "fr" | "en";
  tokens?: string[];
  turns?: GapTextQuestionData["turns"];
  gaps?: { id: string; options: string[] }[];
  speakerNames?: GapTextQuestionData["speakerNames"];
  textLayout?: GapTextQuestionData["layout"];
  textTitle?: string;
  sentenceTemplate?: string;
  blanks?: { id: string }[];
  task?:
    | { kind: "chronology"; items: { id: string; text: string }[] }
    | { kind: "classification"; items: { id: string; text: string }[]; categories?: { id: string; label: string }[] };
};

export type ActivityChoiceQuestion = ChoiceQuestionData & { kind: "choice" };
export type ActivityQuizQuestion = ActivityChoiceQuestion | FormatQuestionData;
export type ActivityQuizAnswer = ChoiceAnswer | FormatAnswer;
export type ActivityQuizGrade = ChoiceGrade | FormatGrade;

/** An old question with no id still needs a stable one, or its answer and its mix can't be found again. */
export const activityQuestionId = (question: PublicActivityQuestion, index: number) => question.id || `q${index}`;

function promptOf(question: PublicActivityQuestion): FormatPrompt & { errorSpan?: string } {
  return {
    text: question.question,
    ...(question.questionEnglish ? { textEnglish: question.questionEnglish } : {}),
    ...(question.instruction ? { instruction: question.instruction } : {}),
    ...(question.sourceText ? { sourceText: question.sourceText } : {}),
    ...(question.errorSpan ? { errorSpan: question.errorSpan } : {}),
    ...(question.section ? { section: question.section } : {}),
  };
}

/** A question that doesn't say its meanings' language arrives as English: French ones show by its accents or small words. */
const looksFrench = (texts: readonly string[]) =>
  texts.length > 0 && texts.filter((text) => /[àâçéèêëîïôùûœ]|\b(?:un|une|des|du|le|la|les|qui|dans|avec|ne|pas|est)\b|\b[ld]['’]/iu.test(text)).length > texts.length / 2;

/** The server's public question as the shell's. Its order and match mixes are kept, so nothing moves under the learner. */
export function toActivityQuizQuestion(
  question: PublicActivityQuestion,
  index: number,
  options: { parallelOptions?: boolean } = {},
): ActivityQuizQuestion {
  const id = activityQuestionId(question, index);
  const prompt = promptOf(question);
  if (question.task?.kind === "chronology") return { id, kind: "order", prompt, items: question.task.items };
  if (question.task?.kind === "classification")
    return { id, kind: "classify", prompt, items: question.task.items, categories: question.task.categories ?? [] };
  switch (question.responseType ?? "choice") {
    case "choice":
      if ((question.options?.length ?? 0) >= 2)
        return {
          id,
          kind: "choice",
          prompt,
          options: question.options!,
          ...(question.optionsEnglish?.length ? { optionsEnglish: question.optionsEnglish } : {}),
          ...(question.audioText ? { audioText: question.audioText } : {}),
          ...(question.hint ? { hint: question.hint } : {}),
          ...(options.parallelOptions ? { parallelOptions: true } : {}),
        };
      break;
    case "matching":
      return {
        id,
        kind: "match",
        prompt,
        lefts: question.matchLeft ?? [],
        rights: question.matchRight ?? [],
        leftLanguage: question.matchLeftLanguage ?? "fr",
        rightLanguage: looksFrench(question.matchRight ?? []) ? "fr" : (question.matchRightLanguage ?? "en"),
      };
    case "conversation":
      return {
        id,
        kind: "gapText",
        prompt,
        turns: question.turns ?? [],
        gaps: (question.gaps ?? []).map((gap) => ({ id: gap.id, options: gap.options })),
        ...(question.speakerNames ? { speakerNames: question.speakerNames } : {}),
        ...(question.textLayout ? { layout: question.textLayout } : {}),
        ...(question.textTitle ? { title: question.textTitle } : {}),
      };
    case "tiles":
      return {
        id,
        kind: "build",
        prompt,
        tokens: question.tokens ?? [],
        ...(question.audioText ? { audioText: question.audioText } : {}),
      };
    case "repeat":
      return { id, kind: "repeat", prompt, audioText: question.audioText ?? "" };
  }
  // `text` and `listening_gaps`, or anything unknown: there is no click form, so it can only be read.
  return {
    id,
    kind: "legacyTyped",
    prompt,
    ...(question.sentenceTemplate ? { sentenceTemplate: question.sentenceTemplate } : {}),
    ...(question.blanks?.length ? { blankIds: question.blanks.map((blank) => blank.id) } : {}),
  };
}

/** A stored answer as the renderer's, or undefined when it can't be read as one. */
export function answerFromStored(question: ActivityQuizQuestion, text: string | undefined): ActivityQuizAnswer | undefined {
  if (!text) return undefined;
  switch (question.kind) {
    case "choice": {
      const exact = question.options.indexOf(text);
      const index = exact >= 0 ? exact : question.options.findIndex((option) => option.trim() === text.trim());
      return index >= 0 ? index : undefined;
    }
    case "order":
      return fromStoredOrder(question, text);
    case "classify":
      return fromStoredClassify(question, text);
    case "match":
      return fromStoredMatch(question, text);
    case "gapText":
      return fromStoredGapText(question, text);
    case "build": {
      const tiles = fromStoredBuild(question, text);
      return tiles.length ? tiles : undefined;
    }
    case "repeat":
      return fromStoredRepeat(text) || undefined;
    case "legacyTyped":
      return text;
  }
}

/** The renderer's answer as the string today's rows hold. */
export function answerToStored(question: ActivityQuizQuestion, answer: ActivityQuizAnswer): string {
  switch (question.kind) {
    case "choice":
      return question.options[answer as ChoiceAnswer] ?? "";
    case "order":
      return toStoredOrder(answer as OrderAnswer);
    case "classify":
      return toStoredClassify(answer as ClassifyAnswer);
    case "match":
      return toStoredMatch(question, answer as MatchAnswer);
    case "gapText":
      return toStoredGapText(question, answer as GapTextAnswer);
    case "build":
      return toStoredBuild(question, answer as BuildAnswer);
    case "repeat":
      return toStoredRepeat(answer as RepeatAnswer);
    case "legacyTyped":
      return answer as string;
  }
}

export function answersFromStored(questions: ActivityQuizQuestion[], stored: Record<string, string>) {
  const answers: Record<string, ActivityQuizAnswer> = {};
  for (const question of questions) {
    const answer = answerFromStored(question, stored[question.id]);
    if (answer !== undefined) answers[question.id] = answer;
  }
  return answers;
}

/** What to save. A stored answer the renderer couldn't read stays as it was, so opening a quiz can't lose it. */
export function responsesFor(
  questions: ActivityQuizQuestion[],
  answers: Record<string, ActivityQuizAnswer>,
  stored: Record<string, string>,
) {
  const responses = { ...stored };
  for (const question of questions) {
    const answer = answers[question.id];
    if (answer === undefined) continue;
    const text = answerToStored(question, answer);
    if (text) responses[question.id] = text;
    else delete responses[question.id];
  }
  return responses;
}

/** An old typed question has nothing left to answer, so it can't hold up the correction. */
export function activityIsAnswered(question: ActivityQuizQuestion, answer: ActivityQuizAnswer | undefined) {
  if (question.kind === "choice") return typeof answer === "number";
  if (question.kind === "legacyTyped") return true;
  return formatIsAnswered(question, answer as FormatAnswer | undefined);
}

/** Numbers pick an answer in a choice question only. */
export function activityKeyAnswer(question: ActivityQuizQuestion, number: number) {
  return question.kind === "choice" && number <= question.options.length ? number - 1 : undefined;
}

/** Where a learner was, kept in this browser only. */
export function readActivityView(text: string | null): { index: number; flags: string[] } {
  try {
    const view = JSON.parse(text || "null");
    return {
      index: Number.isInteger(view?.readingIndex) && view.readingIndex >= 0 ? view.readingIndex : 0,
      flags: Array.isArray(view?.flags) ? view.flags.filter((flag: unknown): flag is string => typeof flag === "string") : [],
    };
  } catch {
    return { index: 0, flags: [] };
  }
}

export const activityDraftKey = (attemptId: string) => `frenchprep:activity-draft:${attemptId}`;
export const activityViewKey = (attemptId: string) => `frenchprep:activity-view:${attemptId}`;

/** A local draft, or null when it can't be read. Only strings under a known question count. */
export function readActivityDraft(text: string | null, questions: ActivityQuizQuestion[]): Record<string, string> | null {
  try {
    const draft = JSON.parse(text || "null");
    if (!draft || typeof draft !== "object" || Array.isArray(draft)) return null;
    const known = new Set(questions.map((question) => question.id));
    return Object.fromEntries(
      Object.entries(draft).filter((entry): entry is [string, string] => known.has(entry[0]) && typeof entry[1] === "string"),
    );
  } catch {
    return null;
  }
}
