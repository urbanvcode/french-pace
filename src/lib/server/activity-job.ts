// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { describeAIJob, reportAIQueueStep } from "@/lib/ai/request-queue";
import type { ActivityPreparation } from "@/lib/activity-preparation";
import type { ActivityWork } from "@/lib/job-subject";
import { ENGINE_STEPS } from "@/lib/job-steps";
import { scheduledActivityLink } from "@/lib/schedule/activity-launch";
import type { Activity } from "@/lib/schedule/planner";
import { skills, type SkillId } from "@/lib/skill-appearance";
import { updateActivityPreparation } from "./activity-preparation";

/** Names the job this runs in after the activity. Outside a job it does nothing. */
export async function describeActivityJob(activity: Partial<Activity>, scheduleId: string, work: ActivityWork) {
  if (!activity.title || !activity.skill || !Object.hasOwn(skills, activity.skill)) return;
  const href = scheduledActivityLink(activity as Activity, scheduleId);
  await describeAIJob({
    title: activity.title,
    activity: { skill: activity.skill as SkillId, work },
    ...(href ? { href } : {}),
  });
}

/** Repairs count as checking: the step a learner reads never goes backwards. */
const STEP: Partial<Record<ActivityPreparation["stage"], string>> = {
  content: ENGINE_STEPS[0],
  checking: ENGINE_STEPS[1],
  repairing: ENGINE_STEPS[1],
  saving: ENGINE_STEPS[2],
};

/** Where the preparation is, on the activity's page and on its line in « Vos générations ». */
export async function reportPreparation(requestId: string, patch: Partial<ActivityPreparation> & { stage: ActivityPreparation["stage"] }) {
  updateActivityPreparation(requestId, patch);
  await reportAIQueueStep(STEP[patch.stage], ENGINE_STEPS);
}
