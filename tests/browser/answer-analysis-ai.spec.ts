// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { db } from "../../src/lib/db";
import { loadAnswerAnalysis } from "../../src/lib/server/answer-analysis";
import { analysisReference, type AttemptAnalysis, type QuestionAnalysis } from "../../src/lib/server/quiz-diagnosis";
import type { AnswerAnalysisReply } from "../../src/lib/quiz-diagnosis";
import type { AnalysisSource } from "../../src/lib/quiz/answer-analysis";
import { activityExerciseSchema } from "../../src/lib/schedule/activity-content";
import { lowContrast, settle, unfoldCopy } from "./capture-helpers";
import type { Route } from "@playwright/test";
import { test, expect, type Page } from "./fixtures";

/**
 * The AI analysis on /analyser (11.3). Saved analyses are real rows read through the real endpoint. This
 * server has the flag on `legacy` and blocks AI, so what's asked of a running job is answered here: the
 * real reply with `engineOn` and each question's state changed. The job itself is tested in
 * tests/answer-analysis-recipe.test.ts and on Luna by scripts/live-eval-answer-analysis.mjs.
 * Screenshots run only with FRENCHPREP_ANALYSIS_AI_SHOTS_DIR. With FRENCHPREP_ANALYSIS_REAL_DB, a copy of a
 * database with real replies, they use those attempts and those replies.
 */
const dir = process.env.FRENCHPREP_ANALYSIS_AI_SHOTS_DIR;
const realDb = process.env.FRENCHPREP_ANALYSIS_REAL_DB;
/** Another live run's copy: its saved replies are added, for an attempt analysed from start to end. */
const realDbFull = process.env.FRENCHPREP_ANALYSIS_REAL_DB_FULL;

const passage = "La bibliothèque ferme à dix-huit heures. Elle rouvrira lundi après les travaux, sans changer d’adresse pour autant.".padEnd(240, " ");
const longText = `${passage} Le reste du texte décrit le quartier, ses commerces, ses rues et ses habitudes, sans rien changer aux réponses de cet exercice.`;
const base = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  question: `Quand la bibliothèque rouvre-t-elle (${id}) ?`,
  options: ["Lundi", "Mardi", "Samedi", "Dimanche"],
  correctIndex: 0,
  explanation: "Le texte dit lundi.",
  explanationEnglish: "x",
  responseType: "choice",
  practiceFormat: "choice",
  ...extra,
});
const feedback = (answers: [string, string][]) =>
  JSON.stringify({ summary: "Bilan", nextStep: "Suite", answers: answers.map(([questionId, verdict]) => ({ questionId, verdict, correction: "x", explanation: "", alternatives: [] })) });

