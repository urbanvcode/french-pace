// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import * as cheerio from "cheerio";
import { db } from "../db";
import { generate, type Provider } from "../ai/client";
import { parseJson } from "../schemas";
import { parseRfiNewsIndex } from "../easy-news";
import {
  DEFAULT_FREE_SOURCES,
  SPEAK_PROMPTS,
  freeSourcesSchema,
  type FreeKind,
  type FreeLog,
  type FreeOption,
  type FreePick,
  type FreeSource,
} from "../free-french";
import { dateOrdinal } from "../schedule/planner";
import { isTestProcess } from "../test-guard";

/*
 * « Français libre » on the server (30 Nov 2026). No new tables: like the app's other small settings,
 * the sources, each day's options and pick, and each log are PracticeSession rows of their own kind.
 */
const SOURCES_ID = "free-french-sources";
const dayId = (date: string) => `free-french-day-${date}`;
const LOG_KIND = "free_french_log";
const FETCH_TIMEOUT_MS = 8_000;
const MAX_BYTES = 3_000_000;
const PER_SOURCE = 3;

export async function loadFreeSources(): Promise<FreeSource[]> {
  const row = await db.practiceSession.findUnique({ where: { id: SOURCES_ID } });
  if (!row) return DEFAULT_FREE_SOURCES;
  try {
    const parsed = freeSourcesSchema.safeParse(JSON.parse(row.metaJson || "{}")?.sources);
    return parsed.success ? parsed.data : DEFAULT_FREE_SOURCES;
  } catch {
    return DEFAULT_FREE_SOURCES;
  }
}
export async function saveFreeSources(sources: FreeSource[]) {
  const valid = freeSourcesSchema.parse(sources);
  const metaJson = JSON.stringify({ sources: valid });
  await db.practiceSession.upsert({
    where: { id: SOURCES_ID },
    create: { id: SOURCES_ID, kind: "free_french_sources", questionsJson: "{}", metaJson },
    update: { metaJson },
  });
  // Today's options came from the old list: build them again on the next visit.
  await db.practiceSession.deleteMany({ where: { kind: "free_french_day" } });
  return valid;
}

async function fetchText(url: string, accept = "text/html, application/xml, text/xml, application/rss+xml") {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { "user-agent": "FrenchPrep/1.0 (personal language study)", accept },
  });
  if (!response.ok || !response.body) throw new Error(`Source indisponible (${response.status}).`);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
