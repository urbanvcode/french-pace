/** Features label their requests explicitly; unclassified work uses medium. */
export const CODEX_TASK_REASONING = {
  general: "medium",
  "vocabulary-card": "medium",
  "vocabulary-series": "medium",
  "study-content": "medium",
  "activity-content": "high",
  "grammar-exercise": "medium",
  "schedule-content": "medium",
  "writing-assistance": "medium",
  tutor: "medium",
  translation: "low",
  "simple-examples": "low",
  "writing-correction": "high",
  "grammar-analysis": "high",
  "schedule-analysis": "high",
  assessment: "high",
  "lesson-analysis": "high",
} as const;
export type GenerationTask = keyof typeof CODEX_TASK_REASONING;
export type TutorTask = Extract<GenerationTask, "tutor" | "grammar-analysis" | "simple-examples" | "translation">;
export type CodexReasoning = "low" | "medium" | "high";

export function codexReasoningFor(
  task: GenerationTask = "general",
  override = process.env.FRENCHPREP_CODEX_REASONING,
): CodexReasoning {
  if (override === "low" || override === "medium" || override === "high") return override;
  return CODEX_TASK_REASONING[task];
}
