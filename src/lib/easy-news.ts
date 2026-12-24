// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { PLAIN_QUESTIONS } from "@/lib/quiz/plain-questions";
import * as cheerio from "cheerio";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  fetchArticle,
  isTrustedPublisherMediaUrl,
} from "@/lib/ingestion/article";
import { fetchRfi, normalizeRfiArticleUrl } from "@/lib/ingestion/rfi";
import { normalizeForSearch } from "@/lib/connectors";
import {
  cleanEasyNewsArticleText,
  EASY_NEWS_CATEGORIES,
} from "@/lib/easy-news-shared";

export const EASY_NEWS_PROMPT_VERSION = "v4";
export const EASY_NEWS_EXPLANATION_PROMPT_VERSION = "v1";
export const EASY_NEWS_STUDY_CACHE_LEVEL = "MIXED";

const rfiIndexUrl =
  "https://francaisfacile.rfi.fr/fr/podcasts/journal-en-fran%C3%A7ais-facile/";
const franceInfoFeedUrl = "https://www.franceinfo.fr/titres.rss";
const RFI_HOSTS = new Set(["francaisfacile.rfi.fr", "www.rfi.fr", "rfi.fr"]);
const FRANCEINFO_HOSTS = new Set([
  "www.franceinfo.fr",
  "franceinfo.fr",
  "www.francetvinfo.fr",
  "francetvinfo.fr",
]);
const NEWS_FETCH_TIMEOUT_MS = 15_000;
const NEWS_MAX_RESPONSE_BYTES = 6_000_000;

const shortText = z.string().trim().min(1).max(1400);
const newsCefrLevel = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);
const newsTextVersion = z.enum(["original", "easy", "both"]);
export const easyNewsStudyPackSchema = z.object({
  keyVocabulary: z
    .array(
      z.object({
        french: z.string().trim().min(1).max(100),
        cefrLevel: newsCefrLevel,
        sourceVersion: newsTextVersion.default("original"),
        english: z.string().trim().min(1).max(300),
        definitionFrench: z.string().trim().min(1).max(500),
        partOfSpeech: z.string().trim().min(1).max(50),
        context: z.string().trim().min(1).max(500),
      }),
    )
    .min(4)
    .max(10),
  connectors: z
    .array(
      z.object({
        connector: z.string().trim().min(1).max(100),
        cefrLevel: newsCefrLevel,
        sourceVersion: newsTextVersion.default("original"),
        category: z.string().trim().min(1).max(50),
        explanation: z.string().trim().min(1).max(400),
        quote: z.string().trim().min(1).max(500),
      }),
    )
    .max(8),
  keyPhrases: z
    .array(
      z.object({
        phrase: z.string().trim().min(1).max(180),
        cefrLevel: newsCefrLevel,
        sourceVersion: newsTextVersion.default("original"),
        explanation: z.string().trim().min(1).max(400),
      }),
    )
    .max(8),
  questions: z
    .array(
      z.object({
        questionFrench: shortText,
        sourceVersion: newsTextVersion.default("original"),
        options: z.array(z.string().trim().min(1).max(300)).length(4),
        correctIndex: z.number().int().min(0).max(3),
        explanation: shortText,
        evidenceQuote: z.string().trim().min(1).max(500),
      }),
    )
    .min(1)
    .max(6),
  verbs: z
    .array(
      z.object({
        verb: z.string().trim().min(1).max(100),
        cefrLevel: newsCefrLevel,
        sourceVersion: newsTextVersion.default("original"),
        tense: z.string().trim().min(1).max(100),
        explanation: z.string().trim().min(1).max(400),
        quote: z.string().trim().min(1).max(500),
      }),
    )
    .min(3)
    .max(8),
  grammarPoints: z
    .array(
      z.object({
        point: z.string().trim().min(1).max(160),
        highlight: z.string().trim().min(2).max(120),
        cefrLevel: newsCefrLevel,
        sourceVersion: newsTextVersion.default("original"),
        explanation: z.string().trim().min(1).max(500),
        quote: z.string().trim().min(1).max(500),
      }),
    )
    .min(2)
    .max(8),
});
export type EasyNewsStudyPack = z.infer<typeof easyNewsStudyPackSchema>;

