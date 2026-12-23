// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { db } from "../../src/lib/db";
import { groupResults } from "../../src/lib/quiz/patterns";
import type { AnswerAnalysis } from "../../src/lib/quiz/answer-analysis";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";

/**
 * Mes tendances at /analyser/tendances and the attempt's chart at /analyser, through the real endpoints, on
 * made-up attempts in the isolated database. Screenshots run only when FRENCHPREP_PATTERNS_SHOTS_DIR is set,
 * and use real attempts when FRENCHPREP_ANALYSIS_REAL_DB names a copy of a database:
 *   FRENCHPREP_PATTERNS_SHOTS_DIR=... FRENCHPREP_ANALYSIS_REAL_DB=... node scripts/run-isolated-tests.mjs browser tests/browser/answer-patterns.spec.ts
 */
const dir = process.env.FRENCHPREP_PATTERNS_SHOTS_DIR;
const realDb = process.env.FRENCHPREP_ANALYSIS_REAL_DB;
const themes = ["light", "dark"] as const;
const sizes = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

const right = "Il ferme à midi le lundi";
const wrong = "Il ouvre tôt le matin";
const choice = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  question: `Quelle forme convient pour « ${id} » ?`,
  options: [wrong, right, "Il reste fermé le dimanche", "Il change d’adresse"],
  correctIndex: 1,
  explanation: "La règle le dit.",
  explanationEnglish: "x",
  responseType: "choice",
  practiceFormat: "choice",
  ...extra,
});
const DAY = 86_400_000;

let scheduleId = "";
const ids: Record<string, string> = {};
/** `answers` is each question's id with the answer given; the exercise holds a task per question. */
async function attempt(name: string, daysAgo: number, questions: [string, string, string][], objective?: string, status = "completed", sections: Record<string, string> = {}) {
  scheduleId ||= (
    await db.studySchedule.create({
      data: {
        title: "Tendances navigateur",
        track: "learning",
        currentLevel: "B1",
        targetLevel: "B2",
        planMode: "pace",
        hoursPerDay: 1,
        startDate: "2026-11-01",
        endDate: "2026-12-01",
        profileJson: "{}",
        summaryJson: "{}",
      },
    })
  ).id;
  const stored = questions.map(([id, task]) => choice(id, { ...(task.startsWith("grammar:") ? { grammarTargets: [task.slice(8)] } : task ? { questionType: task } : {}), ...(sections[id] ? { section: sections[id] } : {}) }));
  while (stored.length < 3) stored.push(choice(`filler${stored.length}`, { questionType: "contextual_use" }));
  const responses = Object.fromEntries(questions.map(([id, , given]) => [id, given]));
  const row = await db.scheduledActivityAttempt.create({
    data: {
      requestId: randomUUID(),
      scheduleId,
      activityId: "a1",
      activityJson: JSON.stringify({ id: "a1", skill: "grammar", title: name, minutes: 10, cefrLevel: "B1", ...(objective ? { objective } : {}) }),
      format: "interactive",
      generatedJson: JSON.stringify({ format: "interactive", title: name, instructions: "Faites les exercices.", questions: stored, hints: [], positionsBalanced: true }),
      responseJson: JSON.stringify(responses),
      feedbackJson: JSON.stringify({
        summary: "Bilan",
        nextStep: "Suite",
        answers: questions.map(([questionId, , given]) => ({ questionId, verdict: given === right ? "correct" : "incorrect", correction: "x", explanation: "", alternatives: [] })),
      }),
      status,
      provider: "openai",
      completedAt: status === "completed" ? new Date(Date.now() - daysAgo * DAY) : null,
    },
  });
  ids[name] = row.id;
  return row.id;
}

test.beforeAll(async () => {
  await db.scheduledActivityAttempt.deleteMany();
  const form = "form_choice";
  const fill = "phrase_completion";
  // Four attempts over three weeks. « Choisir la forme » is missed in three of them and last time too;
  // « Compléter la phrase » was missed once and then settled; the oldest attempt is outside a week.
  await attempt("Série du mardi", 20, [["a1", form, wrong], ["a2", form, wrong], ["a3", fill, wrong]]);
  await attempt("Série du jeudi", 6, [["b1", form, wrong], ["b2", form, right], ["b3", fill, right]]);
  await attempt("Série de lundi", 3, [["c1", form, wrong], ["c2", fill, right], ["c3", fill, right]]);
  await attempt("Série du jour", 0, [["d1", form, wrong], ["d2", form, right], ["d3", "", right]], "Distinguer faits et opinions");
  await attempt("Série à finir", 0, [["e1", form, wrong]], undefined, "in_progress");
});

