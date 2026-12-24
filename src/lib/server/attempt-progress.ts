// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { fairProgress } from "@/lib/atelier/fair-gaps";
import { db } from "@/lib/db";
import { readProgress, moveKey, scoredSteps } from "@/lib/atelier/engine";
import { allSteps } from "@/lib/atelier/schema";
import { chosenOption, type SpeakingProgress } from "@/lib/schedule/speaking-content";
import { readExercise } from "@/lib/schedule/read-exercise";

/** One question of a practice: marked, answered and not marked yet, or still to come. */
export type AttemptTurn = "right" | "partial" | "wrong" | "answered" | "";
export type AttemptProgress = {
  turns: AttemptTurn[];
  /** A finished one's result, when it has questions. */
  score?: { right: number; total: number };
  /** Writing: how much is written, and the level it was given. */
  words?: { written: number; asked: number; level?: string };
};
type Row = { id: string; status: string; generatedJson: string; schemaVersion?: number | null; responseJson: string; feedbackJson: string; writingPromptId: string | null };

const parse = (raw: string): unknown => {
  try {
    return JSON.parse(raw || "null");
  } catch {
    return null;
  }
};
const VERDICT: Record<string, AttemptTurn> = { correct: "right", partial: "partial", incorrect: "wrong" };
const mark = (rights: (boolean | undefined)[]): AttemptTurn =>
  rights.some((one) => one === undefined) ? "" : rights.every(Boolean) ? "right" : rights.some(Boolean) ? "partial" : "wrong";
/** A saved answer that holds something: « {"order":[]} » does not. */
function filled(value: unknown): boolean {
  if (typeof value === "string") {
    const inside = /^[[{]/u.test(value.trim()) ? parse(value) : null;
    return inside ? filled(inside) : !!value.trim();
  }
  if (Array.isArray(value)) return value.some(filled);
  if (value && typeof value === "object") return Object.values(value).some(filled);
  return value !== null && value !== undefined;
}
const countWords = (text: string) => text.trim().split(/\s+/u).filter(Boolean).length;

/** Where each practice stands, for « Vos pratiques ». One that can't be read simply has nothing to show. */
export async function attemptProgress(rows: Row[]): Promise<Map<string, AttemptProgress>> {
  const promptIds = rows.flatMap((row) => row.writingPromptId ?? []);
  const prompts = promptIds.length
    ? await db.writingPrompt.findMany({ where: { id: { in: promptIds } }, select: { id: true, suggestedWords: true, draft: { select: { text: true } }, submissions: { orderBy: { submittedAt: "desc" }, take: 1, select: { wordCount: true, estimatedCefr: true } } } })
    : [];
  return new Map(rows.map((row) => [row.id, oneProgress(row, prompts.find((prompt) => prompt.id === row.writingPromptId))]));
}
function oneProgress(row: Row, prompt?: { suggestedWords: number; draft: { text: string } | null; submissions: { wordCount: number; estimatedCefr: string }[] }): AttemptProgress {
  const read = readExercise(row);
  if (read.status !== "readable") return { turns: [] };
  const exercise = read.exercise, done = row.status === "completed";
  if (exercise.format === "writing") {
    const last = done ? prompt?.submissions[0] : undefined;
    return { turns: [], words: { written: last?.wordCount ?? countWords(prompt?.draft?.text ?? ""), asked: prompt?.suggestedWords ?? 0, ...(last ? { level: last.estimatedCefr } : {}) } };
  }
  if (exercise.format === "atelier") {
    const progress = fairProgress(exercise, readProgress(row.responseJson));
    // The score leaves « Découvrir » out: so do the marks of a finished one.
    const turns = (done ? scoredSteps(exercise, progress) : allSteps(exercise)).map((step) => mark(step.moves.map((_, index) => progress.answers[moveKey(step.id, index)]?.right)));
    return { turns, ...(done ? { score: { right: turns.filter((turn) => turn === "right").length, total: turns.length } } : {}) };
  }
  if (exercise.format === "speaking") {
    const progress = parse(row.responseJson) as Partial<SpeakingProgress> | null;
    return { turns: exercise.turns.map((turn, index) => { const answer = progress?.turns?.[index]; return !answer || chosenOption(turn, answer) === null ? "" : answer.tried.length > 1 ? "partial" : "right"; }) };
  }
  const feedback = done ? (parse(row.feedbackJson) as { answers?: { questionId?: string; id?: string; verdict?: string }[] } | null) : null;
  const responses = (parse(row.responseJson) ?? {}) as Record<string, unknown>;
  const turns = exercise.questions.map((question, index): AttemptTurn => {
    if (!feedback) return filled(responses[question.id]) ? "answered" : "";
    const answer = feedback.answers?.find((one) => (one.questionId ?? one.id) === question.id) ?? feedback.answers?.[index];
    return VERDICT[answer?.verdict ?? ""] ?? "";
  });
  return { turns, ...(feedback ? { score: { right: turns.filter((turn) => turn === "right").length, total: turns.length } } : {}) };
}