export type NewsFeedItem = {
  sourceKey: "rfi" | "franceinfo";
  sourceName: string;
  sourceUrl: string;
  title: string;
  publishedAt: Date | null;
  category: string;
  excerpt: string;
  rawText?: string;
  audioUrl?: string;
  imageUrl?: string;
  videoUrl?: string;
  durationSeconds?: number;
};

function decodeHtml(value: string) {
  return cheerio.load(value).text().replace(/\s+/g, " ").trim();
}

function parseDate(value?: string | null) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function localNewsDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value || "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function canonicalNewsUrl(
  value: string,
  sourceKey: "rfi" | "franceinfo",
) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Le flux contient un lien d’article invalide.");
  }
  const allowedHosts = sourceKey === "rfi" ? RFI_HOSTS : FRANCEINFO_HOSTS;
  if (
    url.protocol !== "https:" ||
    !allowedHosts.has(url.hostname.toLowerCase()) ||
    url.username ||
    url.password ||
    url.port
  ) {
    throw new Error(
      "Le lien d’article ne provient pas d’une source autorisée.",
    );
  }
  if (sourceKey === "rfi") url = new URL(normalizeRfiArticleUrl(url.href));
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(?:utm_.+|xtor|fbclid|cmpid)$/i.test(key))
      url.searchParams.delete(key);
  }
  return url.href;
}

export function classifyNewsCategory(value: string) {
  const text = normalizeForSearch(value);
  const rules: Array<[RegExp, (typeof EASY_NEWS_CATEGORIES)[number]]> = [
    [
      /\b(sport|football|rugby|tennis|cyclisme|olympi|athlet|match|championnat)\b/,
      "Sports",
    ],
    [
      /\b(environnement|climat|ecolog|energie|pollution|biodivers|secheresse)\b/,
      "Environnement",
    ],
    [
      /\b(science|technolog|numerique|espace|sante|recherch|chercheurs?|intelligence artificielle|ia)\b/,
      "Sciences & technologie",
    ],
    [
      /\b(culture|cinema|musique|livre|theatre|artiste|festival|patrimoine)\b/,
      "Culture",
    ],
    [
      /\b(politique|election|gouvernement|president|parlement|ministre|depute|diplomatie)\b/,
      "Politique",
    ],
    [
      /\b(economie|emploi|entreprise|prix|inflation|commerce|industrie|budget|marche)\b/,
      "Économie",
    ],
    [
      /\b(societe|education|ecole|justice|logement|transport|manifestation|famille|immigration)\b/,
      "Société",
    ],
    [
      /\b(monde|international|ukraine|gaza|israel|chine|etats unis|afrique|europe|onu|guerre|conflit)\b/,
      "International",
    ],
  ];
  return (
    rules.find(([pattern]) => pattern.test(text))?.[1] || "Actualité générale"
  );
}

function categoryFromFranceInfo(
  item: Pick<NewsFeedItem, "sourceUrl" | "title" | "excerpt">,
  feedCategory = "",
) {
  const segments = new URL(item.sourceUrl).pathname.split("/").filter(Boolean);
  const pathLabels: Record<string, (typeof EASY_NEWS_CATEGORIES)[number]> = {
    monde: "International",
    international: "International",
    politique: "Politique",
    societe: "Société",
    economie: "Économie",
    environnement: "Environnement",
    sciences: "Sciences & technologie",
    technologie: "Sciences & technologie",
    culture: "Culture",
    sports: "Sports",
  };
  for (const segment of segments) {
    const label = pathLabels[normalizeForSearch(segment)];
    if (label) return label;
  }
  return classifyNewsCategory(`${feedCategory} ${item.title} ${item.excerpt}`);
}

