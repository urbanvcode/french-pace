// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { prepare, settle } from "./activites-fixture";
import { measureTextContrast } from "./text-contrast";
import { expectConformance } from "./design-conformance";

/**
 * The writing workshop (12.5) on the real route, on a real prompt and two real attempts in the
 * isolated database: the orange wash, the text beside its one panel (23 Dec 2026), the accent
 * keys, « Mon évaluation » on the same two sides, and the tries. No AI: the aids are routed replies, the attempts are stored rows.
 * Set FRENCHPREP_WRITING_SHOTS to a folder to keep a shot of every width and theme.
 */
const ROOT = "[data-writing-workshop]";
const SHOTS = process.env.FRENCHPREP_WRITING_SHOTS;
let promptId = "";

const feedback = (score: number, level: string) => ({
  schemaVersion: 2,
  estimatedCefr: level,
  estimatedNclc: 6,
  scoreGrammar: score,
  scoreVocabulary: score,
  scoreCoherence: score,
  taskAchievement: "La demande est traitée.",
  summary: "Une lettre claire et bien construite ; quelques accords à revoir.",
  criteria: Object.fromEntries(
    ["task", "register", "coherence", "vocabulary", "accuracy"].map((key, index) => [
      key,
      { score: 14 + index, explanation: "Le critère est atteint dans l’ensemble.", evidence: "je vous écris" },
    ]),
  ),
  requirements: [
    { requirement: "Décrire la situation", status: "met", evidence: "les retards de la ligne 12" },
    { requirement: "Demander une solution", status: "partial", evidence: "pouvez-vous" },
  ],
  corrections: [
    { original: "une rendez-vous", corrected: "un rendez-vous", explanation: "Le nom rendez-vous est masculin.", kind: "error" },
    { original: "Je veux", corrected: "Je souhaiterais", explanation: "Le conditionnel rend la demande plus polie.", kind: "suggestion" },
  ],
  connectorAudit: "Les connecteurs relient bien les idées.",
  nextSteps: ["Relisez les accords.", "Variez les connecteurs."],
  rewrite: "Madame, Monsieur, je souhaiterais un rendez-vous au sujet des retards de la ligne 12.",
  length: { count: 64, min: 60, max: 120, status: "within" },
});
const source =
  "Madame, Monsieur, je vous écris au sujet des retards de la ligne 12. Je veux une rendez-vous pour en parler, car ces retards me font arriver en retard au travail chaque semaine. Pouvez-vous me proposer une solution ? Cordialement.";

test.beforeAll(async () => {
  const prompt = await db.writingPrompt.create({
    data: {
      promptType: "tcf_task1",
      title: "Signaler des retards de bus",
      instructions:
        "Vous écrivez au service des transports de votre ville pour signaler des retards répétés sur votre ligne de bus.\n- Décrivez la situation\n- Demandez une solution",
      englishInstructions: "You write to report repeated bus delays and ask for a solution.",
      examType: "tcf",
      generated: true,
      minWords: 60,
      maxWords: 120,
      suggestedWords: 90,
      targetCefr: "B1",
    },
  });
  promptId = prompt.id;
  for (const [index, [score, level]] of ([[62, "B1"], [74, "B2"]] as const).entries())
    await db.writingSubmission.create({
      data: {
        promptId,
        userText: source,
        wordCount: 40,
        estimatedCefr: level,
        estimatedNclc: 6,
        scoreGrammar: score,
        scoreVocabulary: score,
        scoreCoherence: score,
        feedbackJson: JSON.stringify(feedback(score, level)),
        submittedAt: new Date(Date.now() - (2 - index) * 3_600_000),
      },
    });
});
test.afterAll(async () => {
  if (promptId) {
    await db.writingSubmission.deleteMany({ where: { promptId } }).catch(() => {});
    await db.writingPrompt.delete({ where: { id: promptId } }).catch(() => {});
  }
  await db.$disconnect();
});

const idea = {
  title: "Des pistes",
  content: "1. Décrivez les retards.\n2. Demandez une solution.",
  tips: ["Restez poli."],
  plan: [],
  formulas: [],
  structures: [],
  ideas: [{ title: "Les retards", proposal: "Décrivez les retards.", benefit: "Le lecteur comprend.", example: "Depuis lundi, le bus arrive en retard." }],
  analysis: { connectors: [], importantWords: [], languageChoices: [] },
};

