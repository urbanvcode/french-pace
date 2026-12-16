// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Whole-app speed check: server time, HTML size and time to usable for every main screen, with a
// time budget each. Run it against a production server (`next start`) on a copy of real data.
//
//   node scripts/speed/route-timings.mjs [--base http://127.0.0.1:3116] [--runs 3] [--only a,b]
//                                        [--out file.json] [--budget] [--no-browser]
//
// Per route: the HTML fetched `runs` times (server: first byte and whole response, bytes), then in
// Chromium a cold visit (new context, empty cache) and `runs` warm ones. « Usable » is the screen's
// heading (or the route's own selector) visible, hydrated by React, with no LoadingRow or Skeleton
// (`[data-loading]`) left on screen. Long tasks are summed as the client's own work. Medians are
// reported. « Settled » is usable with the page's own data requests finished (the job bar's and the
// bell's polls aside). With --budget the run fails if a warm median goes over the route's budget.
// IDs for the pages that need one are read from prisma/dev.db (read only) by the Prisma client.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(root, "package.json"));
const { chromium } = require("playwright");

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index < 0 ? fallback : args[index + 1];
};
const BASE = flag("base", "http://127.0.0.1:3116");
const RUNS = Number(flag("runs", 3));
const ONLY = flag("only", "")?.split(",").filter(Boolean) ?? [];
const OUT = flag("out", "");
const BUDGET = args.includes("--budget");
const BROWSER = !args.includes("--no-browser");

async function ids() {
  const { PrismaClient } = require("@prisma/client-frenchprep-v4");
  const db = new PrismaClient();
  try {
    const attempt = async (skill, status) => {
      const rows = await db.scheduledActivityAttempt.findMany({
        where: { status },
        orderBy: { updatedAt: "desc" },
        select: { id: true, scheduleId: true, activityId: true, activityJson: true },
        take: 400,
      });
      return rows.find((row) => {
        try { return JSON.parse(row.activityJson).skill === skill; } catch { return false; }
      });
    };
    const out = {
      exam: (await db.practiceSession.findFirst({ where: { kind: "competency_exam_set" }, select: { id: true } }))?.id,
      story: (await db.newsStudyPack.findFirst({ select: { storyId: true } }))?.storyId,
      daily: (await db.dailyConversation.findFirst({ select: { id: true } }))?.id,
      lab: (await db.grammarLabLesson.findFirst({ orderBy: { updatedAt: "desc" }, select: { id: true } }))?.id,
      lesson: (await db.lesson.findFirst({ orderBy: { createdAt: "desc" }, select: { id: true } }))?.id,
      activity: {},
    };
    for (const skill of ["reading", "listening", "writing", "speaking", "grammar", "vocabulary"])
      out.activity[skill] = (await attempt(skill, "in_progress")) || (await attempt(skill, "completed"));
    out.finished = await attempt("reading", "completed");
    return out;
  } finally {
    await db.$disconnect();
  }
}

const player = (a) =>
  a && `/flashcards?${new URLSearchParams({ tab: "activities", schedule: a.scheduleId, activity: a.activityId, attempt: a.id })}`;

