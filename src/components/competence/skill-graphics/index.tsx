// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ComponentType } from "react";
import type { SkillId } from "@/lib/skill-appearance";
import {
  GrammarScene,
  ListeningScene,
  ReadingScene,
  SpeakingScene,
  VocabularyScene,
  WritingScene,
} from "./scenes";
import { EmptyState, ErrorState, SuccessState } from "./states";

/**
 * The Papier graphics: one scene for each competence and one for each page state, with the same
 * sparrow in all of them. Colour comes from the surroundings: they read --skill, or --art-ink and
 * --art-ground when the art stands on a coloured panel. Decorative, so hidden from screen readers.
 *
 * Pass `quiet` below about 140 px: it drops the fine detail.
 */
type GraphicProps = { quiet?: boolean };
export type GraphicState = "empty" | "success" | "error";

const scenes: Record<SkillId, ComponentType<GraphicProps>> = {
  listening: ListeningScene,
  speaking: SpeakingScene,
  reading: ReadingScene,
  writing: WritingScene,
  grammar: GrammarScene,
  vocabulary: VocabularyScene,
};

const states: Record<GraphicState, ComponentType<GraphicProps>> = {
  empty: EmptyState,
  success: SuccessState,
  error: ErrorState,
};

export function SkillGraphic({ skill, quiet }: GraphicProps & { skill: SkillId }) {
  const Scene = scenes[skill];
  return <Scene quiet={quiet} />;
}

export function StateGraphic({ state, quiet }: GraphicProps & { state: GraphicState }) {
  const Scene = states[state];
  return <Scene quiet={quiet} />;
}
