// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import * as cheerio from "cheerio";
import {
  extractPublisherImageUrl,
  extractPublisherVideoUrl,
  withTimeout,
} from "@/lib/ingestion/article";
const hosts = ["rfi.my", "rfi.fr", "www.rfi.fr", "francaisfacile.rfi.fr"];
export function checkRfiUrl(value: string) {
  const u = new URL(value);
  if (
    u.protocol !== "https:" ||
    !hosts.includes(u.hostname) ||
    u.username ||
    u.password ||
    u.port
  )
    throw new Error("Use an HTTPS RFI article or rfi.my link.");
  return u;
}

/** Normalize the common missing "an" typo in RFI's French-Facile podcast path. */
export function normalizeRfiArticleUrl(value: string) {
  const url = checkRfiUrl(value);
  url.pathname = url.pathname.replace(
    /\/journal-en-fr(?:an)?%C3%A7ais-facile(?=\/|$)/i,
    "/journal-en-fran%C3%A7ais-facile",
  );
  return url;
}

export async function fetchRfi(url: string, options: { signal?: AbortSignal } = {}) {
  let current = normalizeRfiArticleUrl(url);
  for (let i = 0; i < 6; i++) {
    const r = await fetch(current, {
      redirect: "manual",
      signal: withTimeout(20000, options.signal),
      headers: { "User-Agent": "FrenchPrep/1.0 (personal language study)" },
    });
    if (r.status >= 300 && r.status < 400) {
      const location = r.headers.get("location");
      if (!location) throw new Error("RFI returned an invalid redirect.");
      current = normalizeRfiArticleUrl(new URL(location, current).href);
      continue;
    }
    if (!r.ok)
      throw new Error(
        `RFI returned ${r.status}. Paste the transcript or upload the audio instead.`,
      );
    const reader = r.body?.getReader();
    if (!reader) throw new Error("RFI returned an empty page.");
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 5_000_000) {
        await reader.cancel();
        throw new Error("RFI page is too large.");
      }
      chunks.push(value);
    }
    return parseRfi(Buffer.concat(chunks).toString("utf8"), current.href);
  }
  throw new Error("Too many RFI redirects.");
}
export function parseRfi(html: string, sourceUrl: string) {
  const $ = cheerio.load(html);
  const transcript = $(".m-transcription__content").first();
  transcript.find("br").replaceWith("\n");
  let rawText = transcript
    .find("p")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean)
    .join("\n\n");
  if (!rawText) rawText = transcript.text().trim();
  let audioUrl: string | undefined;
  let durationSeconds: number | undefined;
  function scan(value: unknown) {
    if (!value || typeof value !== "object") return;
    const o = value as Record<string, unknown>;
    if (
      !audioUrl &&
      typeof o.contentUrl === "string" &&
      /\.mp3(?:\?|$)/i.test(o.contentUrl)
    )
      audioUrl = o.contentUrl;
    if (!audioUrl && Array.isArray(o.sources)) {
      const s = o.sources.find(
        (x) => typeof x.url === "string" && /\.mp3(?:\?|$)/i.test(x.url),
      );
      if (s) {
        audioUrl = s.url;
        durationSeconds = Math.round(s.duration || 0) || undefined;
      }
    }
    for (const v of Object.values(o)) if (typeof v === "object") scan(v);
  }
  $('script[type="application/ld+json"],script[type="application/json"]').each(
    (_, el) => {
      try {
        scan(JSON.parse($(el).text()));
      } catch {}
    },
  );
  if (!audioUrl) {
    const clean = html.replace(/\\\//g, "/");
    audioUrl = clean.match(
      /https:\/\/[a-z0-9.\-]+\/[^\s"<>]+\.mp3(?:\?[^\s"<>]*)?/i,
    )?.[0];
  }
  if (audioUrl && !isRfiAudio(audioUrl)) audioUrl = undefined;
  const title =
    $("h1").first().text().trim() ||
    $('meta[property="og:title"]').attr("content") ||
    "RFI lesson";
  if (!rawText)
    throw new Error(
      "No full transcript found on this RFI page. Paste its transcript or upload its audio instead.",
    );
  return {
    title,
    rawText: rawText.replace(/\u00a0/g, " ").trim(),
    audioUrl,
    imageUrl: extractPublisherImageUrl(html, sourceUrl),
    videoUrl: extractPublisherVideoUrl(html, sourceUrl),
    sourceUrl,
    sourceType: "rfi",
    durationSeconds,
    timingSource: "none",
  };
}
export function isRfiAudio(value: string) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      ["aod-fle.akamaized.net", "aod-rfi.akamaized.net", "aod.rfi.fr"].includes(
        u.hostname,
      )
    );
  } catch {
    return false;
  }
}
