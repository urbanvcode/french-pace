// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRouter } from "next/navigation";
import { scheduledActivityLink } from "@/lib/schedule/activity-launch";
import { rememberPlannerActivity, usePlannerProgress } from "@/lib/schedule/activity-progress";
import { preparePlannerLesson } from "@/lib/schedule/lesson-draft";
import { vocabularyLaunchLink } from "@/lib/schedule/vocabulary-draft";
import type { Activity } from "@/lib/schedule/planner";

/** How a planned activity opens, or resumes, and what its button says. The home and the Planifier share it. */
export function useActivityLaunch({
  scheduleId,
  preview = false,
  onLeave,
  onDetails,
}: {
  scheduleId?: string;
  preview?: boolean;
  /** Before another screen or the lesson creator opens. */
  onLeave?: () => void;
  /** An activity with nothing to open shows its method instead. */
  onDetails: (activity: Activity) => void;
}) {
  const router = useRouter();
  const progress = usePlannerProgress(preview ? undefined : scheduleId);
  function launch(a: Activity) {
    const previous = progress[a.id];
    if (scheduleId) rememberPlannerActivity(scheduleId, a.id);
    const activityLink = scheduledActivityLink(a, scheduleId);
    if ((!activityLink || a.skill !== "listening") && previous?.href?.startsWith("/") && !previous.href.startsWith("//")) {
      onLeave?.();
      router.push(previous.href);
      return;
    }
    if (activityLink) {
      onLeave?.();
      const attemptId =
        previous?.resumeAttemptId || previous?.preparedAttemptId;
      router.push(
        attemptId
          ? `${activityLink}&attempt=${encodeURIComponent(attemptId)}`
          : activityLink,
      );
      return;
    }
    if (a.lessonDraft || a.appLink?.startsWith("/")) {
      onLeave?.();
    }
    if (a.lessonDraft)
      window.dispatchEvent(
        new CustomEvent("frenchprep:create-lesson", {
          detail: {
            ...preparePlannerLesson(a.lessonDraft, a),
            scheduleId,
            activityId: a.id,
          },
        }),
      );
    else if (a.appLink?.startsWith("/"))
      router.push(
        a.skill === "vocabulary" ? vocabularyLaunchLink(a) : a.appLink,
      );
    else onDetails(a);
  }
  function launchState(a: Activity) {
    const entry = progress[a.id];
    // Advance preparation alone does not make an activity "started".
    const resumed =
      !!entry &&
      !a.checked &&
      !(entry.preparedAttemptId && !entry.resumeAttemptId);
    const label = resumed
      ? "Reprendre l’activité"
      : entry?.preparedAttemptId
        ? "Commencer l’activité · déjà préparée"
        : scheduledActivityLink(a, scheduleId)
          ? "Ouvrir l’activité"
          : a.appLinkLabel || "Préparer l’activité";
    return { resumed, label };
  }
  return { launch, launchState };
}