async function open(page: Page, theme: "light" | "dark" = "light", width = 1440) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await prepare(page, theme);
  await page.route("**/api/writing/assist**", async (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { versions: [] } })
      : route.fulfill({
          json: { id: "idea-1", action: "ideas", sourceText: "", provider: "test", createdAt: new Date().toISOString(), result: idea },
        }),
  );
  await page.route("**/api/writing", (route) => route.fulfill({ status: 500, json: { error: "No AI in browser checks" } }));
  await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
  const response = await page.goto(`/writing?prompt=${promptId}`);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("textbox", { name: "Votre réponse", exact: true })).toBeEnabled();
  await whenHydrated(page.getByRole("tab", { name: "Mon évaluation", exact: true }));
  await settle(page);
  return errors;
}
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
};
const evaluation = (page: Page) => page.getByRole("tab", { name: "Mon évaluation", exact: true }).click();

const panelOf = (page: Page) => page.getByRole("complementary", { name: "Consigne et aides de rédaction" });

test("one head over the orange wash, no eyebrows, and the panel names its five sections", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator(".page-wash[data-skill=writing]")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: "Signaler des retards de bus" })).toBeVisible();
  for (const eyebrow of ["VOTRE ATELIER D’ÉCRITURE", "VOTRE MISSION", "LA SITUATION", "ATELIER D’ÉCRITURE"])
    await expect(page.getByText(eyebrow, { exact: true })).toHaveCount(0);
  const doors = panelOf(page).getByRole("list", { name: "Consigne et aides de rédaction" });
  await expect(doors.getByRole("button")).toHaveText(["Consigne", "Idées", "Plan", "Exemple", "Formules"]);
  await doors.getByRole("button", { name: "Idées", exact: true }).click();
  await expect(doors.getByRole("button", { name: "Idées", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(panelOf(page).getByRole("button", { name: "Préparer les quatre", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("accent keys: typing a letter then its accent replaces it, and capitals switch on", async ({ page }) => {
  await open(page);
  const editor = page.getByRole("textbox", { name: "Votre réponse", exact: true });
  await editor.fill("");
  await editor.pressSequentially("ecole e");
  const keys = page.getByRole("group", { name: "Caractères accentués" });
  await keys.getByRole("button", { name: "Insérer é", exact: true }).click();
  await expect(editor).toHaveValue("ecole é");
  await editor.press("End");
  await editor.pressSequentially(" a");
  await keys.getByRole("button", { name: "Majuscules", exact: true }).click();
  await keys.getByRole("button", { name: "Insérer À", exact: true }).click();
  // The typed « a » was lowercase, so the accent keeps that: « à ».
  await expect(editor).toHaveValue("ecole é à");
  await editor.press("End");
  await editor.pressSequentially(" ");
  await keys.getByRole("button", { name: "Insérer Ç", exact: true }).click();
  await expect(editor).toHaveValue("ecole é à Ç");
});

test("« Mon évaluation »: the marked text, the marks, a correction applied to a copy, and the better version", async ({ page }) => {
  await open(page);
  await evaluation(page);
  const side = page.getByRole("complementary", { name: "Votre bilan" });
  const door = (name: string) => side.getByRole("list", { name: "Votre bilan" }).getByRole("button", { name }).click();
  await expect(side.getByRole("group", { name: /^\d+ sur 100, niveau estimé B2$/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Votre texte, annoté" })).toBeVisible();
  await side.getByRole("button", { name: /^Organisation : 16 sur 20/ }).click();
  await expect(side.getByText("Le critère est atteint dans l’ensemble.").first()).toBeVisible();
  // A mark in the text opens its own correction in the panel.
  await page.getByRole("button", { name: "Voir le point 2 : Je veux", exact: true }).click();
  await expect(side.getByText("Le conditionnel rend la demande plus polie.")).toBeVisible();
  await side.getByRole("button", { name: "Voir la correction 1", exact: true }).click();
  await expect(side.getByText("Le nom rendez-vous est masculin.")).toBeVisible();
  await side.getByRole("button", { name: "Corriger", exact: true }).click();
  await expect(side.getByRole("button", { name: "Corrigé", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Réécrire", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Réécrire cette version" })).toHaveValue(/un rendez-vous/);
  await page.getByRole("button", { name: "Le texte envoyé", exact: true }).click();
  await door("Mieux dit");
  await expect(side.getByText(/souhaiterais/).first()).toBeVisible();
  await door("Consigne");
  await expect(side.getByRole("heading", { name: "1 point sur 2" })).toBeVisible();
  await expect(side.getByText("Relisez les accords.")).toBeVisible();
});

test("« Essais »: another try opens, two are compared, one is deleted after a yes", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "2 essais", exact: true }).click();
  const side = page.getByRole("complementary", { name: "Votre bilan" });
  await side.getByRole("button", { name: "Voir l’essai 1", exact: true }).click();
  await expect(side.getByRole("button", { name: "Voir l’essai 1", exact: true })).toHaveAttribute("aria-current", "true");
  await side.getByRole("button", { name: "Comparer", exact: true }).click();
  await expect(side.getByRole("group", { name: "Ce qui a changé" })).toContainText("Organisation");
  let deleted = "";
  await page.route("**/api/writing/submissions/**", (route) => { deleted = route.request().method(); return route.fulfill({ json: { ok: true } }); });
  await side.getByRole("button", { name: "Reprendre ou supprimer l’essai 1", exact: true }).click();
  await page.getByRole("menuitem", { name: "Supprimer", exact: true }).click();
  await page.getByRole("button", { name: "Supprimer l’essai", exact: true }).click();
  await expect(side.getByRole("button", { name: /^Voir l’essai/ })).toHaveCount(1);
  expect(deleted).toBe("DELETE");
  await side.getByRole("button", { name: /^Reprendre ou supprimer/ }).click();
  await page.getByRole("menuitem", { name: "Reprendre ce texte", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Votre réponse", exact: true })).toHaveValue(source);
});

for (const theme of ["light", "dark"] as const) {
  test(`the workshop holds the design language (${theme})`, async ({ page }) => {
    await open(page, theme);
    await expectConformance(page, [ROOT], [
      { name: "writing" },
      { name: "idées", open: async (p) => panelOf(p).getByRole("button", { name: "Idées", exact: true }).click() },
      {
        name: "idées generated",
        open: async (p) => {
          await p.getByRole("button", { name: "Préparer", exact: true }).click();
          await expect(panelOf(p).getByText("Décrivez les retards.").first()).toBeVisible();
        },
      },
      { name: "évaluation", open: (p) => evaluation(p) },
      { name: "a criterion open", open: async (p) => p.getByRole("button", { name: /^Registre et destinataire :/ }).click() },
      { name: "a correction open", open: async (p) => p.getByRole("button", { name: "Voir le point 2 : Je veux", exact: true }).click() },
      {
        name: "tries compared",
        open: async (p) => {
          await p.keyboard.press("Escape");
          await p.getByRole("button", { name: "2 essais", exact: true }).click();
          await p.getByRole("button", { name: "Comparer", exact: true }).click();
        },
      },
    ]);
  });

  for (const width of [1440, 1024, 768, 664, 390])
    test(`text reads at 4.5 and nothing scrolls sideways (${theme}, ${width})`, async ({ page }) => {
      await open(page, theme, width);
      const readings = async () => (await measureTextContrast(page, [ROOT])).filter((r) => r.ratio < r.needs);
      let low = await readings();
      expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await shot(page, `${theme}-${width}-write`);
      await evaluation(page);
      await page.waitForTimeout(700);
      low = await readings();
      expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await shot(page, `${theme}-${width}-evaluation`);
    });
}

test("under reduced motion the screen looks finished and nothing runs while idle", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await evaluation(page);
  await page.waitForTimeout(400);
  const running = await page.evaluate(
    (root) =>
      document
        .querySelector(root)!
        .getAnimations({ subtree: true })
        .filter((a) => a.playState === "running" && (a.effect?.getComputedTiming().iterations ?? 1) === Infinity).length,
    ROOT,
  );
  expect(running).toBe(0);
});
