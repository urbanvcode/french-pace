// Chunk 7.6 gate: picks links, and only links, for scripts/live-eval-link-lesson.mjs. It reads a few
// listing pages (no AI, nothing downloaded but their HTML) and writes { id, kind, url, skill } rows
// outside the repository. Pages used by earlier gates (any file given after --exclude, rows with
// a `from` or `url`) are never picked, and neither are pages used to tune this chunk (--tuning).
//   npx tsx scripts/link-lesson-urls.mts <out.json> [--exclude a.json,b.json] [--per 6] [--skip 0]
import { readFileSync, writeFileSync } from "node:fs";

const out = process.argv[2];
if (!out) throw new Error("Give the output file.");
const option = (name: string, fallback = "") => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const excluded = new Set<string>();
for (const file of option("--exclude").split(",").filter(Boolean))
  for (const row of JSON.parse(readFileSync(file, "utf8")) as { from?: string; url?: string }[]) for (const value of [row.from, row.url]) if (value) excluded.add(value);
const per = Number(option("--per", "6"));
const skip = Number(option("--skip", "0"));

const agent = { "User-Agent": "FrenchPrep/1.0 (personal language study)" };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const page = async (url: string) => (await fetch(url, { headers: agent })).text();
const hrefs = (html: string, base: string, pattern: RegExp) =>
  [...new Set([...html.matchAll(/href="([^"#]+)"/g)].map((match) => new URL(match[1].replaceAll("&amp;", "&"), base).href))].filter((href) => pattern.test(href));

type Row = { id: string; kind: "rfi" | "article"; url: string; skill: "listening" | "reading" };
const rows: Row[] = [];
let serial = 0;

// Spoken shows: the lesson reads RFI's transcript and has audio, so it is a listening lesson.
const SHOWS = ["journal-en-fran%C3%A7ais-facile", "les-mots-de-l-actualit%C3%A9", "la-puce-%C3%A0-l-oreille", "d%C3%A9calages-culturels", "un-mot-une-histoire", "les-mots-de-l-info"];
for (const show of SHOWS) {
  const base = `https://francaisfacile.rfi.fr/fr/podcasts/${show}/`;
  try {
    const links = hrefs(await page(base), base, /\/podcasts\/[^/]+\/\d{8}-/u).filter((href) => !excluded.has(href)).slice(skip, skip + 2);
    for (const url of links) rows.push({ id: `g${String(serial++).padStart(2, "0")}`, kind: "rfi", url, skill: "listening" });
  } catch (error) {
    console.log(`show ${show}: ${error instanceof Error ? error.message.slice(0, 80) : error}`);
  }
  await sleep(400);
}
// Articles: reading lessons.
const SECTIONS: [string, RegExp][] = [
  ["https://www.rfi.fr/fr/france/", /www\.rfi\.fr\/fr\/france\/\d{8}-/u],
  ["https://www.rfi.fr/fr/culture/", /www\.rfi\.fr\/fr\/culture\/\d{8}-/u],
  ["https://www.rfi.fr/fr/sciences/", /www\.rfi\.fr\/fr\/sciences\/\d{8}-/u],
  ["https://www.rfi.fr/fr/economie/", /www\.rfi\.fr\/fr\/economie\/\d{8}-/u],
  ["https://fr.wikinews.org/wiki/Accueil", /fr\.wikinews\.org\/wiki\/[^:]+$/u],
];
for (const [listing, pattern] of SECTIONS) {
  try {
    const links = hrefs(await page(listing), listing, pattern).filter((href) => !excluded.has(href) && !/Accueil/u.test(href)).slice(skip, skip + per);
    for (const url of links) rows.push({ id: `g${String(serial++).padStart(2, "0")}`, kind: "article", url, skill: "reading" });
  } catch (error) {
    console.log(`listing ${listing}: ${error instanceof Error ? error.message.slice(0, 80) : error}`);
  }
  await sleep(400);
}
writeFileSync(out, JSON.stringify(rows, null, 1));
console.log(`${rows.length} links written (${rows.filter((row) => row.kind === "rfi").length} RFI shows, ${rows.filter((row) => row.kind === "article").length} articles).`);
