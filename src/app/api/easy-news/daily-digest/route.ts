// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import {
  getEasyNewsForCachedDate,
  getEasyNewsToday,
  localNewsDateKey,
} from "@/lib/easy-news";
import {
  EASY_NEWS_DAILY_DIGEST_PROMPT_VERSION,
  easyNewsDailyDigestPrompt,
  prepareEasyNewsDailyDigestStories,
  validateEasyNewsDailyDigest,
} from "@/lib/easy-news-digest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inFlight = globalThis as typeof globalThis & {
  easyNewsDailyDigestJobs?: Map<string, Promise<unknown>>;
};

function digestSources(
  stories: ReturnType<typeof prepareEasyNewsDailyDigestStories>,
) {
  return stories.map(({ title, source, category, sourceUrl, imageUrl }) => ({
    title,
    source,
    category,
    sourceUrl,
    imageUrl,
  }));
}

async function queuedPOST(request: Request) {
  try {
    const body = z
      .object({
        provider: z.enum(providers).default("manual"),
        dateKey: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        response: z.string().trim().min(1).max(100_000).optional(),
        regenerate: z.boolean().default(false),
      })
      .parse(await jsonBody(request));
    const dateKey = body.dateKey || localNewsDateKey();
    const edition =
      dateKey === localNewsDateKey()
        ? await getEasyNewsToday()
        : await getEasyNewsForCachedDate(dateKey);
    if (edition.dateKey !== dateKey)
      throw new Error("Cette édition n’est plus disponible.");
    const stories = prepareEasyNewsDailyDigestStories(edition.stories);
    if (!stories.length)
      throw new Error(
        "Aucun sujet n’est disponible pour préparer le résumé de cette édition.",
      );

    const sourceHash = createHash("sha256")
      .update(JSON.stringify(stories))
      .digest("hex");
    const cached = await db.newsDailyDigest.findUnique({
      where: { dateKey: edition.dateKey },
    });
    if (
      !body.regenerate &&
      cached?.sourceHash === sourceHash &&
      cached.promptVersion === EASY_NEWS_DAILY_DIGEST_PROMPT_VERSION
    ) {
      const digest = validateEasyNewsDailyDigest(cached.contentText, stories);
      return Response.json({
        digest,
        dateKey: edition.dateKey,
        storyCount: stories.length,
        sources: digestSources(stories),
        cached: true,
      });
    }

    const prompt = easyNewsDailyDigestPrompt({
      dateKey: edition.dateKey,
      stories,
    });
    if (body.provider === "manual" && !body.response)
      return Response.json({
        prompt,
        dateKey: edition.dateKey,
        storyCount: stories.length,
        sources: digestSources(stories),
      });

    if (!inFlight.easyNewsDailyDigestJobs)
      inFlight.easyNewsDailyDigestJobs = new Map();
    const jobKey = `${edition.dateKey}:${sourceHash}:${EASY_NEWS_DAILY_DIGEST_PROMPT_VERSION}`;
    const existingJob = inFlight.easyNewsDailyDigestJobs.get(jobKey);
    if (existingJob && !body.response) return Response.json(await existingJob);

    const task = (async () => {
      const generated =
        body.response ||
        (await generate(body.provider, prompt, { feature: "news-digest", json: false }));
      const digest = validateEasyNewsDailyDigest(generated, stories);
      const saved = await db.newsDailyDigest.upsert({
        where: { dateKey: edition.dateKey },
        create: {
          dateKey: edition.dateKey,
          sourceHash,
          promptVersion: EASY_NEWS_DAILY_DIGEST_PROMPT_VERSION,
          contentText: JSON.stringify(digest),
        },
        update: {
          sourceHash,
          promptVersion: EASY_NEWS_DAILY_DIGEST_PROMPT_VERSION,
          contentText: JSON.stringify(digest),
        },
      });
      return {
        digest: validateEasyNewsDailyDigest(saved.contentText, stories),
        dateKey: edition.dateKey,
        storyCount: stories.length,
        sources: digestSources(stories),
        cached: false,
      };
    })();
    if (!body.response) inFlight.easyNewsDailyDigestJobs.set(jobKey, task);
    try {
      return Response.json(await task);
    } finally {
      if (inFlight.easyNewsDailyDigestJobs.get(jobKey) === task)
        inFlight.easyNewsDailyDigestJobs.delete(jobKey);
    }
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Actualité en français", queuedPOST);