let scheduleId = "";
async function attempt(format: string, exercise: unknown, responses: Record<string, string>, corrected: string) {
  activityExerciseSchema.parse(exercise); // A fixture that doesn't fit says why, instead of "unreadable" later.
  scheduleId ||= (
    await db.studySchedule.create({
      data: { title: "Analyse IA", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-11-01", endDate: "2026-12-01", profileJson: "{}", summaryJson: "{}" },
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
      status: "completed",
      provider: "openai",
      completedAt: new Date(),
    },
  });
  return row.id;
}

const path3 = { clue: "Le texte donne une date de réouverture.", rule: "On cherche le jour nommé juste après « rouvrira ».", conclusion: "Il faut donc répondre lundi." };
const wrong = (evidence: AnswerAnalysisReply["evidence"], over: Partial<AnswerAnalysisReply> = {}): AnswerAnalysisReply => ({
  status: "explained",
  reviewReason: null,
  path: path3,
  ifWrong: { tempting: "Mardi peut tenter, car c’est aussi un jour de reprise.", failsHere: "Le texte ne nomme pas mardi.", rightWorks: "Lundi est écrit juste après « rouvrira »." },
  ifRight: null,
  minimalChange: null,
  evidence,
  ...over,
});
const right = (evidence: AnswerAnalysisReply["evidence"]): AnswerAnalysisReply => ({
  ...wrong(evidence),
  ifWrong: null,
  ifRight: { reasoningHolds: "Le jour nommé après « rouvrira » est bien lundi.", trapAvoided: "Dix-huit heures est une heure, pas un jour." },
});

const chronology = {
  kind: "chronology",
  items: [
    { id: "cartons", text: "Préparer les cartons", evidence: "nous préparons les cartons", evidenceTurnIndex: 0 },
    { id: "canape", text: "Recevoir le canapé", evidence: "le canapé arrivera samedi", evidenceTurnIndex: 1 },
    { id: "cles", text: "Rendre les clés", evidence: "je rendrai les clés", evidenceTurnIndex: 2 },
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
const typed = { options: [], responseType: "text", practiceFormat: "typed_gap", expectedAnswer: "x" };

const ids = { reading: "", listening: "", interactive: "", heard: "" };
const save = async (source: AnalysisSource, id: string, replies: Record<string, AnswerAnalysisReply>) => {
  const opened = await loadAnswerAnalysis(source, id);
  for (const question of opened.questions) {
    const reply = replies[question.id];
    if (!reply) continue;
    await db.practiceSession.create({
      data: {
        kind: "learning_help",
        reference: analysisReference(question, opened.documents.filter((document) => question.documentIds.includes(document.id))),
        status: "completed",
        questionsJson: JSON.stringify(reply),
        metaJson: "{}",
        questionCount: 0,
      },
    });
  }
};

test.beforeAll(async () => {
  ids.reading = await attempt(
    "reading",
    { format: "reading", title: "La bibliothèque", instructions: "Lisez bien le texte avant de répondre.", passages: [{ title: "Avis", text: longText, englishTranslation: "x" }], questions: [base("r1"), base("r2"), base("r3"), base("r4"), base("r5")], hints: [], positionsBalanced: true },
    { r1: "Mardi", r2: "Lundi", r3: "Mardi", r4: "Mardi", r5: "Samedi" },
    feedback([["r1", "incorrect"], ["r2", "correct"], ["r3", "incorrect"], ["r4", "incorrect"], ["r5", "incorrect"]]),
  );
  await save("activity", ids.reading, {
    r1: wrong([
      { quote: "Elle rouvrira lundi", supports: "clue" },
      { quote: "ferme à dix-huit heures", supports: "tempting" },
      { quote: "Elle rouvrira lundi après les travaux", supports: "right" },
    ]),
    r2: right([{ quote: "Elle rouvrira lundi", supports: "right" }]),
    r3: wrong([], { status: "question_needs_review", reviewReason: "Le texte ne dit pas si le lundi est le prochain : vérifiez la question.", ifWrong: null }),
  });
  ids.listening = await attempt(
    "listening",
    {
      format: "listening",
      listeningType: "details",
      title: "Le déménagement",
      instructions: "Écoutez bien avant de répondre.",
      speakers: [
        { id: "lina", name: "Lina", gender: "female", role: "Sœur", channel: "direct" },
        { id: "nora", name: "Nora", gender: "female", role: "Sœur", channel: "direct" },
      ],
      turns: [
        { speakerId: "lina", text: "D’abord, nous préparons les cartons du salon.", channel: "direct", emotion: "calm", intent: "propose" },
        { speakerId: "nora", text: "Enfin, le canapé arrivera samedi matin, avant le déjeuner.", channel: "direct", emotion: "calm", intent: "propose" },
        { speakerId: "lina", text: "Et vendredi, je rendrai les clés de l’ancien appartement.", channel: "direct", emotion: "calm", intent: "propose" },
      ],
      questions: [
        base("o1", { ...typed, question: "Remettez ces étapes dans l’ordre.", explanation: "Les cartons, les clés, puis le canapé.", evidence: "je rendrai les clés", task: chronology }),
        base("k1", { ...typed, question: "Classez chaque étape selon son moment.", explanation: "Seul le canapé arrive samedi.", evidence: "le canapé arrivera samedi", task: classification }),
        base("l1", { evidence: "le canapé arrivera samedi", evidenceTurnIndex: 1 }),
        base("l2", { evidence: "nous préparons les cartons", evidenceTurnIndex: 0 }),
      ],
      hints: [],
      positionsBalanced: true,
    },
    { o1: JSON.stringify({ order: ["cartons", "canape", "cles"] }), k1: JSON.stringify({ categories: { cartons: "avant", canape: "avant", cles: "avant" } }), l1: "Lundi", l2: "Lundi" },
    feedback([["o1", "partial"], ["k1", "partial"], ["l1", "correct"], ["l2", "correct"]]),
  );
  await save("activity", ids.listening, {
    o1: wrong([
      { quote: "je rendrai les clés", supports: "clue" },
      { quote: "Enfin, le canapé arrivera samedi", supports: "fails" },
    ]),
    k1: wrong([{ quote: "le canapé arrivera samedi matin", supports: "right" }]),
  });
  ids.interactive = await attempt(
    "interactive",
    {
      format: "interactive",
      title: "Exercices",
      instructions: "Faites les exercices avec soin.",
      questions: [
        { ...base("t1"), options: [], question: "Remettez la phrase en ordre.", responseType: "tiles", practiceFormat: "sentence_builder", tokens: ["Le", "bail", "a", "commencé", "en", "juin."], expectedAnswer: "Le bail a commencé en juin." },
        { ...base("m1"), options: [], question: "Associez chaque mot à son sens.", responseType: "matching", practiceFormat: "matching", pairs: [{ left: "un bail", right: "le contrat" }, { left: "un loyer", right: "la somme" }] },
        {
          ...base("g1"),
          options: [],
          question: "Complétez le dialogue.",
          responseType: "conversation",
          practiceFormat: "conversation_gaps",
          questionType: "dialogue_completion",
          speakerNames: { A: "Inès", B: "Hugo" },
          turns: [
            { speaker: "A", french: "Si tu {{a}} le budget, nous serons tranquilles.", english: "x" },
            { speaker: "B", french: "D’accord, je {{b}} cela ce soir.", english: "x" },
          ],
          gaps: [
            { id: "a", options: ["calcules", "calculais", "calculeras"], correctIndex: 0 },
            { id: "b", options: ["regarde", "regardais", "regarderais"], correctIndex: 0 },
          ],
        },
        { ...base("c1"), question: "Quel mot convient ?", options: ["un bail", "un loyer", "une caution"], correctIndex: 0 },
      ],
      hints: [],
      positionsBalanced: true,
    },
    {
      t1: "Le bail commencé a en juin.",
      m1: JSON.stringify([{ left: "un bail", right: "la somme" }, { left: "un loyer", right: "le contrat" }]),
      g1: JSON.stringify([{ id: "a", answer: "calculeras" }, { id: "b", answer: "regarde" }]),
      c1: "un loyer",
    },
    feedback([["t1", "incorrect"], ["m1", "incorrect"], ["g1", "incorrect"], ["c1", "incorrect"]]),
  );
  await save("activity", ids.interactive, {
    t1: wrong([], { minimalChange: { before: "commencé a", after: "a commencé", reason: "Au passé composé, l’auxiliaire vient avant le participe." } }),
    m1: wrong([{ quote: "un bail", supports: "clue" }]),
    g1: wrong([{ quote: "nous serons tranquilles", supports: "clue" }], { minimalChange: { before: "calculeras", after: "calcules", reason: "Après si, le présent annonce le futur." } }),
    c1: wrong([{ quote: "une caution", supports: "tempting" }]),
  });
  ids.heard = await attempt(
    "interactive",
    {
      format: "interactive",
      title: "Écoute",
      instructions: "Écoutez bien avant de répondre.",
      questions: [
        {
          ...base("h1"),
          options: [],
          question: "Écoutez la phrase et remplissez les trous.",
          responseType: "listening_gaps",
          practiceFormat: "listening_gaps",
          audioText: "Il faut que nous finissions ce projet.",
          sentenceTemplate: "Il faut que nous {{b1}} ce {{b2}}.",
          blanks: [{ id: "b1", expectedAnswer: "finissions" }, { id: "b2", expectedAnswer: "projet" }],
        },
        base("e1"),
        base("e2"),
      ],
      hints: [],
      positionsBalanced: true,
    },
    { h1: JSON.stringify([{ id: "b1", answer: "finissons" }, { id: "b2", answer: "projet" }]), e1: "Lundi", e2: "Lundi" },
    feedback([["h1", "partial"], ["e1", "correct"], ["e2", "correct"]]),
  );
  await save("activity", ids.heard, { h1: wrong([{ quote: "nous finissions ce projet", supports: "clue" }]), e1: right([]), e2: right([]) });
});

test.afterAll(async () => {
  if (scheduleId) await db.scheduledActivityAttempt.deleteMany({ where: { scheduleId } });
});

// A poll still in flight when a test ends isn't that test's failure.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

const DIAGNOSIS = "**/api/practice/diagnosis**";
type Change = (view: AttemptAnalysis) => AttemptAnalysis;
const setStates = (view: AttemptAnalysis, states: Record<string, Partial<QuestionAnalysis>>): AttemptAnalysis => {
  const questions = view.questions.map((question) => ({ ...question, ...(states[question.questionId] ?? {}) }));
  const counts = { ready: 0, idle: 0, queued: 0, running: 0, failed: 0, not_recorded: 0, unavailable: 0 };
  for (const question of questions) counts[question.state]++;
  return { ...view, questions, counts };
};
/** The real reply, with the flag on and this change. Each POST is recorded and answered the same way. */
async function withEngine(page: Page, change: Change = (view) => view) {
  const posts: Record<string, unknown>[] = [];
  const answer = async (route: Route) => {
    const request = route.request();
    if (request.method() === "POST") posts.push(request.postDataJSON());
    const url = new URL(request.url());
    const body = request.method() === "POST" ? (request.postDataJSON() as { source: string; id: string }) : null;
    // POSTs too read the real state: this server doesn't start jobs, and a click here only asks for it.
    const reply = await page.request.get(body ? `${url.pathname}?source=${body.source}&id=${body.id}` : `${url.pathname}${url.search}`);
    const view = (await reply.json()) as AttemptAnalysis;
    await route.fulfill({ json: state.change({ ...view, engineOn: true }) });
  };
  const state = { change };
  await page.route(DIAGNOSIS, answer);
  return { posts, set: (next: Change) => (state.change = next) };
}

async function open(page: Page, id: string, theme = "light", extra = "", source = "activity") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) => route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
  await page.goto(`/analyser?source=${source}&id=${encodeURIComponent(id)}${extra}`);
  // The first visit also compiles the page.
  await expect(page.locator("[data-analysis-source]")).toBeVisible({ timeout: 20_000 });
  if (!extra) await unfoldCopy(page);
}
const card = (page: Page, id: string) => page.locator(`[data-question="${id}"]`);

test("with the flag on legacy nothing can be started, and nothing is posted", async ({ page }) => {
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/api/practice/diagnosis")) posts.push(request.url());
  });
  await open(page, ids.reading);
  await expect(page.locator("[data-analysis-start]")).toHaveCount(0);
  await expect(card(page, "r4").locator("[data-analyse-question]")).toHaveCount(0);
  await expect(card(page, "r4").locator("[data-analysis-state]")).toHaveCount(0);
  expect(posts).toEqual([]);
});

