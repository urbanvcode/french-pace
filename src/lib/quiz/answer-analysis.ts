// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { answerWordDiff } from "@/lib/answer-diff";
import { normalizePracticeAnswer, parseConversationAnswer } from "@/lib/interactive-practice";
import { readTaskResponse } from "@/lib/listening-tasks";
import { findQuote, type TextRange } from "@/lib/text-ranges";
import type { QuizItem, QuizItemOf } from "./schema";
import { targetOf, type QuestionTarget } from "./targets";

/**
 * The analysis of one finished attempt, on stored data only: what the learner chose, what was right,
 * and any reason already saved. No AI, and nothing is worked out that the data doesn't say. Where the
 * learner's choice wasn't kept the question is `not_recorded`, never a guess.
 *
 * Holds answer keys, so only `src/lib/server/answer-analysis.ts` may build it, and only once graded.
 */
export type AnalysisVerdict = "correct" | "partial" | "incorrect" | "not_recorded" | "ungraded";

export type AnalysisOption = { text: string; yours: boolean; correct: boolean; reason: string | null };
export type AnalysisPassageTurn = {
  speaker: string | null;
  parts: ({ text: string } | { gapId: string })[];
};
export type AnalysisGap = {
  id: string;
  label: string;
  options: Omit<AnalysisOption, "reason">[];
  yours: string | null;
  correct: string | null;
};
export type AnalysisCompareRow = {
  id: string;
  label: string;
  yours: string | null;
  correct: string | null;
  right: boolean | null;
};
export type AnalysisOrderRow = { id: string; text: string; right: boolean };
export type AnalysisBody =
  | { kind: "choice"; options: AnalysisOption[]; keyMissing: boolean; otherAnswer: string | null }
  | { kind: "gaps"; passage: AnalysisPassageTurn[]; gaps: AnalysisGap[] }
  | { kind: "pairs"; labelTitle: string; rows: AnalysisCompareRow[] }
  | { kind: "classify"; rows: AnalysisCompareRow[] }
  | { kind: "sentence"; yours: string | null; expected: string | null; others: string[]; compared: boolean; built?: boolean }
  | { kind: "order"; yours: AnalysisOrderRow[] | null; correct: { id: string; text: string }[] }
  | { kind: "repeat"; text: string }
  | { kind: "unreadable" };

export type AnalysisBlock = { id: string; speaker: string | null; text: string };
export type AnalysisDocument = {
  id: string;
  kind: "passage" | "dialogue";
  title: string | null;
  blocks: AnalysisBlock[];
};
export type AnalysisEvidence = {
  quote: string;
  /** The sortable item it backs, when it backs one item rather than the question. */
  itemLabel: string | null;
  reasoning: string | null;
  /** Null when the quote isn't in the document as saved: nothing is highlighted then. */
  location: ({ documentId: string; blockId: string; turnNumber: number | null } & TextRange) | null;
};
export type AnalysisQuestion = {
  id: string;
  number: number;
  prompt: string;
  instruction: string | null;
  sourceText: string | null;
  errorRange: TextRange | null;
  /** The sentence the learner heard, kept in the question's audio. It holds the answer, so it only comes after grading. */
  heardText: string | null;
  section: string | null;
  /** What the question trains, as it stored it (11.4): the patterns view groups by this. Null when it stored none. */
  target: QuestionTarget | null;
  verdict: AnalysisVerdict;
  body: AnalysisBody;
  explanation: string | null;
  /** The correction's comment on this learner's answer, saved when the attempt was corrected. */
  comment: string | null;
  evidence: AnalysisEvidence[];
  documentIds: string[];
};
export type AnalysisSource = "activity" | "practice" | "reading_exam" | "competency_exam" | "quiz" | "writing";
export type AnswerAnalysis = {
  source: AnalysisSource;
  id: string;
  title: string;
  formatLabel: string;
  finishedAt: string | null;
  documents: AnalysisDocument[];
  questions: AnalysisQuestion[];
  counts: Record<AnalysisVerdict, number>;
};

/** What storage holds for one question. `index` is a position in the options as stored. */
export type RawAnswer = { index?: number | null; text?: string | null; revealed?: boolean };
/** What the correction saved for one question. */
export type StoredCorrection = {
  verdict?: "correct" | "partial" | "incorrect";
  correction?: string;
  explanation?: string;
};

