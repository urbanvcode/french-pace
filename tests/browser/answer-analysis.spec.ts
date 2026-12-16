// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { db } from "../../src/lib/db";
import type { AnalysisQuestion, AnswerAnalysis } from "../../src/lib/quiz/answer-analysis";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";

/**
 * Analyser mes réponses at /analyser, through the real endpoint, on made-up attempts in the isolated
 * database. Screenshots run only when FRENCHPREP_ANALYSIS_SHOTS_DIR is set, and use real attempts when
 * FRENCHPREP_ANALYSIS_REAL_DB names a copy of a database, whose rows are copied into the isolated one:
 *   FRENCHPREP_ANALYSIS_SHOTS_DIR=... FRENCHPREP_ANALYSIS_REAL_DB=... node scripts/run-isolated-tests.mjs browser tests/browser/answer-analysis.spec.ts
 */
const dir = process.env.FRENCHPREP_ANALYSIS_SHOTS_DIR;
const realDb = process.env.FRENCHPREP_ANALYSIS_REAL_DB;
const themes = ["light", "dark"] as const;
const sizes = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

const longEnough =
  " Le reste du texte décrit le quartier, ses commerces, ses rues et ses habitudes, sans rien changer aux réponses de cet exercice, afin que le passage ait bien la longueur que demande une activité de lecture enregistrée dans la base.";
const base = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  question: `Que retenir du point ${id} ?`,
  options: ["Il ouvre tôt le matin", "Il ferme à midi le lundi", "Il reste fermé le dimanche", "Il change d’adresse"],
  correctIndex: 1,
  explanation: "Le « lundi » est cité dans le texte.",
  explanationEnglish: "x",
  responseType: "choice",
  practiceFormat: "choice",
  ...extra,
});
const feedback = (answers: [string, string, string?][]) =>
  JSON.stringify({
    summary: "Bilan",
    nextStep: "Suite",
    answers: answers.map(([questionId, verdict, explanation]) => ({
      questionId,
      verdict,
      correction: "x",
      explanation: explanation ?? "",
      alternatives: [],
    })),
  });

