// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { reportAIQueueStage } from "@/lib/ai/request-queue";
import { assertFreshQuizIntegrity } from "@/lib/quiz-integrity";
import { reviewAndRepairQuiz } from "@/lib/server/quiz-review";
import {
  assertNovelExerciseSentences,
  exerciseSentenceKeys,
} from "@/lib/practice-presentation";
import { normalizeGeneratedQuizForSelection } from "@/lib/ai/normalize-quiz";
import {
  formatSelectionSchema,
  unbalancedRequestedFormats,
  clickPracticeFormats,
  matchesRequestedFormat,
  type InteractiveQuestion,
} from "@/lib/interactive-practice";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import {
  generateValidatedJson,
  parseGeneratedJson,
} from "@/lib/ai/validated-json";
import {
  generatedGrammarSchema,
  grammarExercisePrompt,
  grammarExerciseSetSchema,
} from "@/lib/generated-content";

const requestSchema = z.object({
  format: formatSelectionSchema.default("mixed"),
  count: z.number().int().min(4).max(10).default(6),
  focus: z.string().trim().max(600).optional(),
  sourceSetId: z.string().trim().min(1).max(80).optional(),
  provider: z.enum(providers).default("manual"),
  response: z.string().max(250000).optional(),
});

async function queuedPOST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const input = requestSchema.parse(await jsonBody(request));
    // An old saved choice may name a typed format; only click formats are made.
    const servedFormat = clickPracticeFormats(input.format);
    const lesson = await db.grammarLesson.findUnique({ where: { id } });
    if (!lesson) throw new Error("Leçon introuvable.");
    const parsedLesson = generatedGrammarSchema.parse(
      JSON.parse(lesson.lessonJson),
    );
    let inspiration:
      | ReturnType<typeof grammarExerciseSetSchema.parse>["questions"]
      | undefined;
    if (input.sourceSetId) {
      const sourceSet = await db.grammarExerciseSet.findFirst({
        where: { id: input.sourceSetId, lessonId: lesson.id },
      });
      if (!sourceSet)
        throw new Error(
          "La série à améliorer est introuvable pour cette leçon.",
        );
      inspiration = grammarExerciseSetSchema.parse({
        titleFrench: sourceSet.titleFrench,
        instructionsFrench: sourceSet.instructionsFrench,
        questions: JSON.parse(sourceSet.questionsJson),
      }).questions;
    }
    const recent = await db.grammarExerciseSet.findMany({
      where: { lessonId: lesson.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { questionsJson: true },
    });
    const recentQuestions = recent.flatMap((set) => {
      try {
        return JSON.parse(set.questionsJson) as ReturnType<
          typeof grammarExerciseSetSchema.parse
        >["questions"];
      } catch {
        return [];
      }
    });
    const avoidSentences = [
      ...parsedLesson.examples.map((e) => e.french),
      ...recentQuestions.flatMap(exerciseSentenceKeys),
    ];
    const prompt = grammarExercisePrompt({
      lesson: parsedLesson,
      format: servedFormat,
      count: input.count,
      focus: input.focus,
      inspiration,
      avoidSentences,
    });

    if (input.provider === "manual" && !input.response)
      return Response.json({ prompt });
    const expectedFormat = servedFormat;
    const validate = (value: unknown) => {
      const normalized = normalizeGeneratedQuizForSelection(
        value,
        servedFormat,
      );
      const rawQuestions =
        normalized &&
        typeof normalized === "object" &&
        Array.isArray((normalized as { questions?: unknown }).questions)
          ? (normalized as { questions: unknown[] }).questions
          : [];
      const formatMismatches = rawQuestions.flatMap((question, index) => {
        if (!question || typeof question !== "object") return [];
        const item = question as InteractiveQuestion & Record<string, unknown>;
        if (matchesRequestedFormat(item, expectedFormat)) return [];
        const details = [
          `practiceFormat=${typeof item.practiceFormat === "string" ? item.practiceFormat : "absent"}`,
          `responseType=${item.responseType || "choice"}`,
          `questionLanguage=${item.questionLanguage || "absent"}`,
          `answer=${typeof item.expectedAnswer === "string" || typeof item.correctAnswer === "string" || typeof item.answerFrench === "string" ? "fourni" : "absent"}`,
          `tokens=${Array.isArray(item.tokens) ? item.tokens.length : 0}`,
          `pairs=${Array.isArray(item.pairs) ? item.pairs.length : 0}`,
        ];
        return [
          `question ${index + 1}: ${details.join(", ")} ne correspond à aucun format sélectionné (${servedFormat})`,
        ];
      });
      if (formatMismatches.length)
        throw new Error(
          `Formats demandés : ${servedFormat}. ${formatMismatches.join("; ")}.`,
        );
      const generated = grammarExerciseSetSchema.parse(normalized);
      if (generated.questions.length !== input.count)
        throw new Error(
          `La série doit contenir exactement ${input.count} questions.`,
        );
      const unbalancedFormats = unbalancedRequestedFormats(
        generated.questions,
        servedFormat,
      );
      if (unbalancedFormats.length)
        throw new Error(
          `La série ne répartit pas équitablement les formats sélectionnés : ${unbalancedFormats.join(", ")}.`,
        );
      assertNovelExerciseSentences(generated.questions, avoidSentences);
      assertFreshQuizIntegrity(generated.questions);
      return generated;
    };
    let generated;
    if (input.response !== undefined) {
      try {
        generated = validate(parseGeneratedJson(input.response));
      } catch (error) {
        if (error instanceof SyntaxError)
          throw new Error(
            "La réponse collée contient un JSON invalide ou incomplet. Collez l’objet JSON entier.",
          );
        throw error;
      }
    } else {
      generated = await generateValidatedJson(
        prompt,
        (text) => generate(input.provider, text, { feature: "grammar-quiz", task: "study-content" }),
        validate,
      );
    }

    if (input.provider === "manual")
      throw new Error(
        "La validation indépendante d’une nouvelle série nécessite une connexion automatique. Les séries enregistrées restent disponibles.",
      );
    reportAIQueueStage("Quiz · Vérifier la justesse et les consignes");
    const reviewed = await reviewAndRepairQuiz(
      generated,
      parsedLesson,
      (text) => generate(input.provider, text, { feature: "grammar-quiz", task: "grammar-analysis" }),
      (issues) =>
        generateValidatedJson(
          `${prompt}\nRépare ces problèmes pédagogiques précis sans changer le nombre ni les formats : ${issues}`,
          (text) => generate(input.provider, text, { feature: "grammar-quiz", task: "study-content" }),
          validate,
          undefined,
          { maxAttempts: 2 },
        ),
    );
    generated = reviewed.set;
    const exerciseSet = await db.grammarExerciseSet.create({
      data: {
        lessonId: lesson.id,
        titleFrench: generated.titleFrench,
        instructionsFrench: generated.instructionsFrench,
        format: servedFormat,
        focus: input.focus || "",
        questionsJson: JSON.stringify(
          generated.questions.map((q) => ({
            ...q,
            quizReview: reviewed.metadata,
          })),
        ),
      },
    });
    return Response.json({
      id: exerciseSet.id,
      titleFrench: exerciseSet.titleFrench,
      instructionsFrench: exerciseSet.instructionsFrench,
      format: exerciseSet.format,
      focus: exerciseSet.focus,
      questionCount: generated.questions.length,
      createdAt: exerciseSet.createdAt,
    });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: lessonId } = await params;
    const input = z
      .object({ id: z.string().trim().min(1).max(80) })
      .parse(await jsonBody(request));
    await db.$transaction(async (tx) => {
      const set = await tx.grammarExerciseSet.findFirst({
        where: { id: input.id, lessonId },
        select: { id: true },
      });
      if (!set)
        throw new Error("Cette série est introuvable dans cette leçon.");
      await tx.practiceSession.deleteMany({
        where: { grammarExerciseSetId: set.id },
      });
      await tx.grammarExerciseSet.delete({ where: { id: set.id } });
    });
    return Response.json({ deleted: true });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Grammaire", queuedPOST);
