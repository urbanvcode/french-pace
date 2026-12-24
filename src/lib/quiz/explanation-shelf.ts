// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { askExplanation } from "./ask-explanation";
import { EXPLAIN_MODES, explanationSchema, type AnswerExplanation, type ExplainInput, type ExplainMode } from "./explain-answer";

/**
 * What was explained stays (the user, 24 Dec 2026: « i have to generate again for that question »): the last
 * two hundred questions are kept in this browser, with the one left open, and a request still on its way is
 * found again by whoever comes back to its question.
 */
type Asked = Omit<ExplainInput, "mode">;
type Kept = { id: string; open: ExplainMode | null; told: Partial<Record<ExplainMode, unknown>> };
const SHELF = "frenchprep:explained-answers", MOST = 200;
const waiting = new Map<string, { mode: ExplainMode; answer: Promise<AnswerExplanation> }>();

/** One question with one answer given: the same text and choice always find the same explanation. */
export function askedId({ text, question, options, chosen, correct }: Asked) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const letter of JSON.stringify([text.trim(), question.trim(), options, chosen, correct])) {
    const code = letter.codePointAt(0)!;
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}
function shelf(): Kept[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SHELF) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is Kept => !!item && typeof item.id === "string" && !!item.told) : [];
  } catch {
    return [];
  }
}
function put(id: string, change: (kept: Kept) => Kept) {
  const all = shelf(), next = change(all.find((item) => item.id === id) ?? { id, open: null, told: {} });
  try {
    localStorage.setItem(SHELF, JSON.stringify([next, ...all.filter((item) => item.id !== id)].slice(0, MOST)));
  } catch {
    /* Without room it is asked again next time. */
  }
}
/** What is known of a question: every way it was explained, and the one left open. */
export function keptExplanations(id: string) {
  const kept = shelf().find((item) => item.id === id), told: Partial<Record<ExplainMode, AnswerExplanation>> = {};
  for (const mode of EXPLAIN_MODES) {
    const read = explanationSchema.safeParse(kept?.told[mode]);
    if (read.success) told[mode] = read.data;
  }
  return { told, open: kept?.open && told[kept.open] ? kept.open : null };
}
export const leaveOpen = (id: string, open: ExplainMode | null) => put(id, (kept) => ({ ...kept, open }));
/** The request still on its way for this question, if there is one. */
export const pendingExplanation = (id: string) => waiting.get(id);
/** Asks once. The answer is kept even when the learner has moved on before it came. */
export function explain(asked: Asked, mode: ExplainMode) {
  const id = askedId(asked), now = waiting.get(id);
  if (now?.mode === mode) return now.answer;
  const { text, question, options, chosen, correct } = asked;
  const answer = askExplanation({ text, question, options, chosen, correct, mode })
    .then((explanation) => {
      put(id, (kept) => ({ ...kept, open: mode, told: { ...kept.told, [mode]: explanation } }));
      return explanation;
    })
    .finally(() => {
      if (waiting.get(id)?.answer === answer) waiting.delete(id);
    });
  waiting.set(id, { mode, answer });
  return answer;
}
