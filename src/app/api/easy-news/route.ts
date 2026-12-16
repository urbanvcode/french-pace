// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { getEasyNewsToday } from "@/lib/easy-news";
import { failure, jsonBody } from "@/lib/http";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function catalogResponse(force = false) {
  const edition = await getEasyNewsToday(force);
  return {
    dateKey: edition.dateKey,
    isFallback: edition.isFallback,
    lastError: edition.lastError,
    stories: edition.stories.map((story) => ({
      id: story.id,
      sourceKey: story.sourceKey,
      sourceName: story.sourceName,
      sourceUrl: story.sourceUrl,
      title: story.title,
      publishedAt: story.publishedAt?.toISOString() || null,
      category: story.category,
      excerpt: story.excerpt,
      audioAvailable: !!story.audioUrl,
      imageUrl: story.imageUrl,
      videoAvailable: !!story.videoUrl,
      completedAt: story.progress?.completedAt?.toISOString() || null,
    })),
  };
}

export async function GET() {
  try {
    return Response.json(await catalogResponse());
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    z.object({ force: z.boolean().default(true) }).parse(
      await jsonBody(request),
    );
    return Response.json(await catalogResponse(true));
  } catch (error) {
    return failure(error);
  }
}