async function openPage(page: Page, url: string, theme = "light") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) => route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
}
const patterns = (page: Page, query = "") => openPage(page, `/analyser/tendances${query}`).then(() => expect(page.locator("[data-patterns-state=ready]")).toBeVisible());
const row = (page: Page, text: string) => page.locator("[data-chart-row]").filter({ hasText: text });

test("results by target: one bar per target, the worst first, with the counts in words", async ({ page }) => {
  await patterns(page);
  await expect(page.getByRole("heading", { name: "Mes tendances" })).toBeVisible();
  await expect(page.locator("[data-patterns-summary]")).toContainText("4 tentatives");
  await expect(page.locator("[data-patterns-summary]")).toContainText("sur 12");
  const rows = page.locator("[data-chart-row]");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Choisir la forme");
  await expect(rows.nth(0)).toContainText("2 justes, 5 fausses sur 7");
  await expect(row(page, "Compléter la phrase")).toContainText("3 justes, 1 fausse sur 4");
  await expect(row(page, "Distinguer faits et opinions")).toBeVisible();
  // The legend names each colour with an icon and a word, and only the colours used.
  const legend = page.getByRole("list", { name: "Légende" });
  await expect(legend).toContainText("Juste");
  await expect(legend).toContainText("Faux");
  await expect(legend).not.toContainText("En partie");
});

test("the bars hold the shares: the widths follow the counts", async ({ page }) => {
  await patterns(page);
  const shares = await row(page, "Choisir la forme").locator("[data-tone]").evaluateAll((nodes) => nodes.map((node) => ({ tone: node.getAttribute("data-tone"), width: node.getBoundingClientRect().width })));
  expect(shares.map((share) => share.tone)).toEqual(["right", "wrong"]);
  // 2 right to 5 wrong.
  const ratio = shares[0].width / shares[1].width;
  expect(ratio).toBeGreaterThan(0.33);
  expect(ratio).toBeLessThan(0.45);
});

test("what comes back, and what to review next, with each miss reopening its question", async ({ page }) => {
  await patterns(page);
  const back = page.locator("[data-patterns-recurring]");
  await expect(back.locator("[data-recurring]")).toHaveCount(1);
  await expect(back).toContainText("Choisir la forme");
  await expect(back).toContainText("Manquée dans 4 tentatives sur 4");
  await expect(back).not.toContainText("Juste la dernière fois");
  const next = page.locator("[data-patterns-next] [data-next]");
  await expect(next).toHaveCount(1);
  const links = next.locator("[data-miss-link]");
  await expect(links).toHaveCount(3);
  // Newest first, each in its own attempt.
  await expect(links.nth(0)).toContainText("Série du jour");
  await expect(links.nth(1)).toContainText("Série de lundi");
  await expect(links.nth(0)).toHaveAttribute("href", new RegExp(`/analyser\\?source=activity&id=${ids["Série du jour"]}&question=d1$`));
});

test("a table holds every target, with the same figures", async ({ page }) => {
  await patterns(page);
  const toggle = page.locator("[data-chart-view]");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle).toContainText("Voir le graphique");
  const table = page.getByRole("table");
  await expect(table.getByRole("row")).toHaveCount(4);
  await expect(table.locator("[data-chart-table-row]").first()).toContainText("Choisir la forme");
  const cells = await table.locator("[data-chart-table-row]").first().getByRole("cell").allTextContents();
  expect(cells).toEqual(["2", "0", "5", "7"]);
  await toggle.click();
  await expect(page.locator("[data-chart-row]")).toHaveCount(3);
});

/** Every header and cell of the table is inside what the learner can see, with nothing to scroll sideways. */
async function expectNothingCutOff(page: Page) {
  const wrap = page.locator("[role=region][aria-label$='en tableau']").first();
  const outer = (await wrap.boundingBox())!;
  const cells = await wrap.locator("th, td").evaluateAll((nodes) =>
    nodes.filter((node) => node.getBoundingClientRect().width > 0).map((node) => ({ text: node.textContent, right: node.getBoundingClientRect().right, left: node.getBoundingClientRect().left })),
  );
  expect(cells.length).toBeGreaterThan(0);
  for (const cell of cells) {
    expect(cell.right, `${cell.text} runs off the right`).toBeLessThanOrEqual(outer.x + outer.width + 0.5);
    expect(cell.left, `${cell.text} starts off the left`).toBeGreaterThanOrEqual(outer.x - 0.5);
  }
  expect(await wrap.evaluate((node) => node.scrollWidth - node.clientWidth), "the table scrolls sideways").toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}