test("with the flag on legacy an analysis already saved still shows, free", async ({ page }) => {
  await open(page, ids.reading);
  await expect(card(page, "r1").locator("[data-decision-path]")).toBeVisible();
});

test("nothing is spent by opening: only a click posts, and only for what it names", async ({ page }) => {
  const engine = await withEngine(page);
  await open(page, ids.reading);
  await expect(page.locator("[data-analysis-start]")).toContainText("Analyser les autres");
  await page.waitForTimeout(800);
  expect(engine.posts).toEqual([]);
  await card(page, "r4").locator("[data-analyse-question]").click();
  await expect.poll(() => engine.posts.length).toBe(1);
  expect(engine.posts[0]).toMatchObject({ action: "analyse", source: "activity", id: ids.reading, questionIds: ["r4"] });
  await page.locator("[data-analysis-start]").click();
  await expect.poll(() => engine.posts.length).toBe(2);
  expect(engine.posts[1]).not.toHaveProperty("questionIds");
});

test("before a click a question has its round button and no empty panel; a saved one has no button", async ({ page }) => {
  await withEngine(page);
  await open(page, ids.reading);
  await expect(card(page, "r4").getByRole("button", { name: "Analyser la question 4" })).toBeVisible();
  await expect(card(page, "r4").locator("[data-analysis-state]")).toHaveCount(0);
  await expect(card(page, "r1").locator("[data-analyse-question]")).toHaveCount(0);
});

