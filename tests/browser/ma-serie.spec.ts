// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../../src/lib/db";
import { addDays, localDate } from "../../src/lib/schedule/planner";
import type { Defi } from "../../src/lib/server/defi";
import { expect, test, type Page } from "./fixtures";
import { measureTextContrast } from "./text-contrast";

/**
 * Ma série (redesigned 22 Dec 2026) on the real page and the real server: what is won is celebrated once,
 * the Boucliers, the week's goal, the badges in their two views, the stamps, and the Défi du jour played through.
 */
const today = localDate();
const PREFIX = "serie-test-";
const WORDS = ["maison:house", "chien:dog", "éviter:to avoid", "remplir:to fill", "agir:to act", "moins:less", "chaise:chair", "loisir:leisure", "miel:honey", "nuage:cloud", "rivière:river", "un œuf:an egg", "fenêtre:window", "courage:courage"];

test.beforeEach(async () => {
  await db.practiceSession.deleteMany({ where: { OR: [{ id: "streak-game" }, { id: { startsWith: PREFIX } }, { kind: { contains: "defi" } }] } });
  await db.vocabularyItem.deleteMany({ where: { id: { startsWith: PREFIX } } });
  await db.vocabularyItem.createMany({
    data: WORDS.map((pair, index) => {
      const [french, english] = pair.split(":");
      return { id: `${PREFIX}${index}`, french, english, saved: true, partOfSpeech: "nom", contextSentence: `Voici ${french} dans une phrase simple.`, nextReviewDate: new Date() };
    }),
  });
  // Two days counted before yesterday, which was missed: a Bouclier can still protect it.
  for (const back of [3, 2])
    await db.practiceSession.create({
      data: { id: `${PREFIX}free-${back}`, kind: "free_french_log", reference: addDays(today, -back), questionsJson: "{}", metaJson: JSON.stringify({ date: addDays(today, -back), minutes: 30, title: "Radio", kind: "listen" }), durationSeconds: 1800, status: "completed", completedAt: new Date(`${addDays(today, -back)}T15:00:00`), createdAt: new Date(`${addDays(today, -back)}T15:00:00`) },
    });
  await db.practiceSession.create({
    data: { id: "streak-game", kind: "streak_game", questionsJson: "{}", status: "settings", metaJson: JSON.stringify({ launch: addDays(today, -5), autoApply: false }) },
  });
});

