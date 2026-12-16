// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";
import {
  balanceDailyFrenchAnswers,
  dailyConversationSeriesKey,
  dailyFrenchLevelSchema,
  dailyFrenchPrompt,
  dailyFrenchSchema,
} from "@/lib/daily-french";

async function queuedPOST(request: Request) {
  try {
    const body = z
      .object({
        topic: z.string().trim().min(2).max(120),
        category: z.string().trim().min(2).max(60).default("Vie quotidienne"),
        level: dailyFrenchLevelSchema.default("B1"),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(180000).optional(),
        daily: z.boolean().default(false),
      })
      .parse(await jsonBody(request));
    const today = new Date().toISOString().slice(0, 10);
    const dailyKey = body.daily ? `${today}:${body.level}` : null;
    if (dailyKey) {
      const existing = await db.dailyConversation.findUnique({
        where: { dailyKey },
      });
      if (existing) return Response.json({ id: existing.id, reused: true });
    }
    const prompt = dailyFrenchPrompt({
      topic: body.topic,
      category: body.category,
      level: body.level,
    });
    if (body.provider === "manual" && !body.response)
      return Response.json({ prompt });
    const generatedContent = dailyFrenchSchema.parse(
      parseJson(
        body.response ??
          (await generate(body.provider, prompt, { feature: "daily-french", task: "study-content" })),
      ),
    );
    const seriesKey = dailyConversationSeriesKey(
      body.topic,
      body.category,
      body.level,
    );
    const latestVersion = await db.dailyConversation.findFirst({
      where: { seriesKey },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    const version = (latestVersion?.version ?? 0) + 1;
    const { content } = balanceDailyFrenchAnswers(
      generatedContent,
      `${seriesKey}:${version}`,
    );
    const conversation = await db.dailyConversation.create({
      data: {
        seriesKey,
        version,
        dailyKey,
        topic: body.topic,
        category: body.category,
        level: body.level,
        titleFrench: content.titleFrench,
        settingFrench: content.settingFrench,
        objectiveFrench: content.objectiveFrench,
        conversationJson: JSON.stringify(content),
      },
    });
    return Response.json({ id: conversation.id, reused: false });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Français du jour", queuedPOST);