test("the decision path has its three steps in order, for wrong and right answers", async ({ page }) => {
  await withEngine(page);
  await open(page, ids.reading);
  const steps = card(page, "r1").locator("[data-decision-path] > li");
  await expect(steps).toHaveCount(3);
  await expect(steps.nth(0)).toContainText("L’indice");
  await expect(steps.nth(0)).toContainText(path3.clue);
  await expect(steps.nth(1)).toContainText("La règle");
  await expect(steps.nth(2)).toContainText("Donc, ici");
  await expect(card(page, "r1")).toContainText("Ce qui pouvait tenter");
  await expect(card(page, "r1")).toContainText("Pourquoi cela ne va pas ici");
  await expect(card(page, "r1")).toContainText("Pourquoi la bonne réponse convient");
  await expect(card(page, "r2")).toContainText("Le piège évité");
  await expect(card(page, "r2")).not.toContainText("Ce qui pouvait tenter");
  await expect(card(page, "r1")).not.toContainText("«");
});

test("steps run across on a wide card and down on a phone", async ({ page }) => {
  await withEngine(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, ids.interactive);
  const step = (index: number) => card(page, "c1").locator("[data-decision-path] > li").nth(index).boundingBox();
  const [a, b] = [await step(0), await step(1)];
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(2);
  expect(b!.x).toBeGreaterThan(a!.x + a!.width - 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await step(1))!.y - (await step(0))!.y).toBeGreaterThan(20);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("evidence is joined by number: a step, its mark in the source and the list agree, and hovering lights both", async ({ page }) => {
  await withEngine(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, ids.reading);
  await card(page, "r1").evaluate((node) => node.scrollIntoView({ block: "start" }));
  const panel = page.locator("[data-analysis-documents]");
  const mark = panel.locator('mark[data-evidence-numbers~="2"]');
  await expect(mark).toContainText("ferme à dix-huit heures");
  await expect(mark.locator("sup")).toHaveText("2");
  const clue = card(page, "r1").locator('[data-step="clue"]');
  await expect(clue.locator("[data-evidence-chip]")).toHaveText("1");
  const tempting = card(page, "r1").locator('[data-reason="tempting"]');
  await expect(tempting.locator("[data-evidence-chip]")).toHaveText("2");
  await tempting.hover();
  await expect(mark).toHaveAttribute("data-lit", "true");
  const partial = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--state-partial)";
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  });
  await expect(mark).toHaveCSS("outline-color", partial);
  await expect(panel.locator('mark[data-evidence-numbers~="1"]')).not.toHaveAttribute("data-lit", "true");
  await mark.hover();
  await expect(tempting).toHaveAttribute("data-lit", "true");
  await expect(clue).not.toHaveAttribute("data-lit", "true");
  await expect(card(page, "r1").locator("[data-citation]")).toHaveCount(3);
});

test("two quotes on the same words share one mark with both numbers", async ({ page }) => {
  await withEngine(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, ids.reading);
  await card(page, "r1").evaluate((node) => node.scrollIntoView({ block: "start" }));
  const panel = page.locator("[data-analysis-documents]");
  await expect(panel.locator('mark[data-evidence-numbers="1 3"]')).toContainText("Elle rouvrira lundi après les travaux");
  await expect(panel.locator('mark[data-evidence-numbers="1 3"] sup')).toHaveText("1,3");
});

test("a number goes to its passage: inside the panel on a wide screen, down the page on a phone", async ({ page }) => {
  await withEngine(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, ids.listening);
  await card(page, "o1").locator('[data-step="clue"] [data-evidence-chip]').click();
  const target = page.locator('[data-turn="3"]');
  await expect(target).toHaveAttribute("data-jumped", "true");
  await expect(target).toBeInViewport();
  await page.getByRole("button", { name: /Revenir à la question 1/ }).click();
  await expect(card(page, "o1")).toBeInViewport();
});

test("quotes in the question itself are marked where they are: an option, a row, a gap line, a heard sentence", async ({ page }) => {
  await withEngine(page);
  await open(page, ids.interactive);
  await expect(card(page, "c1").locator("[data-tone] mark[data-evidence-numbers]")).toContainText("une caution");
  await expect(card(page, "m1").locator("mark[data-evidence-numbers]")).toContainText("un bail");
  await expect(card(page, "g1").locator("mark[data-evidence-numbers]")).toContainText("nous serons tranquilles");
  await card(page, "c1").locator("[data-evidence-chip]").first().click();
  await expect(card(page, "c1").locator("mark[data-evidence-numbers]")).toBeInViewport();
  await page.goto(`/analyser?source=activity&id=${ids.heard}`);
  await expect(page.locator("[data-analysis-source]")).toBeVisible();
  await unfoldCopy(page);
  await expect(card(page, "h1").locator("[data-heard-text]")).toContainText("Il faut que nous finissions ce projet");
  await expect(card(page, "h1").locator("[data-heard-text] mark[data-evidence-numbers]")).toContainText("nous finissions ce projet");
});

test("a smallest change shows from and to, and a question to review says the result doesn't move", async ({ page }) => {
  await withEngine(page);
  await open(page, ids.interactive);
  const change = card(page, "g1").locator("[data-minimal-change]");
  await expect(change).toContainText("calculeras");
  await expect(change).toContainText("calcules");
  await page.goto(`/analyser?source=activity&id=${ids.reading}`);
  await expect(page.locator("[data-analysis-source]")).toBeVisible();
  await unfoldCopy(page);
  const review = card(page, "r3").locator("[data-needs-review]");
  await expect(review).toContainText("Question à vérifier");
  await expect(review).toContainText("Votre résultat, lui, ne change pas.");
  await expect(card(page, "r3")).toHaveAttribute("data-verdict", "incorrect");
});