// budget: warm median time to usable, ms (production, warm, a learner's real data). server: whole HTML.
function routes(id) {
  return [
    { name: "home", url: "/", budget: 1500, server: 800 },
    { name: "planifier", url: "/schedule", budget: 1500, server: 800 },
    { name: "activités", url: "/flashcards?tab=activities", budget: 1500, server: 800 },
    { name: "révision", url: "/flashcards", budget: 1500, server: 800 },
    { name: "creator", url: "/new", budget: 1500, server: 800 },
    { name: "lessons", url: "/lessons", budget: 1500, server: 800 },
    { name: "listening landing", url: "/listening", budget: 1500, server: 800 },
    { name: "reading landing", url: "/reading", budget: 1500, server: 800 },
    { name: "writing landing", url: "/writing", budget: 1500, server: 800 },
    { name: "speaking landing", url: "/speaking", budget: 1500, server: 800 },
    { name: "grammar landing", url: "/grammar", budget: 1500, server: 800 },
    ...["reading", "listening", "writing", "speaking", "grammar", "vocabulary"].map((skill) => ({
      name: `player ${skill}`, url: player(id.activity[skill]), budget: 2000, server: 800,
    })),
    { name: "study (lesson)", url: id.lesson && `/study/${id.lesson}`, budget: 2000, server: 800 },
    { name: "daily french", url: "/daily-french", budget: 1500, server: 800 },
    { name: "daily french item", url: id.daily && `/daily-french/${id.daily}`, budget: 1500, server: 800 },
    { name: "easy news", url: "/easy-news", budget: 1500, server: 800 },
    { name: "easy news story", url: id.story && `/easy-news/${id.story}`, budget: 1500, server: 800 },
    { name: "grammar studio", url: "/grammar-lab/studio", budget: 1500, server: 800 },
    { name: "grammar lab", url: "/grammar-lab", budget: 1500, server: 800 },
    { name: "grammar lab lesson", url: id.lab && `/grammar-lab/${encodeURIComponent(id.lab)}`, budget: 1500, server: 800 },
    { name: "saved words", url: "/vocabulary", budget: 1500, server: 800, usable: ".word-tile" },
    { name: "vocab frequent", url: "/vocabulary?mode=dictionary&view=corpus", budget: 1500, server: 800 },
    { name: "vocab essentials", url: "/vocabulary?mode=essentials", budget: 1500, server: 800, usable: "[data-topic-head]" },
    { name: "vocab series", url: "/vocabulary?mode=daily", budget: 1500, server: 800, usable: "[data-series-item]" },
    { name: "vocab expressions", url: "/vocabulary?mode=shortcuts", budget: 1500, server: 800, usable: "#expression-practice" },
    { name: "mes progrès", url: "/progress", budget: 1500, server: 800 },
    { name: "analyser", url: id.finished && `/analyser?source=activity&id=${id.finished.id}`, budget: 1500, server: 800 },
    { name: "activity report", url: id.finished && `${player(id.finished)}&report=1`, budget: 2000, server: 800 },
    { name: "exams", url: "/exams", budget: 1500, server: 800 },
    { name: "exam page", url: id.exam && `/exams/${id.exam}?view=overview`, budget: 1500, server: 800 },
    { name: "tutor", url: "/tutor", budget: 1500, server: 800 },
    { name: "text analysis", url: "/text-analysis", budget: 1500, server: 800 },
    { name: "audio lab", url: "/settings/audio-lab", budget: 1500, server: 800 },
    { name: "réglages", url: "/settings", budget: 1500, server: 800 },
    // Opened on a click, where they load data.
    { name: "click: word card", url: "/vocabulary", budget: 800, click: ".word-tile .word-tile-title", opened: ".lexical-modal" },
    { name: "click: word in a story", url: id.story && `/easy-news/${id.story}`, budget: 800, click: "main .interactive-word >> nth=5", opened: ".global-word-menu[data-word-state]:not([data-word-state=loading])" },
  ];
}

const median = (values) => {
  const list = values.filter((v) => typeof v === "number").sort((a, b) => a - b);
  return list.length ? list[Math.floor(list.length / 2)] : null;
};

async function server(url) {
  const start = performance.now();
  const response = await fetch(BASE + url, { redirect: "manual" });
  const first = performance.now() - start;
  const body = Buffer.from(await response.arrayBuffer());
  return { status: response.status, ttfb: Math.round(first), total: Math.round(performance.now() - start), bytes: body.length };
}

const BACKGROUND = /\/api\/(ai\/queue|notifications|settings\/profile)/;
const QUIET = 300;
const READY = `(() => {
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  if ([...document.querySelectorAll("[data-loading]")].some(visible)) return false;
  const target = window.__usable ? document.querySelector(window.__usable) : [...document.querySelectorAll("main h1, main h2, main [role=heading]")].find(visible);
  if (!target || !visible(target)) return false;
  let el = target;
  for (; el; el = el.parentElement) if (Object.keys(el).some((k) => k.startsWith("__reactFiber"))) return true;
  return false;
})()`;

