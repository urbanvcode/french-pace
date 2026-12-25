// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, useRef, useState } from "react";
import type { ActivityQuizQuestion } from "@/components/flashcards/activity-quiz";
import { attemptCountOf, gradeFromFeedback, practiceReviewItems, responseFor, snapshotFromRestored, toPracticeQuestions, type Feedback, type PracticeGrade, type PracticeQuizAnswer, type PracticeResponse, type PracticeSession } from "@/components/practice-quiz";
import { post } from "@/components/ui";
import type { listStudioAttempts, listStudioSets } from "@/lib/grammar-lab/studio-exercises";
import { playSound } from "@/lib/sound-effects";

export type Series = Awaited<ReturnType<typeof listStudioSets>>["sets"][number];
export type SeriesPage = Awaited<ReturnType<typeof listStudioSets>>;
export type Try = Awaited<ReturnType<typeof listStudioAttempts>>["attempts"][number];
export const API = "/api/grammar-lab/studio/exercises";
export async function read<T>(query: Record<string, string | number>): Promise<T> {
  const response = await fetch(`${API}?${new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))}`, { cache: "no-store" }), data = await response.json();
  if (!response.ok) throw new Error(data.error || "Les séries n’ont pas pu être lues.");
  return data;
}
export const openTry = (setId: string, options: { sessionId?: string; replay?: boolean; review?: boolean } = {}) => post<PracticeSession>(API, { action: "start", setId, ...options });

/**
 * One try at a series, kept by the server after every answer: the marking and the record are those of every other
 * quiz of the app, only the page around them is the lesson's own.
 */
export function useTry(session: PracticeSession) {
  const questions = useMemo(() => toPracticeQuestions(session.questions, { parallelOptions: true }), [session]), first = useMemo(() => (session.restored ? snapshotFromRestored(questions, session.restored) : {}), [session, questions]);
  const flagsKey = `frenchprep:grammar-flags:${session.id}`;
  const [answers, setAnswers] = useState<Record<string, PracticeQuizAnswer>>(first.answers ?? {}), [grades, setGrades] = useState<Record<string, PracticeGrade>>(first.grades ?? {}), [at, setAt] = useState(Math.min(first.index ?? 0, questions.length - 1));
  const [ended, setEnded] = useState(!!session.restored?.finished), [only, setOnly] = useState<string[] | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [flags, setFlags] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(flagsKey) || "[]"); } catch { return []; } });
  const recorded = useRef<Record<string, PracticeResponse>>(session.restored?.recorded ?? {});
  // Going back over one's mistakes walks through them alone.
  const shown = only ? questions.filter((question) => only.includes(question.id)) : questions, question = questions[at], place = shown.findIndex((one) => one.id === question.id);
  const keep = (index: number, finished = false) => {
    const one = questions[index], answer = answers[one.id], draft = answer !== undefined && !grades[one.id] ? responseFor(one, answer) : {};
    // The answers are already kept; losing the place costs nothing worth a message.
    void post(API, { action: "progress", sessionId: session.id, cursor: { index, responseText: draft.responseText ?? "", choice: draft.answer ?? null, finished, draft: !grades[one.id], attemptCount: attemptCountOf(recorded.current) } }).catch(() => {});
  };
  const open = (id: string) => { const index = questions.findIndex((one) => one.id === id); setAt(index); setError(""); keep(index); };
  const check = async (answer = answers[question.id]) => {
    if (busy || grades[question.id] || answer === undefined) return;
    setAnswers((all) => ({ ...all, [question.id]: answer })); setBusy(true); setError("");
    try {
      const feedback = await post<Feedback>(API, { action: "answer", sessionId: session.id, questionId: question.id, ...responseFor(question, answer) });
      recorded.current = { ...recorded.current, [question.id]: { choice: typeof answer === "number" ? answer : -1, responseText: responseFor(question, answer).responseText ?? "", feedback } };
      setGrades((all) => ({ ...all, [question.id]: gradeFromFeedback(question, feedback) }));
      playSound(feedback.correct ? "right" : "wrong");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Votre réponse n’a pas pu être enregistrée."); } finally { setBusy(false); }
  };
  const forget = (ids: string[]) => { const without = <T,>(all: Record<string, T>) => Object.fromEntries(Object.entries(all).filter(([id]) => !ids.includes(id))); setAnswers(without); setGrades(without); };
  const settled = (one: ActivityQuizQuestion) => one.kind === "legacyTyped" || !!grades[one.id];
  return {
    id: session.id, questions: shown, question, place, answer: answers[question.id], grade: grades[question.id] ?? null, grades, busy, error, flags, ended, settled,
    setAnswer: (answer: PracticeQuizAnswer) => setAnswers((all) => ({ ...all, [question.id]: answer })),
    check, open,
    again: () => forget([question.id]),
    /** The next question without an answer, wherever it is; when there is none, the end. */
    next: () => { const rest = [...shown.slice(place + 1), ...shown.slice(0, place)].find((one) => !settled(one)); if (rest) open(rest.id); else if (place < shown.length - 1 && only === null && !shown.every(settled)) open(shown[place + 1].id); else { setEnded(true); setOnly(null); keep(at, true); } },
    last: shown.every((one) => one.id === question.id || settled(one)),
    flag: () => setFlags((all) => { const next = all.includes(question.id) ? all.filter((id) => id !== question.id) : [...all, question.id]; try { localStorage.setItem(flagsKey, JSON.stringify(next)); } catch { /* this visit only */ } return next; }),
    review: () => practiceReviewItems(session.questions, recorded.current),
    mistakes: () => { const ids = questions.filter((one) => recorded.current[one.id] && !recorded.current[one.id].feedback.correct).map((one) => one.id); forget(ids); setOnly(ids); setEnded(false); setAt(questions.findIndex((one) => one.id === ids[0])); },
    rightOf: (id: string) => recorded.current[id]?.feedback,
  };
}
export type OneTry = ReturnType<typeof useTry>;
