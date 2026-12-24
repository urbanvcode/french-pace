// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { parseJson, cefr } from "@/lib/schemas";
import {
  generatedWritingSchema,
  writingGenerationPrompt,
} from "@/lib/generated-content";
import { failure, jsonBody } from "@/lib/http";
import { randomUUID } from "node:crypto";
import { writingFromRecipe, writingInputFromRequest } from "@/lib/lesson-creator-adapters";
import type { WritingResult } from "@/lib/generation/recipes/writing";
import { lessonCreatorEngineOn, runLessonJob } from "@/lib/server/lesson-creator-engine";
import { saveGeneratedWriting } from "@/lib/server/lesson-creator-save";
import { writeScript } from "@/lib/server/script-writer";
import { classifyGenerationError } from "@/lib/ai/telemetry";
import { WRITTEN_BRIEF } from "@/lib/spoken-script/writing";

async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        exam: z.enum(["tcf", "tef", "general"]),
        task: z.string().trim().min(1).max(30),
        level: cefr,
        theme: z.string().trim().max(180).default(""),
        instructions: z.string().trim().max(4000).optional(),
        lessonId: z.string().optional(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(200000).optional(),
      })
      .parse(await jsonBody(req));
    const allowed =
      b.exam === "tcf"
        ? ["task1", "task2", "task3"]
        : b.exam === "tef"
          ? ["sectionA", "sectionB"]
          : ["opinion", "email", "summary"];
    if (!allowed.includes(b.task))
      throw new Error("Cette tâche ne correspond pas au parcours choisi.");
    const source = b.lessonId
      ? await db.lesson.findUniqueOrThrow({ where: { id: b.lessonId } })
      : null;
    // The recipes (6.7), when this skill's flag is on. A pasted reply keeps the path below.
    if (lessonCreatorEngineOn("writing", b.provider, b.response)) {
      const { result } = await runLessonJob<WritingResult>({
        skill: "writing",
        provider: b.provider,
        input: writingInputFromRequest(b, source ? { title: source.title, text: source.rawText } : null, randomUUID()),
      });
      const saved = await saveGeneratedWriting({
        exam: b.exam,
        task: b.task,
        lessonId: source?.id,
        result: writingFromRecipe(result, { level: b.level, theme: b.theme }),
      });
      return Response.json({ id: saved.id });
    }
    const prompt =
      writingGenerationPrompt({
        ...b,
        source: source ? { title: source.title, text: source.rawText } : null,
      }) +
      (b.instructions
        ? `\nConsigne du programme à respecter : ${b.instructions}`
        : "");
    if (b.provider === "manual" && !b.response)
      return Response.json({ prompt });
    const usual = async () => generatedWritingSchema.parse(parseJson(b.response ?? (await generate(b.provider, prompt, { feature: "lesson-creator-writing", task: "writing-assistance" }))));
    // The texts to read come from people, as in the activities; a reply that can't be used is asked for the usual way.
    const result = b.provider === "codex-cli" && !b.response
      ? await writeScript("writing", `${WRITTEN_BRIEF}\n\n${prompt}`, {}).then((reply) => generatedWritingSchema.parse(parseJson(reply))).catch((error) => { if (classifyGenerationError(error) === "cancelled") throw error; return usual(); })
      : await usual();
    const saved = await saveGeneratedWriting({ exam: b.exam, task: b.task, lessonId: source?.id, result });
    return Response.json({ id: saved.id });
  } catch (e) {
    return failure(e);
  }
}

export const POST = withAIQueue("Expression écrite", queuedPOST);
