// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";

type VocabularyImage = { french: string; english: string; imageUrl: string; fileUrl: string; title: string; artist: string; license: string; licenseUrl: string };
type TermInput = { french: string; english: string; context?: string };
type OpenverseImage = { title?: string; url?: string; thumbnail?: string; foreign_landing_url?: string; creator?: string; license?: string; license_version?: string; license_url?: string; tags?: { name: string }[]; category?: string };
type CommonsPage = { title?: string; categories?: { title: string }[]; imageinfo?: { thumburl?: string; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> }[] };

const inputSchema = z.object({ terms: z.array(z.object({ french: z.string().trim().min(1).max(80), english: z.string().trim().min(1).max(80), context: z.string().trim().max(100).optional() })).min(1).max(3) });
// Bump this whenever matching changes so a server process never reuses weaker old matches.
const MATCH_VERSION = "essentials-images-v6-20260928";
const imageCache = new Map<string, Promise<VocabularyImage | null>>();
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("en");
const stopWords = new Set(["the", "and", "for", "with", "from", "home", "food", "kitchen", "clothing", "garment", "fabric", "interior", "object", "apparel", "fashion", "utensil", "cookware", "household", "ingredient", "produce", "a", "an", "room", "item"]);
const forbidden = /coat of arms|herald|crest|armorial|family arms|arms of|sexy|lingerie|nude|erotic|porn|logo|brand logo|coat of paint|printed|\bprint\b|pattern|weasel|coat rack|paint(ed)?|\bfur\b/i;

function words(value: string) { return normalize(value).split(/[^a-z0-9]+/).filter(Boolean); }
function targetWords(term: TermInput) {
  const cleaned = normalize(term.english).replace(/^(?:a|an|the)\s+/, "");
  return words(cleaned).filter((word) => !stopWords.has(word));
}
function titleMatches(title: string, term: TermInput) {
  const target = targetWords(term);
  const titleTokens = words(title);
  return target.length > 0 && target.every((word) => titleTokens.includes(word));
}
function contextMatches(categories: string[], context: string) {
  const contextWords = words(context).filter((word) => word.length > 3);
  if (!contextWords.length) return false;
  const categoryWords = words(categories.join(" "));
  const synonyms: Record<string, string[]> = {
    clothing: ["clothing", "apparel", "garment", "fashion", "wear", "costume", "textile"],
    kitchen: ["kitchen", "cookware", "utensil", "dishware", "kitchenware"],
    cooking: ["cooking", "food", "cookware", "kitchen", "baking"],
    housing: ["housing", "house", "home", "apartment", "building", "interior"],
    household: ["household", "home", "house", "interior", "furniture"],
    home: ["home", "house", "household", "interior", "furniture"],
    food: ["food", "ingredient", "produce", "fruit", "vegetable", "cuisine"],
  };
  const accepted = new Set(contextWords.flatMap((word) => synonyms[word] || [word]));
  return categoryWords.some((word) => accepted.has(word));
}

