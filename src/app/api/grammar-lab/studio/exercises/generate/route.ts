// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { withAIQueue, reportAIQueueStage } from "@/lib/ai/request-queue";
import { generateValidatedJson } from "@/lib/ai/validated-json";
import {
  grammarExercisePrompt,
  freshGrammarExerciseSetSchema,
} from "@/lib/generated-content";
import { assertFreshQuizIntegrity } from "@/lib/quiz-integrity";
import { reviewAndRepairQuiz } from "@/lib/server/quiz-review";
import { completeQuizChoiceFeedback } from "@/lib/server/quiz-feedback-repair";
import { repairQuizQuestions } from "@/lib/server/quiz-question-repair";
import {
  assertNovelExerciseSentences,
  exerciseSentenceKeys,
} from "@/lib/practice-presentation";
import {
  matchesRequestedFormat,
  formatSelectionSchema,
  clickPracticeFormats,
  selectedPracticeFormats,
} from "@/lib/interactive-practice";
import { normalizeGeneratedQuizForSelection } from "@/lib/ai/normalize-quiz";
import {
  resolveStudioLesson,
  studioTeachingSource,
  saveStudioSet,
  STUDIO_SET,
  studioRevisionId,
} from "@/lib/grammar-lab/studio-exercises";
import { db } from "@/lib/db";
import {
  studioQuizAuthoringFormats,
  studioQuizMissingFormats,
} from "@/lib/grammar-lab/studio-quiz-formats";
import { failure, jsonBody } from "@/lib/http";
export const maxDuration = 600;
async function handler(req: Request) {
  try {
    const input = z
      .object({
        lessonId: z.string().max(40),
        format: formatSelectionSchema.default("mixed"),
        count: z.number().int().min(4).max(10).default(6),
        focus: z.string().trim().max(600).default(""),
        provider: z.enum(providers).refine((p) => p !== "manual"),
        requestId: z.string().uuid(),
      })
      .parse(await jsonBody(req));
    const lesson = await resolveStudioLesson(input.lessonId),
      revisionId = studioRevisionId(lesson);
    if (selectedPracticeFormats(input.format).length > input.count)
      throw new Error("Prévoyez au moins une question par type sélectionné.");
    const existing = await db.grammarLabSession.findFirst({
      where: {
        id: `studio-generated:${input.requestId}`,
        mode: STUDIO_SET,
        revisionId,
      },
    });
    if (existing) return Response.json({ setId: existing.id });
    const recent = await db.grammarLabSession.findMany({
      where: {
        mode: STUDIO_SET,
        revision: { lessonId: `studio:${lesson.id}` },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    });
    const refreshed = await db.grammarLabSession.findMany({
      where: { mode: "studio-example-set", revisionId },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { checksJson: true },
    });
    const avoid = [
      ...recent.flatMap((r) =>
        (
          JSON.parse(r.checksJson).questions as Parameters<
            typeof exerciseSentenceKeys
          >[0][]
        ).flatMap(exerciseSentenceKeys),
      ),
      ...refreshed.flatMap((r) =>
        (
          JSON.parse(r.checksJson).examples as { sentence: { text: string } }[]
        ).map((e) => e.sentence.text),
      ),
    ];
    const authoringFormats = studioQuizAuthoringFormats(
      clickPracticeFormats(input.format),
      input.count,
    );
    const source = studioTeachingSource(lesson),
      prompt =
        grammarExercisePrompt({
          lesson: source,
          format: authoringFormats,
          count: input.count,
          focus: input.focus,
          avoidSentences: avoid,
        }) +
        `\nSchéma obligatoire pour cette nouvelle série : ${JSON.stringify(z.toJSONSchema(freshGrammarExerciseSetSchema))}`;
    const validate = async (value: unknown) => {
      let set = freshGrammarExerciseSetSchema.parse(
        normalizeGeneratedQuizForSelection(value, authoringFormats),
      );
      if (set.questions.length !== input.count)
        throw new Error(`Il faut exactement ${input.count} questions.`);
      const mismatched = set.questions.filter(
        (q) => !matchesRequestedFormat(q, authoringFormats),
      );
      if (mismatched.length)
        throw new Error(
          `Respectez les formats sélectionnés (${authoringFormats}) : ${mismatched.map((q) => `${q.id} : practiceFormat=${q.practiceFormat}, responseType=${q.responseType}`).join(" ; ")}.`,
        );
      const missing = studioQuizMissingFormats(set.questions, input.format);
      if (missing.length)
        throw new Error(
          `Répartissez les questions entre tous les types sélectionnés : ${missing.join(", ")}.`,
        );
      set = freshGrammarExerciseSetSchema.parse(
        await completeQuizChoiceFeedback(set, source, (p) =>
          generate(input.provider, p, { feature: "studio-exercises", task: "grammar-analysis" }),
        ),
      );
      assertFreshQuizIntegrity(set.questions);
      assertNovelExerciseSentences(set.questions, [
        ...source.examples.map((e) => e.french),
        ...avoid,
      ]);
      return set;
    };
    await reportAIQueueStage("Studio · Préparer une nouvelle série");
    const draft = await generateValidatedJson(
      prompt,
      (p) => generate(input.provider, p, { feature: "studio-exercises", task: "grammar-analysis" }),
      validate,
      undefined,
      { maxAttempts: 3 },
    );
    await reportAIQueueStage("Studio · Vérifier les questions et les réponses");
    const reviewed = await reviewAndRepairQuiz(
      draft,
      source,
      (p) => generate(input.provider, p, { feature: "studio-exercises", task: "grammar-analysis" }),
      (issues, current) =>
        repairQuizQuestions(
          current,
          issues,
          source,
          (p) => generate(input.provider, p, { feature: "studio-exercises", task: "grammar-analysis" }),
          validate,
        ),
    );
    await reportAIQueueStage("Studio · Enregistrer la série");
    const saved = await saveStudioSet(
      lesson.id,
      {
        ...reviewed.set,
        format: input.format,
        focus: input.focus,
        provider: input.provider,
        review: reviewed.metadata,
        source: "generated",
      },
      input.requestId,
    );
    return Response.json({ setId: saved.id });
  } catch (error) {
    return failure(error);
  }
}
export const POST = withAIQueue("Grammar Studio · Nouvelle série", handler);
