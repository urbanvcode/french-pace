import * as cheerio from "cheerio";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { cleanHeadline } from "../news-title";

function isPrivateAddress(address: string) {
  const value = address.toLowerCase();
  if (
    value === "::1" ||
    value === "0:0:0:0:0:0:0:1" ||
    value.startsWith("fe80:") ||
    value.startsWith("fc") ||
    value.startsWith("fd")
  )
    return true;
  if (!isIP(value)) return true;
  if (isIP(value) === 4) {
    const [a, b] = value.split(".").map(Number);
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  return false;
}

async function safeUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    throw new Error(
      "Utilisez un lien HTTPS public sans identifiants ni port personnalisé.",
    );
  const addresses = await lookup(url.hostname, { all: true });
  if (
    !addresses.length ||
    addresses.some(({ address }) => isPrivateAddress(address))
  )
    throw new Error("Cette adresse ne peut pas être importée.");
  return url;
}

const TRUSTED_AUDIO_HOST_SUFFIXES = [
  ".franceinfo.fr",
  ".francetvinfo.fr",
  ".francetv.fr",
  ".radiofrance.fr",
  ".radiofrance-podcast.net",
  ".akamaized.net",
];

const TRUSTED_MEDIA_HOST_SUFFIXES = [
  ".franceinfo.fr",
  ".francetvinfo.fr",
  ".francetv.fr",
  ".rfi.fr",
  ".radiofrance.fr",
  ".radiofrance-podcast.net",
];
const TRUSTED_MEDIA_HOSTS = new Set([
  "aod-fle.akamaized.net",
  "aod-rfi.akamaized.net",
]);

/** Publisher-owned media only: news embeds must never turn into arbitrary remote URLs. */
export function isTrustedPublisherMediaUrl(
  value: string,
  articleUrl: string,
  kind: "image" | "video" | "audio",
) {
  try {
    const url = new URL(value, articleUrl);
    const articleHost = new URL(articleUrl).hostname.toLowerCase();
    const host = url.hostname.toLowerCase();
    const trustedHost =
      host === articleHost ||
      TRUSTED_MEDIA_HOSTS.has(host) ||
      TRUSTED_MEDIA_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !trustedHost
    )
      return false;
    if (kind === "video" && !/\.(?:mp4|m4v|webm)(?:$|\?)/i.test(url.href))
      return false;
    if (
      kind === "audio" &&
      !/\.(?:mp3|m4a|aac|ogg|oga|opus|wav)(?:$|\?)/i.test(url.href)
    )
      return false;
    return true;
  } catch {
    return false;
  }
}

export function extractPublisherImageUrl(html: string, articleUrl: string) {
  const $ = cheerio.load(html);
  const candidates = [
    $("meta[property='og:image:secure_url']").attr("content"),
    $("meta[property='og:image']").attr("content"),
    $("meta[name='twitter:image']").attr("content"),
    $("article img[src]").first().attr("src"),
  ];
  for (const candidate of candidates) {
    if (
      !candidate ||
      !isTrustedPublisherMediaUrl(candidate, articleUrl, "image")
    )
      continue;
    try {
      return new URL(candidate, articleUrl).href;
    } catch {}
  }
  return undefined;
}

export function extractPublisherVideoUrl(html: string, articleUrl: string) {
  const $ = cheerio.load(html);
  const candidates = [
    $("meta[property='og:video:secure_url']").attr("content"),
    $("meta[property='og:video']").attr("content"),
    $("video source[src]").first().attr("src"),
    $("video[src]").first().attr("src"),
    ...(
      html.match(
        /https?:\\?\/\\?\/[^\"'<>\\s]+?\.(?:mp4|m4v|webm)(?:\?[^\"'<>\\s]*)?/gi,
      ) || []
    ).map((url) => url.replace(/\\\//g, "/")),
  ];
  for (const candidate of candidates) {
    if (
      !candidate ||
      !isTrustedPublisherMediaUrl(candidate, articleUrl, "video")
    )
      continue;
    try {
      return new URL(candidate, articleUrl).href;
    } catch {}
  }
  return undefined;
}

export function extractPublisherAudioUrl(html: string, articleUrl: string) {
  let articleHost = "";
  try {
    articleHost = new URL(articleUrl).hostname.toLowerCase();
  } catch {
    return undefined;
  }
  const $ = cheerio.load(html);
  const candidates = [
    $("meta[property='og:audio:secure_url']").attr("content"),
    $("meta[property='og:audio']").attr("content"),
    $("meta[name='twitter:player:stream']").attr("content"),
    $("audio[src]").attr("src"),
    $("audio source[src]").attr("src"),
    $("link[rel='preload'][as='audio']").attr("href"),
    ...(
      html.match(
        /https?:\/\/[^\"'<>\\\s]+?\.(?:mp3|m4a|aac|ogg|oga|opus|wav)(?:\?[^\"'<>\\\s]*)?/gi,
      ) || []
    ).map((url) => url.replace(/&amp;/g, "&")),
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const audio = new URL(candidate, articleUrl);
      const host = audio.hostname.toLowerCase();
      const trustedHost =
        host === articleHost ||
        TRUSTED_AUDIO_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
      if (
        audio.protocol === "https:" &&
        !audio.username &&
        !audio.password &&
        !audio.port &&
        trustedHost
      )
        return audio.href;
    } catch {}
  }
  return undefined;
}

export async function fetchArticle(value: string) {
  let url = await safeUrl(value);
  let response: Response | null = null;
  for (let redirect = 0; redirect < 4; redirect++) {
    response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
      headers: { "user-agent": "FrenchPrep lesson importer" },
    });
    if (response.status < 300 || response.status >= 400) break;
    const location = response.headers.get("location");
    if (!location) break;
    url = await safeUrl(new URL(location, url).href);
  }
  if (!response?.ok) throw new Error("Impossible de récupérer cette page.");
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/html"))
    throw new Error("Ce lien ne pointe pas vers une page HTML lisible.");
  const html = (await response.text()).slice(0, 2_000_000);
  const audioUrl = extractPublisherAudioUrl(html, url.href);
  const imageUrl = extractPublisherImageUrl(html, url.href);
  const videoUrl = extractPublisherVideoUrl(html, url.href);
  const $ = cheerio.load(html);
  $("script,style,noscript,nav,footer,header,aside,form").remove();
  const root = $("article").first().length
    ? $("article").first()
    : $("main").first().length
      ? $("main").first()
      : $("body");
  const paragraphs = root
    .find("p")
    .map((_, element) => $(element).text().replace(/\s+/g, " ").trim())
    .get()
    .filter((text) => text.length > 35);
  const rawText = paragraphs.join("\n\n");
  if (rawText.length < 200)
    throw new Error(
      "Aucun article suffisamment long n’a été détecté. Collez le texte à la place.",
    );
  return {
    title:
      cleanHeadline($("h1").first().text()) ||
      cleanHeadline($("title").text()) ||
      "Article importé",
    rawText,
    sourceType: "website",
    sourceUrl: url.href,
    timingSource: "none",
    ...(audioUrl ? { audioUrl } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...(videoUrl ? { videoUrl } : {}),
  };
}
