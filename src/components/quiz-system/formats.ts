// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuizItemOf } from "@/lib/quiz/schema";
import type { QuizGradeBase, QuizQuestionBase } from "./quiz-session";

/**
 * The click-and-choose formats that sit beside the choice question: order, classify, match, gap
 * text, build, repeat, and the display of an old typed question. Each question type here has no
 * answer key, as in `choice.ts`: a key and its explanation only ever arrive in a grade, so no
 * screen can draw them early by mistake. The learner never types in any of these.
 *
 * Answers are small plain values the shell can save. `toStored…` and `fromStored…` turn them into
 * and out of the strings today's screens keep, so a screen that moves over can read its old rows.
 */

/** What every format may show above its work. */
export type FormatPrompt = {
  text: string;
  textEnglish?: string;
  instruction?: string;
  sourceText?: string;
  section?: string;
};

/** The part of a grade that explains the answer, the same in every format. */
type Why = { why?: string; whyEnglish?: string };

// ---------------------------------------------------------------------------------------------
// Order
// ---------------------------------------------------------------------------------------------

export type OrderQuestionData = QuizQuestionBase & {
  kind: "order";
  prompt: FormatPrompt;
  /** In the order they are first shown, already mixed. */
  items: { id: string; text: string }[];
};
/** The item ids, first to last. */
export type OrderAnswer = string[];
export type OrderGrade = QuizGradeBase &
  Why & {
    /** Left out while the learner may still try again. */
    correctOrder?: string[];
  };

// ---------------------------------------------------------------------------------------------
// Classify
// ---------------------------------------------------------------------------------------------

export type ClassifyQuestionData = QuizQuestionBase & {
  kind: "classify";
  prompt: FormatPrompt;
  items: { id: string; text: string }[];
  categories: { id: string; label: string }[];
};
/** Item id to category id. Items not yet placed are missing. */
export type ClassifyAnswer = Record<string, string>;
export type ClassifyGrade = QuizGradeBase & Why & { correctCategories?: Record<string, string> };

// ---------------------------------------------------------------------------------------------
// Match
// ---------------------------------------------------------------------------------------------

export type MatchQuestionData = QuizQuestionBase & {
  kind: "match";
  prompt: FormatPrompt;
  /** The clues, in order. */
  lefts: string[];
  /** The words to put with them, already mixed. */
  rights: string[];
  leftLanguage: "fr" | "en";
  rightLanguage: "fr" | "en";
};
/** Clue text to the word put with it. */
export type MatchAnswer = Record<string, string>;
export type MatchGrade = QuizGradeBase & Why & { pairs?: { left: string; right: string }[] };

// ---------------------------------------------------------------------------------------------
// Gap text
// ---------------------------------------------------------------------------------------------

export type GapTextQuestionData = QuizQuestionBase & {
  kind: "gapText";
  prompt: FormatPrompt;
  turns: { speaker: "A" | "B"; french: string; english: string }[];
  gaps: { id: string; options: string[] }[];
  speakerNames?: { A: string; B: string };
  layout?: "conversation" | "message" | "text";
  title?: string;
};
/** Gap id to the index of the option chosen for it. */
export type GapTextAnswer = Record<string, number>;
export type GapTextGrade = QuizGradeBase & Why & { correct?: Record<string, number> };

// ---------------------------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------------------------

export type BuildQuestionData = QuizQuestionBase & {
  kind: "build";
  prompt: FormatPrompt;
  /** The words and marks to use, already mixed. */
  tokens: string[];
  /** A sentence to hear and write down, when the exercise is a listening one. */
  audioText?: string;
};
/** Indexes into `tokens`, first to last. */
export type BuildAnswer = number[];
export type BuildGrade = QuizGradeBase & Why & { answer?: string };

// ---------------------------------------------------------------------------------------------
// Repeat
// ---------------------------------------------------------------------------------------------

export type RepeatQuestionData = QuizQuestionBase & {
  kind: "repeat";
  prompt: FormatPrompt;
  audioText: string;
};
/** True once the learner says they repeated it. Their speech isn't judged. */
export type RepeatAnswer = boolean;
export type RepeatGrade = QuizGradeBase & Why;

// ---------------------------------------------------------------------------------------------
// Legacy typed
// ---------------------------------------------------------------------------------------------

/** An old question that was answered by typing. Shown for reading only. */
export type LegacyTypedQuestionData = QuizQuestionBase & {
  kind: "legacyTyped";
  prompt: FormatPrompt;
  /** A listening gap fill: the sentence with `{{id}}` where each blank was. */
  sentenceTemplate?: string;
  blankIds?: string[];
};
/** The stored text: a word, a sentence, or for blanks `[{"id":"b1","answer":"…"}]`. */
export type LegacyTypedAnswer = string;
export type LegacyTypedGrade = QuizGradeBase &
  Why & {
    expectedAnswer?: string;
    acceptedAnswers?: string[];
    blanks?: { id: string; expectedAnswer: string }[];
  };