test("on a phone the table fits with no sideways scroll: the misses are one column, « À revoir »", async ({ page }) => {
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    await patterns(page);
    await page.locator("[data-chart-view]").click();
    const headers = await page.getByRole("columnheader").allTextContents();
    expect(headers.map((text) => text.trim())).toEqual(["Cible", "Justes", "À revoir", "Total"]);
    const first = page.locator("[data-chart-table-row]").first();
    const name = first.locator("th");
    expect((await name.boundingBox())!.height).toBeLessThan(80);
    // « Choisir la forme »: 2 right, 5 wrong, 7 counted.
    expect(await first.getByRole("cell").allTextContents()).toEqual(["2", "5", "7"]);
    await expectNothingCutOff(page);
  }
});

test("the attempt's own table fits on a phone too, and a wide screen keeps its separate columns", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPage(page, `/analyser?source=activity&id=${ids["Série du jour"]}`);
  await page.locator("[data-chart-view]").click();
  await expect(page.getByRole("columnheader", { name: "À revoir" })).toBeVisible();
  await expectNothingCutOff(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  // The page settles into its wide layout before the columns are measured.
  await expect.poll(async () => (await page.locator("[role=region][aria-label$='en tableau']").boundingBox())!.width).toBeGreaterThan(500);
  await expect(page.getByRole("columnheader", { name: "Fausses" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "En partie" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "À revoir" })).toHaveCount(0);
  // The page slides into its wide layout for about 300 ms (the table's left edge moves by over
  // 100 px), so measure only once the table has stopped moving.
  const table = page.locator("[role=region][aria-label$='en tableau']").first();
  let before = "";
  await expect
    .poll(async () => {
      const now = JSON.stringify(await table.boundingBox());
      const still = now === before;
      before = now;
      return still;
    }, { intervals: [150] })
    .toBe(true);
  await expectNothingCutOff(page);
});

