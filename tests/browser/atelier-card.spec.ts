// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { openAtelier } from "./atelier-page";

/**
 * The workshop question card (the user, 21 Dec 2026: « the top portion its plain … hover is not
 * working »): its own icon, the goal in a strip, a face for whoever speaks, a mission told as a
 * conversation, and every French word on it answering to the pointer. Prepared answers, no AI.
 */
const SHOTS = process.env.FRENCHPREP_CARD_SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.mouse.move(2, 2);
  await page.waitForTimeout(500);
  await page.locator("[data-atelier]").screenshot({ path: `${SHOTS}/${name}.png`, animations: "disabled" });
};
const OPTIONS = ["Vous pouvez recruter dès aujourd’hui ; je vous envoie le formulaire.", "Vous pouvez vous former dès aujourd’hui ; je vous envoie le formulaire.", "Vous pouvez postuler dès aujourd’hui ; je vous envoie le formulaire."];
const RESULT = "Vous pouvez postuler dès aujourd’hui ; je vous envoie le formulaire et j’ajoute votre dossier à la sélection.";
const talk = (id: string, label: string, text: string, done = false) => ({
  id, point: "p0", label, text,
  moves: [{ kind: "choice", ask: "Que répondez-vous ?", options: OPTIONS, ...(done ? { correct: 2, why: "Vous présentez votre candidature et Laure accepte de l’ajouter à la sélection." } : {}) }],
  ...(done ? { result: RESULT } : {}),
});
const START = "Obtenir une place dans la formation et faire accepter le dossier de Dylan.";
const LINES = ["Le dossier est presque complet, mais je ne vois pas encore de candidature officielle.", "Très bien. Votre expérience correspond-elle au poste ?", "Et quel salaire demandez-vous ?"];
const mission = (done: number) => ({ play: { start: START, steps: LINES.map((line, i) => talk(`p${i + 1}`, "Laure", line, i < done)) } });
const play = (exercise: object) => exercise as Record<string, unknown>;

test("a mission reads as a conversation, and an answer joins it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await openAtelier(page, { skill: "vocabulary", exercise: mission(1), answered: ["p1.0"], onPlay: ({ answer }) => ({ exercise: mission(2), right: answer === "2" }) });
  const card = page.getByRole("article", { name: "Mission à débloquer" }).or(page.locator("[data-atelier] article")).first();
  await expect(card).toContainText("Votre mission");
  await expect(card).toContainText(START);
  // The exchange before stays above the line to answer, both with Laure's face, the reply on the learner's side.
  await expect(card).toContainText(LINES[0]);
  await expect(card.locator("[data-reply]")).toHaveCount(1);
  await expect(card).toContainText(LINES[1]);
  await shot(page, "mission-asked");
  await card.getByRole("radio").nth(0).click();
  await expect(card).toContainText("À revoir");
  // Marked at once, heard at once.
  const sounds = () => page.evaluate(() => (window as unknown as { __frenchpaceSounds?: string[] }).__frenchpaceSounds ?? []);
  expect(await sounds()).toContain("wrong");
  await expect(card.locator("[data-reply]")).toHaveCount(2);
  await shot(page, "mission-answered");
  // Answered rows can't be changed, and their words can still be looked up.
  await expect(card.getByRole("radio").nth(1)).toBeDisabled();
  const word = card.getByRole("radio").nth(2).locator(".interactive-word", { hasText: "formulaire" });
  await word.hover();
  await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible();
  await word.click({ force: true });
  await expect(page.getByRole("dialog", { name: /Actions pour .*formulaire/ })).toBeVisible();
});

test("every French word at the top of the card answers to the pointer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await openAtelier(page, { skill: "vocabulary", exercise: mission(0), answered: [], onPlay: undefined });
  await page.getByRole("button", { name: /^Jouer : / }).click();
  const card = page.locator("[data-atelier] article").first();
  // How to play, the goal, and what Laure says.
  for (const text of ["réplique", "formation", "candidature"]) {
    const word = card.locator(".interactive-word", { hasText: text }).first();
    await whenHydrated(word);
    await word.hover();
    await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible();
    await page.mouse.move(2, 2);
    await expect(page.locator(".interactive-word-hover-tooltip")).toHaveCount(0);
  }
  await card.locator(".interactive-word", { hasText: "formation" }).first().click();
  await expect(page.getByRole("dialog", { name: /Actions pour .*formation/ })).toBeVisible();
});

test("a long mission folds its start, and stays inside a phone in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 1100 });
  await openAtelier(page, { skill: "vocabulary", exercise: mission(2), answered: ["p1.0", "p2.0"] });
  const card = page.locator("[data-atelier] article").first();
  const start = card.locator("details", { hasText: "Le début de la conversation" });
  await expect(start).not.toHaveAttribute("open");
  await expect(card).toContainText(LINES[2]);
  await start.locator("summary").click();
  await expect(start.getByText(LINES[0].split(",")[0])).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await shot(page, "mission-phone");
  await page.setViewportSize({ width: 1440, height: 1200 });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await shot(page, "mission-dark");
});