function cleanMetadata(value?: string) { return (value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(); }

async function findOpenverse(term: TermInput): Promise<VocabularyImage | null> {
  const target = targetWords(term);
  const contextWords = words(term.context || "").filter((word) => word.length > 3);
  const q = [target[0] || term.english, contextWords[0] || ""].filter(Boolean).join(" ");
  const params = new URLSearchParams({ q, category: "photograph", page_size: "20", mature: "false" });
  const response = await fetch(`https://api.openverse.org/v1/images/?${params}`, { signal: AbortSignal.timeout(9000), headers: { "User-Agent": "FrenchPrepVocabulary/1.0 (language learning image lookup)" }, cache: "no-store" });
  if (!response.ok) return null;
  const payload = await response.json() as { results?: OpenverseImage[] };
  const ranked = (payload.results || []).filter((result) => {
    const title = result.title || "";
    const tags = (result.tags || []).map((tag) => tag.name);
    return result.category === "photograph" && !!result.thumbnail && !!result.foreign_landing_url && !!result.license && titleMatches(title, term) && !forbidden.test(title) && contextMatches(tags, term.context || "");
  });
  const chosen = ranked[0];
  if (!chosen?.thumbnail || !chosen.foreign_landing_url) return null;
  return { french: term.french, english: term.english, imageUrl: chosen.thumbnail, fileUrl: chosen.foreign_landing_url, title: chosen.title || term.english, artist: chosen.creator || "Auteur indiqué sur la source", license: `${chosen.license?.toUpperCase()} ${chosen.license_version || ""}`.trim(), licenseUrl: chosen.license_url || chosen.foreign_landing_url };
}

async function findCommons(term: TermInput): Promise<VocabularyImage | null> {
  const target = targetWords(term);
  const contextWords = words(term.context || "").filter((word) => word.length > 3);
  const q = [target.join(" "), contextWords[0] || ""].filter(Boolean).join(" ");
  const params = new URLSearchParams({ action: "query", format: "json", origin: "*", generator: "search", gsrsearch: `filetype:bitmap ${q}`, gsrnamespace: "6", gsrlimit: "24", prop: "imageinfo|categories", cllimit: "20", clshow: "!hidden", iiprop: "url|extmetadata", iiurlwidth: "360" });
  const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, { signal: AbortSignal.timeout(9000), headers: { "User-Agent": "FrenchPrepVocabulary/1.0 (language learning image lookup; contact: support@frenchprep.local)" }, cache: "no-store" });
  if (!response.ok) return null;
  const payload = await response.json() as { query?: { pages?: Record<string, CommonsPage> } };
  const candidates = Object.values(payload.query?.pages || {}).map((page) => {
    const title = (page.title || "").replace(/^File:/i, "");
    const categories = (page.categories || []).map((category) => category.title.replace(/^Category:/i, ""));
    return { page, title, categories, match: titleMatches(title, term) && contextMatches(categories, term.context || "") && !forbidden.test(title) };
  }).filter(({ page, match }) => match && !!page.imageinfo?.[0]?.thumburl && !!page.imageinfo?.[0]?.descriptionurl)
    .sort((a, b) => Number((b.page.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value || "").length > 0) - Number((a.page.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value || "").length > 0));
  const chosen = candidates[0];
  const info = chosen?.page.imageinfo?.[0];
  if (!chosen || !info?.thumburl || !info.descriptionurl) return null;
  const metadata = info.extmetadata || {};
  const license = cleanMetadata(metadata.LicenseShortName?.value) || "Licence indiquée sur la source";
  return { french: term.french, english: term.english, imageUrl: info.thumburl, fileUrl: info.descriptionurl, title: chosen.title, artist: cleanMetadata(metadata.Artist?.value) || "Auteur indiqué sur la source", license, licenseUrl: cleanMetadata(metadata.LicenseUrl?.value) || info.descriptionurl };
}

async function findImage(term: TermInput): Promise<VocabularyImage | null> {
  const key = `${MATCH_VERSION}|${normalize(term.english)}|${normalize(term.context || "")}`;
  const cached = imageCache.get(key);
  if (cached) return cached;
  const pending = (async () => {
    // Both sources use exact title-token checks plus matching subject categories/tags.
    // Returning no image is preferable to teaching from a misleading picture.
    const openverse = await findOpenverse(term).catch(() => null);
    return openverse || await findCommons(term).catch(() => null);
  })();
  imageCache.set(key, pending);
  if (imageCache.size > 500) imageCache.delete(imageCache.keys().next().value!);
  return pending;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  let rawTerms: unknown;
  try { rawTerms = JSON.parse(params.get("terms") || "[]"); } catch { rawTerms = null; }
  const parsed = inputSchema.safeParse({ terms: rawTerms });
  if (!parsed.success) return Response.json({ error: "Requête d’images invalide." }, { status: 400 });
  const images = (await Promise.all(parsed.data.terms.map(findImage))).filter((image): image is VocabularyImage => !!image);
  return Response.json({ images }, { headers: { "Cache-Control": "no-store", "X-Image-Match-Version": MATCH_VERSION } });
}
