// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Interaction speed check: how long each tab, view switch, row, dialog, filter and search takes to
// answer, on a production server (`next start`) over a copy of real data.
//
//   node scripts/speed/interaction-timings.mjs [--base http://127.0.0.1:3116] [--runs 5] [--only a,b]
//                                              [--out file.json] [--budget]
//
// Each run opens the page fresh, waits until it is settled, then does the interaction. « Response »
// runs from the pointer-down or key-down (the event's own time stamp) to the first animation frame
// where the result is on screen. « INP » is the browser's Event Timing duration for that
// interaction (input to the next paint after its handlers). Long tasks (≥ 50 ms) and frames over
// 34 ms are counted from the input until 500 ms after the result. Medians are reported. With
// --budget the run fails if a median response goes over its budget (100 ms by default, more where
// the result waits on a request) or a median longest task goes over 200 ms.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { interactions } from "./interactions.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(root, "package.json"));
const { chromium } = require("playwright");

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index < 0 ? fallback : args[index + 1];
};
const BASE = flag("base", "http://127.0.0.1:3116");
const RUNS = Number(flag("runs", 5));
const ONLY = flag("only", "")?.split(",").filter(Boolean) ?? [];
const OUT = flag("out", "");
const BUDGET = args.includes("--budget");
const LONG_BUDGET = 200;
// Rest after the page and the setup settle, so the timing starts on a quiet page.
const SETTLE = Number(flag("settle", 1000));

const INIT = `(() => {
  window.__t0 = null; window.__ev = []; window.__lt = []; window.__frames = [];
  const mark = (e) => { if (window.__armed) { window.__t0 = e.timeStamp; window.__armed = false; } };
  addEventListener("pointerdown", mark, true);
  addEventListener("keydown", mark, true);
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__ev.push({ start: e.startTime, duration: e.duration, id: e.interactionId, name: e.name }); }).observe({ type: "event", durationThreshold: 16, buffered: false }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push({ start: e.startTime, duration: e.duration }); }).observe({ type: "longtask" }); } catch {}
  let last = performance.now();
  const frame = (now) => { window.__frames.push(now - last); last = now; requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
})()`;

const median = (values) => {
  const list = values.filter((v) => typeof v === "number").sort((a, b) => a - b);
  return list.length ? list[Math.floor(list.length / 2)] : null;
};

async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(SETTLE);
}

async function once(browser, item) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(INIT);
  const page = await context.newPage();
  try {
    await page.goto(BASE + (PLACES[item.url] ?? item.url), { waitUntil: "load", timeout: 60000 });
    await settle(page);
    if (item.setup) {
      await item.setup(page);
      await settle(page);
    }
    await page.evaluate(() => {
      window.__armed = true; window.__t0 = null; window.__ev = []; window.__lt = []; window.__frames = [];
    });
    await item.act(page);
    const done = await page.waitForFunction(item.result, item.arg ?? item.result.arg ?? null, { polling: "raf", timeout: 20000 }).then(() => page.evaluate(() => performance.now()));
    await page.waitForTimeout(500);
    return await page.evaluate(({ done }) => {
      const t0 = window.__t0;
      if (t0 == null) return { error: "no input seen" };
      const events = window.__ev.filter((e) => e.start >= t0 - 2 && e.id);
      const tasks = window.__lt.filter((e) => e.start + e.duration >= t0 && e.start <= done + 500);
      return {
        response: Math.round(done - t0),
        inp: events.length ? Math.round(Math.max(...events.map((e) => e.duration))) : null,
        longest: tasks.length ? Math.round(Math.max(...tasks.map((e) => e.duration))) : 0,
        blocking: Math.round(tasks.reduce((n, e) => n + Math.max(0, e.duration - 50), 0)),
        slowFrames: window.__frames.filter((f) => f > 34).length,
      };
    }, { done });
  } catch (e) {
    return { error: String(e.message || e).split("\n")[0].slice(0, 140) };
  } finally {
    await context.close();
  }
}

// Pages that need an ID from the data, read from prisma/dev.db (read only).
const PLACES = {};
{
  const { PrismaClient } = require("@prisma/client-frenchprep-v4");
  const db = new PrismaClient();
  const pack = await db.newsStudyPack.findFirst({ select: { storyId: true } }).catch(() => null);
  if (pack) PLACES["@story"] = `/easy-news/${pack.storyId}`;
  await db.$disconnect();
}
let list = interactions.filter((i) => !i.url.startsWith("@") || PLACES[i.url]);
if (ONLY.length) list = list.filter((i) => ONLY.some((o) => `${i.page} ${i.tab} ${i.name}`.includes(o)));
const browser = await chromium.launch();
const results = [];
for (const item of list) {
  const runs = [];
  for (let i = 0; i < RUNS; i++) runs.push(await once(browser, item));
  const ok = runs.filter((r) => !r.error);
  const row = {
    page: item.page,
    tab: item.tab,
    name: item.name,
    budget: item.budget ?? 100,
    response: median(ok.map((r) => r.response)),
    inp: median(ok.map((r) => r.inp)),
    longest: median(ok.map((r) => r.longest)),
    blocking: median(ok.map((r) => r.blocking)),
    slowFrames: median(ok.map((r) => r.slowFrames)),
    error: runs.find((r) => r.error)?.error || null,
  };
  row.over = [
    row.response == null || row.response > row.budget ? "response" : null,
    row.longest > (item.longBudget ?? LONG_BUDGET) ? "long task" : null,
  ].filter(Boolean);
  results.push(row);
  console.log(
    `${item.page} › ${item.tab} › ${item.name}`.padEnd(58),
    `resp ${String(row.response ?? "-").padStart(5)}`,
    `inp ${String(row.inp ?? "-").padStart(4)}`,
    `long ${String(row.longest ?? "-").padStart(4)}`,
    `tbt ${String(row.blocking ?? "-").padStart(4)}`,
    `jank ${row.slowFrames ?? "-"}`,
    row.error ? `ERR ${row.error}` : "",
    row.over.length ? `OVER ${row.over.join("+")}` : "",
  );
}
await browser.close();
if (OUT) fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
const over = results.filter((r) => r.over.length);
if (BUDGET && over.length) {
  console.error(`Over budget: ${over.map((r) => `${r.page} › ${r.tab} › ${r.name} (${r.over.join("+")})`).join(", ")}`);
  process.exit(1);
}