export type FormatQuestionData =
  | OrderQuestionData
  | ClassifyQuestionData
  | MatchQuestionData
  | GapTextQuestionData
  | BuildQuestionData
  | RepeatQuestionData
  | LegacyTypedQuestionData;
export type FormatKind = FormatQuestionData["kind"];

// ---------------------------------------------------------------------------------------------
// Public questions from stored ones
// ---------------------------------------------------------------------------------------------

function promptOf(item: { prompt: { text: string; textEnglish?: string; instruction?: string; sourceText?: string; section?: string } }): FormatPrompt {
  const { text, textEnglish, instruction, sourceText, section } = item.prompt;
  return {
    text,
    ...(textEnglish ? { textEnglish } : {}),
    ...(instruction ? { instruction } : {}),
    ...(sourceText ? { sourceText } : {}),
    ...(section ? { section } : {}),
  };
}

const seedOf = (seed: string) => [...seed].reduce((sum, character) => sum + character.charCodeAt(0), 0);

/**
 * Mixes a list the same way today's listening tasks do: a turn by the seed, then reversed, and
 * never left in the right order. The same seed always gives the same mix, so a restored attempt
 * shows what it showed before.
 */
export function mixItems<T extends { id: string }>(items: T[], seed: string, correctOrder?: string[]): T[] {
  if (items.length < 2) return [...items];
  const shift = seedOf(seed) % items.length;
  const mixed = items.slice(shift).concat(items.slice(0, shift)).reverse();
  if (correctOrder && mixed.every((item, index) => item.id === correctOrder[index])) mixed.push(mixed.shift()!);
  return mixed;
}

export function toOrderQuestion(item: QuizItemOf<"order">, id: string = item.id): OrderQuestionData {
  return {
    id,
    kind: "order",
    prompt: promptOf(item),
    items: mixItems(
      item.items.map(({ id: itemId, text }) => ({ id: itemId, text })),
      id,
      item.correctOrder,
    ),
  };
}

export function toClassifyQuestion(item: QuizItemOf<"classify">, id: string = item.id): ClassifyQuestionData {
  return {
    id,
    kind: "classify",
    prompt: promptOf(item),
    items: mixItems(
      item.items.map(({ id: itemId, text }) => ({ id: itemId, text })),
      id,
    ),
    categories: item.categories.map(({ id: categoryId, label }) => ({ id: categoryId, label })),
  };
}

export function toMatchQuestion(item: QuizItemOf<"match">, id: string = item.id): MatchQuestionData {
  const rights = item.pairs.map((pair) => pair.right);
  const mixed = mixItems(
    rights.map((right, index) => ({ id: String(index), right })),
    id,
    rights.map((_, index) => String(index)),
  ).map((entry) => entry.right);
  return {
    id,
    kind: "match",
    prompt: promptOf(item),
    lefts: item.pairs.map((pair) => pair.left),
    rights: mixed,
    leftLanguage: item.leftLanguage ?? "fr",
    rightLanguage: item.rightLanguage ?? "fr",
  };
}

export function toGapTextQuestion(item: QuizItemOf<"gapText">, id: string = item.id): GapTextQuestionData {
  return {
    id,
    kind: "gapText",
    prompt: promptOf(item),
    turns: item.turns.map(({ speaker, french, english }) => ({ speaker, french, english })),
    gaps: item.gaps.map((gap) => ({ id: gap.id, options: gap.options })),
    ...(item.speakerNames ? { speakerNames: item.speakerNames } : {}),
    ...(item.layout ? { layout: item.layout } : {}),
    ...(item.title ? { title: item.title } : {}),
  };
}

export function toBuildQuestion(item: QuizItemOf<"build">, id: string = item.id): BuildQuestionData {
  return {
    id,
    kind: "build",
    prompt: promptOf(item),
    tokens: item.tokens,
    ...(item.audioText ? { audioText: item.audioText } : {}),
  };
}

export function toRepeatQuestion(item: QuizItemOf<"repeat">, id: string = item.id): RepeatQuestionData {
  return { id, kind: "repeat", prompt: promptOf(item), audioText: item.audioText };
}

