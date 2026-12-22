// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createContext, useContext } from "react";
import type { ListeningExercise } from "@/lib/schedule/listening-content";

/** What the player tells the rest of the listening screen: who speaks, where it is, how to hear a reply. */
export type ListeningLive = {
  speakers: ListeningExercise["speakers"];
  turns: ListeningExercise["turns"];
  /** The seed that gives each person their face. */
  face: (speakerId: string) => string;
  /** When each reply starts, in seconds; empty until the recording is loaded. */
  starts: Record<number, number>;
  /** The reply being heard now. */
  speaking: number | null;
  /** Plays one reply and stops after it. */
  replay: (turn: number) => void;
  pause: () => void;
};
export type ListeningStage = {
  live: ListeningLive | null;
  publish: (live: ListeningLive) => void;
  /** The reply that proves the answer on screen: the player marks it on its line. */
  proof: number | null;
  setProof: (turn: number | null) => void;
};
export const ListeningStageContext = createContext<ListeningStage | null>(null);
export const useListeningStage = () => useContext(ListeningStageContext);

export const clock = (time: number) => `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, "0")}`;
/** Speakers take the voice colours --voice-0 to --voice-3 (tokens.css), by their order. */
export const voiceTone = (index: number) => `var(--voice-${Math.max(0, index) % 4})`;
