// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { openAtelier } from "./atelier-page";

/**
 * After the rounds (the user, 21 Dec 2026): the missed questions come back until each is right, and
 * under the writing page the checks, the correction and the example take turns. Prepared answers, no AI.
 */
const SHOTS = process.env.FRENCHPREP_CARD_SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.mouse.move(2, 2);
  await page.waitForTimeout(500);
  await page.locator("[data-atelier]").screenshot({ path: `${SHOTS}/${name}.png`, animations: "disabled" });
};
const question = (id: string, text: string, options: string[]) => ({ id, point: "p0", text, result: text.replace("___", options[0]), moves: [{ kind: "choice", ask: "Quel mot convient ?", options, correct: 0, why: "La phrase parle d’un accord écrit." }] });
const first = question("p1", "Dylan signe son ___ avant de commencer.", ["contrat", "salaire", "entretien"]);
const second = question("p2", "Nadia veut ___ à ce poste.", ["postuler", "recruter", "former"]);
const exercise = { play: { start: "Obtenir une place.", steps: [first, second] } };
const theme = (page: Page, name: string) => page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" })), name);

test("only the missed questions come back, in a new order, until each is right", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  const sent: { key: string; answer: string }[] = [];
  await openAtelier(page, { skill: "vocabulary", exercise, answered: ["u1.0", "u2.0"], missed: ["p1.0", "p2.0"], onRetry: (body) => (sent.push({ key: body.key, answer: body.answer }), body.answer === "0") });
  await expect(page.getByRole("button", { name: "Reprendre mes 2 erreurs" })).toBeVisible();
  await shot(page, "again-review");
  const tops = await page.getByRole("list", { name: "Les trois manches" }).getByRole("button").evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)));
  expect(new Set(tops).size, "the six steps share one line").toBe(1);
  await page.getByRole("button", { name: "Reprendre mes 2 erreurs" }).click();
  const card = page.getByRole("article", { name: "Reprendre mes erreurs" });
  const choices = card.getByRole("radio");
  await expect(card).toContainText("Dylan signe son");
  const shown = await choices.allTextContents();
  expect(shown.findIndex((text) => text.includes("contrat"))).not.toBe(0);
  // Nothing says which one is right before it is answered.
  await expect(card).not.toContainText("La phrase parle");
  await shot(page, "again-asked");
  // Missed again: it says why, then waits its turn at the end of the line.
  await choices.filter({ hasText: "salaire" }).click();
  await expect(card).toContainText("À revoir");
  await expect(card).toContainText("La phrase parle d’un accord écrit.");
  await shot(page, "again-wrong");
  await card.getByRole("button", { name: "Continuer" }).click();
  await expect(card).toContainText("Nadia veut");
  await choices.filter({ hasText: "postuler" }).click();
  await expect(card).toContainText("Juste");
  await card.getByRole("button", { name: "Continuer" }).click();
  await expect(card).toContainText("Dylan signe son");
  await expect(card.getByRole("img", { name: "1 sur 2 corrigées" })).toBeVisible();
  await choices.filter({ hasText: "contrat" }).click();
  await card.getByRole("button", { name: "Passer à l’écriture" }).click();
  await expect(page.getByRole("textbox", { name: "Vos phrases" })).toBeVisible();
  // The server is told the choice by its first place, whatever the order on screen.
  expect(sent).toEqual([{ key: "p1.0", answer: "1" }, { key: "p2.0", answer: "0" }, { key: "p1.0", answer: "0" }]);
  // Coming back, there is nothing left to do.
  await page.getByRole("button", { name: "Reprendre" }).click();
  await expect(page.getByRole("heading", { name: "Tout est corrigé" })).toBeVisible();
});