const clean = (value: string | null | undefined) => {
  const text = value?.trim();
  return text ? text : null;
};
const same = (a: string, b: string) => normalizePracticeAnswer(a) === normalizePracticeAnswer(b);

function parseList(text: string | null | undefined): Record<string, unknown>[] {
  try {
    const value: unknown = JSON.parse(text || "[]");
    return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
  } catch {
    return [];
  }
}

function choiceBody(item: QuizItemOf<"choice">, raw: RawAnswer) {
  const text = clean(raw.text);
  let picked = -1;
  if (Number.isInteger(raw.index) && raw.index! >= 0 && raw.index! < item.options.length) picked = raw.index!;
  else if (text) {
    picked = item.options.indexOf(text);
    if (picked < 0) picked = item.options.findIndex((option) => same(option, text));
  }
  const keyMissing = item.correctIndex >= item.options.length;
  const body: AnalysisBody = {
    kind: "choice",
    keyMissing,
    otherAnswer: picked < 0 ? text : null,
    options: item.options.map((option, index) => ({
      text: option,
      yours: index === picked,
      correct: !keyMissing && index === item.correctIndex,
      reason: clean(item.rationale.perOption.find((entry) => entry.answer === option)?.why),
    })),
  };
  return { body, recorded: picked >= 0 || !!text };
}

function gapsBody(item: QuizItemOf<"gapText">, raw: RawAnswer) {
  const answers = parseConversationAnswer(raw.text || "");
  const gaps: AnalysisGap[] = item.gaps.map((gap, index) => {
    const yours = clean(answers.find((answer) => answer.id === gap.id)?.answer);
    return {
      id: gap.id,
      label: `Lacune ${index + 1}`,
      yours,
      correct: gap.options[gap.correctIndex] ?? null,
      options: gap.options.map((option, optionIndex) => ({
        text: option,
        yours: !!yours && same(option, yours),
        correct: optionIndex === gap.correctIndex,
      })),
    };
  });
  const passage = item.turns.map((turn) => ({
    speaker: item.speakerNames ? item.speakerNames[turn.speaker] : null,
    parts: turn.french
      .split(/(\{\{[^}]+\}\})/u)
      .filter(Boolean)
      .map((part) => {
        const marker = /^\{\{([^}]+)\}\}$/u.exec(part);
        return marker ? { gapId: marker[1] } : { text: part };
      }),
  }));
  const body: AnalysisBody = { kind: "gaps", passage, gaps };
  return { body, recorded: gaps.some((gap) => gap.yours) };
}

function pairsBody(item: QuizItemOf<"match">, raw: RawAnswer) {
  const answers = parseList(raw.text);
  const rows: AnalysisCompareRow[] = item.pairs.map((pair, index) => {
    const entry = answers.find((answer) => answer.left === pair.left);
    const yours = typeof entry?.right === "string" ? clean(entry.right) : null;
    return { id: `p${index}`, label: pair.left, yours, correct: pair.right, right: yours ? yours === pair.right : null };
  });
  const body: AnalysisBody = { kind: "pairs", labelTitle: "À associer", rows };
  return { body, recorded: rows.some((row) => row.yours) };
}

/** Old blanks typed under `listening_gaps`: `source.fields.blanks`, answered by id. */
function blanksBody(item: QuizItemOf<"legacyTyped">, raw: RawAnswer) {
  const blanks = item.source.fields.blanks as { id: string; expectedAnswer?: string; acceptedAnswers?: string[] }[];
  const answers = parseConversationAnswer(raw.text || "");
  const rows: AnalysisCompareRow[] = blanks.map((blank, index) => {
    const yours = clean(answers.find((answer) => answer.id === blank.id)?.answer);
    const accepted = [blank.expectedAnswer, ...(blank.acceptedAnswers || [])].filter((value): value is string => !!value);
    return {
      id: blank.id,
      label: `Lacune ${index + 1}`,
      yours,
      correct: clean(blank.expectedAnswer),
      right: yours && accepted.length ? accepted.some((value) => same(value, yours)) : null,
    };
  });
  const body: AnalysisBody = { kind: "pairs", labelTitle: "Lacunes", rows };
  return { body, recorded: rows.some((row) => row.yours) };
}

/**
 * The reference closest to the answer, and whether a word comparison would say anything: a right
 * answer in other words, or one sharing almost nothing with the model, isn't a list of word errors.
 */
