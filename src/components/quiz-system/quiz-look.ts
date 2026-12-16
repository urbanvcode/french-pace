// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createContext, useContext } from "react";

/**
 * How a quiz is drawn. "deck" (11 Dec 2026, the activities redesign): each question is a card on a
 * deck, answers are plain rows, words go into slots. The scheduled activities and Révision use it;
 * other quizzes keep the framed look.
 */
export type QuizLook = "framed" | "deck";
export const QuizLookContext = createContext<QuizLook>("framed");
export const useQuizLook = () => useContext(QuizLookContext);