test("loading is per question: waiting and running say so, with the path's shape, and the rest stay put", async ({ page }) => {
  await withEngine(page, (view) => ({ ...setStates(view, { r3: { state: "running", analysis: null }, r4: { state: "queued", analysis: null } }), working: true }));
  await open(page, ids.reading);
  await expect(card(page, "r3").locator('[data-analysis-state="running"]')).toContainText("Analyse en cours…");
  await expect(card(page, "r4").locator('[data-analysis-state="queued"]')).toContainText("En attente de son tour…");
  await expect(card(page, "r1").locator("[data-decision-path]")).toBeVisible();
  await expect(page.locator("[data-analysis-progress]")).toContainText(/sur 5 questions analysées/);
  await expect(page.locator("[data-analysis-stop]")).toContainText("Arrêter");
});

test("a click shows the wait at once, before the server answers", async ({ page }) => {
  await withEngine(page);
  await open(page, ids.reading);
  await page.route(DIAGNOSIS, async (route) => {
    if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.fallback();
  });
  await card(page, "r4").locator("[data-analyse-question]").click();
  await expect(card(page, "r4").locator('[data-analysis-state="queued"]')).toBeVisible({ timeout: 800 });
  await expect(card(page, "r5").locator("[data-analysis-state]")).toHaveCount(0);
});

test("polling goes on while working, stops after, and an analysis arrives without reloading", async ({ page }) => {
  let reads = 0;
  page.on("request", (request) => {
    if (request.method() === "GET" && request.url().includes("/api/practice/diagnosis")) reads++;
  });
  const engine = await withEngine(page, (view) => ({ ...setStates(view, { r1: { state: "running", analysis: null } }), working: true }));
  await open(page, ids.reading);
  await expect(card(page, "r1").locator('[data-analysis-state="running"]')).toBeVisible();
  await expect.poll(() => reads, { timeout: 8000 }).toBeGreaterThanOrEqual(2);
  engine.set((view) => view);
  await expect(card(page, "r1").locator("[data-decision-path]")).toBeVisible({ timeout: 6000 });
  await page.waitForTimeout(500);
  const settled = reads;
  await page.waitForTimeout(3500);
  expect(reads).toBe(settled);
});

test("one failed question says so with its own retry; the others keep theirs", async ({ page }) => {
  const message = "L’analyse de cette question n’a pas abouti. Réessayez : les autres sont conservées.";
  const engine = await withEngine(page, (view) => setStates(view, { r4: { state: "failed", message, analysis: null } }));
  await open(page, ids.reading);
  await expect(card(page, "r4").locator('[data-analysis-state="failed"]')).toContainText(message);
  await expect(card(page, "r1").locator("[data-decision-path]")).toBeVisible();
  await expect(card(page, "r5").locator("[data-analyse-question]")).toBeVisible();
  await card(page, "r4").getByRole("button", { name: "Réessayer la question 4" }).click();
  await expect.poll(() => engine.posts.length).toBe(1);
  expect(engine.posts[0]).toMatchObject({ questionIds: ["r4"] });
});

test("only failures left: the main button says Réessayer", async ({ page }) => {
  const message = "x y z";
  await withEngine(page, (view) => setStates(view, { r4: { state: "failed", message, analysis: null }, r5: { state: "failed", message, analysis: null } }));
  await open(page, ids.reading);
  await expect(page.locator("[data-analysis-start]")).toHaveText("Réessayer");
});

test("a limit is said once at the top, in plain words", async ({ page }) => {
  const message = "Votre connexion IA a atteint sa limite d’utilisation. Réessayez plus tard : ce qui est déjà analysé reste enregistré.";
  await withEngine(page, (view) => ({ ...setStates(view, { r4: { state: "failed", message, analysis: null } }), ended: { kind: "limit", message } }));
  await open(page, ids.reading);
  await expect(page.locator('[data-analysis-ended="limit"]')).toContainText(message);
});

test("a refused click says why, and the answers stay", async ({ page }) => {
  await withEngine(page);
  await page.route(DIAGNOSIS, async (route) => {
    if (route.request().method() === "POST") return route.fulfill({ status: 400, json: { error: "Choisissez une connexion automatique dans IA et réglages." } });
    await route.fallback();
  });
  await open(page, ids.reading);
  await page.locator("[data-analysis-start]").click();
  await expect(page.locator('[data-analysis-ended="refused"]')).toContainText("Choisissez une connexion automatique");
  await expect(card(page, "r4").getByText("Bonne réponse")).toHaveCount(1);
});

test("Stop posts stop, and the page says what stayed", async ({ page }) => {
  const engine = await withEngine(page, (view) => ({ ...setStates(view, { r4: { state: "running", analysis: null } }), working: true }));
  await open(page, ids.reading);
  await expect(page.locator("[data-analysis-stop]")).toBeVisible();
  engine.set((view) => view);
  await page.locator("[data-analysis-stop]").click();
  await expect.poll(() => engine.posts.at(-1)).toMatchObject({ action: "stop" });
  await expect(page.locator("[data-analysis-stopped]")).toContainText("Ce qui est déjà fait reste enregistré.");
  await expect(card(page, "r4").locator("[data-analyse-question]")).toBeVisible();
});

