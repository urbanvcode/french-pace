// Moved to src/lib/exams/session. Kept for the reading player's type imports until 13.7.
export type { AttemptMeta, ExamAnswers } from "./exams/session/state";
export type { ExamResult } from "./exams/session/marking";
export { gradeExam } from "./exams/session/marking";
export { isExpired } from "./exams/session/machine";
