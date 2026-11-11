import fs from "node:fs";
import path from "node:path";
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import { seedLandings } from "./landings-fixture";
import { seedActivities } from "./activites-fixture";
import { SWAP_KINDS, swapLeftovers, total, type Leftovers } from "./token-swap";

/**
 * The token swap test (14.0, docs/overhaul/PLAN.md): the shared tokens for colour, radius, type,
 * material and motion are each set to a sentinel, and every route is read back. Whatever keeps its
 * own value would be left behind by a redesign made from the shared system.
 *
 * Like `check:design`, it is a ratchet: `tests/browser/token-swap-baseline.json` holds what each
 * route still leaves behind (the old screens' rules in globals.css, which 14.2a moves to tokens), a
 * route may only go down, and a route not listed must leave nothing. FRENCHPREP_TOKEN_SWAP_RECORD=1
 * writes today's counts, lowering only, except when the file doesn't exist yet.
 */
type Baseline = Record<string, Partial<Record<(typeof SWAP_KINDS)[number], number>>>;
const baselineFile = path.join(process.cwd(), "tests/browser/token-swap-baseline.json");
const baseline: Baseline = fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, "utf8")) : {};
const record = process.env.FRENCHPREP_TOKEN_SWAP_RECORD === "1";
const recorded: Baseline = {};
const prefix = `token-swap-${Date.now()}`;
const ids: Record<string, string> = {};

const STATIC = [
  "/",
  "/analyser",
  "/analyser/tendances",
  "/daily-french",
  "/easy-news",
  "/exams",
  "/flashcards",
  "/grammar",
  "/grammar-lab",
  "/grammar-lab/studio",
  "/grammar/legacy",
  "/import",
  "/lessons",
  "/listening",
  "/new",
  "/progress",
  "/reading",
  "/schedule",
  "/settings",
  "/settings/audio-lab",
  "/speaking",
  "/text-analysis",
  "/tutor",
  "/vocabulary",
  "/writing",
];
const text =
  "La ville prépare de nouveaux espaces pour les habitants. Les équipes travaillent ensemble pour améliorer les déplacements du quotidien.";

test.describe.configure({ mode: "serial" });
test.skip(!process.env.FRENCHPREP_TEST_DATABASE_URL, "Requires an isolated database.");

test.beforeAll(async () => {
  await seedLandings("many");
  await seedActivities("many");
  ids.study = (
    await db.lesson.create({ data: { title: `${prefix} lecture`, sourceType: "text", primarySkill: "reading", rawText: text, cefrLevel: "B1" } })
  ).id;
  ids.news = (
    await db.newsStory.create({
      data: {
        sourceKey: "franceinfo",
        sourceName: "franceinfo",
        sourceUrl: `https://www.franceinfo.fr/${prefix}.html`,
        title: "La ville prépare la suite",
        category: "Société",
        excerpt: text.slice(0, 120),
        rawText: text,
        publishedAt: new Date(),
      },
    })
  ).id;
});

test.afterAll(async () => {
  await db.lesson.deleteMany({ where: { title: { startsWith: prefix } } });
  await db.newsStory.deleteMany({ where: { sourceUrl: { contains: prefix } } });
  if (!record) return;
  const next: Baseline = {};
  for (const route of new Set([...Object.keys(baseline), ...Object.keys(recorded)])) {
    for (const kind of SWAP_KINDS) {
      const now = recorded[route]?.[kind];
      const was = baseline[route]?.[kind];
      const value = now === undefined ? was : fs.existsSync(baselineFile) ? Math.min(was ?? 0, now) : now;
      if (value) (next[route] ??= {})[kind] = value;
    }
  }
  fs.writeFileSync(baselineFile, `${JSON.stringify(next, null, 1)}\n`);
});

const routes = () => [...STATIC, `/study/${ids.study}`, `/easy-news/${ids.news}`];

for (const theme of ["light", "dark"] as const) {
  test(`token swap: every route follows the shared tokens (${theme})`, async ({ page }) => {
    test.setTimeout(20 * 60_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript((t) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: t })), theme);
    const failures: string[] = [];
    for (const route of routes()) {
      await page.goto(route, { waitUntil: "networkidle" });
      await page.waitForTimeout(400);
      const key = route.replace(/\/(study|easy-news)\/[^/]+$/, "/$1/[id]");
      for (const kind of SWAP_KINDS) {
        // Colour reads both themes; the other kinds don't change with the theme.
        if (kind !== "colour" && theme === "dark") continue;
        const left: Leftovers = await swapLeftovers(page, kind);
        const count = total(left);
        const name = kind === "colour" ? `${key} (${theme})` : key;
        const allowed = baseline[name]?.[kind] ?? 0;
        (recorded[name] ??= {})[kind] = count;
        if (count > allowed)
          failures.push(
            `${name} ${kind}: ${count} left behind, ${allowed} allowed\n    ` +
              Object.entries(left)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 8)
                .map(([what, n]) => `${n}× ${what}`)
                .join("\n    "),
          );
      }
    }
    if (!record) expect(failures, failures.join("\n")).toEqual([]);
  });
}
