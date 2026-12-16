// Chunk 7.4 gate: collects real pages through the real resolvers, read-only, and saves what comes
// out outside the repository (the texts belong to their publishers). Run with:
//   npx tsx scripts/link-enrichment-sources.mts <out.json>
// Spoken-show transcripts (RFI) and news articles (RFI, Wikinews). Nothing is downloaded but text.
import { readFileSync, writeFileSync } from "node:fs";
import { resolveSource } from "../src/lib/ingestion/sources";

const out = process.argv[2];
// Optional: a file of pages already collected (left out) and how many pages to skip in each show.
const before = process.argv[3] ? (JSON.parse(readFileSync(process.argv[3], "utf8")) as { from: string }[]).map((item) => item.from) : [];
const skip = Number(process.argv[4] ?? 0);
if (!out) throw new Error("Give the output file.");
const agent = { "User-Agent": "FrenchPace/1.0 (personal language study)" };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const page = async (url: string) => (await fetch(url, { headers: agent })).text();
const hrefs = (html: string, base: string, pattern: RegExp) =>
  [...new Set([...html.matchAll(/href="([^"#]+)"/g)].map((match) => new URL(match[1].replaceAll("&amp;", "&"), base).href))].filter((href) => pattern.test(href));
const wordsOf = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

type Source = { id: string; kind: "rfi" | "article"; from: string; title: string; text: string; words: number; paragraphs: number };
const sources: Source[] = [];
const seen = new Set<string>(before);

const RFI = "https://francaisfacile.rfi.fr/fr/podcasts/";
const SHOWS = [
  "journal-en-fran%C3%A7ais-facile",
  "les-mots-de-l-actualit%C3%A9",
  "la-puce-%C3%A0-l-oreille",
  "d%C3%A9calages-culturels",
  "un-mot-une-histoire",
  "les-mots-de-l-info",
  "le-fran%C3%A7ais-en-chansons",
  "m%C3%A9dias-et-m%C3%A9tiers",
];
const dated = /\/podcasts\/[^/]+\/\d{8}-/u;
let serial = before.length ? 100 : 0;
for (const show of SHOWS) {
  let links: string[] = [];
  try {
    links = hrefs(await page(`${RFI}${show}/`), `${RFI}${show}/`, dated).filter((href) => !before.includes(href)).slice(skip, skip + 7);
  } catch (error) {
    console.log(`show ${show}: ${error instanceof Error ? error.message.slice(0, 60) : error}`);
  }
  for (const url of links) {
    if (seen.has(url)) continue;
    seen.add(url);
    try {
      const source = await resolveSource({ kind: "rfi", url });
      const words = wordsOf(source.text);
      if (words < 60 || words > 4000) continue;
      sources.push({ id: `f${String(serial++).padStart(2, "0")}`, kind: "rfi", from: url, title: source.title, text: source.text, words, paragraphs: source.text.split(/\n\s*\n+/).filter(Boolean).length });
      console.log(`rfi ${url.slice(-40)} ${words} words`);
    } catch (error) {
      console.log(`skip ${url.slice(-50)}: ${error instanceof Error ? error.message.slice(0, 60) : error}`);
    }
    await sleep(400);
  }
}

const ARTICLES = [
  ["https://www.rfi.fr/fr/", /www\.rfi\.fr\/fr\/[a-zé-]+\/\d{8}-/u],
  ["https://www.rfi.fr/fr/france/", /www\.rfi\.fr\/fr\/france\/\d{8}-/u],
  ["https://www.rfi.fr/fr/culture/", /www\.rfi\.fr\/fr\/culture\/\d{8}-/u],
  ["https://www.rfi.fr/fr/sciences/", /www\.rfi\.fr\/fr\/sciences\/\d{8}-/u],
  ["https://fr.wikinews.org/wiki/Accueil", /fr\.wikinews\.org\/wiki\/[^:]+$/u],
] as const;
for (const [listing, pattern] of ARTICLES) {
  let links: string[] = [];
  try {
    links = hrefs(await page(listing), listing, pattern).filter((href) => !seen.has(href) && !/Accueil/u.test(href));
  } catch (error) {
    console.log(`listing ${listing}: ${error instanceof Error ? error.message.slice(0, 60) : error}`);
  }
  let taken = 0;
  for (const url of links) {
    if (taken >= 9) break;
    seen.add(url);
    try {
      const source = await resolveSource({ kind: "article", url });
      const words = wordsOf(source.text);
      if (words < 90 || words > 4000) continue;
      sources.push({ id: `a${String(serial++).padStart(2, "0")}`, kind: "article", from: url, title: source.title, text: source.text, words, paragraphs: source.text.split(/\n\s*\n+/).filter(Boolean).length });
      taken += 1;
      console.log(`article ${url.slice(0, 80)} ${words} words`);
    } catch (error) {
      console.log(`skip ${url.slice(-50)}: ${error instanceof Error ? error.message.slice(0, 60) : error}`);
    }
    await sleep(400);
  }
}
writeFileSync(out, JSON.stringify(sources, null, 1));
console.log(`${sources.length} sources written.`);