const choice = (ask: string, options: string[], done = false) => ({ kind: "choice", ask, options, ...(done ? { correct: 0, why: "La phrase le montre." } : {}) });
const GAMES: [string, "grammar" | "vocabulary", object][] = [
  ["temoins", "grammar", { start: "Agathe | Bilal", steps: [
    { id: "p1", point: "p0", text: "Quand je suis arrivée, ils parlaient.", result: "Quand je suis arrivée, ils parlaient.", moves: [choice("Qui peut dire cela ?", ["Agathe", "Bilal"], true)] },
    { id: "p2", point: "p0", text: "Ils ont parlé pendant deux heures.", moves: [choice("Qui peut dire cela ?", ["Agathe", "Bilal"])] },
  ] }],
  ["enquete", "grammar", { steps: [
    { id: "p1", point: "p0", label: "Indice 1 : déposition de Céline", text: "Je rangeais la cuisine.", result: "Céline était encore dans la cuisine.", moves: [choice("Qu’est-ce que cela prouve ?", ["Elle était là.", "Elle est partie."], true)] },
    { id: "p2", point: "p0", label: "Indice 2 : déposition de Brice", text: "J’avais déjà fermé la porte.", moves: [choice("Qu’est-ce que cela prouve ?", ["La porte était fermée avant.", "Il ferme la porte ensuite."])] },
  ] }],
  ["sans-le-mot", "vocabulary", { steps: [
    { id: "p1", point: "p0", label: "Brice", text: "On le signe avant de commencer un travail. Il dit combien on gagne.", moves: [{ kind: "type", ask: "De quoi parle Brice ?", choices: ["un contrat", "un entretien", "un salaire"] }] },
  ] }],
  ["phrase-grandit", "vocabulary", { start: "Dylan cherche un travail.", steps: [
    { id: "p1", point: "p0", text: "Dylan cherche un travail ___.", moves: [choice("Dites pourquoi.", ["parce qu’il veut gagner un salaire", "bien qu’il gagne un salaire"])] },
  ] }],
  ["film", "grammar", { lanes: ["Le décor, en cours", "Ce qui arrive"], steps: [
    { id: "p1", point: "p0", text: "Il ___ (pleuvoir) depuis le matin.", moves: [choice("Où va ce plan ?", ["Le décor, en cours", "Ce qui arrive"])] },
  ] }],
];
for (const [game, skill, turns] of GAMES)
  test(`the card's new top on « ${game} »`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1100 });
    const two = game === "temoins" || game === "enquete";
    await openAtelier(page, { skill, exercise: play({ game, play: turns }), answered: two ? ["p1.0"] : [] });
    if (!two) await page.getByRole("button", { name: /^Jouer/ }).click();
    const card = page.locator("[data-atelier] article").first();
    await expect(card.locator("[data-icon-mark]").first()).toBeVisible();
    await shot(page, `game-${game}`);
    expect(await card.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  });

test("a round's opening card: its title, its facts and its text all answer to the pointer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await openAtelier(page, { skill: "vocabulary", exercise: mission(3), answered: ["p1.0", "p2.0", "p3.0"] });
  const card = page.getByRole("article", { name: "Manche 3" }).or(page.locator("[data-atelier] [aria-label='Manche 3']")).first();
  await expect(card.getByRole("heading", { name: "De mémoire" })).toBeVisible();
  for (const text of ["Manche", "mémoire", "nouvelles", "règle", "revient"]) {
    const word = card.locator(".interactive-word", { hasText: text }).first();
    await whenHydrated(word);
    await word.hover();
    await expect(page.locator(".interactive-word-hover-tooltip"), text).toBeVisible();
    await page.mouse.move(2, 2);
    await expect(page.locator(".interactive-word-hover-tooltip")).toHaveCount(0);
  }
  await shot(page, "round-opening");
});

test("the writing example can be replaced by another, in its own tab", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1500 });
  let asked = 0;
  await openAtelier(page, {
    skill: "vocabulary",
    exercise: mission(3),
    answered: ["p1.0", "p2.0", "p3.0", "u1.0", "u2.0"],
    onExample: ({ provider }) => {
      if (!provider) return "Je voudrais postuler à une formation. Je lirai le contrat avant de signer.";
      asked += 1;
      return "Mon frère cherche un poste dans un hôtel. Il prépare son entretien avec une amie.";
    },
  });
  await page.getByRole("button", { name: "Passer à l’écriture" }).click();
  await page.getByRole("tab", { name: "Exemple" }).click();
  const example = page.getByRole("region", { name: "Un exemple possible" });
  await expect(example).toContainText("Je voudrais postuler");
  expect(asked).toBe(0);
  await example.getByRole("button", { name: "Un autre exemple" }).click();
  await expect(example).toContainText("Mon frère cherche un poste");
  await expect(example).not.toContainText("Je voudrais postuler");
  expect(asked).toBe(1);
  await shot(page, "writing-example");
});