export function toLegacyTypedQuestion(item: QuizItemOf<"legacyTyped">, id: string = item.id): LegacyTypedQuestionData {
  const fields = item.source.fields;
  const template = typeof fields.sentenceTemplate === "string" ? fields.sentenceTemplate : undefined;
  const blanks = Array.isArray(fields.blanks) ? (fields.blanks as { id?: unknown }[]) : [];
  return {
    id,
    kind: "legacyTyped",
    prompt: promptOf(item),
    ...(template ? { sentenceTemplate: template } : {}),
    ...(blanks.length ? { blankIds: blanks.flatMap((blank) => (typeof blank.id === "string" ? [blank.id] : [])) } : {}),
  };
}

// ---------------------------------------------------------------------------------------------
// Answers: complete, and to and from the stored strings
// ---------------------------------------------------------------------------------------------

export const orderComplete = (question: OrderQuestionData, answer: OrderAnswer | undefined) =>
  Array.isArray(answer) && answer.length === question.items.length && new Set(answer).size === answer.length;
export const classifyComplete = (question: ClassifyQuestionData, answer: ClassifyAnswer | undefined) =>
  !!answer && question.items.every((item) => typeof answer[item.id] === "string");
export const matchComplete = (question: MatchQuestionData, answer: MatchAnswer | undefined) =>
  !!answer && question.lefts.every((left) => typeof answer[left] === "string");
export const gapTextComplete = (question: GapTextQuestionData, answer: GapTextAnswer | undefined) =>
  !!answer && question.gaps.every((gap) => Number.isInteger(answer[gap.id]));
export const buildComplete = (question: BuildQuestionData, answer: BuildAnswer | undefined) =>
  Array.isArray(answer) && answer.length === question.tokens.length;
export const repeatComplete = (_question: RepeatQuestionData, answer: RepeatAnswer | undefined) => answer === true;

/** The answer to start from when the learner hasn't moved anything: the order as first shown. */
export const initialOrder = (question: OrderQuestionData): OrderAnswer => question.items.map((item) => item.id);

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

export const toStoredOrder = (answer: OrderAnswer) => JSON.stringify({ order: answer });
export function fromStoredOrder(question: OrderQuestionData, text: string): OrderAnswer | undefined {
  const value = parseJson(text);
  const order = isRecord(value) ? value.order : undefined;
  if (!Array.isArray(order) || order.length !== question.items.length || new Set(order).size !== order.length) return undefined;
  return order.every((id) => question.items.some((item) => item.id === id)) ? (order as string[]) : undefined;
}

export const toStoredClassify = (answer: ClassifyAnswer) => JSON.stringify({ categories: answer });
export function fromStoredClassify(question: ClassifyQuestionData, text: string): ClassifyAnswer | undefined {
  const value = parseJson(text);
  const categories = isRecord(value) ? value.categories : undefined;
  if (!isRecord(categories)) return undefined;
  const entries = Object.entries(categories);
  const valid = entries.every(
    ([id, category]) =>
      question.items.some((item) => item.id === id) && question.categories.some((option) => option.id === category),
  );
  return valid ? (categories as ClassifyAnswer) : undefined;
}

export const toStoredMatch = (question: MatchQuestionData, answer: MatchAnswer) =>
  JSON.stringify(question.lefts.flatMap((left) => (answer[left] === undefined ? [] : [{ left, right: answer[left] }])));
export function fromStoredMatch(question: MatchQuestionData, text: string): MatchAnswer | undefined {
  const value = parseJson(text);
  if (!Array.isArray(value)) return undefined;
  const answer: MatchAnswer = {};
  for (const pair of value) {
    if (isRecord(pair) && typeof pair.left === "string" && typeof pair.right === "string")
      if (question.lefts.includes(pair.left) && question.rights.includes(pair.right)) answer[pair.left] = pair.right;
  }
  return answer;
}

/** Gap answers are stored as the option's text, as today's conversation answers are. */
export const toStoredGapText = (question: GapTextQuestionData, answer: GapTextAnswer) =>
  JSON.stringify(
    question.gaps.flatMap((gap) =>
      Number.isInteger(answer[gap.id]) && gap.options[answer[gap.id]] !== undefined
        ? [{ id: gap.id, answer: gap.options[answer[gap.id]] }]
        : [],
    ),
  );
export function fromStoredGapText(question: GapTextQuestionData, text: string): GapTextAnswer | undefined {
  const value = parseJson(text);
  if (!Array.isArray(value)) return undefined;
  const answer: GapTextAnswer = {};
  for (const gap of question.gaps) {
    const saved = value.find((entry) => isRecord(entry) && entry.id === gap.id);
    const index = isRecord(saved) && typeof saved.answer === "string" ? gap.options.indexOf(saved.answer) : -1;
    if (index >= 0) answer[gap.id] = index;
  }
  return answer;
}

