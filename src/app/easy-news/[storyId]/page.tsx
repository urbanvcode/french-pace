// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { notFound } from "next/navigation";
import EasyNewsStudy from "@/components/easy-news/EasyNewsStudy";
import { db } from "@/lib/db";
import { EASY_NEWS_PROMPT_VERSION } from "@/lib/easy-news";
import { cleanEasyNewsArticleText } from "@/lib/easy-news-shared";

export const dynamic = "force-dynamic";

export default async function EasyNewsStoryPage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = await params;
  const story = await db.newsStory.findUnique({
    where: { id: storyId },
    include: {
      studyPacks: {
        where: { promptVersion: EASY_NEWS_PROMPT_VERSION },
        orderBy: { createdAt: "desc" },
      },
      progress: true,
    },
  });
  if (!story) notFound();
  await db.newsProgress.upsert({
    where: { storyId },
    create: { storyId, lastOpenedAt: new Date() },
    update: { lastOpenedAt: new Date() },
  });
  return (
    <EasyNewsStudy
      story={{
        id: story.id,
        sourceName: story.sourceName,
        sourceUrl: story.sourceUrl,
        title: story.title,
        publishedAt: story.publishedAt?.toISOString() || null,
        category: story.category,
        excerpt: story.excerpt,
        rawText: cleanEasyNewsArticleText(story.rawText),
        audioUrl: story.audioUrl,
        imageUrl: story.imageUrl,
        videoUrl: story.videoUrl,
        completedAt: story.progress?.completedAt?.toISOString() || null,
        quizScore: story.progress?.quizScore ?? null,
        quizTotal: story.progress?.quizTotal ?? null,
        answersJson: story.progress?.answersJson || "{}",
        packs: story.studyPacks.map((pack) => ({
          cefrLevel: pack.cefrLevel,
          contentJson: pack.contentJson,
        })),
      }}
    />
  );
}