/** « 12:34 », « 1:02:03 » or seconds, as an itunes:duration says it, in whole minutes. */
function durationMinutes(value?: string) {
  if (!value) return null;
  const parts = value.trim().split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  const seconds = parts.reduce((total, n) => total * 60 + n, 0);
  return seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : null;
}
const clean = (text: string) => text.replace(/\s+/g, " ").trim();
const safeHref = (href: string) => {
  try {
    const url = new URL(href);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
};

const FRENCH_WORDS = /\b(le|la|les|des|du|une|un|est|et|pour|avec|que|qui|dans|sur|pas|vous|nous|je|on|en|au|aux|ce|cette|son|sa|ses|mais|comment|pourquoi|quoi|plus|tout)\b/gi;
const ENGLISH_WORDS = /\b(the|and|of|to|with|for|is|are|your|you|how|what|why|this|that|in|on|at|my|new|best)\b/gi;
/** Other languages a learning network's feed may carry. */
const OTHER_LANGUAGES =
  /\b(kazakh|qazaq|hindi|spanish|español|german|deutsch|italian|italiano|portuguese|português|russian|turkish|arabic|chinese|japanese|korean|polish|dutch|greek|swedish|ukrainian|vietnamese|thai|indonesian)\b/i;
/**
 * Only French for Français libre: a title that reads as French, or one about French (a channel for
 * learners often titles its French videos in English). A title about another language never passes.
 */
export function isFrenchItem(title: string) {
  if (OTHER_LANGUAGES.test(title)) return false;
  if (/\b(french|français|francais|france|paris)\b/i.test(title)) return true;
  const accents = (title.match(/[àâçéèêëîïôûùüÿœæ]/gi) || []).length;
  const french = (title.match(FRENCH_WORDS) || []).length + accents;
  const english = (title.match(ENGLISH_WORDS) || []).length;
  return french > 0 && french >= english;
}

/** The newest items of an RSS or Atom feed: title, link and length when it says. */
export function parseFeed(xml: string) {
  const $ = cheerio.load(xml, { xml: true });
  const items: { title: string; href: string; minutes: number | null }[] = [];
  $("item, entry").each((_, element) => {
    const item = $(element);
    const title = clean(item.children("title").first().text());
    const link = item.children("link").first();
    const href = safeHref(clean(link.attr("href") || link.text() || item.find("enclosure").attr("url") || ""));
    if (!title || !href) return;
    items.push({ title, href, minutes: durationMinutes(item.find("itunes\\:duration, duration").first().text()) });
  });
  return items;
}
async function youtubeFeedUrl(url: string) {
  const direct = url.match(/channel_id=(UC[\w-]{22})/) || url.match(/\/channel\/(UC[\w-]{22})/);
  if (direct) return `https://www.youtube.com/feeds/videos.xml?channel_id=${direct[1]}`;
  const html = await fetchText(url, "text/html");
  // The page's own channel first: a channel page also names other channels (featured, network).
  const id =
    html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) ||
    html.match(/"externalId":"(UC[\w-]{22})"/) ||
    html.match(/<meta itemprop="identifier" content="(UC[\w-]{22})"/) ||
    html.match(/"channelId":"(UC[\w-]{22})"/);
  if (!id) throw new Error("Chaîne introuvable.");
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${id[1]}`;
}

/** A few options from one source; a source that can't be read becomes one link to open it. */
export async function sourceOptions(source: FreeSource): Promise<FreeOption[]> {
  const base = { kind: source.kind, sourceId: source.id, source: source.name, level: source.level };
  const fallback: FreeOption[] = [
    { ...base, id: `${source.id}-open`, title: `Ouvrir ${source.name}`, minutes: source.minutes || 10, href: source.url },
  ];
  if (source.type === "link" || source.type === "app") return fallback.map((o) => ({ ...o, title: source.name }));
  // Test runs never reach the web: each source is its plain link.
  if (isTestProcess()) return fallback;
  try {
    let items: { title: string; href: string; minutes: number | null }[] = [];
    if (source.type === "rfi") {
      const html = await fetchText(source.url, "text/html");
      items = parseRfiNewsIndex(html).map((episode) => ({
        title: `Journal du ${episode.dateKey.slice(6, 8)}/${episode.dateKey.slice(4, 6)}`,
        href: episode.url,
        minutes: 10,
      }));
    } else if (source.type === "youtube") {
      // Shorts last under a minute: not a moment of practice to log.
      items = parseFeed(await fetchText(await youtubeFeedUrl(source.url))).filter((item) => !item.href.includes("/shorts/"));
    } else {
      items = parseFeed(await fetchText(source.url));
    }
    const options = items.filter((item) => isFrenchItem(item.title)).slice(0, PER_SOURCE).map((item, i) => ({
      ...base,
      id: `${source.id}-${i}`,
      title: item.title.slice(0, 140),
      minutes: item.minutes || source.minutes || 10,
      href: item.href,
    }));
    return options.length ? options : fallback;
  } catch {
    return fallback;
  }
}
function speakOptions(date: string): FreeOption[] {
  const start = Math.abs(Math.floor(dateOrdinal(date))) % SPEAK_PROMPTS.length;
  return [0, 1].map((n) => {
    const p = SPEAK_PROMPTS[(start + n) % SPEAK_PROMPTS.length];
    return { id: `speak-${(start + n) % SPEAK_PROMPTS.length}`, kind: "speak" as FreeKind, sourceId: "speak", source: "À voix haute", title: p.title, minutes: p.minutes, prompt: p.prompt };
  });
}

export type FreeContext = { theme: string; words: string[]; level: string };
/** The pick without AI: the option sharing most words with today's theme, listening first. */
export function matchPick(allOptions: FreeOption[], context: FreeContext, recent: Set<string> = new Set()): FreePick | null {
  if (!allOptions.length) return null;
  // Something not picked in the last two weeks comes first; repeats only when nothing else is left.
  const fresh = allOptions.filter((o) => !recent.has(optionKey(o)));
  const options = fresh.length ? fresh : allOptions;
  const words = `${context.theme} ${context.words.join(" ")}`
    .toLowerCase()
    .split(/[^a-zà-ÿœæ]+/)
    .filter((w) => w.length > 3);
  const score = (o: FreeOption) =>
    words.filter((w) => o.title.toLowerCase().includes(w)).length * 3 + (o.kind === "listen" ? 2 : o.kind === "watch" ? 1 : 0) + (o.href ? 1 : 0);
  const best = [...options].sort((a, b) => score(b) - score(a))[0];
  return {
    id: best.id,
    by: "match",
    reason: context.theme ? `Un bon complément à votre thème du jour : ${context.theme}.` : "Un bon moment de français, à votre rythme.",
  };
}

type DayCache = { date: string; options: FreeOption[]; pick: FreePick | null };

/** Ids are positions in a feed ("easy-french-1"), so an option is known by its link, or its title. */
export function optionKey(o: Pick<FreeOption, "href" | "title" | "sourceId">) {
  return o.href || `${o.sourceId}:${o.title}`;
}

/** What Français libre picked on the 14 days before this one. */
async function recentPicks(date: string): Promise<Set<string>> {
  const rows = await db.practiceSession.findMany({
    where: { kind: "free_french_day", reference: { lt: date } },
    orderBy: { reference: "desc" },
    take: 14,
    select: { metaJson: true },
  });
  const keys = new Set<string>();
  for (const row of rows) {
    try {
      const day = JSON.parse(row.metaJson || "{}") as DayCache;
      const picked = day.options?.find((o) => o.id === day.pick?.id);
      if (picked && picked.kind !== "speak") keys.add(optionKey(picked));
    } catch {
      /* A broken day is skipped. */
    }
  }
  return keys;
}
/** Today's options from every enabled source, read once a day and kept. */
export async function freeFrenchDay(date: string, context: FreeContext, force = false): Promise<DayCache> {
  if (!force) {
    const row = await db.practiceSession.findUnique({ where: { id: dayId(date) } });
    if (row?.metaJson) {
      try {
        return JSON.parse(row.metaJson) as DayCache;
      } catch {
        /* Built again below. */
      }
    }
  }
  const sources = (await loadFreeSources()).filter((s) => s.enabled);
  const settled = await Promise.allSettled(sources.map(sourceOptions));
  const options = [...settled.flatMap((r) => (r.status === "fulfilled" ? r.value : [])), ...speakOptions(date)];
  const day: DayCache = { date, options, pick: matchPick(options, context, await recentPicks(date)) };
  await saveDay(day);
  return day;
}
async function saveDay(day: DayCache) {
  const metaJson = JSON.stringify(day);
  await db.practiceSession.upsert({
    where: { id: dayId(day.date) },
    create: { id: dayId(day.date), kind: "free_french_day", reference: day.date, questionsJson: "{}", metaJson },
    update: { metaJson },
  });
}

/** One small AI call a day: which option fits today best, and why, in one French line. */
export async function aiPick(date: string, context: FreeContext, provider: Provider): Promise<FreePick | null> {
  const day = await freeFrenchDay(date, context);
  if (day.pick?.by === "ai" || !day.options.length) return day.pick;
  const recent = await recentPicks(date);
  const fresh = day.options.filter((o) => !recent.has(optionKey(o)));
  const listed = (fresh.length ? fresh : day.options).map((o) => ({ id: o.id, kind: o.kind, source: o.source, title: o.title, minutes: o.minutes, level: o.level }));
  const prompt = `A French learner (level ${context.level}) has today's study theme: "${context.theme}"${context.words.length ? `, with the words ${context.words.join(", ")}` : ""}.
Choose ONE option below for 10–30 minutes of free French practice that fits the theme and the level best (prefer listening or watching when equal).
Options: ${JSON.stringify(listed)}
Return ONLY JSON: {"id":"exact option id","reason":"one short sentence in French, under 110 characters, saying why it fits today (no quotes around titles)"}`;
  try {
    const parsed = parseJson(await generate(provider, prompt, { feature: "free-french-pick", task: "general" })) as { id?: string; reason?: string };
    const chosen = (fresh.length ? fresh : day.options).find((o) => o.id === parsed?.id);
    if (!chosen || typeof parsed.reason !== "string" || !parsed.reason.trim()) return day.pick;
    const pick: FreePick = { id: chosen.id, reason: parsed.reason.trim().slice(0, 160), by: "ai" };
    await saveDay({ ...day, pick });
    return pick;
  } catch {
    return day.pick;
  }
}

export async function addFreeLog(entry: Omit<FreeLog, "id">) {
  const row = await db.practiceSession.create({
    data: {
      kind: LOG_KIND,
      reference: entry.date,
      questionsJson: "{}",
      metaJson: JSON.stringify(entry),
      status: "completed",
      durationSeconds: entry.minutes * 60,
      completedAt: new Date(),
      searchText: entry.title,
    },
  });
  return { ...entry, id: row.id };
}
export async function freeLogs(fromDate?: string): Promise<FreeLog[]> {
  const rows = await db.practiceSession.findMany({
    where: { kind: LOG_KIND, ...(fromDate ? { reference: { gte: fromDate } } : {}) },
    orderBy: { createdAt: "asc" },
  });
  return rows.flatMap((row) => {
    try {
      return [{ ...(JSON.parse(row.metaJson || "{}") as Omit<FreeLog, "id">), id: row.id }];
    } catch {
      return [];
    }
  });
}
/** Français libre minutes by date. */
export async function freeMinutesByDate(fromDate?: string) {
  const minutes = new Map<string, number>();
  for (const log of await freeLogs(fromDate)) minutes.set(log.date, (minutes.get(log.date) || 0) + log.minutes);
  return minutes;
}

/** Undo a « J'ai terminé »: only a Français libre log can be removed this way. */
export async function removeFreeLog(id: string) {
  await db.practiceSession.deleteMany({ where: { id, kind: LOG_KIND } });
}