/** The words as placed, read plainly: a comma or a full stop sits against the word before it. */
export const readableSentence = (text: string) => text.replace(/\s+([,.])/g, "$1");

export const toStoredBuild = (question: BuildQuestionData, answer: BuildAnswer) =>
  answer.map((index) => question.tokens[index]).join(" ");

/**
 * The tiles that make a stored sentence, found by trying each unused tile that starts what is left.
 * A budget stops a sentence with many repeated words from searching for ever.
 */
export function restoreTiles(tokens: string[], value: string): number[] {
  let budget = 5000;
  function visit(rest: string, used: number[]): number[] | null {
    if (!rest) return used;
    if (--budget <= 0) return null;
    for (let i = 0; i < tokens.length; i++) {
      if (used.includes(i)) continue;
      if (rest === tokens[i]) return [...used, i];
      if (rest.startsWith(tokens[i] + " ")) {
        const found = visit(rest.slice(tokens[i].length + 1), [...used, i]);
        if (found) return found;
      }
    }
    return null;
  }
  return visit(value, []) || [];
}
export const fromStoredBuild = (question: BuildQuestionData, text: string): BuildAnswer => restoreTiles(question.tokens, text);

export const toStoredRepeat = (answer: RepeatAnswer) => (answer ? "repeated" : "");
export const fromStoredRepeat = (text: string): RepeatAnswer => text === "repeated";

/** The typed answers of an old listening gap fill, by blank. Anything unreadable is no answers. */
export function legacyBlankAnswers(text: string): Record<string, string> {
  const value = parseJson(text);
  if (!Array.isArray(value)) return {};
  return Object.fromEntries(
    value.flatMap((entry) => (isRecord(entry) && typeof entry.id === "string" && typeof entry.answer === "string" ? [[entry.id, entry.answer]] : [])),
  );
}

// ---------------------------------------------------------------------------------------------
// What a mark says, shared by the question and the read-only views
// ---------------------------------------------------------------------------------------------

export type ItemMark = "right" | "wrong" | "none";

/** For each order slot: is the item the learner put there the one that belongs there? */
export function orderMarks(answer: OrderAnswer | undefined, correctOrder: string[] | undefined): ItemMark[] {
  if (!answer) return [];
  return answer.map((id, index) => (!correctOrder ? "none" : correctOrder[index] === id ? "right" : "wrong"));
}

/** Per item: was it put in the right group? */
export function classifyMark(itemId: string, answer: ClassifyAnswer | undefined, correct: Record<string, string> | undefined): ItemMark {
  if (!correct || !answer?.[itemId]) return "none";
  return answer[itemId] === correct[itemId] ? "right" : "wrong";
}

/** Per clue: was it put with the right word? */
export function matchMark(left: string, answer: MatchAnswer | undefined, pairs: MatchGrade["pairs"]): ItemMark {
  const expected = pairs?.find((pair) => pair.left === left)?.right;
  if (expected === undefined || !answer?.[left]) return "none";
  return answer[left] === expected ? "right" : "wrong";
}

/** Per gap: was the option chosen the right one? */
export function gapMark(gapId: string, answer: GapTextAnswer | undefined, correct: GapTextGrade["correct"]): ItemMark {
  if (!correct || correct[gapId] === undefined || answer?.[gapId] === undefined) return "none";
  return answer[gapId] === correct[gapId] ? "right" : "wrong";
}

// ---------------------------------------------------------------------------------------------
// One quiz with several formats
// ---------------------------------------------------------------------------------------------

export type FormatAnswer = OrderAnswer | ClassifyAnswer | MatchAnswer | GapTextAnswer | BuildAnswer | RepeatAnswer | LegacyTypedAnswer;
export type FormatGrade = OrderGrade | ClassifyGrade | MatchGrade | GapTextGrade | BuildGrade | RepeatGrade | LegacyTypedGrade;

/** Whether the learner has finished a question of any of these formats. An old typed one never is. */
export function formatIsAnswered(question: FormatQuestionData, answer: FormatAnswer | undefined): boolean {
  switch (question.kind) {
    case "order":
      return orderComplete(question, answer as OrderAnswer | undefined);
    case "classify":
      return classifyComplete(question, answer as ClassifyAnswer | undefined);
    case "match":
      return matchComplete(question, answer as MatchAnswer | undefined);
    case "gapText":
      return gapTextComplete(question, answer as GapTextAnswer | undefined);
    case "build":
      return buildComplete(question, answer as BuildAnswer | undefined);
    case "repeat":
      return repeatComplete(question, answer as RepeatAnswer | undefined);
    case "legacyTyped":
      return false;
  }
}