test("a period narrows what is counted, and lives in the address", async ({ page }) => {
  await patterns(page);
  await page.getByRole("button", { name: "7 jours" }).click();
  await expect(page).toHaveURL(/days=7/);
  await expect(page.locator("[data-patterns-summary]")).toContainText("3 tentatives");
  await expect(page.getByRole("button", { name: "7 jours" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Tout" }).click();
  await expect(page).not.toHaveURL(/days=/);
  await expect(page.locator("[data-patterns-summary]")).toContainText("4 tentatives");
  // The address alone sets the filter, as when a link or a reload brings the learner back.
  await patterns(page, "?days=7");
  await expect(page.getByRole("button", { name: "7 jours" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-patterns-summary]")).toContainText("3 tentatives");
});

test("one format gives no format choice, and a format with nothing says so", async ({ page }) => {
  await patterns(page);
  await expect(page.getByRole("group", { name: "Format" })).toHaveCount(0);
  await patterns(page, "?format=Grammaire");
  await expect(page.locator("[data-patterns-empty]")).toContainText("Aucune tentative corrigée dans cette sélection");
  await expect(page.locator("[data-chart-row]")).toHaveCount(0);
});

test("Back from a question returns to the same view, filter and all", async ({ page }) => {
  await patterns(page, "?days=30");
  await page.locator("[data-next] [data-miss-link]").first().click();
  await expect(page).toHaveURL(/\/analyser\?source=activity/);
  await expect(page.locator("[data-question=d1]")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/analyser\/tendances\?days=30/);
  await expect(page.locator("[data-patterns-state=ready]")).toBeVisible();
  await expect(page.getByRole("button", { name: "30 jours" })).toHaveAttribute("aria-pressed", "true");
});

test("a failed load says so and retrying works; nothing else is lost", async ({ page }) => {
  let failing = true;
  await page.route("**/api/answer-patterns*", (route) => (failing ? route.fulfill({ status: 500, json: { error: "x" } }) : route.fallback()));
  await openPage(page, "/analyser/tendances");
  await expect(page.locator("[data-patterns-failed]")).toContainText("n’ont pas pu être chargées");
  failing = false;
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(page.locator("[data-patterns-state=ready]")).toBeVisible();
  await expect(page.locator("[data-chart-row]")).toHaveCount(3);
});

test("a reading changes nothing and calls no AI: only reads, one per filter", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    // The app's own shell keeps the AI provider choice on every page, polls the queue, and since U.9 reads the
    // learner's profile and notifications for the user button: none of these is this page's.
    const shell = ["/api/ai/queue", "/api/settings/ai-provider", "/api/notifications", "/api/settings/profile", "/api/streak"].some((path) =>
      request.url().includes(path),
    );
    if (request.url().includes("/api/") && !shell) calls.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  await patterns(page);
  await page.getByRole("button", { name: "30 jours" }).click();
  await expect(page).toHaveURL(/days=30/);
  await expect(page.locator("[data-patterns-state=ready]")).toBeVisible();
  const own = calls.filter((call) => call.includes("answer-patterns"));
  expect(own.length).toBeGreaterThanOrEqual(2);
  expect(calls.filter((call) => !call.startsWith("GET")), calls.join(", ")).toEqual([]);
  expect(calls.filter((call) => !call.includes("answer-patterns")), calls.join(", ")).toEqual([]);
});

test("the attempt's own chart: by target when the attempt has no parts, with the link to the trends", async ({ page }) => {
  await openPage(page, `/analyser?source=activity&id=${ids["Série du jour"]}`);
  const chart = page.locator("[data-results-chart=attempt]");
  await expect(chart).toBeVisible();
  await expect(chart.getByRole("heading", { name: "Par cible" })).toBeVisible();
  await expect(chart.locator("[data-chart-row]")).toHaveCount(2);
  await expect(chart.locator("[data-chart-row]").first()).toContainText("Choisir la forme");
  await expect(chart.locator("[data-chart-row]").first()).toContainText("1 juste, 1 fausse sur 2");
  await page.locator("[data-patterns-link]").click();
  await expect(page).toHaveURL(/\/analyser\/tendances$/);
  await expect(page.locator("[data-patterns-state=ready]")).toBeVisible();
});

test("an attempt with a single target has no chart", async ({ page }) => {
  const id = await attempt("Une seule cible", 1, [["s1", "form_choice", wrong], ["s2", "form_choice", right], ["s3", "form_choice", right]]);
  try {
    await openPage(page, `/analyser?source=activity&id=${id}`);
    await expect(page.locator("[data-analysis-source]")).toBeVisible();
    await expect(page.locator("[data-results-chart]")).toHaveCount(0);
  } finally {
    // Later tests count the attempts, so this one doesn't stay.
    await db.scheduledActivityAttempt.delete({ where: { id } });
  }
});

test("an attempt with several parts is charted by part, before its targets", async ({ page }) => {
  const id = await attempt(
    "Deux parties",
    1,
    [["p1", "form_choice", wrong], ["p2", "form_choice", right], ["p3", "phrase_completion", right]],
    undefined,
    "completed",
    { p1: "Le dialogue", p2: "Le dialogue", p3: "Le message" },
  );
  try {
    await openPage(page, `/analyser?source=activity&id=${id}`);
    const chart = page.locator("[data-results-chart=attempt]");
    await expect(chart.getByRole("heading", { name: "Par partie" })).toBeVisible();
    await expect(chart.locator("[data-chart-row]")).toHaveCount(2);
    await expect(chart.locator("[data-chart-row]").first()).toContainText("Le dialogue");
    await expect(chart.locator("[data-chart-row]").first()).toContainText("1 juste, 1 fausse sur 2");
  } finally {
    await db.scheduledActivityAttempt.delete({ where: { id } });
  }
});

test("answers with no known target are counted in the summary, not hidden in a bar", async ({ page }) => {
  const id = await attempt("Sans cible", 1, [["n1", "", wrong], ["n2", "", right], ["n3", "", right]]);
  try {
    await patterns(page);
    await expect(page.locator("[data-patterns-summary]")).toContainText("3 réponses sans cible connue");
    await expect(page.locator("[data-chart-row]")).toHaveCount(3);
  } finally {
    await db.scheduledActivityAttempt.delete({ where: { id } });
  }
});

test("more targets than bars: eight bars, the rest counted, and every target in the table", async ({ page }) => {
  const id = await attempt(
    "Dix cibles",
    1,
    Array.from({ length: 10 }, (_, index): [string, string, string] => [`t${index}`, `grammar:Point ${index}`, index % 2 ? right : wrong]),
  );
  try {
    await patterns(page);
    await expect(page.locator("[data-chart-row]")).toHaveCount(8);
    await expect(page.locator("[data-chart-more]")).toHaveText("5 autres dans le tableau.");
    await page.locator("[data-chart-view]").click();
    await expect(page.locator("[data-chart-table-row]")).toHaveCount(13);
  } finally {
    await db.scheduledActivityAttempt.delete({ where: { id } });
  }
});

for (const theme of themes)
  for (const size of sizes)
    test(`readable, with no sideways scroll, ${theme} ${size.width}`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const url of ["/analyser/tendances", `/analyser?source=activity&id=${ids["Série du jour"]}`]) {
        await openPage(page, url, theme);
        await expect(page.locator("[data-results-chart]").first()).toBeVisible();
        await settle(page, theme);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        expect(await lowContrast(page)).toEqual([]);
      }
    });

test("the verdict colours sit only on the bars and their key, never on text", async ({ page }) => {
  await patterns(page);
  const textInGreen = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--state-correct)";
    document.body.append(probe);
    const green = getComputedStyle(probe).color;
    probe.remove();
    return [...document.querySelectorAll("[data-chart-row] .name, [data-chart-row] span:not([data-tone])")].filter((node) => getComputedStyle(node).color === green).length;
  });
  expect(textInGreen).toBe(0);
});