function sentenceBody(references: string[], raw: RawAnswer, verdict: AnalysisVerdict, alwaysCompare: boolean) {
  const yours = clean(raw.text);
  const unique = [...new Set(references.map((value) => value.trim()).filter(Boolean))];
  if (!yours || !unique.length) {
    const body: AnalysisBody = {
      kind: "sentence",
      yours,
      expected: unique[0] ?? null,
      others: unique.slice(1),
      compared: false,
      built: alwaysCompare,
    };
    return { body, recorded: !!yours };
  }
  const changes = (reference: string) => {
    const diff = answerWordDiff(yours, reference);
    return diff.submitted.length + diff.corrected.length;
  };
  const expected = [...unique].sort((a, b) => changes(a) - changes(b))[0];
  const words = expected.split(/\s+/u).filter(Boolean).length;
  const shared = 1 - answerWordDiff(yours, expected).corrected.length / Math.max(words, 1);
  const body: AnalysisBody = {
    kind: "sentence",
    yours,
    expected,
    others: unique.filter((value) => value !== expected),
    compared: alwaysCompare || (verdict !== "correct" && shared >= 0.3),
    built: alwaysCompare,
  };
  return { body, recorded: true };
}

function orderBody(item: QuizItemOf<"order">, raw: RawAnswer) {
  const text = (id: string) => item.items.find((entry) => entry.id === id)?.text ?? null;
  const correct = item.correctOrder.flatMap((id) => {
    const label = text(id);
    return label === null ? [] : [{ id, text: label }];
  });
  const answer = raw.text ? readTaskResponse({ kind: "chronology", items: item.items }, raw.text) : null;
  const yours = answer?.order
    ? answer.order.map((id, index) => ({ id, text: text(id) ?? id, right: item.correctOrder[index] === id }))
    : null;
  const body: AnalysisBody = { kind: "order", yours, correct };
  return { body, recorded: !!yours };
}

function classifyBody(item: QuizItemOf<"classify">, raw: RawAnswer) {
  const label = (id: string | undefined) => item.categories.find((category) => category.id === id)?.label ?? null;
  const answer = raw.text
    ? readTaskResponse({ kind: "classification", items: item.items, categories: item.categories }, raw.text)
    : null;
  const rows: AnalysisCompareRow[] = item.items.map((entry) => {
    const chosen = answer?.categories?.[entry.id];
    const yours = label(chosen);
    return {
      id: entry.id,
      label: entry.text,
      yours,
      correct: label(item.correctCategories[entry.id]),
      right: yours ? chosen === item.correctCategories[entry.id] : null,
    };
  });
  const body: AnalysisBody = { kind: "classify", rows };
  return { body, recorded: rows.some((row) => row.yours) };
}

function bodyOf(item: QuizItem, raw: RawAnswer, verdict: AnalysisVerdict, stored?: StoredCorrection) {
  switch (item.kind) {
    case "choice":
      return choiceBody(item, raw);
    case "gapText":
      return gapsBody(item, raw);
    case "match":
      return pairsBody(item, raw);
    case "order":
      return orderBody(item, raw);
    case "classify":
      return classifyBody(item, raw);
    case "build":
      return sentenceBody([item.answer, ...(item.acceptedAnswers ?? [])], raw, verdict, true);
    case "repeat": {
      const body: AnalysisBody = { kind: "repeat", text: item.audioText };
      return { body, recorded: clean(raw.text) === "repeated" };
    }
    case "legacyTyped": {
      if (Array.isArray(item.source.fields.blanks) && item.source.fields.blanks.length) return blanksBody(item, raw);
      const references = [item.expectedAnswer, ...(item.acceptedAnswers ?? [])].filter(
        (value): value is string => !!value,
      );
      return sentenceBody(references.length ? references : [stored?.correction ?? ""], raw, verdict, false);
    }
  }
}

/** A listening question that isn't a repeat: the sentence played to the learner. */
function heardSentence(item: QuizItem) {
  if (item.kind === "build") return clean(item.audioText);
  if (item.kind !== "legacyTyped") return null;
  const audio = item.source?.fields.audioText;
  return typeof audio === "string" ? clean(audio) : null;
}

