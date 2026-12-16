// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Activity } from "./planner";
import { vocabularyDraftFor } from "./vocabulary-draft";
import { studentActivityCopy } from "./student-copy";

export function supportsScheduledPractice(activity: Activity) {
  return ["grammar", "vocabulary"].includes(activity.skill) ||
    (activity.skill === "listening" && !["simulation", "exam"].includes(activity.category || "") && !activity.lessonDraft?.examFormat && activity.lessonDraft?.listeningScope !== "full") ||
    (activity.skill === "reading" && activity.category === "reading") ||
    // Écrit tasks open in Activités; full exam simulations stay in Examens.
    (["writing", "speaking"].includes(activity.skill) && !["simulation", "exam"].includes(activity.category || "") && !activity.lessonDraft?.examFormat);
}
export function scheduledActivityLink(activity: Activity, scheduleId?: string) {
  if (!scheduleId || !supportsScheduledPractice(activity))
    return null;
  return `/flashcards?${new URLSearchParams({ tab: "activities", schedule: scheduleId, activity: activity.id })}`;
}
export function activityTopicKey(activity: Activity) {
  return `${activity.skill}:${activity.grammarTopicId || activity.conceptId || normalizeTopic(activity.skill === "vocabulary" ? vocabularyDraftFor(activity).theme : studentActivityCopy(activity).heading)}`;
}
export function normalizeTopic(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function activityNeedsRecall(activity: Activity) {
  return (
    activity.learningStage === "recall" ||
    /sans notes/i.test(activity.guidance || "")
  );
}