test.describe("screenshots", () => {
  test.skip(!dir, "capture only, with FRENCHPREP_PATTERNS_SHOTS_DIR");
  test.setTimeout(900_000);

  test("all views, both themes, both sizes", async ({ page }) => {
    const views: { name: string; url: string; real: boolean; table?: boolean }[] = [
      { name: "made-up-trends", url: "/analyser/tendances", real: false },
      { name: "made-up-trends-table", url: "/analyser/tendances", real: false, table: true },
      { name: "made-up-trends-week", url: "/analyser/tendances?days=7", real: false },
      { name: "made-up-trends-empty", url: "/analyser/tendances?format=Grammaire", real: false },
      { name: "made-up-attempt-chart", url: `/analyser?source=activity&id=${ids["Série du jour"]}`, real: false },
    ];
    const shoot = async (list: typeof views) => {
      for (const theme of themes)
        for (const size of sizes) {
          await page.setViewportSize(size);
          for (const view of list) {
            await openPage(page, view.url, theme);
            await expect(page.locator("[data-patterns-state=ready], [data-analysis-source]")).toBeVisible({ timeout: 30_000 });
            if (view.table) await page.locator("[data-chart-view]").first().click();
            await settle(page, theme);
            await page.screenshot({ path: path.join(dir!, `${view.name}-${size.width}-${theme}.png`), fullPage: view.url.includes("tendances") });
          }
        }
    };
    await shoot(views);
    if (realDb) {
      const realViews: typeof views = [];
      const backup = new DatabaseSync(realDb, { readOnly: true });
      const target = new DatabaseSync(process.env.FRENCHPREP_TEST_DATABASE_URL!.replace("file:", ""), { enableForeignKeyConstraints: false });
      await db.scheduledActivityAttempt.deleteMany();
      for (const table of ["StudySchedule", "ScheduledActivityAttempt", "PracticeSession", "PracticeAnswer", "QuizAttempt", "QuizQuestion"]) {
        const columns = new Set((target.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map((c) => c.name));
        for (const record of backup.prepare(`SELECT * FROM "${table}"`).all() as Record<string, never>[]) {
          const keys = Object.keys(record).filter((key) => columns.has(key));
          target.prepare(`INSERT OR REPLACE INTO "${table}" (${keys.map((k) => `"${k}"`).join(",")}) VALUES (${keys.map(() => "?").join(",")})`).run(...keys.map((k) => record[k]));
        }
      }
      target.close();
      backup.close();
      // The first real attempt with parts, and the first with several targets and no parts.
      let parts: string | null = null;
      let targets: string | null = null;
      for (const entry of await db.scheduledActivityAttempt.findMany({ where: { status: "completed" }, select: { id: true } })) {
        const response = await page.request.get(`/api/answer-analysis?source=activity&id=${entry.id}`);
        if (!response.ok()) continue;
        const analysis = (await response.json()) as AnswerAnalysis;
        if (!parts && groupResults(analysis.questions, "section").length) parts = entry.id;
        if (!targets && !groupResults(analysis.questions, "section").length && groupResults(analysis.questions, "target").length) targets = entry.id;
      }
      realViews.push(
        { name: "real-trends", url: "/analyser/tendances", real: true },
        { name: "real-trends-table", url: "/analyser/tendances", real: true, table: true },
        { name: "real-trends-week", url: "/analyser/tendances?days=7", real: true },
        { name: "real-trends-30", url: "/analyser/tendances?days=30", real: true },
      );
      if (parts) realViews.push({ name: "real-attempt-chart-parts", url: `/analyser?source=activity&id=${parts}`, real: true });
      if (targets) realViews.push({ name: "real-attempt-chart-targets", url: `/analyser?source=activity&id=${targets}`, real: true });
      await shoot(realViews);
    }
  });
});
