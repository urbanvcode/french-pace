// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import EasyNewsHome from "@/components/easy-news/EasyNewsHome";
import {
  getEasyNewsEditionSummaries,
  getEasyNewsForCachedDate,
  getEasyNewsToday,
  localNewsDateKey,
} from "@/lib/easy-news";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function EasyNewsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  const requestedDate =
    date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
  const [edition, savedEditions] = await Promise.all([
    requestedDate
      ? getEasyNewsForCachedDate(requestedDate)
      : getEasyNewsToday(),
    getEasyNewsEditionSummaries(),
  ]);
  return (
    <EasyNewsHome
      todayDateKey={localNewsDateKey()}
      selectedDate={
        requestedDate === edition.dateKey ? requestedDate : undefined
      }
      archiveDates={savedEditions.map((item) => ({
        dateKey: item.dateKey,
        storyCount: item._count.stories,
        hasDigest: item.hasDigest,
      }))}
      edition={{
        dateKey: edition.dateKey,
        isFallback: edition.isFallback,
        lastError: edition.lastError,
        stories: edition.stories.map((story) => ({
          id: story.id,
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
      }}
    />
  );
}
