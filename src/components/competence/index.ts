// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The shared shell for the competence screens (Chunk 9.4). Stage 12 moves each screen onto these;
 * until then only /design/shell shows them.
 */
export { default as SkillLanding } from "./SkillLanding";
export type { LandingAction, LandingMode, LandingStat } from "./SkillLanding";
export { default as SkillSetup, SetupField, SetupChoices } from "./SkillSetup";
export type { SetupOption } from "./SkillSetup";
export { default as GenerationProgress } from "./GenerationProgress";
export type { ProgressJob } from "./GenerationProgress";
export { default as PartialState } from "./PartialState";
export { default as HistoryList } from "./HistoryList";
export type { HistoryEntry, HistoryFilter, HistoryStatus } from "./HistoryList";
export { learnerStageLabels } from "./shell-logic";
export type { ShellPart } from "./shell-logic";
