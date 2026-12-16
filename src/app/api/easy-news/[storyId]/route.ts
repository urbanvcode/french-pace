// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { failure } from "@/lib/http";
import { hydrateNewsStory } from "@/lib/easy-news";
import { cleanEasyNewsArticleText } from "@/lib/easy-news-shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ storyId: string }> },
) {
  try {
    const { storyId } = await params;
    const story = await db.newsStory.findUnique({ where: { id: storyId } });
    if (!story)
      return Response.json(
        { error: "Cette actualité n’est plus disponible." },
        { status: 404 },
      );
    if (story.rawText.trim().length >= 180) {
      const cleaned = cleanEasyNewsArticleText(story.rawText);
      if (cleaned !== story.rawText) {
        const updated = await db.newsStory.update({
          where: { id: storyId },
          data: { rawText: cleaned },
        });
        return Response.json({ story: updated, textAvailable: true });
      }
      return Response.json({ story, textAvailable: true });
    }
    try {
      const hydrated = await hydrateNewsStory(storyId);
      return Response.json({ story: hydrated, textAvailable: true });
    } catch (error) {
      return Response.json({
        story,
        textAvailable: false,
        warning:
          error instanceof Error
            ? error.message
            : "Le texte complet n’a pas pu être chargé.",
      });
    }
  } catch (error) {
    return failure(error);
  }
}