const moment = (page: Page) => page.getByRole("region", { name: /^Gagné/ });
async function open(page: Page, { theme = "light", width = 1400, keepNews = false } = {}) {
  await page.addInitScript((value) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
    localStorage.setItem("frenchprep:won-test", "1");
  }, theme);
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/serie");
  await expect(page.getByRole("region", { name: "Votre série" })).toBeVisible();
  if (!keepNews) {
    await expect(moment(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(moment(page)).toHaveCount(0);
  }
}

test("what is won is shown once, then kept with its day", async ({ page }) => {
  await open(page, { keepNews: true });
  const won = moment(page);
  await expect(won).toBeVisible();
  // First word, five in a day, one with œ, a Français libre session, and the first badge of words.
  for (const name of ["Première pousse", "Les cinq macarons", "L’œuf", "En liberté", "La lavande"]) await expect(won.getByText(name, { exact: true })).toBeVisible();
  await won.getByRole("button", { name: "Fermer" }).click();
  await expect(won).toHaveCount(0);
  const stamps = page.getByRole("region", { name: "Les petites victoires" });
  await expect(stamps.getByRole("button", { name: "Première pousse, gagné" })).toBeVisible();
  // A secret one shows neither its name nor its picture until it is won.
  await expect(stamps.getByRole("button", { name: "Surprise, pas encore gagné" })).toHaveCount(4);
  await expect(stamps).not.toContainText("Poisson d’avril");
  // Only the art of what is won is on the page; the rest is face down.
  await expect(stamps.locator('button:not([data-won]) img:not([src*="/back-"])')).toHaveCount(0);
  await expect(stamps.locator("button[data-won]:not(:has(img))")).toHaveCount(0);
  // A click opens it full size, like a badge; the arrows go on.
  await stamps.getByRole("button", { name: "Première pousse, gagné" }).click();
  await expect(page.getByRole("dialog", { name: "Première pousse" }).getByText(/^Gagné le /)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  // One still to win says what wins it, without its picture.
  await expect(page.getByRole("dialog", { name: "Coup de cœur" })).toContainText("Un premier mot favori.");
  await expect(page.getByRole("dialog", { name: "Coup de cœur" }).locator('li[data-now] img:not([src*="/back-"])')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(stamps.getByRole("button", { name: "Première pousse, gagné" })).toBeVisible();
  await expect(moment(page)).toHaveCount(0);
});

test("one thing won at a time opens over the stage before it", async ({ page }) => {
  let asked = 0;
  await page.route("**/api/streak/game?news", (route) => route.fulfill({ json: { news: asked++ ? [] : [{ id: "croissant" }, { id: "v-de-retour", tier: 3 }] } }));
  await open(page, { keepNews: true });
  const won = page.getByRole("region", { name: "Gagné : Le phénix" });
  await expect(won.getByText("Régularité · étape 3 sur 5")).toBeVisible();
  await expect(won.getByText("Encore 5 retours pour l’étape 4")).toBeVisible();
  await expect(won.getByText("1 sur 2")).toBeVisible();
  // The page under it stays in use, and nothing took the focus.
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await won.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByRole("region", { name: "Gagné : Le croissant du dimanche" })).toBeVisible();
  await moment(page).getByRole("button", { name: "Fermer" }).click();
  await expect(moment(page)).toHaveCount(0);
});

test("the band leaves by itself, and stays while it is pointed at", async ({ page }) => {
  let asked = 0;
  await page.route("**/api/streak/game?news", (route) => route.fulfill({ json: { news: asked++ ? [] : [{ id: "croissant" }] } }));
  await open(page, { keepNews: true });
  await expect(moment(page)).toBeVisible();
  await moment(page).hover();
  await page.waitForTimeout(8000);
  await expect(moment(page)).toBeVisible();
  await page.mouse.move(700, 100);
  await expect(moment(page)).toHaveCount(0, { timeout: 10_000 });
});

for (const [look, name] of [["travel", "Le voyage"], ["wall", "Le mur"]] as const)
  test(`« ${name} » takes the whole window, chosen and tried in Réglages`, async ({ page }) => {
    await page.route("**/api/streak/game?news", (route) => route.fulfill({ json: { news: [] } }));
    await page.goto("/settings?tab=appearance");
    const setting = page.locator("[data-won-look-setting]");
    await setting.getByRole("tab", { name }).click();
    expect(await page.evaluate(() => localStorage.getItem("frenchprep:won-look"))).toBe(look);
    await setting.getByRole("button", { name: "Essayer" }).click();
    const won = page.getByRole("dialog", { name: "Gagné : La bougie" });
    await expect(won.getByRole("heading", { name: "La bougie" })).toBeVisible();
    await expect(won.locator("[data-shelf]"), "the bottom row steps aside").toBeHidden();
    // A press before the badge is in its place only takes it there: this one goes on.
    await page.waitForTimeout(2200);
    await won.getByRole("button", { name: "Suivant" }).click();
    const stamp = page.getByRole("dialog", { name: "Gagné : Le perroquet" });
    await expect(stamp.getByRole("button", { name: "Continuer" })).toBeVisible();
    await stamp.getByRole("button", { name: "Continuer" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // An example counts for nothing.
    expect(await db.practiceSession.findUnique({ where: { id: "streak-game" } }).then((row) => row?.metaJson)).not.toContain("perroquet");
  });

test("it shows on whatever page it is won, after what the learner is doing", async ({ page }) => {
  await open(page);
  await page.goto("/vocabulary");
  await expect(page.locator("main h1").first()).toBeVisible();
  const field = page.locator('main input[type="search"], main input[type="text"], main input:not([type])').first();
  await field.fill("mai");
  // A word becomes a favourite, as a word card saves it: that wins « Coup de cœur ».
  await db.vocabularyItem.update({ where: { id: `${PREFIX}0` }, data: { favorite: true } });
  await page.evaluate(() => window.dispatchEvent(new Event("frenchprep:streak-check")));
  await page.waitForTimeout(3500);
  await expect(moment(page), "not while typing").toHaveCount(0);
  await field.fill("");
  await expect(page.getByRole("region", { name: "Gagné : Coup de cœur" })).toBeVisible();
  await page.getByRole("button", { name: "Voir dans Ma série" }).click();
  await expect(page).toHaveURL(/\/serie$/);
  await expect(page.getByRole("button", { name: "Coup de cœur, gagné" })).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(moment(page)).toHaveCount(0);
});

test("the day is celebrated as soon as an activity is validated, even with a step left in it", async ({ page }) => {
  await open(page);
  await page.goto("/vocabulary?mode=shortcuts");
  await expect(page.locator("main h1").first()).toBeVisible();
  // A workshop not finished, as an activity holds it.
  await page.evaluate(() => {
    const activity = document.createElement("section");
    activity.id = "activity-test";
    activity.innerHTML = "<div data-working></div>";
    document.body.append(activity);
    window.dispatchEvent(new CustomEvent("frenchprep:streak-secured", { detail: 4 }));
  });
  await page.waitForTimeout(3500);
  await expect(moment(page), "not in the middle of it").toHaveCount(0);
  await page.evaluate(() => document.getElementById("activity-test")!.setAttribute("data-validated", "true"));
  await expect(page.getByRole("region", { name: "Gagné : Série assurée !" })).toBeVisible();
});

test("closing the window before it shows loses nothing", async ({ page }) => {
  // Ma série is opened where nothing celebrates (an automated browser without the flag): it is won, but not shown.
  await page.goto("/serie");
  await expect(page.getByRole("button", { name: "Première pousse, gagné" })).toBeVisible();
  await open(page, { keepNews: true });
  await expect(moment(page).getByText("Première pousse", { exact: true })).toBeVisible();
});

test("a Bouclier mends a missed day, books one ahead and gives it back; the goal moves", async ({ page }) => {
  await open(page);
  const flame = page.getByRole("region", { name: "Votre série" });
  const day = (date: string) => flame.getByRole("button", { name: new RegExp(`^${new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} :`) });
  await expect(flame.getByRole("heading", { level: 1 })).toContainText("0");
  await day(addDays(today, -1)).click();
  await page.getByRole("button", { name: "Protéger ce jour" }).click();
  // The mended run is three days long, which wins the candle: shown at once.
  await expect(page.getByRole("region", { name: "Gagné : La bougie" })).toBeVisible();
  await moment(page).getByRole("button", { name: "Fermer" }).click();
  await expect(day(addDays(today, -1))).toHaveAttribute("aria-label", /Protégé par un Bouclier/);
  await expect(flame.getByRole("heading", { level: 1 })).toContainText("2");
  await expect(flame.getByText("4 Boucliers")).toBeVisible();
  await day(addDays(today, 1)).click();
  await page.getByRole("button", { name: "Réserver ce jour" }).click();
  await expect(day(addDays(today, 1))).toHaveAttribute("aria-label", /Réservé/);
  await expect(flame.getByText("3 Boucliers")).toBeVisible();
  await day(addDays(today, 1)).click();
  await page.getByRole("button", { name: "Annuler la réservation" }).click();
  await expect(flame.getByText("4 Boucliers")).toBeVisible();
  await flame.getByRole("button", { name: "Boucliers", exact: true }).click();
  await page.getByLabel("Protéger automatiquement").click();
  await expect(page.getByLabel("Protéger automatiquement")).toBeChecked();
  await page.keyboard.press("Escape");
  const week = page.getByRole("region", { name: "Objectif de la semaine" });
  await week.getByRole("button", { name: "Objectif", exact: true }).click();
  await page.getByRole("button", { name: "30 minutes de plus" }).click();
  await expect(page.getByText("Choisi par vous.")).toBeVisible();
  await page.getByRole("button", { name: "Suivre le programme" }).click();
  await expect(page.getByText("Tiré de votre programme.")).toBeVisible();
});

test("Ma série is in the menu, and a round button goes back to the Planifier", async ({ page }) => {
  await open(page);
  await expect(page.locator('[data-menu-row="/serie"]').first()).toHaveAttribute("aria-current", "page");
  await page.getByRole("region", { name: "Votre série" }).getByRole("link", { name: "Ouvrir le Planifier" }).click();
  await expect(page).toHaveURL(/\/schedule$/);
  await page.locator('[data-menu-row="/serie"]').first().click();
  await expect(page).toHaveURL(/\/serie$/);
  // Let the page finish: a request still running would save this test's game over the next one's.
  await expect(page.getByRole("region", { name: "Vos badges" })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.waitForLoadState("networkidle");
});

test("the badges: one story at a time, or all on the wall, and any of them full size", async ({ page }) => {
  await open(page);
  const badges = page.getByRole("region", { name: "Vos badges" });
  await expect(badges.getByRole("heading", { level: 2 }).first()).toContainText("sur 80");
  const tale = badges.getByRole("list", { name: "Les cinq étapes" });
  await expect(tale.getByRole("button")).toHaveCount(5);
  // A stage still to win is face down; only the next one lets its real picture rise.
  await expect(tale.locator('li:not([data-won]) img[src*="/back-"]')).toHaveCount(await tale.locator("li:not([data-won])").count());
  expect(await tale.locator('li:not([data-won]) img:not([src*="/back-"])').count()).toBeLessThanOrEqual(1);
  await expect(tale.locator("li[data-won] img")).toHaveCount(await tale.locator("li[data-won]").count());
  await badges.getByRole("tab", { name: "Tous", exact: true }).click();
  await badges.getByRole("button", { name: /^Travail et examens, \d+ sur 27$/ }).click();
  await badges.getByRole("button", { name: /^Mars\./ }).click();
  await expect(badges.getByRole("heading", { name: "Mars" })).toBeVisible();
  // A month keeps one poster: its five counts, not five times the same card.
  await expect(tale.getByRole("button")).toHaveCount(1);
  await badges.getByRole("tab", { name: "Le mur" }).click();
  const won = Number((await badges.getByRole("heading", { level: 2 }).first().innerText()).match(/\d+/)![0]);
  await expect(badges.getByRole("button", { name: /Voir en grand$/ })).toHaveCount(80);
  await expect(badges.getByRole("button", { name: /Voir en grand$/ }).filter({ hasNot: page.locator('img[src*="/back-"]') })).toHaveCount(won);
  await badges.getByRole("button", { name: /^Le phénix\./ }).hover();
  await expect(badges.getByRole("heading", { name: "Le phénix" })).toBeVisible();
  await badges.getByRole("button", { name: /^Le phénix\./ }).click();
  await expect(page.getByRole("dialog", { name: "Le phénix" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog", { name: "Le bouclier" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  // It always opens on the story, whatever was looked at last.
  await expect(badges.getByRole("tab", { name: "L’histoire" })).toHaveAttribute("aria-selected", "true");
});

/** Answers whatever is on the screen, rightly or not, until the result. */
async function play(page: Page, defi: Defi, right: boolean) {
  const game = page.getByRole("dialog", { name: "Défi du jour" });
  const end = game.getByRole("button", { name: "Terminer" });
  for (const round of defi.rounds.filter((item) => item.questions.length)) {
    if (await end.isVisible()) return;
    await game.getByRole("button", { name: `${round.title}. ${round.kind}. Commencer` }).click();
    if (round.id === "match") {
      for (const question of round.questions) {
        await game.getByRole("group", { name: "Mots" }).getByRole("button", { name: question.prompt, exact: true }).click();
        await game.getByRole("group", { name: "Sens" }).getByRole("button").nth(question.answer).click();
      }
      continue;
    }
    for (const question of round.questions) {
      if (question.type === "order") {
        await expect(game.getByRole("group", { name: "Mots à placer" })).toBeVisible();
        for (const word of question.solution!) await game.getByRole("group", { name: "Mots à placer" }).locator("button:not([data-gone])").filter({ hasText: new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }).first().click();
        await game.getByRole("button", { name: "Valider la phrase" }).click();
        continue;
      }
      const choices = game.getByRole("group", { name: "Réponses" }).getByRole("button");
      await expect(game.getByRole("heading", { level: 2 })).toContainText(question.prompt);
      await expect(choices.first()).not.toHaveAttribute("data-state", /.+/);
      const pick = right ? question.answer : (question.answer + 1) % question.choices.length;
      await choices.nth(pick).click();
      await expect(choices.nth(question.answer)).toHaveAttribute("data-state", "right");
      if (!right) {
        await game.getByRole("button", { name: /Continuer|Voir le résultat/ }).click();
        if (await end.isVisible()) return;
      }
    }
  }
}

test("the défi is played through, scored once, and what it won waits for the game to close", async ({ page }) => {
  test.setTimeout(90_000);
  await open(page);
  const defi = (await (await page.request.get(`/api/defi?date=${today}`)).json()) as Defi;
  const card = page.getByRole("region", { name: "Défi du jour" });
  await card.getByRole("button", { name: "Relever le défi" }).click();
  await play(page, defi, true);
  const game = page.getByRole("dialog", { name: "Défi du jour" });
  await expect(game.getByRole("heading", { name: "Parfait !" })).toBeVisible();
  await expect(game.getByText("Aujourd’hui compte dans la série.", { exact: false })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(moment(page)).toHaveCount(0);
  await game.getByRole("button", { name: "Terminer" }).click();
  await expect(moment(page)).toBeVisible();
  // One after the other, or all together: the first défi's knight is among them.
  for (let turn = 0; turn < 4 && !(await moment(page).getByText("Le petit chevalier").isVisible()); turn++) await moment(page).getByRole("button", { name: /^Suivant/ }).click();
  await expect(moment(page).getByText("Le petit chevalier")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card.getByRole("button", { name: "Rejouer" })).toBeVisible();
  await expect(card.getByText(/points aujourd’hui/)).toBeVisible();
  // A second run is a training one.
  await card.getByRole("button", { name: "Rejouer" }).click();
  await expect(page.getByRole("dialog", { name: "Défi du jour" })).toBeVisible();
  await play(page, defi, false);
  await expect(game.getByRole("heading", { name: "Plus de vies, mais bien joué !" })).toBeVisible();
  await expect(game.getByRole("region", { name: "À revoir" }).getByRole("listitem")).toHaveCount(3);
  await expect(game.getByText("Entraînement : le score gardé ne change pas.")).toBeVisible();
});

test("quitting asks first, and a tooltip in the game keeps its own size", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Relever le défi" }).click();
  const game = page.getByRole("dialog", { name: "Défi du jour" });
  await game.getByRole("button", { name: /Commencer$/ }).click();
  await game.getByRole("button", { name: "Quitter" }).hover();
  const tip = page.getByRole("tooltip", { name: "Quitter" });
  await expect(tip).toBeVisible();
  expect((await tip.boundingBox())!.height).toBeLessThan(60);
  await game.getByRole("group", { name: "Réponses" }).getByRole("button").first().click();
  await page.keyboard.press("Escape");
  const ask = page.getByRole("alertdialog");
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "Continuer le défi" }).click();
  await expect(game).toBeVisible();
  await game.getByRole("button", { name: "Quitter" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Quitter" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

for (const theme of ["light", "dark"])
  test(`text is readable and nothing overflows: ${theme}`, async ({ page }) => {
    await open(page, { theme });
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await page.waitForTimeout(1500);
    const readings = await measureTextContrast(page, ["main"]);
    expect(readings.length).toBeGreaterThan(20);
    expect(readings.filter((reading) => reading.ratio < reading.needs), "text below what its size needs").toEqual([]);
    for (const width of [375, 768, 1100]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `at ${width}`).toBeLessThanOrEqual(0);
    }
  });

test("the popup of a win opens the badge in full, and stays until it is closed", async ({ page }) => {
  await open(page);
  await page.goto("/vocabulary?mode=essentials");
  await page.evaluate(() => window.dispatchEvent(new Event("frenchprep:won-try")));
  const band = page.locator("[data-won-band]");
  await band.getByRole("button", { name: /^Voir en grand/ }).click();
  const view = page.locator("dialog[open]");
  await expect(view.getByRole("list", { name: "Les cinq étapes" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(view).toHaveCount(0);
  await expect(band).toBeVisible();
});
