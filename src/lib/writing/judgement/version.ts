/**
 * Chunk M.2: the one writing judgement. A new version goes on the end with what changed; a stored result
 * keeps the version it was judged with, so an old result is never read as if it came from today's prompt.
 */
export const judgementVersion = "writing-judgement-v1";
export const judgementVersions = [
  {
    id: "writing-judgement-v1",
    from: "2026-11-10",
    note: "One prompt for Practice, Free, Activity and Exam writing; no target level; level of the language; fixed criteria; categories on corrections.",
  },
] as const;
export type JudgementVersion = (typeof judgementVersions)[number]["id"];