export function parseFranceInfoRss(xml: string): NewsFeedItem[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  const seen = new Set<string>();
  const items: NewsFeedItem[] = [];
  $("item").each((_, element) => {
    const item = $(element);
    const title = decodeHtml(item.children("title").first().text());
    const link = item.children("link").first().text().trim();
    if (!title || !link) return;
    let sourceUrl: string;
    try {
      sourceUrl = canonicalNewsUrl(link, "franceinfo");
    } catch {
      return;
    }
    if (seen.has(sourceUrl)) return;
    seen.add(sourceUrl);
    const excerpt = decodeHtml(
      item.children("description").first().text(),
    ).slice(0, 900);
    const date = parseDate(item.children("pubDate").first().text());
    const feedCategory = item
      .children("category")
      .map((__, category) => $(category).text())
      .get()
      .join(" ");
    const media = item
      .children("enclosure, media\\:content")
      .toArray()
      .map((node) => ({
        url: $(node).attr("url") || "",
        type: $(node).attr("type") || "",
      }));
    const audioUrl = media.find(
      (asset) =>
        asset.type.startsWith("audio/") &&
        isTrustedPublisherMediaUrl(asset.url, sourceUrl, "audio"),
    )?.url;
    const imageUrl = media.find(
      (asset) =>
        asset.type.startsWith("image/") &&
        isTrustedPublisherMediaUrl(asset.url, sourceUrl, "image"),
    )?.url;
    const videoUrl = media.find(
      (asset) =>
        asset.type.startsWith("video/") &&
        isTrustedPublisherMediaUrl(asset.url, sourceUrl, "video"),
    )?.url;
    items.push({
      sourceKey: "franceinfo",
      sourceName: "franceinfo",
      sourceUrl,
      title,
      publishedAt: date,
      category: categoryFromFranceInfo(
        { sourceUrl, title, excerpt },
        feedCategory,
      ),
      excerpt,
      ...(audioUrl ? { audioUrl } : {}),
      ...(imageUrl ? { imageUrl } : {}),
      ...(videoUrl ? { videoUrl } : {}),
    });
  });
  return items.sort(
    (a, b) => (b.publishedAt?.getTime() || 0) - (a.publishedAt?.getTime() || 0),
  );
}

export function parseRfiNewsIndex(html: string) {
  const $ = cheerio.load(html);
  const candidates = new Map<string, { url: string; dateKey: string }>();
  $("a[href]").each((_, element) => {
    const rawHref = $(element).attr("href");
    if (!rawHref) return;
    try {
      const url = new URL(rawHref, rfiIndexUrl);
      const decodedPath = decodeURIComponent(url.pathname);
      const match = decodedPath.match(
        /\/journal-en-fran(?:ç|%C3%A7)ais-facile\/(20\d{6})-/i,
      );
      if (!match || !RFI_HOSTS.has(url.hostname.toLowerCase())) return;
      const canonical = canonicalNewsUrl(url.href, "rfi");
      candidates.set(canonical, { url: canonical, dateKey: match[1] });
    } catch {}
  });
  return [...candidates.values()].sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey),
  );
}

