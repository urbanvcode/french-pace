import { getEasyNewsForCachedDate, localNewsDateKey } from "@/lib/easy-news";
import ActualitesSample, { type SampleStory } from "./ActualitesSample";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 12.17 sample (to remove once the user picks): two directions for a rethought Actualités, drawn
 * on today's real edition, read from the cache only (no feed polling, no AI). Not the app.
 */
export default async function ActualitesSamplePage() {
  const edition = await getEasyNewsForCachedDate(localNewsDateKey());
  const stories: SampleStory[] = edition.stories.map((story) => ({
    id: story.id,
    title: story.title,
    excerpt: story.excerpt,
    category: story.category,
    sourceName: story.sourceName,
    imageUrl: story.imageUrl,
    done: !!story.progress?.completedAt,
  }));
  return <ActualitesSample dateKey={edition.dateKey} stories={stories} />;
}
