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
 * isolated database: the orange wash and glass panels, the task panel's aids, the accent keys
 * docked under the text, and « Mon évaluation » as a marked copy with a column beside it (the
 * user's pick, take A). No AI: the aids are routed replies, the attempts are stored rows.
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

test("one head over the orange wash, no eyebrows, and the tool strip names its tools", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator(".page-wash[data-skill=writing]")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: "Signaler des retards de bus" })).toBeVisible();
  for (const eyebrow of ["VOTRE ATELIER D’ÉCRITURE", "VOTRE MISSION", "LA SITUATION", "ATELIER D’ÉCRITURE"])
    await expect(page.getByText(eyebrow, { exact: true })).toHaveCount(0);
  const strip = page.getByRole("tablist", { name: "Aides de rédaction" });
  await expect(strip.getByRole("tab")).toHaveCount(5);
  for (const name of ["Consigne", "Idées", "Plan", "Exemple", "Formules"]) {
    await strip.getByRole("tab", { name, exact: true }).hover();
    await expect(page.getByRole("tooltip")).toHaveText(name);
  }
  // The aid tiles open their tab.
  await page.getByRole("button", { name: "Ouvrir l’aide : Idées", exact: true }).click();
  await expect(strip.getByRole("tab", { name: "Idées", exact: true })).toHaveAttribute("aria-selected", "true");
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

test("« Mon évaluation »: the copy leads, the column shows the marks and the correction in view", async ({ page }) => {
  await open(page);
  await evaluation(page);
  const side = page.getByRole("complementary", { name: "Votre bilan" });
  await expect(side.getByRole("heading", { name: "Niveau estimé B2" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Votre texte, annoté" })).toBeVisible();
  await side.getByRole("button", { name: /^Organisation : 16 sur 20/ }).click();
  await expect(side.getByText("Le critère est atteint dans l’ensemble.").first()).toBeVisible();
  await side.getByRole("button", { name: "Voir la correction 1", exact: true }).click();
  await expect(side.getByText("Le nom rendez-vous est masculin.")).toBeVisible();
  await side.getByRole("button", { name: "Appliquer dans l’atelier", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Réécrire cette version" })).toHaveValue(/un rendez-vous/);
  await page.getByRole("tab", { name: "Version améliorée", exact: true }).click();
  await expect(page.getByText(/je souhaiterais un rendez-vous au sujet/)).toBeVisible();
});

for (const theme of ["light", "dark"] as const) {
  test(`the workshop holds the design language (${theme})`, async ({ page }) => {
    await open(page, theme);
    await expectConformance(page, [ROOT], [
      { name: "writing" },
      { name: "idées", open: async (p) => p.getByRole("tab", { name: "Idées", exact: true }).click() },
      {
        name: "idées generated",
        open: async (p) => {
          await p.getByRole("button", { name: "Générer des idées", exact: true }).click();
          await expect(p.getByText("Décrivez les retards.", { exact: true }).first()).toBeVisible();
        },
      },
      { name: "évaluation", open: (p) => evaluation(p) },
      { name: "a criterion open", open: async (p) => p.getByRole("button", { name: /^Registre et destinataire :/ }).click() },
      { name: "a correction open", open: async (p) => p.getByRole("button", { name: "Voir la correction 2", exact: true }).click() },
      {
        name: "history open",
        open: async (p) => {
          await p.getByRole("tab", { name: "Rédiger", exact: true }).click();
          await p.getByRole("region", { name: "Historique de vos essais" }).locator("button[aria-expanded]").first().click();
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