async function readLimited(
  response: Response,
  limit = NEWS_MAX_RESPONSE_BYTES,
) {
  if (!response.ok || !response.body)
    throw new Error(`Source indisponible (${response.status}).`);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error("La réponse de la source est trop volumineuse.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function fetchFranceInfoFeed() {
  const response = await fetch(franceInfoFeedUrl, {
    redirect: "error",
    signal: AbortSignal.timeout(NEWS_FETCH_TIMEOUT_MS),
    headers: {
      "user-agent": "FrenchPace/1.0 (personal language study)",
      accept: "application/rss+xml, application/xml, text/xml",
    },
  });
  const xml = await readLimited(response);
  const items = parseFranceInfoRss(xml);
  if (!items.length)
    throw new Error(
      "Le flux franceinfo ne contient pas d’article exploitable.",
    );
  return items.slice(0, 20);
}

async function fetchLatestRfiEpisode(): Promise<NewsFeedItem> {
  const response = await fetch(rfiIndexUrl, {
    redirect: "error",
    signal: AbortSignal.timeout(NEWS_FETCH_TIMEOUT_MS),
    headers: { "user-agent": "FrenchPace/1.0 (personal language study)" },
  });
  const html = await readLimited(response);
  const [latest] = parseRfiNewsIndex(html);
  if (!latest)
    throw new Error(
      "Aucun épisode récent du Journal en français facile n’a été trouvé.",
    );
  const source = await fetchRfi(latest.url);
  const publishedAt = new Date(
    Date.UTC(
      Number(latest.dateKey.slice(0, 4)),
      Number(latest.dateKey.slice(4, 6)) - 1,
      Number(latest.dateKey.slice(6, 8)),
    ),
  );
  return {
    sourceKey: "rfi",
    sourceName: "RFI · Journal en français facile",
    sourceUrl: canonicalNewsUrl(source.sourceUrl, "rfi"),
    title: source.title,
    publishedAt,
    category: classifyNewsCategory(
      `${source.title} ${source.rawText.slice(0, 1200)}`,
    ),
    excerpt: source.rawText.slice(0, 700),
    rawText: source.rawText,
    audioUrl: source.audioUrl,
    imageUrl: source.imageUrl,
    videoUrl: source.videoUrl,
    durationSeconds: source.durationSeconds,
  };
}

type RefreshResult = {
  editionId: string;
  stories: number;
  lastError: string | null;
};
export type EasyNewsDiscoverers = {
  rfi: () => Promise<NewsFeedItem>;
  franceInfo: () => Promise<NewsFeedItem[]>;
};
const liveDiscoverers: EasyNewsDiscoverers = {
  rfi: fetchLatestRfiEpisode,
  franceInfo: fetchFranceInfoFeed,
};
const refreshState = globalThis as typeof globalThis & {
  easyNewsRefreshes?: Map<string, Promise<RefreshResult>>;
};

async function refreshEdition(
  dateKey: string,
  force = false,
  discoverers = liveDiscoverers,
): Promise<RefreshResult> {
  const existing = await db.newsEdition.upsert({
    where: { dateKey },
    create: { dateKey },
    update: {},
    select: { id: true, lastFetchedAt: true, lastAttemptAt: true },
  });
  const now = new Date();
  const attemptedRecently =
    existing.lastAttemptAt &&
    now.getTime() - existing.lastAttemptAt.getTime() < 10 * 60_000;
  if (
    !force &&
    existing.lastFetchedAt &&
    localNewsDateKey(existing.lastFetchedAt) === dateKey
  ) {
    const edition = await db.newsEdition.findUnique({
      where: { id: existing.id },
      select: { lastError: true, _count: { select: { stories: true } } },
    });
    return {
      editionId: existing.id,
      stories: edition?._count.stories || 0,
      lastError: edition?.lastError || null,
    };
  }
  if (!force && attemptedRecently) {
    const edition = await db.newsEdition.findUnique({
      where: { id: existing.id },
      select: { lastError: true, _count: { select: { stories: true } } },
    });
    return {
      editionId: existing.id,
      stories: edition?._count.stories || 0,
      lastError: edition?.lastError || null,
    };
  }
  await db.newsEdition.update({
    where: { id: existing.id },
    data: { lastAttemptAt: now },
  });

  const [rfiResult, franceInfoResult] = await Promise.allSettled([
    discoverers.rfi(),
    discoverers.franceInfo(),
  ]);
  const errors: string[] = [];
  const discovered: NewsFeedItem[] = [];
  if (rfiResult.status === "fulfilled") discovered.push(rfiResult.value);
  else
    errors.push(
      `RFI : ${rfiResult.reason instanceof Error ? rfiResult.reason.message : "flux inaccessible"}`,
    );
  if (franceInfoResult.status === "fulfilled")
    discovered.push(...franceInfoResult.value);
  else
    errors.push(
      `franceinfo : ${franceInfoResult.reason instanceof Error ? franceInfoResult.reason.message : "flux inaccessible"}`,
    );
  if (!discovered.length) {
    const message = errors.join(" · ") || "Aucune actualité n’a été trouvée.";
    await db.newsEdition.update({
      where: { id: existing.id },
      data: { lastError: message },
    });
    return { editionId: existing.id, stories: 0, lastError: message };
  }

  const ordered = discovered
    .sort(
      (a, b) =>
        (b.publishedAt?.getTime() || 0) - (a.publishedAt?.getTime() || 0),
    )
    .slice(0, 21);
  for (const [position, item] of ordered.entries()) {
    const story = await db.newsStory.upsert({
      where: { sourceUrl: item.sourceUrl },
      create: {
        sourceKey: item.sourceKey,
        sourceName: item.sourceName,
        sourceUrl: item.sourceUrl,
        title: item.title,
        publishedAt: item.publishedAt,
        category: item.category,
        excerpt: item.excerpt,
        rawText: item.rawText || "",
        audioUrl: item.audioUrl,
        imageUrl: item.imageUrl,
        videoUrl: item.videoUrl,
        durationSeconds: item.durationSeconds,
      },
      update: {
        sourceName: item.sourceName,
        title: item.title,
        publishedAt: item.publishedAt,
        category: item.category,
        excerpt: item.excerpt,
        ...(item.rawText ? { rawText: item.rawText } : {}),
        ...(item.audioUrl ? { audioUrl: item.audioUrl } : {}),
        ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
        ...(item.videoUrl ? { videoUrl: item.videoUrl } : {}),
        ...(item.durationSeconds
          ? { durationSeconds: item.durationSeconds }
          : {}),
      },
      select: { id: true },
    });
    await db.newsEditionStory.upsert({
      where: {
        editionId_storyId: { editionId: existing.id, storyId: story.id },
      },
      create: { editionId: existing.id, storyId: story.id, position },
      update: { position },
    });
  }
  await db.newsEdition.update({
    where: { id: existing.id },
    data: {
      lastFetchedAt: now,
      lastError: errors.length ? errors.join(" · ") : null,
    },
  });
  const count = await db.newsEditionStory.count({
    where: { editionId: existing.id },
  });
  return {
    editionId: existing.id,
    stories: count,
    lastError: errors.length ? errors.join(" · ") : null,
  };
}

async function refreshNewsDate(
  dateKey: string,
  force = false,
  discoverers = liveDiscoverers,
) {
  if (!refreshState.easyNewsRefreshes)
    refreshState.easyNewsRefreshes = new Map();
  const current = refreshState.easyNewsRefreshes.get(dateKey);
  if (current && !force) return current;
  const task = refreshEdition(dateKey, force, discoverers).finally(() => {
    if (refreshState.easyNewsRefreshes?.get(dateKey) === task)
      refreshState.easyNewsRefreshes.delete(dateKey);
  });
  refreshState.easyNewsRefreshes.set(dateKey, task);
  return task;
}

export async function getEasyNewsForDate(
  dateKey: string,
  force = false,
  discoverers = liveDiscoverers,
) {
  const refresh = await refreshNewsDate(dateKey, force, discoverers);
  const current = await db.newsEdition.findUnique({
    where: { id: refresh.editionId },
    include: {
      stories: {
        orderBy: { position: "asc" },
        include: { story: { include: { progress: true } } },
      },
    },
  });
  const active = current?.stories.length
    ? current
    : await db.newsEdition.findFirst({
        where: { stories: { some: {} } },
        orderBy: { dateKey: "desc" },
        include: {
          stories: {
            orderBy: { position: "asc" },
            include: { story: { include: { progress: true } } },
          },
        },
      });
  return {
    dateKey: active?.dateKey || localNewsDateKey(),
    stories: active?.stories.map((link) => link.story) || [],
    isFallback: !!active && active.id !== current?.id,
    lastError: refresh.lastError,
  };
}

export async function getEasyNewsToday(force = false) {
  return getEasyNewsForDate(localNewsDateKey(), force);
}

/** Reads an older edition without polling publisher feeds or creating a new daily edition. */
export async function getEasyNewsForCachedDate(dateKey: string) {
  const edition = await db.newsEdition.findUnique({
    where: { dateKey },
    include: {
      stories: {
        orderBy: { position: "asc" },
        include: { story: { include: { progress: true } } },
      },
    },
  });
  if (edition?.stories.length) {
    return {
      dateKey: edition.dateKey,
      stories: edition.stories.map((link) => link.story),
      isFallback: false,
      lastError: edition.lastError,
    };
  }
  return {
    dateKey,
    stories: [],
    isFallback: false,
    lastError: edition?.lastError || null,
  };
}

export async function getEasyNewsEditionSummaries() {
  const [editions, digests] = await Promise.all([
    db.newsEdition.findMany({
      where: { stories: { some: {} } },
      orderBy: { dateKey: "desc" },
      select: { dateKey: true, _count: { select: { stories: true } } },
    }),
    db.newsDailyDigest.findMany({ select: { dateKey: true } }),
  ]);
  const datesWithDigest = new Set(digests.map((digest) => digest.dateKey));
  return editions.map((edition) => ({
    ...edition,
    hasDigest: datesWithDigest.has(edition.dateKey),
  }));
}

export async function hydrateNewsStory(storyId: string) {
  const story = await db.newsStory.findUnique({ where: { id: storyId } });
  if (!story) throw new Error("Cette actualité n’est plus disponible.");
  if (story.rawText.trim().length >= 180) return story;
  const fetched =
    story.sourceKey === "rfi"
      ? await fetchRfi(story.sourceUrl)
      : await fetchArticle(story.sourceUrl);
  if (!fetched.rawText.trim())
    throw new Error(
      "La transcription complète n’est pas disponible pour cet article.",
    );
  const fetchedAudioUrl = "audioUrl" in fetched ? fetched.audioUrl : undefined;
  const fetchedImageUrl = "imageUrl" in fetched ? fetched.imageUrl : undefined;
  const fetchedVideoUrl = "videoUrl" in fetched ? fetched.videoUrl : undefined;
  const fetchedDuration =
    "durationSeconds" in fetched ? fetched.durationSeconds : undefined;
  return db.newsStory.update({
    where: { id: story.id },
    data: {
      title: fetched.title || story.title,
      rawText: cleanEasyNewsArticleText(fetched.rawText),
      excerpt:
        story.excerpt ||
        cleanEasyNewsArticleText(fetched.rawText).slice(0, 700),
      ...(fetchedAudioUrl ? { audioUrl: fetchedAudioUrl } : {}),
      ...(fetchedImageUrl ? { imageUrl: fetchedImageUrl } : {}),
      ...(fetchedVideoUrl ? { videoUrl: fetchedVideoUrl } : {}),
      ...(fetchedDuration ? { durationSeconds: fetchedDuration } : {}),
    },
  });
}

export function easyNewsStudyPrompt(input: {
  title: string;
  sourceName: string;
  sourceUrl: string;
  rawText: string;
  easyText: string;
}) {
  return `Tu analyses les deux versions de cet article pour créer une fiche d’apprentissage complète et interactive en français, pour des apprenants de niveaux CECR variés. Ne choisis pas un niveau général pour la fiche : estime le niveau de chaque élément séparément, selon le vocabulaire, la structure et l’usage dans son contexte.

Règles éditoriales :
- Le texte ci-dessous est la source factuelle. N’ajoute aucun fait, chiffre, date, cause ou conséquence absent du texte. Signale l’incertitude plutôt que de l’inventer.
- Pour chacun des mots, verbes, connecteurs, expressions et points de grammaire, ajoute son niveau CECR individuel (A1, A2, B1, B2, C1 ou C2). Estime le niveau d’après l’usage concret dans la citation, pas seulement la difficulté apparente du mot. La fiche doit naturellement contenir des niveaux différents quand le texte le justifie; ne force pas tout au même niveau.
- Analyse le texte original ET sa version en français facile. Répartis les observations entre les deux versions; ne traite pas la version facile comme un simple résumé.
- Pour chaque élément et chaque question, ajoute sourceVersion : "original", "easy" ou "both" selon la ou les versions où il apparaît. Les mots ou expressions choisis doivent apparaître exactement dans la version indiquée afin que l’application puisse les surligner dans le texte correspondant.
- Choisis 4 à 10 mots utiles en couvrant les deux versions. Donne leur traduction anglaise, une définition française simple, une catégorie grammaticale et une phrase de contexte exacte ou fidèlement extraite du texte indiqué par sourceVersion.
- Les connecteurs et expressions à surligner doivent apparaître textuellement dans la version indiquée. Chaque citation de preuve doit être courte et exacte.
- Repère aussi 3 à 8 verbes utiles (forme exacte du texte, temps verbal, explication simple et citation) et 2 à 6 points de grammaire réellement illustrés par le texte. Pour la grammaire, ajoute highlight : un exemple très court et exact à surligner dans le texte, ainsi qu’une citation plus large comme preuve. Donne à chaque élément son niveau CECR individuel.
- Écris jusqu’à 6 questions à choix multiple couvrant les deux versions, avec 4 options plausibles, la bonne position (0 à 3), une justification et une citation exacte comme preuve. Pour un article court, une seule question de qualité suffit; n’invente pas de questions pour atteindre un quota.
- ${PLAIN_QUESTIONS}
- Si le texte est un bulletin avec plusieurs sujets, couvre ses sujets principaux sans réduire l’ensemble à un seul fait.

TEXTE ORIGINAL :\n${input.rawText}

TEXTE EN FRANÇAIS FACILE :\n${input.easyText}

Réponds uniquement avec un objet JSON conforme à ce schéma : ${JSON.stringify(z.toJSONSchema(easyNewsStudyPackSchema))}`;
}

export function easyNewsExplanationPrompt(input: {
  title: string;
  sourceName: string;
  sourceUrl: string;
  rawText: string;
}) {
  return `Tu es un professeur de français qui explique les articles d’actualité en français facile. Réécris et explique l’article complet ci-dessous pour une personne qui apprend le français.

Règles indispensables :
- Ce n’est PAS un résumé d’une phrase ou un aperçu. Parcours tout l’article, garde ses idées et développements importants, puis explique-les avec des mots et des phrases plus simples.
- Écris plusieurs paragraphes bien séparés. Pour un article développé, vise environ 5 à 9 paragraphes de 2 à 4 phrases; adapte la longueur à la source et couvre chaque partie importante. Ne transforme jamais l’article en une seule phrase ou en une courte liste de titres.
- Explique les événements dans leur ordre, les personnes et leurs rôles, les raisons et les conséquences uniquement quand la source les établit. Conserve les noms, dates, chiffres, citations attribuées et nuances importants.
- N’invente aucun fait et ne complète pas les passages manquants. Si la source exprime un doute, garde ce doute.
- Utilise un français naturel et accessible (environ A2–B1), des phrases plus courtes et un vocabulaire courant. Explique brièvement un terme difficile quand c’est nécessaire.
- Ne recopie pas mot pour mot de longs passages. Ne fais ni introduction sur ta méthode, ni conclusion générique, ni titre; renvoie uniquement le texte expliqué, avec une ligne vide entre les paragraphes.

Média : ${input.sourceName}
Titre : ${JSON.stringify(input.title)}
Source : ${input.sourceUrl}

ARTICLE COMPLET À EXPLIQUER :
${input.rawText}`;
}

export function validateEasyNewsExplanation(
  value: string,
  sourceLength: number,
) {
  const text = value
    .trim()
    .replace(/^```(?:text|markdown)?\s*/i, "")
    .replace(/\s*```$/, "")
    .replace(/^#{1,3}\s+.*\n+/gm, "")
    .trim();
  const paragraphs = text
    .split(/\n\s*\n+/)
    .filter((paragraph) => paragraph.trim());
  const minParagraphs = sourceLength >= 2_000 ? 4 : 2;
  const minCharacters = sourceLength >= 2_000 ? 400 : 140;
  if (text.length < minCharacters || paragraphs.length < minParagraphs) {
    throw new Error(
      "L’explication reçue est trop courte pour couvrir l’article. Demandez une version en plusieurs paragraphes, puis réessayez.",
    );
  }
  return text;
}

export function validateEasyNewsPackGrounding(
  pack: EasyNewsStudyPack,
  sourceText: string,
  easyText = "",
) {
  const sources = {
    original: normalizeEvidenceText(sourceText),
    easy: normalizeEvidenceText(easyText),
  };
  const findVersion = (needles: string[], minLengths: number[] = []) => {
    const normalized = needles.map(normalizeEvidenceText);
    if (
      normalized.some(
        (needle, index) => needle.length < (minLengths[index] ?? 2),
      )
    )
      return null;
    const matches = (
      Object.keys(sources) as Array<keyof typeof sources>
    ).filter((version) =>
      normalized.every((needle) => sources[version].includes(needle)),
    );
    return matches.length === 2 ? "both" : (matches[0] ?? null);
  };

  pack.keyVocabulary = pack.keyVocabulary.filter((item) => {
    const version = findVersion([item.french]);
    if (!version) return false;
    item.sourceVersion = version;
    return true;
  });
  pack.connectors = pack.connectors.filter((item) => {
    // A short connector can occur in both versions while its supporting
    // sentence is only present in one. Ground the highlighted connector and
    // supporting quote independently so paraphrasing between versions does
    // not incorrectly reject an otherwise valid analysis.
    const version = findVersion([item.connector], [2]);
    const quoteVersion = findVersion([item.quote], [8]);
    if (!version || !quoteVersion) return false;
    item.sourceVersion = version;
    return true;
  });
  pack.keyPhrases = pack.keyPhrases.filter((item) => {
    const version = findVersion([item.phrase]);
    if (!version) return false;
    item.sourceVersion = version;
    return true;
  });
  pack.questions = pack.questions.filter((item) => {
    const version = findVersion([item.evidenceQuote], [8]);
    if (!version) return false;
    item.sourceVersion = version;
    return true;
  });
  pack.verbs = pack.verbs.filter((item) => {
    const version = findVersion([item.verb], [2]);
    const quoteVersion = findVersion([item.quote], [8]);
    if (!version || !quoteVersion) return false;
    item.sourceVersion = version;
    return true;
  });
  pack.grammarPoints = pack.grammarPoints.filter((item) => {
    const version = findVersion([item.highlight], [2]);
    const quoteVersion = findVersion([item.quote], [8]);
    if (!version || !quoteVersion) return false;
    item.sourceVersion = version;
    return true;
  });
  return pack;
}

function normalizeEvidenceText(value: string) {
  return normalizeForSearch(value)
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”«»"]/g, " ")
    .replace(/[.,;:!?()[\]{}…–—−]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
