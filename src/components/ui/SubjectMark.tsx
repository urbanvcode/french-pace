// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { LucideIcon } from "lucide-react";
import { JobMark, MarkLook, type JobMarkState } from "@/components/ui/ActivityMarks";
import type { JobSubject } from "@/lib/job-subject";
import { skillColors } from "@/lib/skill-appearance";
import IconMark from "./IconMark";
import { AiIcon, AskQuizIcon, ExamIcon, LessonIcon, NewsIcon, PlanIcon, TutorNavIcon } from "./icons";
import { skillIcons } from "./skill-icons";
import s from "./SubjectMark.module.css";

const areaIcons = {
  plan: PlanIcon,
  exam: ExamIcon,
  lesson: LessonIcon,
  news: NewsIcon,
  tutor: TutorNavIcon,
  practice: AskQuizIcon,
  ai: AiIcon,
} as const;

/** A competence keeps its own colour; the app's other areas take the flag's. */
export const subjectTint = (subject: JobSubject) =>
  subject in skillColors ? skillColors[subject as keyof typeof skillColors] : "var(--tint-flag-a)";

/**
 * What a job is about, as its competence's or area's icon, with the job's state as a small badge on
 * it. Used by « Vos générations », the bell and the small notice, so a line reads at a glance.
 * Decorative: the words beside it say the same.
 */
export default function SubjectMark({
  subject,
  state,
  progress,
  fresh = false,
}: {
  subject: JobSubject;
  state: JobMarkState;
  /** From 0 to 1, for a running job's ring. */
  progress?: number;
  fresh?: boolean;
}) {
  const Icon: LucideIcon = subject in areaIcons ? areaIcons[subject as keyof typeof areaIcons] : skillIcons[subject as keyof typeof skillIcons];
  return (
    <span className={s.subject} data-subject={subject} aria-hidden="true">
      <IconMark size="large" tint={subjectTint(subject)}>
        <Icon />
      </IconMark>
      <span className={s.state}>
        <MarkLook.Provider value="drawn">
          <JobMark state={state} progress={progress} size="sm" fresh={fresh} />
        </MarkLook.Provider>
      </span>
    </span>
  );
}