let scheduleId = "";
async function attempt(format: string, exercise: unknown, responses: Record<string, string>, corrected: string, status = "completed") {
  scheduleId ||= (
    await db.studySchedule.create({
      data: {
        title: "Analyse navigateur",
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
  const row = await db.scheduledActivityAttempt.create({
    data: {
      requestId: randomUUID(),
      scheduleId,
      activityId: "a1",
      activityJson: JSON.stringify({ id: "a1", skill: "reading", title: "Activité", minutes: 10, cefrLevel: "B1" }),
      format,
      generatedJson: JSON.stringify(exercise),
      responseJson: JSON.stringify(responses),
      feedbackJson: corrected,
      status,
      provider: "openai",
      completedAt: status === "completed" ? new Date() : null,
    },
  });
  return row.id;
}

const dialogue = Array.from({ length: 14 }, (_, index) => ({
  speakerId: index % 2 ? "nora" : "lina",
  text:
    index === 12
      ? "Enfin, le canapé arrivera samedi matin, avant le déjeuner."
      : index === 1
        ? "Ensuite, nous préparons les cartons du salon."
        : `Réplique sans importance numéro ${index + 1}, pour que le dialogue soit assez long à faire défiler dans le panneau.`,
  channel: "direct",
  emotion: "calm",
  intent: "propose",
}));
const listening = (questions: unknown[]) => ({
  format: "listening",
  listeningType: "details",
  title: "Le déménagement de Nora",
  instructions: "Écoutez bien le dialogue.",
  speakers: [
    { id: "lina", name: "Lina", gender: "female", role: "Sœur", channel: "direct" },
    { id: "nora", name: "Nora", gender: "female", role: "Sœur", channel: "direct" },
  ],
  turns: dialogue,
  questions,
  hints: [],
  positionsBalanced: true,
});

const chronology = {
  kind: "chronology",
  items: [
    { id: "cartons", text: "Préparer les cartons", evidence: "nous préparons les cartons", evidenceTurnIndex: 1 },
    { id: "canape", text: "Recevoir le canapé", evidence: "le canapé arrivera samedi", evidenceTurnIndex: 12 },
    { id: "cles", text: "Rendre les clés", evidence: "Réplique sans importance numéro 3", evidenceTurnIndex: 2 },
  ],
  correctOrder: ["cartons", "cles", "canape"],
};
const classification = {
  kind: "classification",
  items: chronology.items,
  categories: [
    { id: "avant", label: "Avant samedi" },
    { id: "pendant", label: "Le jour même" },
  ],
  correctCategories: { cartons: "avant", canape: "pendant", cles: "avant" },
};
const typedFields = { options: [], responseType: "text", practiceFormat: "typed_gap", expectedAnswer: "x" };

const ids = { reading: "", listening: "", interactive: "", locked: "" };

test.afterAll(async () => {
  // An active plan left here changes what later specs see: tutor-parts expects none.
  if (scheduleId) await db.studySchedule.delete({ where: { id: scheduleId } }).catch(() => {});
});

test.beforeAll(async () => {
  ids.reading = await attempt(
    "reading",
    {
      format: "reading",
      title: "Lecture du quartier",
      instructions: "Lisez bien les deux textes.",
      passages: [
        { title: "Texte A", text: `Le marché ferme à midi le lundi.${longEnough}`, englishTranslation: "x" },
        { title: "Texte B", text: `La mairie reste ouverte.${longEnough}`, englishTranslation: "x" },
      ],
      questions: [
        base("q1", {
          evidence: "ferme à midi le lundi",
          feedbackRules: [{ answer: "Il ouvre tôt le matin", explanation: "Le texte ne parle pas du matin.", explanationEnglish: "x" }],
        }),
        base("q2"),
        base("q3"),
        base("q4", { evidence: "une phrase qui n’est dans aucun texte" }),
      ],
      hints: [],
      positionsBalanced: true,
    },
    { q1: "Il ouvre tôt le matin", q2: "Il ferme à midi le lundi", q4: "Il ferme à midi le lundi" },
    feedback([
      ["q1", "incorrect", "Vous avez retenu le mauvais moment."],
      ["q2", "correct"],
      ["q3", "incorrect", "Vous aviez choisi autre chose."],
      ["q4", "correct"],
    ]),
  );
  ids.listening = await attempt(
    "listening",
    listening([
      base("c1", { evidence: "le canapé arrivera samedi", evidenceTurnIndex: 12 }),
      base("o1", {
        ...typedFields,
        question: "Remettez ces étapes dans l’ordre où elles se déroulent.",
        explanation: "Les cartons viennent d’abord, puis les clés, et le canapé arrive en dernier.",
        evidence: "le canapé arrivera samedi",
        evidenceTurnIndex: 12,
        task: chronology,
      }),
      base("k1", {
        ...typedFields,
        question: "Classez chaque étape selon le moment où elle a lieu.",
        explanation: "Seul le canapé arrive le jour même ; le reste se fait avant.",
        evidence: "le canapé arrivera samedi",
        evidenceTurnIndex: 12,
        task: classification,
      }),
      base("c2", { evidence: "nous préparons les cartons", evidenceTurnIndex: 1 }),
    ]),
    {
      c1: "Il ferme à midi le lundi",
      o1: JSON.stringify({ order: ["cartons", "canape", "cles"] }),
      k1: JSON.stringify({ categories: { cartons: "avant", canape: "avant" } }),
      c2: "Il change d’adresse",
    },
    feedback([
      ["c1", "correct"],
      ["o1", "partial"],
      ["k1", "partial"],
      ["c2", "incorrect"],
    ]),
  );
  ids.interactive = await attempt(
    "interactive",
    {
      format: "interactive",
      title: "Exercices du jour",
      instructions: "Faites les exercices.",
      questions: [
        {
          ...base("t1"),
          options: [],
          responseType: "tiles",
          practiceFormat: "sentence_builder",
          tokens: ["Le", "bail", "a", "commencé", "le", "1er", "juin."],
          expectedAnswer: "Le bail a commencé le 1er juin.",
        },
        {
          ...base("m1"),
          options: [],
          responseType: "matching",
          practiceFormat: "matching",
          pairs: [
            { left: "un bail", right: "le contrat" },
            { left: "un loyer", right: "la somme" },
          ],
        },
        {
          ...base("g1"),
          options: [],
          responseType: "conversation",
          practiceFormat: "conversation_gaps",
          questionType: "dialogue_completion",
          speakerNames: { A: "Inès", B: "Hugo" },
          turns: [
            { speaker: "A", french: "Si tu {{a}} le budget, tu {{b}} tranquille.", english: "x" },
            { speaker: "B", french: "D’accord, je regarde cela.", english: "x" },
          ],
          gaps: [
            { id: "a", options: ["calcules", "calculais", "calculeras", "calculerais"], correctIndex: 1 },
            { id: "b", options: ["seras", "serais", "es", "étais"], correctIndex: 1 },
          ],
        },
      ],
      hints: [],
      positionsBalanced: true,
    },
    {
      t1: "Le bail commencé le juin 1er.",
      m1: JSON.stringify([
        { left: "un bail", right: "la somme" },
        { left: "un loyer", right: "la somme" },
      ]),
      g1: JSON.stringify([{ id: "a", answer: "calcules" }]),
    },
    feedback([
      ["t1", "incorrect"],
      ["m1", "incorrect"],
      ["g1", "incorrect"],
    ]),
  );
  ids.locked = await attempt(
    "reading",
    {
      format: "reading",
      title: "Lecture à venir",
      instructions: "Lisez bien les deux textes.",
      passages: [{ title: "Texte A", text: `Le marché ferme à midi le lundi.${longEnough}`, englishTranslation: "x" }],
      questions: [base("q1"), base("q2"), base("q3"), base("q4")],
      hints: [],
      positionsBalanced: true,
    },
    { q1: "Il ouvre tôt le matin" },
    "",
    "in_progress",
  );
});

async function open(page: Page, source: string, id: string, theme = "light") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
  await page.goto(`/analyser?source=${source}&id=${encodeURIComponent(id)}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await expect(page.locator("[data-analysis-state=loading]")).toHaveCount(0);
}
const card = (page: Page, id: string) => page.locator(`[data-question="${id}"]`);
const panel = (page: Page) => page.locator("[data-analysis-documents]");

test("answer map: your choice, the correct one, and a stored reason on its own option only", async ({ page }) => {
  await open(page, "activity", ids.reading);
  const first = card(page, "q1");
  await expect(first.getByText("Votre choix")).toHaveCount(1);
  await expect(first.getByText("Bonne réponse")).toHaveCount(1);
  const rows = first.locator("ul[aria-label='Les réponses proposées'] > li");
  await expect(rows.nth(0)).toContainText("Votre choix");
  await expect(rows.nth(0)).toContainText("Le texte ne parle pas du matin.");
  await expect(rows.nth(1)).toContainText("Bonne réponse");
  await expect(rows.nth(1)).not.toContainText("Le texte ne parle pas");
  await expect(first).toContainText("Vous avez retenu le mauvais moment.");
});

test("a choice not recorded says so, marks nothing as the learner's, and repeats no comment on it", async ({ page }) => {
  await open(page, "activity", ids.reading);
  const missing = card(page, "q3");
  await expect(missing).toHaveAttribute("data-verdict", "not_recorded");
  await expect(missing).toContainText("Votre choix n’a pas été enregistré pour cette question.");
  await expect(missing.getByText("Votre choix", { exact: true })).toHaveCount(0);
  await expect(missing.getByText("Bonne réponse")).toHaveCount(1);
  await expect(missing).not.toContainText("Vous aviez choisi autre chose.");
});

test("evidence: a quote found is marked in its place, one not found is never marked", async ({ page }) => {
  await open(page, "activity", ids.reading);
  await expect(card(page, "q1").locator("mark[data-evidence]")).toHaveText("ferme à midi le lundi");
  const invented = card(page, "q4");
  await expect(invented.locator("mark[data-evidence]")).toHaveCount(0);
  await expect(invented).toContainText("une phrase qui n’est dans aucun texte");
  await expect(invented).toContainText("Ce passage ne figure pas tel quel dans le document.");
  await expect(card(page, "q2")).toContainText("Aucun passage n’a été enregistré pour cette question.");
});

test("listening: the turn jump goes to that turn inside the side panel, with the quote marked", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await open(page, "activity", ids.listening);
  const jump = card(page, "c1").getByRole("button", { name: "Aller à la réplique 13" });
  await jump.click();
  const turn = panel(page).locator('[data-turn="13"]');
  await expect(turn).toHaveAttribute("data-jumped", "true");
  await expect(turn.locator("mark[data-evidence]")).toHaveText("le canapé arrivera samedi");
  await expect(turn).toBeInViewport();
  await expect(turn).toBeFocused();
  // The questions stay where they were: only the panel moved.
  await expect(jump).toBeInViewport();
  await expect(panel(page).locator("mark[data-evidence]")).toHaveCount(1);
});

test("listening on a phone: the jump goes down to the turn, and a button comes back to the question", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "activity", ids.listening);
  await card(page, "c1").getByRole("button", { name: "Aller à la réplique 13" }).click();
  const turn = panel(page).locator('[data-turn="13"]');
  await expect(turn).toBeInViewport();
  const back = page.getByRole("button", { name: "Revenir à la question 1" });
  await back.click();
  await expect(card(page, "c1")).toBeFocused();
  await expect(card(page, "c1")).toBeInViewport();
  await expect(back).toHaveCount(0);
});

test("the jump doesn't animate with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "activity", ids.listening);
  await card(page, "c1").getByRole("button", { name: "Aller à la réplique 13" }).click();
  const before = await page.evaluate(() => scrollY);
  await page.waitForTimeout(120);
  expect(await page.evaluate(() => scrollY)).toBe(before);
  await expect(panel(page).locator('[data-turn="13"]')).toBeInViewport();
});

test("order comparison shows both orders, position by position", async ({ page }) => {
  await open(page, "activity", ids.listening);
  const order = card(page, "o1");
  await expect(order).toHaveAttribute("data-verdict", "partial");
  await expect(order.getByText("Votre ordre")).toBeVisible();
  await expect(order.getByText("Le bon ordre")).toBeVisible();
  const lists = order.locator("ol");
  await expect(lists.nth(0).locator("li").nth(1)).toContainText("Recevoir le canapé");
  await expect(lists.nth(0).locator("li").nth(1)).toContainText("Mal placé");
  await expect(lists.nth(0).locator("li").nth(0)).toContainText("Bien placé");
  await expect(lists.nth(1).locator("li").nth(1)).toContainText("Rendre les clés");
  });

test("classification comparison shows each item's place, and a missing one as not recorded", async ({ page }) => {
  await open(page, "activity", ids.listening);
  const rows = card(page, "k1").locator("ul[aria-label='Classement'] > li");
  await expect(rows.nth(0)).toContainText("Avant samedi");
  await expect(rows.nth(0)).not.toContainText("Bonne réponse");
  await expect(rows.nth(1)).toContainText("Avant samedi");
  await expect(rows.nth(1)).toContainText("Le jour même");
  await expect(rows.nth(2)).toContainText("Non enregistré");
});

test("sentence comparison marks the words that differ on both sides", async ({ page }) => {
  await open(page, "activity", ids.interactive);
  const sentence = card(page, "t1");
  await expect(sentence.locator('mark[data-tone="wrong"]')).toHaveText(["juin"]);
  // "1er juin" against "juin 1er": one word moved is one word out, not two.
  await expect(sentence.locator('mark[data-tone="right"]')).toHaveText(["a", "juin"]);
});

test("gap text and matching show each answer next to the right one", async ({ page }) => {
  await open(page, "activity", ids.interactive);
  const gaps = card(page, "g1");
  await expect(gaps).toContainText("Inès");
  await expect(gaps.getByText("votre choix")).toHaveCount(1);
  await expect(gaps.getByText("Non enregistré")).toHaveCount(1);
  await expect(gaps.locator('li[data-tone="right"]')).toHaveText(["calculais", "serais"]);
  const pairs = card(page, "m1").locator("ul > li");
  await expect(pairs.nth(0)).toContainText("la somme");
  await expect(pairs.nth(0)).toContainText("le contrat");
  await expect(pairs.nth(1)).not.toContainText("Bonne réponse");
});

test("filters: the whole pill works and À revoir leaves out only what was right", async ({ page }) => {
  await open(page, "activity", ids.reading);
  await expect(page.locator("[data-question]")).toHaveCount(4);
  const pill = page.getByRole("button", { name: /À revoir/ });
  // The saved analysis is read after the page opens, and its bar pushes the pills down 31 px when it arrives:
  // a position measured before that lands the click on empty space. Wait for the bar, then click at the
  // pill's left edge through the locator, which measures again just before it clicks.
  await expect(page.locator("[data-analysis-bar]")).toHaveCount(1);
  const box = (await pill.boundingBox())!;
  await pill.click({ position: { x: 3, y: box.height / 2 } });
  await expect(pill).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-question]")).toHaveCount(2);
  await expect(card(page, "q3")).toBeVisible();
  await expect(card(page, "q2")).toHaveCount(0);
});

test("before correction the page says so, and the reply and page hold nothing of the answers", async ({ page }) => {
  const replies: string[] = [];
  page.on("response", async (response) => {
    if (response.url().includes("/api/answer-analysis")) replies.push(await response.text());
  });
  await open(page, "activity", ids.locked);
  await expect(page.locator("[data-analysis-state=closed]")).toContainText("n’est pas encore corrigée");
  await expect(page.locator("main")).not.toContainText("Il ferme à midi");
  expect(replies.length).toBeGreaterThan(0);
  for (const reply of replies) expect(reply).not.toMatch(/correctIndex|Il ferme à midi|cité dans le texte/);
});

test("an unknown attempt or a bad address says so in French", async ({ page }) => {
  await open(page, "activity", "absente");
  await expect(page.locator("[data-analysis-state=closed]")).toContainText("Cette tentative n’existe plus.");
  await open(page, "nimporte", "x");
  await expect(page.locator("[data-analysis-state=closed]")).toContainText("Cette tentative n’existe plus.");
});

test("every labelled button has a leading icon, there's no typing, no guillemets and no side border", async ({ page }) => {
  await open(page, "activity", ids.listening);
  await card(page, "c1").getByRole("button", { name: "Aller à la réplique 13" }).waitFor();
  const main = page.locator("[data-analysis-source]");
  await expect(main.locator("input, textarea, [contenteditable=true]")).toHaveCount(0);
  await expect(main).not.toContainText("«");
  await expect(main).not.toContainText("»");
  for (const button of await main.locator("button:not([aria-pressed])").all()) {
    if ((await button.innerText()).trim()) await expect(button.locator("svg").first()).toBeVisible();
  }
  const sideBorders = await main.evaluate((root) =>
    [...root.querySelectorAll("*")].filter((node) => {
      const style = getComputedStyle(node);
      return parseFloat(style.borderLeftWidth) > 1 && parseFloat(style.borderRightWidth) === 0;
    }).length,
  );
  expect(sideBorders).toBe(0);
  const greens = await main.evaluate((root) => {
    const correctSoft = getComputedStyle(document.documentElement).getPropertyValue("--state-correct-soft").trim();
    const allowed = document.createElement("span");
    allowed.style.background = correctSoft;
    document.body.append(allowed);
    const soft = getComputedStyle(allowed).backgroundColor;
    allowed.remove();
    return [...root.querySelectorAll<HTMLElement>("*")].filter(
      (node) => getComputedStyle(node).backgroundColor === soft && !node.closest('[data-tone="right"], [data-verdict="correct"]'),
    ).length;
  });
  expect(greens, "green only on what is right").toBe(0);
});

for (const theme of themes)
  for (const size of sizes)
    test(`readable, with no sideways scroll, ${theme} ${size.width}`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const id of [ids.reading, ids.listening, ids.interactive]) {
        await open(page, "activity", id, theme);
        await settle(page, theme);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        expect(await lowContrast(page)).toEqual([]);
      }
    });

test.describe("screenshots", () => {
  test.skip(!dir, "capture only, with FRENCHPREP_ANALYSIS_SHOTS_DIR");
  test.setTimeout(900_000);

  /** Copies the real rows in, then finds the first attempt holding each kind of question. */
  async function realPicks() {
    if (!realDb) return {};
    const backup = new DatabaseSync(realDb, { readOnly: true });
    const target = new DatabaseSync(process.env.FRENCHPREP_TEST_DATABASE_URL!.replace("file:", ""), { enableForeignKeyConstraints: false });
    const copy = (table: string, where = "1=1") => {
      const columns = new Set((target.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map((c) => c.name));
      for (const row of backup.prepare(`SELECT * FROM "${table}" WHERE ${where}`).all() as Record<string, never>[]) {
        const keys = Object.keys(row).filter((key) => columns.has(key));
        target
          .prepare(`INSERT OR REPLACE INTO "${table}" (${keys.map((k) => `"${k}"`).join(",")}) VALUES (${keys.map(() => "?").join(",")})`)
          .run(...keys.map((k) => row[k]));
      }
    };
    copy("StudySchedule");
    copy("ScheduledActivityAttempt", "status='completed' and format in ('reading','listening','interactive')");
    copy("PracticeSession", "kind in ('grammar','reading_exam_attempt','reading_exam_set','competency_exam_attempt','competency_exam_set')");
    copy("PracticeAnswer", "sessionId in (select id from PracticeSession where kind='grammar')");
    target.close();
    backup.close();
    return {};
  }

  type View = { name: string; source: string; id: string; question?: string; real: boolean; jump?: boolean; filter?: boolean };
  async function chooseViews(page: Page): Promise<View[]> {
    await realPicks();
    const seen = new Map<string, { source: string; id: string; question: string; score: number }>();
    const consider = (source: string, analysis: AnswerAnalysis) => {
      for (const question of analysis.questions as AnalysisQuestion[]) {
        const located = question.evidence.some((entry) => entry.location);
        const key = `${analysis.source}:${question.body.kind}:${analysis.formatLabel}`;
        const score = (question.verdict === "incorrect" ? 2 : question.verdict === "partial" ? 3 : 0) + (located ? 1 : 0);
        const current = seen.get(key);
        if (!current || score > current.score) seen.set(key, { source, id: analysis.id, question: question.id, score });
      }
    };
    if (realDb) {
      const rows = await db.scheduledActivityAttempt.findMany({
        where: { status: "completed", id: { notIn: Object.values(ids) }, scheduleId: { not: scheduleId } },
        select: { id: true },
      });
      for (const row of rows) {
        const response = await page.request.get(`/api/answer-analysis?source=activity&id=${row.id}`);
        if (response.ok()) consider("activity", await response.json());
      }
      for (const session of await db.practiceSession.findMany({
        where: { kind: { in: ["grammar", "reading_exam_attempt"] }, status: "completed" },
        select: { id: true, kind: true },
      })) {
        const source = session.kind === "grammar" ? "practice" : "reading_exam";
        const response = await page.request.get(`/api/answer-analysis?source=${source}&id=${session.id}`);
        if (response.ok()) consider(source, await response.json());
      }
    }
    const real = (key: string) => seen.get(key);
    const views: View[] = [];
    const add = (name: string, key: string, extra: Partial<View> = {}) => {
      const found = real(key);
      if (found) views.push({ name, source: found.source, id: found.id, question: found.question, real: true, ...extra });
    };
    add("answer-map-reading", "activity:choice:Compréhension écrite");
    add("answer-map-interactive", "activity:choice:Exercices");
    add("evidence-listening", "activity:choice:Compréhension orale", { jump: true });
    add("answer-map-exam-reasons", "reading_exam:choice:Examen", { jump: true });
    add("order-real", "activity:order:Compréhension orale", { jump: true });
    add("sentence-tiles", "activity:sentence:Exercices");
    add("sentence-grammar-typed", "practice:sentence:Grammaire");
    add("gaps", "activity:gaps:Exercices");
    add("pairs", "activity:pairs:Exercices");
    // No finished real attempt has these; they use made-up ones and their names say so.
    views.push(
      { name: "made-up-classify", source: "activity", id: ids.listening, question: "k1", real: false, jump: false },
      { name: "made-up-order-wrong", source: "activity", id: ids.listening, question: "o1", real: false },
      { name: "made-up-choice-not-recorded", source: "activity", id: ids.reading, question: "q3", real: false },
      { name: "made-up-quote-not-found", source: "activity", id: ids.reading, question: "q4", real: false },
      { name: "locked-before-correction", source: "activity", id: ids.locked, real: false },
      { name: "made-up-top-of-page", source: "activity", id: ids.listening, real: false },
    );
    if (realDb) {
      const notRecorded = await db.scheduledActivityAttempt.findMany({
        where: { status: "completed", format: "interactive", responseJson: { contains: '"[]"' } },
        select: { id: true },
      });
      if (notRecorded[0]) views.push({ name: "not-recorded-real-matching", source: "activity", id: notRecorded[0].id, real: true, filter: true });
      const listeningReal = real("activity:choice:Compréhension orale");
      if (listeningReal) views.push({ name: "top-of-page-listening", source: "activity", id: listeningReal.id, real: true });
    }
    return views;
  }

  test("all views, both themes, both sizes", async ({ page }) => {
    fs.mkdirSync(dir!, { recursive: true });
    const views = await chooseViews(page);
    fs.writeFileSync(path.join(dir!, "views.json"), JSON.stringify(views, null, 1));
    for (const theme of themes)
      for (const size of sizes) {
        await page.setViewportSize(size);
        for (const view of views) {
          await open(page, view.source, view.id, theme);
          if (view.filter) {
            await page.getByRole("button", { name: /À revoir/ }).click();
            const missing = page.locator('[data-verdict="not_recorded"][data-question]').first();
            await missing.scrollIntoViewIfNeeded();
            await missing.evaluate((node) => node.scrollIntoView({ block: "start" }));
          } else if (view.question) {
            await card(page, view.question).evaluate((node) => node.scrollIntoView({ block: "start" }));
          }
          if (view.jump && view.question) {
            const jump = card(page, view.question).locator("[data-evidence-jump]").first();
            if (await jump.count()) await jump.click();
          }
          // Away from the words, so no word card is open in the picture.
          await page.mouse.move(0, 0);
          await settle(page, theme);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), view.name).toBeLessThanOrEqual(0);
          await page.screenshot({ path: path.join(dir!, `${view.name}-${size.width}-${theme}.png`) });
        }
      }
  });
});
