// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createContext, useContext } from "react";

/**
 * How a quiz is drawn. "deck" (11 Dec 2026, the activities redesign): each question is a card on a
 * deck, answers are plain rows, words go into slots. The scheduled activities and Révision use it;
 * other quizzes keep the framed look. "stage" (23 Dec 2026, the activities): one wide card in the
 * competence's colour, the question very large on the left, its answers on the right, and the same card
 * for the corrections (StageResults).
 */
export type QuizLook = "framed" | "deck" | "stage";
export const QuizLookContext = createContext<QuizLook>("framed");
export const useQuizLook = () => useContext(QuizLookContext);
/** The question's place in the quiz, for the look that writes it large. */
export const QuizNumberContext = createContext(0);
