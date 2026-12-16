// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { documentText, type QuestionDocument } from "@/lib/quiz/question-prompt";
import { documentPart, questionsPart, questionsRecipe, reviewPart, type QuestionsInput } from "./questions";
import { tidyReply } from "./reading";
import type { GenerationRecipe, RecipePart } from "../engine/recipe";

/**
 * A new set of questions for a saved lesson (6.8): the lesson's text is the document, so this is the
 * questions stage as it is, with its checks and its required review, and the job's input is the
 * stage's own. Only the reply's `v` is tidied, the same way reading does it, because the model
 * numbers it as it likes. Not on the API allowlist.
 */
export const LESSON_QUIZ_RECIPE = "lesson-quiz";

export type LessonQuizRequest = {
  title: string;
  text: string;
  level: string;
  count: number;
  /** Earlier questions of this lesson, so the new set asks something else. */
  avoid: string[];
};

/** The questions stage's own input for a lesson: exactly `count` questions, by clicking. */
export function lessonQuizInput({ title, text, level, count, avoid }: LessonQuizRequest): QuestionsInput {
  return {
    document: { kind: "reading", title, passages: [{ title, text }] },
    level,
    mission: `Une nouvelle série sur cette leçon, réellement différente des questions déjà posées : change les angles, les formulations et les détails ciblés, couvre des parties différentes du texte. Questions déjà utilisées (à éviter) : ${JSON.stringify(avoid)}`,
    min: count,
    max: count,
    allowedKinds: ["choice"],
  };
}

const stage = questionsPart();
const questions: RecipePart = {
  ...stage,
  async run(context) {
    const document = context.deps.document as QuestionDocument;
    const { complete } = context;
    return stage.run({
      ...context,
      complete: async (request) => {
        const result = await complete(request);
        return { ...result, text: tidyReply(result.text, documentText(document)) };
      },
    });
  },
};

export const lessonQuizRecipe: GenerationRecipe = {
  ...questionsRecipe,
  name: LESSON_QUIZ_RECIPE,
  parts: [documentPart(), questions, reviewPart()],
};
