import type { StudioLesson } from "./studio-fixtures";
/** The viewer needs teaching and the production prompt, not unattempted quiz keys. */
export function publicStudioLesson(lesson: StudioLesson): StudioLesson {
  return {
    ...lesson,
    practice: {
      production: lesson.practice.production,
      checklist: lesson.practice.checklist,
      question: "",
      options: [],
      manipulation: { prompt: "", before: "", answers: [], explanation: "" },
    },
  };
}
