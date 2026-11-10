import { db } from "@/lib/db";
import { EASY_NEWS_PROMPT_VERSION, getEasyNewsForCachedDate, localNewsDateKey } from "@/lib/easy-news";
import { prepareEasyNewsDailyDigestStories, type EasyNewsDailyDigest } from "@/lib/easy-news-digest";
import LectureSample, { type SampleArticle, type SampleDigest } from "./LectureSample";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 12.17 sample (to remove once the user picks): two directions each for a rethought article page
 * and « Le résumé du jour », drawn on a real stored article and résumé. Reads the database only:
 * no feed polling, no AI. Not the app.
 */
export default async function LectureSamplePage() {
  const story = await db.newsStory.findFirst({
    where: {
      simplification: { isNot: null },
      studyPacks: { some: { promptVersion: EASY_NEWS_PROMPT_VERSION } },
    },
    orderBy: { updatedAt: "desc" },
    include: {
      simplification: true,
      studyPacks: { where: { promptVersion: EASY_NEWS_PROMPT_VERSION }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  const article: SampleArticle | null = story
    ? {
        id: story.id,
        title: story.title,
        category: story.category,
        sourceName: story.sourceName,
        publishedAt: story.publishedAt?.toISOString() || null,
        imageUrl: story.imageUrl,
        easyText: story.simplification?.contentText || "",
        originalText: story.rawText,
        pack: JSON.parse(story.studyPacks[0]?.contentJson || "{}"),
      }
    : null;
  const digestRow = await db.newsDailyDigest.findFirst({ orderBy: { dateKey: "desc" } });
  let digest: SampleDigest | null = null;
  if (digestRow) {
    const edition = await getEasyNewsForCachedDate(digestRow.dateKey || localNewsDateKey());
    const sources = prepareEasyNewsDailyDigestStories(edition.stories).map((item) => ({
      title: item.title,
      source: item.source,
      category: item.category,
      imageUrl: item.imageUrl,
    }));
    digest = {
      dateKey: digestRow.dateKey,
      content: JSON.parse(digestRow.contentText) as EasyNewsDailyDigest,
      sources,
    };
  }
  return <LectureSample article={article} digest={digest} />;
}
