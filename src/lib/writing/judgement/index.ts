// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk M.2: one writing judgement for Practice, Free, Activity and the writing exam.
// Two entries: this one is pure and safe in the browser; `./server` adds the model call and the
// per-screen functions. A test keeps the folder's other files private.
export {
  judgementVersion,
  judgementVersions,
  type JudgementVersion,
} from "./version";
export {
  faultCategories,
  faultCategoryLabels,
  asFaultCategory,
  type FaultCategory,
} from "./categories";
export { findSpan, sourceExcerpt, type Span } from "./quotes";
export {
  judgementCriterionKeys,
  judgementCriterionLabels,
  judgementReplySchema,
  type JudgementCriterionKey,
} from "./schema";
export { judgementPrompt, judgementRepairPrompt, replySchema } from "./prompt";
export {
  finalizeJudgement,
  finalizeReply,
  nclcForLevel,
  offTopicNote,
  offTopicCriterionCap,
  cefrLevels,
  JudgementIssue,
  type Judged,
} from "./finalize";
export {
  judgementHead,
  judgementHeadSchema,
  readJudgementHead,
  storedCorrectionExtras,
  targetGap,
  practiceJudgementTask,
  practiceResult,
  freeResult,
  activityResult,
  examTaskResult,
  examTaskCriterionLabel,
  type JudgementHead,
  type PracticeTask,
} from "./adapters";
export type {
  Cefr,
  Judgement,
  JudgementCorrection,
  JudgementExtension,
  JudgementInput,
  JudgementTask,
} from "./types";
export { lengthStatus } from "./length";
