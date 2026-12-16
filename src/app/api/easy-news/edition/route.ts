// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { fetchArticle } from "@/lib/ingestion/article";
import { fetchRfi } from "@/lib/ingestion/rfi";
import { canonicalNewsUrl, classifyNewsCategory } from "@/lib/easy-news";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T12:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
    );
  }, "Date invalide.");

export async function POST(request: Request) {
  try {
    const { dateKey, url: inputUrl } = z
      .object({
        dateKey: dateKeySchema,
        url: z.string().trim().url().max(2_000),
      })
      .parse(await jsonBody(request));
    const parsedUrl = new URL(inputUrl);
    const sourceKey = /(^|\.)rfi\.fr$/i.test(parsedUrl.hostname)
      ? "rfi"
      : "franceinfo";
    const sourceUrl = canonicalNewsUrl(inputUrl, sourceKey);
    const article =
      sourceKey === "rfi"
        ? await fetchRfi(sourceUrl)
        : await fetchArticle(sourceUrl);
    const durationSeconds =
      "durationSeconds" in article &&
      typeof article.durationSeconds === "number"
        ? article.durationSeconds
        : undefined;
    const sourceName =
      sourceKey === "rfi" ? "RFI · Journal en français facile" : "franceinfo";
    const articleDate = new Date(`${dateKey}T12:00:00.000Z`);
    const story = await db.newsStory.upsert({
      where: { sourceUrl },
      create: {
        sourceKey,
        sourceName,
        sourceUrl,
        title: article.title,
        publishedAt: articleDate,
        category: classifyNewsCategory(
          `${article.title} ${article.rawText.slice(0, 1_200)}`,
        ),
        excerpt: article.rawText.slice(0, 700),
        rawText: article.rawText,
        audioUrl: article.audioUrl,
        imageUrl: article.imageUrl,
        videoUrl: article.videoUrl,
        durationSeconds,
      },
      update: {
        sourceName,
        title: article.title,
        publishedAt: articleDate,
        category: classifyNewsCategory(
          `${article.title} ${article.rawText.slice(0, 1_200)}`,
        ),
        excerpt: article.rawText.slice(0, 700),
        rawText: article.rawText,
        ...(article.audioUrl ? { audioUrl: article.audioUrl } : {}),
        ...(article.imageUrl ? { imageUrl: article.imageUrl } : {}),
        ...(article.videoUrl ? { videoUrl: article.videoUrl } : {}),
        ...(durationSeconds ? { durationSeconds } : {}),
      },
      select: { id: true },
    });
    const edition = await db.newsEdition.upsert({
      where: { dateKey },
      create: { dateKey },
      update: {},
      select: { id: true },
    });
    const lastStory = await db.newsEditionStory.findFirst({
      where: { editionId: edition.id },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    await db.newsEditionStory.upsert({
      where: {
        editionId_storyId: { editionId: edition.id, storyId: story.id },
      },
      create: {
        editionId: edition.id,
        storyId: story.id,
        position: (lastStory?.position ?? -1) + 1,
      },
      update: {},
    });
    return Response.json({ ok: true, dateKey, storyId: story.id });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { dateKey } = z
      .object({ dateKey: dateKeySchema })
      .parse(await jsonBody(request));
    const removed = await db.$transaction(async (tx) => {
      const edition = await tx.newsEdition.findUnique({
        where: { dateKey },
        select: { id: true },
      });
      if (!edition) return { deletedStories: 0, existed: false };
      const storyLinks = await tx.newsEditionStory.findMany({
        where: { editionId: edition.id },
        select: { storyId: true },
      });
      await tx.newsEdition.delete({ where: { id: edition.id } });
      await tx.newsDailyDigest.deleteMany({ where: { dateKey } });
      let deletedStories = 0;
      for (const { storyId } of storyLinks) {
        const otherEditions = await tx.newsEditionStory.count({
          where: { storyId },
        });
        if (!otherEditions) {
          const deleted = await tx.newsStory.deleteMany({
            where: { id: storyId },
          });
          deletedStories += deleted.count;
        }
      }
      return { deletedStories, existed: true };
    });
    return Response.json({ ok: true, dateKey, ...removed });
  } catch (error) {
    return failure(error);
  }
}