test("all done: reopening shows it at once, says it's free and offers nothing to pay for", async ({ page }) => {
  const posts = await withEngine(page, (view) => view);
  await open(page, ids.heard);
  await expect(page.locator("[data-analysis-saved]")).toContainText("immédiat et gratuit");
  await expect(page.locator("[data-analysis-start]")).toHaveCount(0);
  await expect(card(page, "h1").locator("[data-decision-path]")).toBeVisible();
  expect(posts.posts).toEqual([]);
});

test("the page opens at the question named in the address", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await open(page, ids.reading, "light", "&question=r4");
  await expect(card(page, "r4")).toBeInViewport();
  await expect(card(page, "r4")).toBeFocused();
});

test("if the state can't be read the answers still show, with nothing to click", async ({ page }) => {
  await page.route(DIAGNOSIS, (route) => route.abort());
  await open(page, ids.reading);
  await expect(card(page, "r4").getByText("Bonne réponse")).toHaveCount(1);
  await expect(page.locator("[data-analysis-start]")).toHaveCount(0);
  await expect(page.locator("[data-analyse-question]")).toHaveCount(0);
});

test("a held-back quote is said, without the quote", async ({ page }) => {
  await withEngine(page, (view) =>
    setStates(view, { r1: { analysis: { ...view.questions.find((question) => question.questionId === "r1")!.analysis!, quotesHeldBack: 2 } } }),
  );
  await open(page, ids.reading);
  await expect(card(page, "r1").locator("[data-quotes-held]")).toContainText("2 passages cités");
});

test.describe("on the results screen", () => {
  const RESULTS = "/design/quiz?mode=practice-batch&results=mixed";
  const firstRow = (page: Page) => page.locator("[data-quiz-result-question]").first();
  /** The sample's attempt isn't stored, so what's saved for it is answered here. */
  async function engineFor(page: Page, on: boolean, ready: string[] = []) {
    await page.goto(RESULTS);
    await firstRow(page).waitFor();
    await page.locator('[data-results-filter="all"]').click();
    const ids = await page.locator("[data-quiz-result-question]").evaluateAll((rows) => rows.map((row) => row.getAttribute("data-quiz-result-question")!));
    const posts: Record<string, unknown>[] = [];
    await page.route(DIAGNOSIS, async (route) => {
      if (route.request().method() === "POST") posts.push(route.request().postDataJSON());
      const questions = ids.map((questionId, index) => ({ questionId, number: index + 1, state: ready.includes(questionId) ? "ready" : "idle", message: null, analysis: null }));
      await route.fulfill({ json: { source: "activity", id: "exemple-mixed", engineOn: on, working: false, ended: null, questions, counts: {} } });
    });
    await page.goto(RESULTS);
    await expect(page.locator("[data-results-analysis]")).toBeVisible();
    // Answered: the actions now know what's saved.
    await expect(page.locator(on ? "[data-results-analysis] [data-results-analyse], [data-results-analysis] a" : "[data-results-analysis] a")).toBeVisible();
    await page.waitForResponse(() => true, { timeout: 500 }).catch(() => undefined);
    await page.locator('[data-results-filter="all"]').click();
    return { ids, posts };
  }

  test("flag on legacy: a plain link to the page, a question opens there, and nothing is posted", async ({ page }) => {
    const { posts, ids } = await engineFor(page, false);
    await expect(page.locator("[data-results-analysis] a")).toHaveText("Analyser mes réponses");
    await expect(page.locator("[data-results-analyse]")).toHaveCount(0);
    await firstRow(page).locator("[data-results-question-analyse]").click();
    await expect(page).toHaveURL(new RegExp(`question=${ids[0]}`, "u"));
    expect(posts).toEqual([]);
  });

  test("flag on: the main button starts the analysis and opens the page, and opening alone spends nothing", async ({ page }) => {
    const { posts } = await engineFor(page, true);
    await page.waitForTimeout(500);
    expect(posts).toEqual([]);
    await page.locator("[data-results-analyse]").click();
    await expect(page).toHaveURL(/\/analyser\?source=activity&id=exemple-mixed$/u);
    expect(posts[0]).toMatchObject({ action: "analyse", source: "activity", id: "exemple-mixed" });
    expect(posts[0]).not.toHaveProperty("questionIds");
  });

  test("flag on: a question's button pays only for it and opens at it; a saved one only opens", async ({ page }) => {
    const first = await engineFor(page, true);
    const [one, two] = first.ids;
    await page.unrouteAll({ behavior: "ignoreErrors" });
    const { posts } = await engineFor(page, true, [one]);
    const row = (id: string) => page.locator(`[data-quiz-result-question="${id}"]`);
    await expect(row(two).getByRole("button", { name: /^Analyser la question/ })).toBeVisible();
    await row(one).getByRole("button", { name: /^Voir la question/ }).click();
    await expect(page).toHaveURL(new RegExp(`question=${one}`, "u"));
    expect(posts).toEqual([]);
    await page.goto(RESULTS);
    await row(two).getByRole("button", { name: /^Analyser la question/ }).click();
    await expect(page).toHaveURL(new RegExp(`question=${two}`, "u"));
    expect(posts).toEqual([expect.objectContaining({ action: "analyse", questionIds: [two] })]);
  });

  test("everything saved: the main button is only a link", async ({ page }) => {
    const first = await engineFor(page, true);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    const { posts } = await engineFor(page, true, first.ids);
    await expect(page.locator("[data-results-analysis] a")).toBeVisible();
    await page.locator("[data-results-analysis] a").click();
    await expect(page).toHaveURL(/\/analyser/u);
    expect(posts).toEqual([]);
  });
});

