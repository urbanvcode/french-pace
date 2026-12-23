// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import samples from "../../src/app/design/quiz/choice-samples.json";
import { lowContrast, settle } from "./capture-helpers";
import { expectControlRowsMatch } from "./control-rows";
import { test, expect, type Page } from "./fixtures";

/**
 * The 10.4 results screen on /design/quiz. `&results=` opens a finished sample attempt. Screenshots run
 * only with FRENCHPREP_RESULTS_SHOTS_DIR:
 *   FRENCHPREP_RESULTS_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/design-quiz-results.spec.ts -g screenshots
 */
const dir = process.env.FRENCHPREP_RESULTS_SHOTS_DIR;

async function open(page: Page, query: string, theme = "light") {
  await page.addInitScript((value) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
    // Nothing from an earlier attempt: each test starts its own.
    for (const key of Object.keys(localStorage)) if (key.startsWith("frenchprep:quiz-sample")) localStorage.removeItem(key);
  }, theme);
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
  await page.goto(`/design/quiz?${query}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await expect(page.locator("[data-quiz-mode]")).not.toHaveAttribute("data-quiz-phase", "loading");
}
const openResults = (page: Page, state: string, theme = "light") =>
  open(page, `mode=practice-batch&results=${state}`, theme);

const results = (page: Page) => page.locator("[data-quiz-results]");
const score = (page: Page) => page.locator("[data-results-score]");
const rows = (page: Page) => page.locator("[data-quiz-result-question]");
const row = (page: Page, id: string) => page.locator(`[data-quiz-result-question="${id}"]`);
const chip = (page: Page, which: "review" | "all") => page.locator(`[data-results-filter="${which}"]`);
const cell = (page: Page, id: string, label: string) => row(page, id).locator(`[data-review-cell="${label}"]`);
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const line = (page: Page, id: string, index: number) => row(page, id).locator("[data-review] li").nth(index);
/** The shell clips sideways, so a page-level check can't see text running out of a cell. */
const spilling = (page: Page) =>
  page.locator("[data-quiz-result-question], [data-review-cell], [data-review] li").evaluateAll((items) =>
    items.filter((item) => item.scrollWidth > item.clientWidth + 1).map((item) => item.textContent!.slice(0, 40)),
  );
const showAll = (page: Page) => chip(page, "all").click();
// An animation removed with its element (the results' moment mark) is settled too: its promise rejects.
const settled = (page: Page) =>
  page.evaluate(() => Promise.all(document.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity).map((animation) => animation.finished.catch(() => undefined))));
const activeRow = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute("data-quiz-result-question") ?? null);

test.describe("the score", () => {
  test("appears once, as a count, with no percentage", async ({ page }) => {
    await openResults(page, "mixed");
    await expect(score(page)).toHaveCount(1);
    await expect(score(page)).toContainText("4 sur 7");
    await expect(score(page)).toContainText("réponses justes");
    await expect(results(page)).not.toContainText("%");
    await expect(score(page)).toHaveText(/^\s*4 sur 7\s*réponses justes\s*$/u);
    await expect.poll(async () => (await results(page).innerText()).match(/4 sur 7/gu)?.length).toBe(1);
    // Right answers are the score itself, so they get no badge saying it again.
    await expect(page.locator('[data-results-count="correct"]')).toHaveCount(0);
  });

  test("all right: says so, opens on everything, and has nothing to review", async ({ page }) => {
    await openResults(page, "all-right");
    await expect(score(page)).toContainText("5 sur 5");
    await expect(page.locator("[data-results-headline]")).toHaveText("Toutes vos réponses sont justes.");
    await expect(chip(page, "all")).toHaveAttribute("aria-pressed", "true");
    await expect(chip(page, "review")).toContainText("0");
    await expect(rows(page)).toHaveCount(5);
    await chip(page, "review").click();
    await expect(rows(page)).toHaveCount(0);
    await expect(page.locator("[data-results-empty]")).toContainText("Rien à revoir");
  });

  test("all wrong: a zero score and every question to review", async ({ page }) => {
    await openResults(page, "all-wrong");
    await expect(score(page)).toContainText("0 sur 4");
    await expect(score(page)).toContainText("réponse juste");
    await expect(page.locator("[data-results-headline]")).toContainText("Aucune réponse juste");
    await expect(page.locator('[data-results-count="incorrect"]')).toContainText("4 fausses");
    // Nothing here is right, so the score's mark is neutral.
    await expect(page.locator('[data-results-score] [data-none]')).toHaveCount(1);
    await expect(chip(page, "review")).toHaveAttribute("aria-pressed", "true");
    await expect(rows(page)).toHaveCount(4);
  });

  test("partial answers are told apart from wrong ones", async ({ page }) => {
    await openResults(page, "partial");
    await expect(score(page)).toContainText("0 sur 5");
    await expect(page.locator('[data-results-count="partial"]')).toContainText("5 en partie justes");
    await expect(page.locator('[data-results-count="incorrect"]')).toHaveCount(0);
    await expect(page.locator('[data-review-verdict="partial"]')).toHaveCount(5);
    await expect(page.locator('[data-review-verdict="partial"]').first()).toHaveText("En partie juste");
  });
});

test.describe("verdicts", () => {
  test("right, partial and wrong have different icons and different words", async ({ page }) => {
    await openResults(page, "mixed");
    await showAll(page);
    const look = async (verdict: string) => ({
      icon: await page.locator(`[data-review-verdict="${verdict}"] svg`).first().getAttribute("class"),
      word: await page.locator(`[data-review-verdict="${verdict}"]`).first().textContent(),
    });
    const [right, partial, wrong] = [await look("correct"), await look("partial"), await look("incorrect")];
    expect(new Set([right.icon, partial.icon, wrong.icon]).size).toBe(3);
    expect([right.word, partial.word, wrong.word]).toEqual(["Juste", "En partie juste", "Faux"]);
  });

  test("green is only on what is right", async ({ page }) => {
    await openResults(page, "formats");
    await showAll(page);
    const stray = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.background = "var(--state-correct-soft)";
      document.body.append(probe);
      const green = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const found: string[] = [];
      const seen: string[] = [];
      for (const el of document.querySelectorAll("[data-quiz-results] *")) {
        if (getComputedStyle(el).backgroundColor !== green) continue;
        seen.push(el.tagName);
        if (!el.closest('[data-tone="right"], [data-state="right"], [class*="practice-grammar-correction"], [class*="scoreMark"], [data-review-verdict="correct"]'))
          found.push(`${el.tagName}.${String(el.className).slice(0, 50)}`);
      }
      return { found, seen: seen.length };
    });
    expect(stray.seen).toBeGreaterThan(3);
    expect(stray.found).toEqual([]);
  });
});

test.describe("your answer next to the right one", () => {
  test("a wrong answer sits beside the right one on a wide screen", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openResults(page, "mixed");
    const yours = cell(page, "frequentation", "Votre réponse");
    const right = cell(page, "frequentation", "Bonne réponse");
    await expect(yours).toContainText("Le dimanche");
    await expect(yours).toHaveAttribute("data-tone", "wrong");
    await expect(right).toContainText("Le soir");
    await expect(right).toHaveAttribute("data-tone", "right");
    await settled(page);
    const [a, b] = [await yours.boundingBox(), await right.boundingBox()];
    expect(a!.y).toBeCloseTo(b!.y, 0);
    expect(b!.x).toBeGreaterThan(a!.x);
  });

  test("on a phone they stack, your answer first", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openResults(page, "mixed");
    await settled(page);
    const [a, b] = [
      await cell(page, "frequentation", "Votre réponse").boundingBox(),
      await cell(page, "frequentation", "Bonne réponse").boundingBox(),
    ];
    expect(b!.y).toBeGreaterThan(a!.y);
    expect(a!.x).toBeCloseTo(b!.x, 0);
  });

  test("a right answer needs one cell only", async ({ page }) => {
    await openResults(page, "all-right");
    await expect(cell(page, "ton", "Votre réponse")).toHaveAttribute("data-tone", "right");
    await expect(cell(page, "ton", "Votre réponse")).toContainText("Plutôt favorable");
    await expect(cell(page, "ton", "Bonne réponse")).toHaveCount(0);
    // Alone, it takes the whole row.
    await settled(page);
    const [one, whole] = [await cell(page, "ton", "Votre réponse").boundingBox(), await row(page, "ton").boundingBox()];
    expect(one!.width).toBeGreaterThan(whole!.width * 0.8);
  });

  test("the saved explanation is there, with no guillemets shown", async ({ page }) => {
    await openResults(page, "mixed");
    const why = row(page, "frequentation").locator("[data-review-why]");
    await expect(why).toContainText("La fréquentation a doublé");
    await expect(why).not.toContainText("«");
    await expect(why.locator("em")).toContainText("surtout le soir");
  });

  test("the old generic text is gone", async ({ page }) => {
    await openResults(page, "mixed");
    await expect(results(page)).not.toContainText("Ce que vous avez appris");
    await expect(page.locator("[data-results-next]")).toContainText("Votre prochaine étape");
    await openResults(page, "all-right");
    await expect(page.locator("[data-results-next]")).toHaveCount(0);
  });
});

test.describe("sections", () => {
  test("each part has its own count, in the order it appears", async ({ page }) => {
    await openResults(page, "mixed");
    const parts = page.locator("[data-results-section]");
    await expect(parts).toHaveCount(3);
    await expect(parts.nth(0)).toContainText("Compréhension");
    await expect(parts.nth(0)).toContainText("2 sur 3");
    await expect(parts.nth(1)).toContainText("Vocabulaire");
    await expect(parts.nth(1)).toContainText("1 sur 2");
    await expect(parts.nth(2)).toContainText("Grammaire");
    await expect(parts.nth(2)).toContainText("1 sur 2");
    await expect(parts.nth(0).locator("[data-results-meter] > *")).toHaveCount(2);
  });

  test("no breakdown without parts", async ({ page }) => {
    await openResults(page, "partial");
    await expect(page.locator("[data-results-sections]")).toHaveCount(0);
  });
});

test.describe("what wasn't kept", () => {
  test("is said plainly and stays out of the score", async ({ page }) => {
    await openResults(page, "missing");
    await expect(score(page)).toContainText("1 sur 4");
    await expect(page.locator("[data-results-headline]")).toContainText(
      "3 questions sans choix enregistré ne comptent pas dans ce score.",
    );
    await expect(page.locator('[data-results-count="not_recorded"]')).toContainText("3 sans choix enregistré");
    await showAll(page);
    await expect(row(page, "ton").locator("[data-review-verdict]")).toHaveText("Choix non enregistré");
    await expect(cell(page, "ton", "Votre réponse")).toContainText("Non enregistré");
    await expect(cell(page, "ton", "Votre réponse")).toHaveAttribute("data-tone", "plain");
    await expect(cell(page, "ton", "Bonne réponse")).toContainText("Plutôt favorable");
  });

  test("left empty is not the same as not kept", async ({ page }) => {
    await openResults(page, "missing");
    await expect(row(page, "emprunter").locator("[data-review-verdict]")).toHaveText("Sans réponse");
    await expect(cell(page, "emprunter", "Votre réponse")).toContainText("Sans réponse");
    await expect(cell(page, "emprunter", "Votre réponse")).toHaveAttribute("data-tone", "plain");
    await expect(page.locator('[data-results-count="blank"]')).toContainText("1 sans réponse");
  });

  test("one gap kept: that gap is shown, and the other says it wasn't", async ({ page }) => {
    await openResults(page, "missing");
    await expect(row(page, "lacunes").locator('[data-review-gap="g1"]')).toContainText("désormais");
    await expect(row(page, "lacunes").locator('[data-review-gap="g1"]')).toHaveAttribute("data-tone", "right");
    await expect(row(page, "lacunes").locator('[data-review-gap="g2"]')).toHaveAttribute("data-tone", "plain");
    await expect(line(page, "lacunes", 1)).toHaveAttribute("data-state", "idle");
    await expect(line(page, "lacunes", 1)).toContainText("Non enregistré");
    await expect(line(page, "lacunes", 1)).toContainText("Bonne réponse");
    await expect(line(page, "lacunes", 1)).toContainText("en revanche");
  });

  test("order and repeat with nothing kept claim nothing", async ({ page }) => {
    await openResults(page, "missing");
    await expect(row(page, "ordre")).toContainText("Non enregistré");
    await expect(row(page, "ordre").locator('[data-state="wrong"], [data-state="right"]')).toHaveCount(0);
    await expect(row(page, "ordre")).not.toContainText("Sans réponse");
    await expect(line(page, "ordre", 0)).toContainText("La bibliothèque ouvre");
    await expect(line(page, "repeter-perdu", 0)).toHaveAttribute("data-state", "idle");
    await expect(line(page, "repeter-perdu", 0)).toContainText("Non enregistré");
    await expect(line(page, "repeter-perdu", 0)).toContainText("La bibliothèque reste ouverte");
  });

  test("nothing kept at all: no score is made up", async ({ page }) => {
    await openResults(page, "missing-all");
    await expect(score(page)).toHaveAttribute("data-results-score", "none");
    await expect(score(page)).toHaveText("Score indisponible");
    await expect(results(page)).not.toContainText("0 sur");
    await expect(page.locator("[data-results-headline]")).toContainText("n’ont pas été enregistrés");
    await expect(rows(page)).toHaveCount(3);
    await expect(row(page, "frequentation").locator("[data-review-verdict]")).toHaveText("Choix non enregistré");
  });
});

test.describe("each format", () => {
  test.beforeEach(async ({ page }) => {
    await openResults(page, "formats");
    await showAll(page);
  });

  test("order: a mark per place, and the right item where it is wrong", async ({ page }) => {
    const item = row(page, "ordre");
    await expect(item).toHaveAttribute("data-review-kind", "order");
    await expect(item.locator('[data-review="order"]')).toBeVisible();
    await expect(item.locator('li[data-state="wrong"]')).toHaveCount(2);
    await expect(item.locator('li[data-state="right"]')).toHaveCount(1);
    await expect(line(page, "ordre", 0)).toContainText("Les habitants laissent un mot");
    await expect(line(page, "ordre", 0)).toContainText("La bibliothèque ouvre");
    await expect(line(page, "ordre", 2)).not.toContainText("Bonne réponse");
  });

  test("order all right: no second answer anywhere", async ({ page }) => {
    const item = row(page, "ordre-juste");
    await expect(item.locator('li[data-state="right"]')).toHaveCount(3);
    await expect(item).not.toContainText("Bonne réponse");
  });

  test("match: each pair marked on its own", async ({ page }) => {
    const item = row(page, "paires");
    await expect(item).toHaveAttribute("data-review-kind", "pairs");
    await expect(item.locator('[data-review="match"] li')).toHaveCount(3);
    await expect(line(page, "paires", 0)).toHaveAttribute("data-state", "right");
    await expect(line(page, "paires", 1)).toHaveAttribute("data-state", "wrong");
    await expect(line(page, "paires", 1)).toContainText("une visite");
    await expect(line(page, "paires", 1)).toContainText("le fait de donner");
    await expect(line(page, "paires", 1)).toContainText("un déplacement");
  });

  test("classify: each item with your group, and the right group where it differs", async ({ page }) => {
    const item = row(page, "classement");
    await expect(item).toHaveAttribute("data-review-kind", "classify");
    await expect(item.locator('[data-review="classify"] li')).toHaveCount(3);
    await expect(line(page, "classement", 0)).toHaveAttribute("data-state", "right");
    await expect(line(page, "classement", 1)).toHaveAttribute("data-state", "wrong");
    await expect(line(page, "classement", 1)).toContainText("Pas dans le texte");
    await expect(line(page, "classement", 1)).toContainText("Dit dans le texte");
  });

  test("gap text: the text with your words, then each gap", async ({ page }) => {
    const item = row(page, "lacunes");
    await expect(item).toHaveAttribute("data-review-kind", "gaps");
    await expect(item).toContainText("Lina");
    await expect(item.locator('[data-review-gap="g1"]')).toHaveAttribute("data-tone", "wrong");
    await expect(item.locator('[data-review-gap="g1"]')).toContainText("autrefois");
    await expect(item.locator('[data-review-gap="g2"]')).toHaveAttribute("data-tone", "right");
    await expect(line(page, "lacunes", 0)).toHaveAttribute("data-state", "wrong");
    await expect(line(page, "lacunes", 0)).toContainText("désormais");
    await expect(line(page, "lacunes", 1)).toHaveAttribute("data-state", "right");
    await expect(item).not.toContainText("{{");
  });

  test("build: your sentence beside the right one, never crossed out", async ({ page }) => {
    const item = row(page, "phrase");
    await expect(item).toHaveAttribute("data-review-kind", "sentence");
    await expect(item.locator('[data-review="build"]')).toBeVisible();
    await expect(line(page, "phrase", 0)).toHaveAttribute("data-state", "wrong");
    await expect(line(page, "phrase", 0)).toContainText("Je lui le ai rendu hier");
    await expect(line(page, "phrase", 0)).toContainText("Je le lui ai rendu hier");
    await expect(item.locator("mark, del, s")).toHaveCount(0);
  });

  test("repeat: the sentence, and that it was repeated", async ({ page }) => {
    await expect(line(page, "repeter", 0)).toHaveAttribute("data-state", "right");
    await expect(line(page, "repeter", 0)).toContainText("La bibliothèque reste ouverte");
    await expect(line(page, "repeter", 0)).toContainText("Phrase répétée");
  });

  test("old typed answer: shown beside the model, or says it wasn't kept", async ({ page }) => {
    await expect(row(page, "ecrit").locator('[data-review="legacyTyped"]')).toBeVisible();
    await expect(line(page, "ecrit", 0)).toHaveAttribute("data-state", "idle");
    await expect(line(page, "ecrit", 0)).toContainText("Bonne réponse");
    await expect(line(page, "ecrit", 0)).toContainText("Les habitants empruntent");
    await expect(row(page, "ecrit")).toContainText("Aussi acceptée");
    await expect(line(page, "ecrit-ancien", 0)).toContainText("Non enregistré");
  });

  test("an answer outside the options is shown as given, and says so", async ({ page }) => {
    await expect(cell(page, "choix-autre", "Votre réponse")).toContainText("Une réponse d’une ancienne version.");
    await expect(cell(page, "choix-autre", "Votre réponse")).toContainText("ne figure pas parmi les options");
  });

  test("no saved key and no verdict: nothing is claimed", async ({ page }) => {
    await expect(row(page, "choix-sans-cle").locator("[data-review-verdict]")).toHaveText("Sans verdict");
    await expect(cell(page, "choix-sans-cle", "Votre réponse")).toHaveAttribute("data-tone", "plain");
    await expect(cell(page, "choix-sans-cle", "Bonne réponse")).toHaveAttribute("data-tone", "plain");
    await expect(cell(page, "choix-sans-cle", "Bonne réponse")).toContainText("Non enregistrée");
    await expect(page.locator('[data-results-count="ungraded"]')).toContainText("1 sans verdict");
  });

  test("a reason saved for an option sits with that option", async ({ page }) => {
    await expect(cell(page, "choix-raisons", "Votre réponse")).toContainText("Le matin n’est jamais cité.");
    await expect(cell(page, "choix-raisons", "Bonne réponse")).toContainText("surtout le soir");
    await expect(cell(page, "choix-raisons", "Bonne réponse")).not.toContainText("«");
    await expect(row(page, "choix-raisons").locator("[data-review-why]")).toHaveCount(0);
  });

  test("a format this sample can't replay says so, and the way back works", async ({ page }) => {
    await row(page, "ordre").getByRole("button", { name: "Revoir la question 3" }).click();
    await expect(page.locator("[data-sample-standin]")).toBeVisible();
    await expect(page.locator("[data-quiz-feedback]")).toBeEmpty();
    await page.locator("[data-quiz-back-to-results]").click();
    await expect(results(page)).toBeVisible();
  });
});

test.describe("filters", () => {
  test("the two filters show what they say, with their counts", async ({ page }) => {
    await openResults(page, "mixed");
    await expect(chip(page, "review")).toHaveAttribute("aria-pressed", "true");
    await expect(chip(page, "review")).toContainText("3");
    await expect(chip(page, "all")).toContainText("7");
    await expect(rows(page)).toHaveCount(3);
    await expect(row(page, "bibliothecaires")).toHaveCount(0);
    await expect(page.locator("[data-results-shown]")).toHaveText("3 questions affichées");
    await showAll(page);
    await expect(rows(page)).toHaveCount(7);
    await expect(chip(page, "all")).toHaveAttribute("aria-pressed", "true");
    await expect(chip(page, "review")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("[data-results-shown]")).toHaveText("7 questions affichées");
    await expect(rows(page).first()).toHaveAttribute("data-quiz-result-question", "bibliothecaires");
    await expect(rows(page).first().locator("[data-review-verdict]")).toHaveText("Juste");
  });

  test("numbers stay the question's own under a filter", async ({ page }) => {
    await openResults(page, "mixed");
    await expect(rows(page).first()).toContainText("Question 2");
  });

  test("the score doesn't move with the filter", async ({ page }) => {
    await openResults(page, "mixed");
    await showAll(page);
    await expect(score(page)).toContainText("4 sur 7");
    await chip(page, "review").click();
    await expect(score(page)).toContainText("4 sur 7");
  });
});

test.describe("keyboard", () => {
  test("filters work by Tab and Enter, and focus stays on them", async ({ page }) => {
    await openResults(page, "mixed");
    await chip(page, "review").focus();
    await page.keyboard.press("Tab");
    await expect(chip(page, "all")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(rows(page)).toHaveCount(7);
    await expect(chip(page, "all")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Space");
    await expect(rows(page)).toHaveCount(3);
  });

  test("the quiz's shortcuts do nothing here", async ({ page }) => {
    await openResults(page, "mixed");
    for (const key of ["1", "2", "ArrowRight", "ArrowLeft"]) await page.keyboard.press(key);
    await expect(results(page)).toBeVisible();
    await expect(chip(page, "review")).toHaveAttribute("aria-pressed", "true");
  });

  test("words aren't tab stops: the same two buttons a question, however long the list", async ({ page }) => {
    await openResults(page, "long");
    await showAll(page);
    const stops = await rows(page).evaluateAll((items) =>
      items.map(
        (item) =>
          [...item.querySelectorAll<HTMLElement>("a, button, input, [tabindex]")].filter(
            (el) => el.tabIndex >= 0 && el.closest("[data-quiz-result-question]") === item,
          ).length,
      ),
    );
    expect(stops).toHaveLength(39);
    expect(new Set(stops)).toEqual(new Set([2]));
  });

  test("Tab from the filter goes to the first question's button, in order", async ({ page }) => {
    await openResults(page, "mixed");
    await chip(page, "all").focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Voir la question 2 dans l’analyse" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Revoir la question 2" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Voir la question 5 dans l’analyse" })).toBeFocused();
  });

  test("focus lands on the results when the attempt ends", async ({ page }) => {
    await open(page, "mode=practice-batch&n=1");
    await page.getByRole("radio").nth(1).click();
    await page.locator("[data-quiz-primary]").click();
    await expect(results(page)).toBeFocused();
  });
});

test.describe("going to a question and back", () => {
  test("a row opens its own question; back returns to it, with the filter kept", async ({ page }) => {
    await openResults(page, "mixed");
    await showAll(page);
    await page.getByRole("button", { name: "Revoir la question 4" }).click();
    await expect(page.locator("[data-quiz-count]")).toHaveText("Question 4 sur 7");
    await expect(page.locator("[data-quiz-question]")).toBeFocused();
    await expect(page.locator('[data-quiz-primary="next"]')).toBeVisible();
    await page.locator("[data-quiz-back-to-results]").click();
    await expect(results(page)).toBeVisible();
    await expect(chip(page, "all")).toHaveAttribute("aria-pressed", "true");
    await expect(rows(page)).toHaveCount(7);
    await expect.poll(() => activeRow(page)).toBe("emprunter");
  });

  test("a row hidden by the filter gives the focus to the results", async ({ page }) => {
    await openResults(page, "mixed");
    await page.getByRole("button", { name: "Revoir la question 2" }).click();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("[data-quiz-count]")).toHaveText("Question 1 sur 7");
    await page.locator("[data-quiz-back-to-results]").click();
    await expect(chip(page, "review")).toHaveAttribute("aria-pressed", "true");
    await expect(results(page)).toBeFocused();
  });

  test("the main button opens at the first question", async ({ page }) => {
    await openResults(page, "mixed");
    await page.locator("[data-results-open]").click();
    await expect(page.locator("[data-quiz-count]")).toHaveText("Question 1 sur 7");
  });

  test("the way back to the results is only there after an attempt", async ({ page }) => {
    await open(page, "mode=review&n=3");
    await expect(page.locator("[data-quiz-count]")).toHaveText("Question 1 sur 3");
    await expect(page.locator("[data-quiz-back-to-results]")).toHaveCount(0);
  });
});

test.describe("a format's rows", () => {
  const sides = async (page: Page, id: string, index: number) => {
    const [answer, right] = await Promise.all(
      ["[data-review-answer]", "[data-review-right]"].map((part) => line(page, id, index).locator(part).boundingBox()),
    );
    return { answer: answer!, right: right! };
  };

  for (const [id, index] of [["paires", 1], ["ordre", 0], ["classement", 1]] as const) {
    test(`${id}: your answer beside the right one on a desktop, stacked on a phone`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 1440, height: 900 });
      await openResults(page, "formats");
      await showAll(page);
      const wide = await sides(page, id, index);
      expect(wide.right.y).toBeCloseTo(wide.answer.y, 0);
      expect(wide.right.x).toBeGreaterThanOrEqual(wide.answer.x + wide.answer.width);

      await page.setViewportSize({ width: 390, height: 844 });
      const narrow = await sides(page, id, index);
      expect(narrow.right.y).toBeGreaterThanOrEqual(narrow.answer.y + narrow.answer.height);
      expect(narrow.right.x).toBeCloseTo(narrow.answer.x, 0);
      expect(await spilling(page)).toEqual([]);
    });
  }

  test("a row with nothing to correct takes the whole width", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await openResults(page, "formats");
    await showAll(page);
    const row = await line(page, "paires", 0).boundingBox();
    const answer = await line(page, "paires", 0).locator("[data-review-answer]").boundingBox();
    expect(answer!.width).toBeGreaterThan(row!.width * 0.8);
  });
});

test.describe("one height in a row", () => {
  for (const [name, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]] as const) {
    test.describe(name, () => {
      // On a phone the capsule takes its own line inside the framed card, so a row may have no pill beside it
      // to compare: any row that is there still has to match, which is the rule.
      const rowsExpected = width < 500 ? 0 : 1;
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ reducedMotion: "reduce" });
      });

      test("the shell's foot, in every state of its main action", async ({ page }) => {
        await open(page, "mode=practice-batch&n=2");
        await expect(page.locator('[data-quiz-primary="next"]')).toBeVisible();
        await expectControlRowsMatch(page, rowsExpected);
        await page.goto("/design/quiz?mode=practice-immediate&retry=1&n=2");
        // Not ready to check: the quiet form of the action.
        await expect(page.locator('[data-quiz-primary="check"]')).toBeVisible();
        await expectControlRowsMatch(page, rowsExpected);
        await page.getByRole("radio").nth(0).click();
        await expectControlRowsMatch(page, rowsExpected);
        await page.locator('[data-quiz-primary="check"]').click();
        const again = page.getByRole("button", { name: "Réessayer" });
        await expect(again).toBeVisible();
        // A phone wraps this foot, so the capsule may have its row to itself; the pills still match it.
        await expectControlRowsMatch(page, rowsExpected);
        expect((await again.boundingBox())!.height).toBeCloseTo(46, 0);
      });

      test("the results' row, and a question opened from it", async ({ page }) => {
        await openResults(page, "mixed");
        const boxes = await Promise.all(
          [
            page.locator("[data-results-open]"),
            page.getByRole("button", { name: "Recommencer" }).last(),
            page.locator("[data-results-analysis] a"),
          ].map((control) => control.boundingBox()),
        );
        for (const box of boxes) expect(box!.height).toBeCloseTo(46, 0);
        await page.locator("[data-results-open]").click();
        await expect(page.locator("[data-quiz-back-to-results]")).toBeVisible();
        await expectControlRowsMatch(page, rowsExpected);
      });
    });
  }
});

test.describe("a real run through the sample", () => {
  test("keys and the review reach the page only when the attempt ends", async ({ page }) => {
    await open(page, "mode=practice-batch&n=2");
    const before = await page.evaluate(() => JSON.stringify(window.__quizSample!.calls.loaded));
    expect(before).toContain("options");
    expect(before).not.toMatch(/correctIndex|"why"|review|verdict|explanation/u);
    await page.getByRole("radio").nth(1).click();
    await expect(page.locator('[data-quiz-save-status]')).toContainText("Enregistré");
    await expect(page.locator("[data-quiz-question]")).not.toContainText("Le texte dit");
    await page.locator("[data-quiz-primary]").click();
    await page.getByRole("radio").nth(0).click();
    await expect(page.locator('[data-quiz-primary="finish"]')).toBeVisible();
    const saved = await page.evaluate(() => JSON.stringify(window.__quizSample!.calls.save));
    expect(saved).not.toMatch(/correctIndex|review/u);
    await page.locator('[data-quiz-primary="finish"]').click();
    await expect(results(page)).toBeVisible();
    await expect(score(page)).toContainText("1 sur 2");
    await showAll(page);
    await expect(cell(page, "q1", "Votre réponse")).toHaveAttribute("data-tone", "right");
    await expect(cell(page, "q2", "Votre réponse")).toContainText("Ils appellent la mairie");
    await expect(cell(page, "q2", "Bonne réponse")).toContainText("Ils laissent un mot");
  });

  test("an exam question left empty counts as wrong and says so", async ({ page }) => {
    await open(page, "mode=exam&n=2");
    await page.getByRole("radio").nth(1).click();
    await page.keyboard.press("ArrowRight");
    await page.locator("[data-quiz-primary]").click();
    await page.getByRole("button", { name: "Terminer l’épreuve" }).last().click();
    await expect(results(page)).toBeVisible();
    await expect(score(page)).toContainText("1 sur 2");
    await expect(row(page, "q2").locator("[data-review-verdict]")).toHaveText("Sans réponse");
    await expect(cell(page, "q2", "Votre réponse")).toContainText("Sans réponse");
    await expect(cell(page, "q2", "Bonne réponse")).toContainText("Ils laissent un mot");
  });

  test("immediate mode ends on the same screen", async ({ page }) => {
    await open(page, "mode=practice-immediate&n=1");
    await page.getByRole("radio").nth(0).click();
    await page.locator('[data-quiz-primary="check"]').click();
    await page.locator('[data-quiz-primary="finish"]').click();
    await expect(score(page)).toContainText("0 sur 1");
    await expect(cell(page, "q1", "Bonne réponse")).toContainText("Ils s’occupent");
  });
});

test.describe("the place for the analysis", () => {
  test("links to the attempt's page where it has one", async ({ page }) => {
    await openResults(page, "mixed");
    const link = page.locator("[data-results-analysis] a");
    await expect(link).toHaveText("Analyser mes réponses");
    await expect(link).toHaveAttribute("href", "/analyser?source=activity&id=exemple-mixed");
    await expect(link.locator("svg")).toHaveCount(1);
    await expect(link.locator("svg.lucide-sparkles")).toHaveCount(0);
    // 11.4: the trends across attempts sit beside it, as a link with an icon.
    const trends = page.locator("[data-results-patterns]");
    await expect(trends).toHaveText("Mes tendances");
    await expect(trends).toHaveAttribute("href", "/analyser/tendances");
    await expect(trends.locator("svg")).toHaveCount(1);
    await link.click();
    await expect(page).toHaveURL(/\/analyser\?source=activity&id=exemple-mixed/u);
    await expect(page.getByText("Analyser mes réponses").first()).toBeVisible();
  });

  test("isn't offered when there is no stored attempt", async ({ page }) => {
    await openResults(page, "missing-all");
    await expect(page.locator("[data-results-analysis]")).toHaveCount(0);
    await expect(page.locator("[data-results-patterns]")).toHaveCount(0);
    await open(page, "mode=practice-batch&n=1");
    await page.getByRole("radio").nth(1).click();
    await page.locator("[data-quiz-primary]").click();
    await expect(results(page)).toBeVisible();
    await expect(page.locator("[data-results-analysis]")).toHaveCount(0);
  });

  test("no AI is called here", async ({ page }) => {
    const calls: string[] = [];
    page.on("request", (request) => {
      if (/\/api\/(?!ai\/queue)/u.test(request.url()) && !request.url().includes("/api/vocabulary")) calls.push(request.url());
    });
    await openResults(page, "mixed");
    await showAll(page);
    await chip(page, "review").click();
    expect(calls.filter((url) => /analys|ai\//u.test(url))).toEqual([]);
  });
});

test.describe("long and real content", () => {
  test("a long list stays whole and readable on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openResults(page, "long");
    await expect(page.locator("[data-results-section]")).toHaveCount(3);
    await expect(chip(page, "all")).toContainText("39");
    await showAll(page);
    await expect(rows(page)).toHaveCount(39);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("all 25 real question shapes: every word kept, no marks or overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openResults(page, "real");
    await showAll(page);
    await expect(rows(page)).toHaveCount(samples.length);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(await spilling(page)).toEqual([]);
    const text = await results(page).innerText();
    expect(text).not.toMatch(/[«»]|<<|>>|\{\{/u);
    // A blank stays inside its sentence: the sentence is one flow of text, not one line per piece.
    const blanks = await page.locator("[data-review-sentence]").evaluateAll((items) =>
      items.map((item) => {
        const blank = item.querySelector<HTMLElement>('[aria-label="Partie à compléter"]');
        return blank ? getComputedStyle(blank.parentElement!).display : "inline";
      }),
    );
    expect(blanks.length).toBeGreaterThan(0);
    expect(blanks.every((display) => display !== "grid" && display !== "flex")).toBe(true);
    for (const sample of samples) {
      const item = row(page, sample.key);
      await expect(item).toContainText(sample.options[sample.correctIndex].replace(/[«»]\s?|\s?[«»]/gu, "").slice(0, 12));
    }
  });
});

test.describe("reduced motion", () => {
  test("nothing moves, and the list still changes", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openResults(page, "mixed");
    await chip(page, "all").click();
    const check = () =>
      page.evaluate(() =>
        document
          .getAnimations()
          .filter((animation) => {
            const effect = animation.effect as KeyframeEffect;
            const target = effect.target as Element | null;
            if (!target?.closest("[data-quiz-results]")) return false;
            const moves = effect.getKeyframes().some((frame) => frame.transform && frame.transform !== "none");
            return (moves && getComputedStyle(target).getPropertyValue("--motion-shift").trim() !== "0px") || (effect.getTiming().duration as number) > 100;
          })
          .map((animation) => (animation as CSSAnimation).animationName),
      );
    expect(await check()).toEqual([]);
    await expect(rows(page)).toHaveCount(7);
  });
});

test.describe("states in both themes and widths", () => {
  for (const theme of ["light", "dark"]) {
    for (const width of [1440, 390]) {
      test(`no low contrast or overflow: ${theme}, ${width}`, async ({ page }) => {
        test.slow();
        await page.setViewportSize({ width, height: 900 });
        for (const state of ["all-right", "mixed", "all-wrong", "partial", "missing", "missing-all", "formats"]) {
          await openResults(page, state, theme);
          await showAll(page);
          await page.waitForTimeout(300);
          expect(await overflow(page), state).toBeLessThanOrEqual(0);
          expect(await spilling(page), state).toEqual([]);
          expect(await lowContrast(page), state).toEqual([]);
        }
      });
    }
  }
});

test.describe("screenshots", () => {
  test.skip(!dir, "only with FRENCHPREP_RESULTS_SHOTS_DIR");
  test.setTimeout(600000);
  const shots: { name: string; state: string; all?: boolean; scrollTo?: string; focus?: "chip" }[] = [
    { name: "all-right", state: "all-right" },
    { name: "mixed", state: "mixed" },
    { name: "mixed-review-list", state: "mixed", scrollTo: "frequentation" },
    { name: "mixed-all", state: "mixed", all: true, scrollTo: "bibliothecaires" },
    { name: "all-wrong", state: "all-wrong" },
    { name: "partial", state: "partial", scrollTo: "lacunes" },
    { name: "long", state: "long" },
    { name: "long-list", state: "long", all: true, scrollTo: "long-14" },
    { name: "missing", state: "missing" },
    { name: "missing-list", state: "missing", scrollTo: "ton" },
    { name: "missing-all", state: "missing-all" },
    { name: "format-choice-order", state: "formats", all: true, scrollTo: "choix-faux" },
    { name: "format-match-classify", state: "formats", all: true, scrollTo: "paires" },
    { name: "format-gaps-build", state: "formats", all: true, scrollTo: "lacunes" },
    { name: "format-repeat-typed", state: "formats", all: true, scrollTo: "repeter" },
    { name: "keyboard-filter", state: "mixed", focus: "chip" },
    { name: "real-questions", state: "real", all: true, scrollTo: "situation-sentence" },
  ];
  for (const theme of ["light", "dark"]) {
    for (const [label, width, height] of [["desktop-1440", 1440, 900], ["phone-390", 390, 844]] as const) {
      test(`${theme} ${label}`, async ({ page }) => {
        fs.mkdirSync(dir!, { recursive: true });
        await page.setViewportSize({ width, height });
        for (const shot of shots) {
          await openResults(page, shot.state, theme);
          if (shot.all) await showAll(page);
          if (shot.scrollTo) await row(page, shot.scrollTo).scrollIntoViewIfNeeded();
          if (shot.scrollTo)
            await row(page, shot.scrollTo).evaluate((el) => el.scrollIntoView({ block: "start" }));
          if (!shot.scrollTo) await results(page).evaluate((el) => el.scrollIntoView({ block: "start" }));
          if (shot.focus) {
            await chip(page, "review").focus();
            await page.keyboard.press("Tab");
          }
          // A word under the pointer would open its popup over the shot.
          await page.mouse.move(0, 0);
          await settle(page, theme);
          await page.screenshot({ path: path.join(dir!, `${shot.name}-${label}-${theme}.png`) });
        }
      });
    }
  }
});