async function visit(context, route) {
  const page = await context.newPage();
  let bytes = 0, js = 0, requests = 0, inflight = 0, quietSince = 0;
  // The page's own data requests; the job bar's and the bell's polls run on every page and never stop.
  const counted = (request) => /\/api\//.test(request.url()) && !BACKGROUND.test(request.url());
  page.on("request", (request) => { if (counted(request)) inflight++; });
  const settle = (request) => { if (counted(request) && --inflight === 0) quietSince = Date.now(); };
  page.on("requestfailed", settle);
  page.on("requestfinished", async (request) => {
    settle(request);
    try {
      const sizes = await request.sizes();
      const size = sizes.responseBodySize + sizes.responseHeadersSize;
      bytes += size; requests++;
      if (request.resourceType() === "script") js += size;
    } catch {}
  });
  await page.addInitScript(`window.__usable = ${JSON.stringify(route.usable || null)}; window.__long = 0;
    try { new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__long += e.duration; }).observe({ type: "longtask", buffered: true }); } catch {}`);
  const start = Date.now();
  let usable = null, error = null, opened = null, settled = null;
  try {
    await page.goto(BASE + route.url, { waitUntil: "commit", timeout: 60000 });
    await page.waitForFunction(READY, null, { timeout: 30000, polling: 25 });
    usable = Date.now() - start;
    // Settled: usable, and the page's own data requests done with none for QUIET ms after.
    if (!route.click) {
      if (!inflight) quietSince = Math.max(quietSince, start + usable);
      for (const until = Date.now() + 15000; Date.now() < until; await new Promise((r) => setTimeout(r, 20)))
        if (!inflight && Date.now() - quietSince >= QUIET) break;
      settled = inflight ? null : quietSince - start;
    }
    if (route.click) {
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
      const clickStart = Date.now();
      await page.locator(route.click).first().click();
      await page.locator(route.opened).last().waitFor({ state: "visible", timeout: 20000 });
      await page.waitForFunction(`![...document.querySelectorAll("[role=dialog] [data-loading], [role=dialog] .lexical-loading")].length`, null, { timeout: 20000, polling: 25 });
      opened = Date.now() - clickStart;
    }
  } catch (e) {
    error = String(e.message || e).split("\n")[0].slice(0, 120);
  }
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0];
    const fcp = performance.getEntriesByName("first-contentful-paint")[0];
    return { ttfb: n ? Math.round(n.responseStart) : null, html: n ? n.decodedBodySize : null, fcp: fcp ? Math.round(fcp.startTime) : null, long: Math.round(window.__long || 0) };
  }).catch(() => ({}));
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.close();
  return { usable: route.click ? opened : usable, settled: route.click ? opened : settled, ...nav, error, kb: Math.round(bytes / 1024), jsKb: Math.round(js / 1024), requests };
}

const id = await ids();
let list = routes(id).filter((r) => r.url);
if (ONLY.length) list = list.filter((r) => ONLY.some((o) => r.name.includes(o)));
const results = {};
const browser = BROWSER ? await chromium.launch() : null;
for (const route of list) {
  const srv = [];
  if (!route.click) for (let i = 0; i < RUNS; i++) srv.push(await server(route.url));
  const row = {
    url: route.url,
    status: srv[0]?.status,
    serverTtfb: median(srv.map((r) => r.ttfb)),
    serverTotal: median(srv.map((r) => r.total)),
    htmlKb: srv[0] ? Math.round(srv[0].bytes / 1024) : null,
    budget: route.budget,
    serverBudget: route.server,
  };
  if (browser) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const cold = await visit(context, route);
    const warm = [];
    for (let i = 0; i < RUNS; i++) warm.push(await visit(context, route));
    await context.close();
    Object.assign(row, {
      coldUsable: cold.usable,
      usable: median(warm.map((r) => r.usable)),
      settled: median(warm.map((r) => r.settled)),
      coldSettled: cold.settled,
      fcp: median(warm.map((r) => r.fcp)),
      longTasks: median(warm.map((r) => r.long)),
      jsKbCold: cold.jsKb,
      kbWarm: median(warm.map((r) => r.kb)),
      requests: median(warm.map((r) => r.requests)),
      error: cold.error || warm.find((r) => r.error)?.error || null,
    });
  }
  row.over = [
    browser && (row.settled == null || row.settled > route.budget) ? "settled" : null,
    route.server && row.serverTotal > route.server ? "server" : null,
  ].filter(Boolean);
  results[route.name] = row;
  console.log(
    route.name.padEnd(22),
    `srv ${String(row.serverTtfb ?? "-").padStart(5)}/${String(row.serverTotal ?? "-").padStart(5)} ms`,
    `html ${String(row.htmlKb ?? "-").padStart(5)} KB`,
    browser ? `usable ${String(row.usable ?? "-").padStart(5)} settled ${String(row.settled ?? "-").padStart(5)} (cold ${row.coldUsable ?? "-"}/${row.coldSettled ?? "-"}) long ${row.longTasks ?? "-"} js ${row.jsKbCold ?? "-"}KB` : "",
    row.error ? `ERR ${row.error}` : "",
    row.over.length ? `OVER ${row.over.join("+")}` : "",
  );
}
await browser?.close();
if (OUT) fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
const over = Object.entries(results).filter(([, r]) => r.over.length);
if (BUDGET && over.length) {
  console.error(`Over budget: ${over.map(([name, r]) => `${name} (${r.over.join("+")})`).join(", ")}`);
  process.exit(1);
}