test("a reload keeps what was put right; the round can be skipped, and is absent without a mistake", async ({ page }) => {
  await openAtelier(page, { skill: "vocabulary", exercise, answered: ["u1.0", "u2.0"], missed: ["p1.0", "p2.0"], onRetry: (body) => body.answer === "0" });
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.getByRole("button", { name: "Reprendre mes 2 erreurs" }).click();
  await shot(page, "again-phone");
  const card = page.getByRole("article", { name: "Reprendre mes erreurs" });
  await card.getByRole("radio").filter({ hasText: "contrat" }).click();
  await expect(card).toContainText("Juste");
  await page.reload();
  await expect(card).toContainText("Nadia veut");
  await page.getByRole("button", { name: /^Revoir/u }).click();
  await page.getByRole("button", { name: "Passer à l’écriture" }).click();
  await expect(page.getByRole("textbox", { name: "Vos phrases" })).toBeVisible();

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await openAtelier(page, { skill: "vocabulary", exercise, answered: ["p1.0", "p2.0", "u1.0", "u2.0"] });
  await expect(page.getByRole("button", { name: "Passer à l’écriture" })).toBeVisible();
  await expect(page.locator("[data-atelier]").getByRole("button", { name: /Reprendre/u })).toHaveCount(0);
});

const TEXT = "Je voudrais postuler à une formation en gestion, car j'ai une experience professionnelle dans le commerce. Je lirai le contrat avant de confirme ma place.";
const REVIEW = {
  verdict: "almost",
  corrected: "Je voudrais postuler à une formation en gestion, car j’ai une expérience professionnelle dans le commerce. Je lirai le contrat avant de confirmer ma place.",
  notes: ["Tu as écrit experience ; il faut écrire expérience, avec un accent.", "Tu as écrit avant de confirme ; après de, utilise l’infinitif : confirmer."],
};
for (const [look, width] of [["light", 1440], ["dark", 1440], ["light", 390]] as const)
  test(`the correction is marked in the learner's text and stays while they rewrite: ${look} ${width}`, async ({ page }) => {
    await theme(page, look);
    await page.setViewportSize({ width, height: 1200 });
    await openAtelier(page, { skill: "vocabulary", exercise, answered: ["p1.0", "p2.0", "u1.0", "u2.0"], onReview: () => REVIEW, onProduction: () => true, onExample: () => "Je veux postuler. Je lirai le contrat." });
    await page.getByRole("button", { name: "Passer à l’écriture" }).click();
    const help = page.getByRole("tabpanel");
    await expect(help).toContainText("Avant de corriger");
    await shot(page, `write-check-${look}-${width}`);
    const paper = page.getByRole("textbox", { name: "Vos phrases" });
    await whenHydrated(paper);
    await paper.fill(TEXT);
    await page.getByRole("button", { name: "Corriger mes phrases" }).click();
    // Its tab opens by itself, with only the two mistakes marked: another apostrophe is not one.
    await expect(page.getByRole("tab", { name: "Correction" })).toHaveAttribute("aria-selected", "true");
    await expect(help.locator("del")).toHaveText(["experience", "confirme"]);
    await expect(help.locator("ins")).toHaveText(["expérience", "confirmer"]);
    await expect(help).toContainText("2 points à corriger");
    for (const name of ["Vérifier", "Correction", "Exemple"]) await expect(page.getByRole("tab", { name })).toBeInViewport({ ratio: 1 });
    await shot(page, `write-correction-${look}-${width}`);
    // Rewriting, the saves and a reload all leave it there.
    await paper.fill(TEXT.replace("experience", "expérience"));
    await expect(page.getByText("Enregistré", { exact: true })).toHaveCount(1);
    await expect(help.locator("del")).toHaveText(["experience", "confirme"]);
    await expect(page.getByRole("button", { name: "Corriger à nouveau" })).toBeEnabled();
    await page.reload();
    await expect(help.locator("del")).toHaveText(["experience", "confirme"]);
    await page.getByRole("tab", { name: "Exemple" }).click();
    await expect(help).toContainText("Je lirai le contrat.");
    await expect(help.locator("del")).toHaveCount(0);
    await shot(page, `write-example-${look}-${width}`);
    expect(await page.locator("[data-atelier]").evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  });
