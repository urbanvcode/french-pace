// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { StudioLesson } from "./studio-fixtures";
/** The viewer needs the teaching and its in-lesson checks (recognition with
 * option feedback, a self-checked transformation), not the separate quiz keys. */
export function publicStudioLesson(lesson: StudioLesson): StudioLesson {
  return {
    ...lesson,
    practice: {
      production: lesson.practice.production,
      checklist: lesson.practice.checklist,
      question: lesson.practice.question,
      options: lesson.practice.options,
      manipulation: lesson.practice.manipulation,
    },
  };
}