/** Finds each saved quote in the question's documents, starting with the turn it names. */
export function locateEvidence(item: QuizItem, documents: AnalysisDocument[]): AnalysisEvidence[] {
  const label = (itemId: string | undefined) =>
    itemId && "items" in item ? (item.items.find((entry) => entry.id === itemId)?.text ?? null) : null;
  const sourceFirst = (sourceId: string | undefined) =>
    sourceId ? [...documents].sort((a, b) => Number(b.id === sourceId) - Number(a.id === sourceId)) : documents;
  return item.rationale.evidence.flatMap((entry): AnalysisEvidence[] => {
    const quote = clean(entry.quote);
    if (!quote) return [];
    const base = { quote, itemLabel: label(entry.itemId), reasoning: clean(entry.reasoning) };
    for (const document of sourceFirst(entry.sourceId)) {
      const named = entry.turnIndex !== undefined ? document.blocks[entry.turnIndex] : undefined;
      for (const block of named ? [named, ...document.blocks] : document.blocks) {
        const range = findQuote(block.text, quote);
        if (range)
          return [
            {
              ...base,
              location: {
                documentId: document.id,
                blockId: block.id,
                turnNumber: document.kind === "dialogue" ? document.blocks.indexOf(block) + 1 : null,
                ...range,
              },
            },
          ];
      }
    }
    return [{ ...base, location: null }];
  });
}

/** Saved wording may name a gap by its internal id; the learner knows it by its number. */
function namedGaps(item: QuizItem) {
  const ids =
    item.kind === "gapText"
      ? item.gaps.map((gap) => gap.id)
      : item.kind === "legacyTyped" && Array.isArray(item.source.fields.blanks)
        ? (item.source.fields.blanks as { id: string }[]).map((blank) => blank.id)
        : [];
  return (text: string | null) =>
    ids.reduce(
      (current, id, index) =>
        current?.replace(new RegExp(`(?<![\\p{L}\\p{N}])${id}(?![\\p{L}\\p{N}])`, "gu"), `la lacune ${index + 1}`) ?? null,
      text,
    );
}

/**
 * One question's analysis. `graded` is the verdict from the app's own grader, null for what only the
 * correction judged (old typed answers). The verdict shown follows the grader; the correction's
 * comment is dropped if it judged the answer differently, since it would argue with the key shown.
 */
export function analyseItem(input: {
  item: QuizItem;
  number: number;
  raw: RawAnswer;
  graded: "correct" | "partial" | "incorrect" | null;
  stored?: StoredCorrection;
  documents?: AnalysisDocument[];
  /** What the whole activity trains, for a question that stores no target of its own. */
  fallbackTarget?: QuestionTarget | null;
}): AnalysisQuestion {
  const { item, number, raw, graded, stored, documents = [], fallbackTarget = null } = input;
  const judged = graded ?? stored?.verdict ?? "ungraded";
  const { body, recorded } = bodyOf(item, raw, judged, stored);
  const verdict: AnalysisVerdict = recorded && !raw.revealed ? judged : "not_recorded";
  const sourceText = clean(item.prompt.sourceText);
  const errorSpan = clean(item.prompt.errorSpan);
  const words = namedGaps(item);
  return {
    id: item.id,
    number,
    prompt: item.prompt.text,
    instruction: clean(item.prompt.instruction),
    sourceText,
    errorRange: sourceText && errorSpan ? findQuote(sourceText, errorSpan) : null,
    heardText: heardSentence(item),
    section: clean(item.prompt.section),
    target: targetOf(item.targets) ?? fallbackTarget,
    verdict,
    body,
    explanation: words(clean(item.rationale.whyCorrect)),
    comment: words(!stored?.verdict || stored.verdict === verdict ? clean(stored?.explanation) : null),
    evidence: locateEvidence(item, documents),
    documentIds: documents.map((document) => document.id),
  };
}

/** A question that couldn't be read: it says so, and the others still open. */
export function unreadableQuestion(id: string, number: number): AnalysisQuestion {
  return {
    id,
    number,
    prompt: "Cette question n’a pas pu être relue.",
    instruction: null,
    sourceText: null,
    errorRange: null,
    heardText: null,
    section: null,
    target: null,
    verdict: "ungraded",
    body: { kind: "unreadable" },
    explanation: null,
    comment: null,
    evidence: [],
    documentIds: [],
  };
}

export function countVerdicts(questions: AnalysisQuestion[]) {
  const counts: Record<AnalysisVerdict, number> = { correct: 0, partial: 0, incorrect: 0, not_recorded: 0, ungraded: 0 };
  for (const question of questions) counts[question.verdict]++;
  return counts;
}
