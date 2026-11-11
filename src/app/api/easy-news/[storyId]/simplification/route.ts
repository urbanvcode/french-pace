import { withAIQueue } from "@/lib/ai/request-queue";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import {
  EASY_NEWS_EXPLANATION_PROMPT_VERSION,
  easyNewsExplanationPrompt,
  hydrateNewsStory,
  validateEasyNewsExplanation,
} from "@/lib/easy-news";
import { cleanEasyNewsArticleText } from "@/lib/easy-news-shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inFlight = globalThis as typeof globalThis & {
  easyNewsExplanationJobs?: Map<string, Promise<unknown>>;
};

async function queuedPOST(
  request: Request,
  { params }: { params: Promise<{ storyId: string }> },
) {
  try {
    const { storyId } = await params;
    const body = z
      .object({
        provider: z.enum(providers).default("manual"),
        response: z.string().max(100_000).optional(),
      })
      .parse(await jsonBody(request));

    const found = await db.newsStory.findUnique({ where: { id: storyId } });
    if (!found)
      return Response.json(
        { error: "Cette actualité n’est plus disponible." },
        { status: 404 },
      );
    const story =
      found.rawText.trim().length >= 180
        ? found
        : await hydrateNewsStory(storyId);
    const rawText = cleanEasyNewsArticleText(story.rawText);
    if (rawText.trim().length < 180)
      throw new Error(
        "Le texte complet de l’article n’est pas disponible. Ouvrez la source originale pour le consulter.",
      );

    if (rawText !== story.rawText) {
      await db.newsStory.update({ where: { id: storyId }, data: { rawText } });
    }
    const sourceHash = createHash("sha256").update(rawText).digest("hex");
    const cached = await db.newsSimplification.findUnique({
      where: { storyId },
    });
    if (
      cached?.sourceHash === sourceHash &&
      cached.promptVersion === EASY_NEWS_EXPLANATION_PROMPT_VERSION
    ) {
      return Response.json({ text: cached.contentText, cached: true });
    }

    const prompt = easyNewsExplanationPrompt({
      title: story.title,
      sourceName: story.sourceName,
      sourceUrl: story.sourceUrl,
      rawText,
    });
    if (body.provider === "manual" && !body.response)
      return Response.json({ prompt });

    if (!inFlight.easyNewsExplanationJobs)
      inFlight.easyNewsExplanationJobs = new Map();
    const jobKey = `${storyId}:${sourceHash}:${EASY_NEWS_EXPLANATION_PROMPT_VERSION}`;
    const existingJob = inFlight.easyNewsExplanationJobs.get(jobKey);
    if (existingJob && !body.response) return Response.json(await existingJob);

    const task = (async () => {
      const generated =
        body.response ||
        (await generate(body.provider, prompt, { feature: "news-simplification", json: false }));
      const text = validateEasyNewsExplanation(generated, rawText.length);
      const saved = await db.newsSimplification.upsert({
        where: { storyId },
        create: {
          storyId,
          sourceHash,
          promptVersion: EASY_NEWS_EXPLANATION_PROMPT_VERSION,
          contentText: text,
        },
        update: {
          sourceHash,
          promptVersion: EASY_NEWS_EXPLANATION_PROMPT_VERSION,
          contentText: text,
        },
      });
      return { text: saved.contentText, cached: false };
    })();
    inFlight.easyNewsExplanationJobs.set(jobKey, task);
    try {
      return Response.json(await task);
    } finally {
      if (inFlight.easyNewsExplanationJobs.get(jobKey) === task)
        inFlight.easyNewsExplanationJobs.delete(jobKey);
    }
  } catch (error) {
    return failure(error);
  }
}

const queued = withAIQueue("Actualité en français", queuedPOST);

/**
 * A story whose explanation is already saved answers at once. Speed pass (11 Nov): opening such a
 * story went through the AI queue (a job, then its worker) to read the same saved text, about
 * 260 ms and a finished job each time. Anything else (no saved text, a short story still to
 * fetch, a pasted reply) goes to the queue as before.
 */
async function savedExplanation(storyId: string, request: Request) {
  let response: unknown;
  try {
    response = (JSON.parse(await request.clone().text()) as { response?: unknown }).response;
  } catch {
    return null;
  }
  if (response) return null;
  const story = await db.newsStory.findUnique({ where: { id: storyId } });
  if (!story || story.rawText.trim().length < 180) return null;
  const rawText = cleanEasyNewsArticleText(story.rawText);
  if (rawText.trim().length < 180) return null;
  const sourceHash = createHash("sha256").update(rawText).digest("hex");
  const cached = await db.newsSimplification.findUnique({ where: { storyId } });
  if (cached?.sourceHash !== sourceHash || cached.promptVersion !== EASY_NEWS_EXPLANATION_PROMPT_VERSION)
    return null;
  if (rawText !== story.rawText)
    await db.newsStory.update({ where: { id: storyId }, data: { rawText } });
  return Response.json({ text: cached.contentText, cached: true });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ storyId: string }> },
) {
  try {
    const saved = await savedExplanation((await context.params).storyId, request);
    if (saved) return saved;
  } catch {}
  return queued(request, context);
}