test.describe("the AI mark says the click calls the AI", () => {
  const AI = "svg.lucide-sparkles";
  test("page: starting, one question and a retry all wear it", async ({ page }) => {
    await withEngine(page, (view) => setStates(view, { r5: { state: "failed", message: "x y z", analysis: null } }));
    await open(page, ids.reading);
    await expect(page.locator("[data-analysis-start]").locator(AI)).toHaveCount(1);
    await expect(card(page, "r4").locator("[data-analyse-question]").locator(AI)).toHaveCount(1);
    await expect(card(page, "r5").locator("[data-analysis-retry]").locator(AI)).toHaveCount(1);
  });
  test("results, flag on: the two buttons that pay wear it, and one only opening saved work doesn't", async ({ page }) => {
    await page.goto("/design/quiz?mode=practice-batch&results=mixed");
    const rows = page.locator("[data-quiz-result-question]");
    await rows.first().waitFor();
    const ids = await rows.evaluateAll((list) => list.map((row) => row.getAttribute("data-quiz-result-question")!));
    await page.route(DIAGNOSIS, (route) =>
      route.fulfill({
        json: {
          source: "activity",
          id: "exemple-mixed",
          engineOn: true,
          working: false,
          ended: null,
          counts: {},
          questions: ids.map((questionId, index) => ({ questionId, number: index + 1, state: index ? "idle" : "ready", message: null, analysis: null })),
        },
      }),
    );
    await page.goto("/design/quiz?mode=practice-batch&results=mixed");
    await expect(page.locator("[data-results-analyse]").locator(AI)).toHaveCount(1);
    await expect(page.locator(`[data-results-question-analyse="${ids[1]}"]`).locator(AI)).toHaveCount(1);
    await expect(page.locator(`[data-results-question-analyse="${ids[0]}"]`).locator(AI)).toHaveCount(0);
  });
  test("flag on legacy: nothing wears it on either button", async ({ page }) => {
    await page.goto("/design/quiz?mode=practice-batch&results=mixed");
    await page.locator("[data-quiz-result-question]").first().waitFor();
    await expect(page.locator("[data-results-analysis] a svg")).toHaveCount(1);
    await expect(page.locator("[data-results-analysis]").locator(AI)).toHaveCount(0);
    await expect(page.locator("[data-results-question-analyse]").first().locator("svg")).toHaveCount(1);
    await expect(page.locator("[data-results-question-analyse]").locator(AI)).toHaveCount(0);
  });
});

