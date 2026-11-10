// Chunk M.2: one writing judgement for Practice, Free, Activity and the writing exam.
// Screens import from here only; a test keeps the folder's other files private.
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
  judgeWriting,
  finalizeJudgement,
  finalizeReply,
  nclcForLevel,
  offTopicNote,
  offTopicCriterionCap,
  cefrLevels,
  JudgementIssue,
  type Judged,
} from "./judge";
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
export {
  isJudgementReply,
  practiceInput,
  practicePrompt,
  judgePractice,
  practiceFromReply,
  freeInput,
  freePrompt,
  judgeFree,
  freeFromReply,
  activityInput,
  activityPrompt,
  judgeActivity,
  activityFromReply,
  examInput,
  judgeExamTask,
  examManualPrompt,
  examFromManualReply,
  type ExamUnit,
} from "./screens";
export { lengthStatus } from "./length";
