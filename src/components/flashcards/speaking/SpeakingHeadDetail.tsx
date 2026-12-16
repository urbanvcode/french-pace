// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import Badge from "@/components/ui/Badge";
import QuotedText from "@/components/ui/QuotedText";
import { DurationIcon, TaskIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import type { PublicSpeakingExercise } from "@/lib/schedule/speaking-content";
import { speakingTaskSpec } from "@/lib/schedule/speaking-task";
import s from "./Speaking.module.css";

export const speakingDuration = (seconds: number) =>
  seconds % 60
    ? `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, "0")}`
    : `${seconds / 60} min`;

/** A speaking activity's own facts: its task, level and speaking time as marks, then its mission. */
export function SpeakingHeadDetail({
  exercise,
  level,
  mission = true,
}: {
  exercise: PublicSpeakingExercise;
  level?: string;
  mission?: boolean;
}) {
  const spec = speakingTaskSpec(exercise.task);
  return (
    <>
      <span className={s.detailMarks}>
        <Badge icon={<TaskIcon size={iconSize.sm} aria-hidden="true" />}>
          {spec.examLabel} · {spec.label}
        </Badge>
        {level && <Badge>{level}</Badge>}
        <Badge icon={<DurationIcon size={iconSize.sm} aria-hidden="true" />}>
          {speakingDuration(spec.timeSec)} de parole
        </Badge>
      </span>
      {mission && (
        <p className={`${t.body} ${s.detailMission}`}>
          <QuotedText text={exercise.activityMission} />
        </p>
      )}
    </>
  );
}