for (const theme of ["light", "dark"] as const)
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }])
    test(`readable, with no sideways scroll, every state, ${theme} ${size.width}`, async ({ page }) => {
      await page.setViewportSize(size);
      await withEngine(page, (view) => ({
        ...setStates(view, {
          r3: { state: "running", analysis: null },
          r4: { state: "queued", analysis: null },
          r5: { state: "failed", message: "L’analyse de cette question n’a pas abouti.", analysis: null },
        }),
        working: true,
      }));
      await open(page, ids.reading, theme);
      await settle(page, theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      expect(await lowContrast(page)).toEqual([]);
    });

test.describe("screenshots", () => {
  test.skip(!dir, "capture only, with FRENCHPREP_ANALYSIS_AI_SHOTS_DIR");
  test.setTimeout(1_200_000);

  /** Real attempts with their real replies, copied from a live run's copy of the database. */
  function copyRealRows() {
    if (!realDb) return;
    const backup = new DatabaseSync(realDb, { readOnly: true });
    const target = new DatabaseSync(process.env.FRENCHPREP_TEST_DATABASE_URL!.replace("file:", ""), { enableForeignKeyConstraints: false });
    const copy = (table: string, where = "1=1") => {
      const columns = new Set((target.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map((c) => c.name));
      for (const row of backup.prepare(`SELECT * FROM "${table}" WHERE ${where}`).all() as Record<string, never>[]) {
        const keys = Object.keys(row).filter((key) => columns.has(key));
        target.prepare(`INSERT OR REPLACE INTO "${table}" (${keys.map((k) => `"${k}"`).join(",")}) VALUES (${keys.map(() => "?").join(",")})`).run(...keys.map((k) => row[k]));
      }
    };
    copy("StudySchedule");
    copy("ScheduledActivityAttempt", "status='completed' and format in ('reading','listening','interactive')");
    copy("PracticeSession", "kind in ('grammar','reading_exam_attempt','reading_exam_set','competency_exam_attempt','competency_exam_set','learning_help')");
    copy("PracticeAnswer", "sessionId in (select id from PracticeSession where kind='grammar')");
    if (realDbFull) {
      const full = new DatabaseSync(realDbFull, { readOnly: true });
      const columns = new Set((target.prepare(`PRAGMA table_info("PracticeSession")`).all() as { name: string }[]).map((c) => c.name));
      for (const row of full.prepare(`SELECT * FROM "PracticeSession" WHERE kind='learning_help'`).all() as Record<string, never>[]) {
        const keys = Object.keys(row).filter((key) => columns.has(key));
        target.prepare(`INSERT OR REPLACE INTO "PracticeSession" (${keys.map((k) => `"${k}"`).join(",")}) VALUES (${keys.map(() => "?").join(",")})`).run(...keys.map((k) => row[k]));
      }
      full.close();
    }
    target.close();
    backup.close();
  }

  type Shot = { name: string; source: string; id: string; question: string; real: boolean; bar?: boolean };
  /** For each format, a real answered question with a real reply, wrong if there is one. */
  async function realShots(page: Page): Promise<Shot[]> {
    copyRealRows();
    if (!realDb) return [];
    const found = new Map<string, Shot & { score: number }>();
    const consider = async (source: string, id: string) => {
      const analysis = await (await page.request.get(`/api/answer-analysis?source=${source}&id=${id}`)).json().catch(() => null);
      const saved = await (await page.request.get(`/api/practice/diagnosis?source=${source}&id=${id}`)).json().catch(() => null);
      if (!analysis?.questions || !saved?.questions) return;
      for (const question of analysis.questions) {
        const ai = saved.questions.find((entry: QuestionAnalysis) => entry.questionId === question.id);
        if (ai?.state !== "ready") continue;
        const heard = question.heardText ? "heard-" : "";
        const key = `real-${heard}${question.body.kind}-${source === "activity" ? analysis.formatLabel.split(" ").at(-1).toLowerCase() : source}`.normalize("NFD").replace(/[^a-z-]/gu, "");
        const score = (question.verdict === "correct" ? 0 : 2) + Math.min(ai.analysis.evidence.length, 2) + (ai.analysis.minimalChange ? 1 : 0);
        if (!found.has(key) || found.get(key)!.score < score) found.set(key, { name: key, source, id, question: question.id, real: true, score });
      }
    };
    for (const row of await db.scheduledActivityAttempt.findMany({ where: { status: "completed", scheduleId: { not: scheduleId } }, select: { id: true } })) await consider("activity", row.id);
    for (const row of await db.practiceSession.findMany({ where: { kind: "grammar", status: "completed" }, select: { id: true } })) await consider("practice", row.id);
    for (const row of await db.practiceSession.findMany({ where: { kind: "reading_exam_attempt", status: "completed" }, select: { id: true } })) await consider("reading_exam", row.id);
    return [...found.values()];
  }

  const FAILED = "L’analyse de cette question n’a pas abouti. Réessayez : les autres sont conservées.";
  const LIMIT = "Votre connexion IA a atteint sa limite d’utilisation. Réessayez plus tard : ce qui est déjà analysé reste enregistré.";

  test("all states, both themes, both sizes", async ({ page }) => {
    fs.mkdirSync(dir!, { recursive: true });
    const real = await realShots(page);
    fs.writeFileSync(path.join(dir!, "views.json"), JSON.stringify(real, null, 1));
    const madeUp: Shot[] = [
      { name: "made-up-classify", source: "activity", id: ids.listening, question: "k1", real: false },
      { name: "made-up-order", source: "activity", id: ids.listening, question: "o1", real: false },
      { name: "made-up-needs-review", source: "activity", id: ids.reading, question: "r3", real: false },
      { name: "made-up-heard", source: "activity", id: ids.heard, question: "h1", real: false },
    ];
    // The state shots use one whole attempt, the real exam where it has every reply.
    const anchor = real.find((shot) => shot.name.includes("readingexam")) ?? real.find((shot) => shot.name.includes("choice")) ?? madeUp[0];
    const allIdle: Change = (view) =>
      setStates(view, Object.fromEntries(view.questions.filter((question) => question.state === "ready").map((question) => [question.questionId, { state: "idle" as const, analysis: null }])));
    const stateShots: { name: string; change: Change; at?: "top" | "question" }[] = [
      { name: "before-click", change: allIdle, at: "top" },
      {
        name: "loading",
        change: (view) => {
          const list = view.questions.filter((question) => question.state === "ready" && question.questionId !== anchor.question);
          return {
            ...setStates(view, Object.fromEntries(list.slice(4).map((question, index) => [question.questionId, { state: index < 3 ? ("running" as const) : ("queued" as const), analysis: null }]))),
            working: true,
          };
        },
        at: "top",
      },
      {
        name: "loading-question",
        change: (view) => ({ ...setStates(view, { [anchor.question]: { state: "running" as const, analysis: null } }), working: true }),
        at: "question",
      },
      { name: "failed-question", change: (view) => setStates(view, { [anchor.question]: { state: "failed" as const, message: FAILED, analysis: null } }), at: "question" },
      {
        name: "limit",
        change: (view) => ({ ...setStates(view, { [anchor.question]: { state: "failed" as const, message: LIMIT, analysis: null } }), ended: { kind: "limit" as const, message: LIMIT } }),
        at: "top",
      },
      { name: "reopened", change: (view) => view, at: "top" },
    ];
    for (const theme of ["light", "dark"] as const)
      for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(size);
        const shoot = async (name: string) => {
          await page.mouse.move(0, 0);
          await settle(page, theme).catch(() => undefined);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0);
          await page.screenshot({ path: path.join(dir!, `${name}-${size.width}-${theme}.png`) });
        };
        for (const shot of [...real, ...madeUp]) {
          await page.unrouteAll({ behavior: "ignoreErrors" });
          await withEngine(page);
          await open(page, shot.id, theme, "", shot.source);
          const panel = card(page, shot.question).locator('[data-analysis-state="ready"]');
          await panel.waitFor();
          await panel.evaluate((node) => node.scrollIntoView({ block: "start" }));
          await page.evaluate(() => scrollBy(0, -72));
          await shoot(shot.name);
        }
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await page.addInitScript((theme) => {
          localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
        }, theme);
        await page.goto("/design/quiz?mode=practice-batch&results=mixed");
        await expect(page.locator("[data-results-analysis]")).toBeVisible();
        await shoot("results-before-click");
        for (const state of stateShots) {
          await page.unrouteAll({ behavior: "ignoreErrors" });
          await withEngine(page, state.change);
          await open(page, anchor.id, theme, "", anchor.source);
          await page.waitForTimeout(300);
          if (state.at === "question") await card(page, anchor.question).evaluate((node) => node.scrollIntoView({ block: "start" }));
          await shoot(state.name);
        }
      }
  });
});
