import { withAIQueue } from "@/lib/ai/request-queue";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";
import {
  EASY_NEWS_EXPLANATION_PROMPT_VERSION,
  EASY_NEWS_PROMPT_VERSION,
  EASY_NEWS_STUDY_CACHE_LEVEL,
  easyNewsStudyPackSchema,
  easyNewsStudyPrompt,
  hydrateNewsStory,
  validateEasyNewsPackGrounding,
} from "@/lib/easy-news";
import { cleanEasyNewsArticleText } from "@/lib/easy-news-shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inFlight = globalThis as typeof globalThis & {
  easyNewsPackJobs?: Map<string, Promise<unknown>>;
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ storyId: string }> },
) {
  try {
    const { storyId } = await params;
    const pack = await db.newsStudyPack.findFirst({
      where: {
        storyId,
        cefrLevel: EASY_NEWS_STUDY_CACHE_LEVEL,
        promptVersion: EASY_NEWS_PROMPT_VERSION,
      },
      orderBy: { createdAt: "desc" },
    });
    return Response.json({
      cefrLevel: "MIXED",
      pack: pack ? JSON.parse(pack.contentJson) : null,
    });
  } catch (error) {
    return failure(error);
  }
}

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

    const cached = await db.newsStudyPack.findFirst({
      where: {
        storyId,
        cefrLevel: EASY_NEWS_STUDY_CACHE_LEVEL,
        promptVersion: EASY_NEWS_PROMPT_VERSION,
      },
      orderBy: { createdAt: "desc" },
    });
    if (cached)
      return Response.json({
        pack: JSON.parse(cached.contentJson),
        cached: true,
      });

    const story = await db.newsStory.findUnique({ where: { id: storyId } });
    if (!story)
      return Response.json(
        { error: "Cette actualité n’est plus disponible." },
        { status: 404 },
      );
    const source =
      story.rawText.trim().length >= 180
        ? story
        : await hydrateNewsStory(story.id);
    const sourceText = cleanEasyNewsArticleText(source.rawText);
    if (sourceText.trim().length < 180) {
      throw new Error(
        "Le texte complet de l’article n’est pas disponible. Ouvrez la source originale pour le consulter.",
      );
    }
    if (sourceText !== source.rawText) {
      await db.newsStory.update({
        where: { id: source.id },
        data: { rawText: sourceText },
      });
    }
    const sourceHash = createHash("sha256").update(sourceText).digest("hex");
    const easyVersion = await db.newsSimplification.findUnique({
      where: { storyId },
    });
    if (
      !easyVersion ||
      easyVersion.sourceHash !== sourceHash ||
      easyVersion.promptVersion !== EASY_NEWS_EXPLANATION_PROMPT_VERSION
    ) {
      throw new Error(
        "La version en français facile doit être créée avant l’analyse complète.",
      );
    }
    const prompt = easyNewsStudyPrompt({
      title: source.title,
      sourceName: source.sourceName,
      sourceUrl: source.sourceUrl,
      rawText: sourceText,
      easyText: easyVersion.contentText,
    });
    if (body.provider === "manual" && !body.response)
      return Response.json({ prompt });

    if (!inFlight.easyNewsPackJobs) inFlight.easyNewsPackJobs = new Map();
    const cacheLevel = EASY_NEWS_STUDY_CACHE_LEVEL;
    const jobKey = `${storyId}:${cacheLevel}:${EASY_NEWS_PROMPT_VERSION}`;
    const existingJob = inFlight.easyNewsPackJobs.get(jobKey);
    if (existingJob && !body.response) return Response.json(await existingJob);

    const task = (async () => {
      const validate = (raw: string) =>
        validateEasyNewsPackGrounding(
          easyNewsStudyPackSchema.parse(parseJson(raw)),
          sourceText,
          easyVersion.contentText,
        );
      let pack: ReturnType<typeof validate>;
      if (body.response) {
        pack = validate(body.response);
      } else {
        const raw = await generate(body.provider, prompt, { feature: "news-study-pack" });
        try {
          pack = validate(raw);
        } catch (cause) {
          const reason =
            cause instanceof Error
              ? cause.message
              : "Les citations ne correspondent pas aux textes.";
          const retryPrompt = `${prompt}\n\nCORRECTION OBLIGATOIRE : ta première réponse n’a pas été acceptée : ${reason} Recommence la fiche en vérifiant chaque citation, mot et exemple directement dans le texte original ou le français facile. Associe chaque élément à la version où il apparaît exactement. Retourne uniquement le JSON complet conforme au schéma.`;
          pack = validate(await generate(body.provider, retryPrompt, { feature: "news-study-pack" }));
        }
      }
      const saved = await db.newsStudyPack.upsert({
        where: {
          storyId_cefrLevel_promptVersion: {
            storyId,
            cefrLevel: cacheLevel,
            promptVersion: EASY_NEWS_PROMPT_VERSION,
          },
        },
        create: {
          storyId,
          cefrLevel: cacheLevel,
          promptVersion: EASY_NEWS_PROMPT_VERSION,
          contentJson: JSON.stringify(pack),
        },
        update: { contentJson: JSON.stringify(pack) },
      });
      return { pack: JSON.parse(saved.contentJson), cached: false };
    })();
    inFlight.easyNewsPackJobs.set(jobKey, task);
    try {
      return Response.json(await task);
    } finally {
      if (inFlight.easyNewsPackJobs.get(jobKey) === task)
        inFlight.easyNewsPackJobs.delete(jobKey);
    }
  } catch (error) {
    return failure(error);
  }
}

const queued = withAIQueue("Actualité en français", queuedPOST);

/**
 * A story whose study pack is already saved answers at once, as GET does. Speed pass (11 Nov):
 * opening such a story went through the AI queue (a job, then its worker) to read the same saved
 * pack, about 260 ms and a finished job each time. The handler's own check is unchanged.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ storyId: string }> },
) {
  try {
    const body = JSON.parse(await request.clone().text()) as { response?: unknown };
    if (!body.response) {
      const cached = await db.newsStudyPack.findFirst({
        where: {
          storyId: (await context.params).storyId,
          cefrLevel: EASY_NEWS_STUDY_CACHE_LEVEL,
          promptVersion: EASY_NEWS_PROMPT_VERSION,
        },
        orderBy: { createdAt: "desc" },
      });
      if (cached) return Response.json({ pack: JSON.parse(cached.contentJson), cached: true });
    }
  } catch {}
  return queued(request, context);
}
