// Chunk 7.3 gate: collects real pages through the real resolvers, read-only, and saves what comes
// out outside the repository (the texts belong to their publishers). Run with:
//   npx tsx scripts/link-questions-sources.mts <out.json>
// Listening comes from RFI's transcribed shows (no audio is downloaded); reading from RFI news
// and Wikinews articles. Each page is timed, because a link lesson's first content is its source.
import { writeFileSync } from "node:fs";
import { resolveSource } from "../src/lib/ingestion/sources";

const out = process.argv[2];
if (!out) throw new Error("Give the output file.");
const agent = { "User-Agent": "FrenchPace/1.0 (personal language study)" };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const page = async (url: string) => (await fetch(url, { headers: agent })).text();
const hrefs = (html: string, base: string, pattern: RegExp) =>
  [...new Set([...html.matchAll(/href="([^"#]+)"/g)].map((match) => new URL(match[1].replaceAll("&amp;", "&"), base).href))].filter((href) => pattern.test(href));
const wordsOf = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

type Source = { id: string; kind: "listening" | "reading"; level: string; from: string; title: string; text: string; words: number; fetchMs: number; clip: boolean };
const sources: Source[] = [];

const RFI = "https://francaisfacile.rfi.fr/fr/podcasts/";
const JOURNAL = `${RFI}journal-en-fran%C3%A7ais-facile/`;
const SHORT_SHOWS = [
  "les-mots-de-l-actualit%C3%A9",
  "la-puce-%C3%A0-l-oreille",
  "d%C3%A9calages-culturels",
  "un-mot-une-histoire",
  "fa%C3%A7on-de-parler-les-1001-mani%C3%A8res-de-s-exprimer-en-fran%C3%A7ais",
  "les-mots-de-l-info",
];
const dated = /\/podcasts\/[^/]+\/\d{8}-/u;
const pages = [
  ...new Set([
    ...hrefs(await page(JOURNAL), JOURNAL, dated),
    ...(await Promise.all(SHORT_SHOWS.map(async (show) => hrefs(await page(`${RFI}${show}/`), `${RFI}${show}/`, dated).slice(0, 8)))).flat(),
  ]),
];
console.log(`${pages.length} transcribed pages listed`);
for (const [index, url] of pages.entries()) {
  const startedAt = Date.now();
  try {
    const source = await resolveSource({ kind: "rfi", url });
    const fetchMs = Date.now() - startedAt;
    // Every other journal becomes a clip: its opening paragraphs, as a learner's clip would be.
    const clip = index % 2 === 1 && /journal-en-fran/u.test(url);
    let text = source.text;
    if (clip) {
      const target = 120 + (index * 37) % 280;
      const kept: string[] = [];
      for (const paragraph of source.text.split(/\n\s*\n+/u)) {
        kept.push(paragraph);
        if (wordsOf(kept.join(" ")) >= target) break;
      }
      text = kept.join("\n\n");
    }
    if (wordsOf(text) < 80) continue;
    sources.push({ id: `l${String(index).padStart(2, "0")}`, kind: "listening", level: "B1", from: url, title: source.title, text, words: wordsOf(text), fetchMs, clip });
    console.log(`listening ${url.slice(-30)} ${wordsOf(text)} words ${fetchMs} ms`);
  } catch (error) {
    console.log(`skip ${url.slice(-50)}: ${error instanceof Error ? error.message.slice(0, 60) : error}`);
  }
  await sleep(500);
}

const ARTICLES = [
  ["https://www.rfi.fr/fr/", /www\.rfi\.fr\/fr\/[a-zé-]+\/\d{8}-/u, "B2"],
  ["https://www.rfi.fr/fr/france/", /www\.rfi\.fr\/fr\/france\/\d{8}-/u, "B2"],
  ["https://www.rfi.fr/fr/culture/", /www\.rfi\.fr\/fr\/culture\/\d{8}-/u, "B2"],
  ["https://www.rfi.fr/fr/environnement/", /www\.rfi\.fr\/fr\/environnement\/\d{8}-/u, "B2"],
  ["https://fr.wikinews.org/wiki/Accueil", /fr\.wikinews\.org\/wiki\/[^:]+$/u, "B1"],
] as const;
const seen = new Set<string>();
let serial = 0;
for (const [listing, pattern, level] of ARTICLES) {
  const links = hrefs(await page(listing), listing, pattern).filter((href) => !seen.has(href) && !/Accueil/u.test(href));
  let taken = 0;
  for (const url of links) {
    if (taken >= 8) break;
    seen.add(url);
    const startedAt = Date.now();
    try {
      const source = await resolveSource({ kind: "article", url });
      const fetchMs = Date.now() - startedAt;
      const words = wordsOf(source.text);
      if (words < 90 || words > 1600) continue;
      sources.push({ id: `r${String(serial++).padStart(2, "0")}`, kind: "reading", level, from: url, title: source.title, text: source.text, words, fetchMs, clip: false });
      taken += 1;
      console.log(`reading ${url.slice(0, 80)} ${words} words ${fetchMs} ms`);
    } catch (error) {
      console.log(`skip ${url.slice(-50)}: ${error instanceof Error ? error.message.slice(0, 60) : error}`);
    }
    await sleep(500);
  }
}
writeFileSync(out, JSON.stringify(sources, null, 1));
console.log(`${sources.length} sources written.`);
