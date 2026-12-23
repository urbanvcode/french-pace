// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import samples from "../../src/app/design/quiz/choice-samples.json";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";

/**
 * The 10.2 choice renderer on /design/quiz, with real stored questions (`&set=real`). Screenshots run
 * only with FRENCHPREP_CHOICE_SHOTS_DIR:
 *   FRENCHPREP_CHOICE_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/design-quiz-choice.spec.ts -g screenshots
 */
const dir = process.env.FRENCHPREP_CHOICE_SHOTS_DIR;

async function open(page: Page, mode: string, only: string | string[] = "", extra = "", theme = "light") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
  const shapes = Array.isArray(only) ? only.join(",") : only;
  await page.goto(`/design/quiz?mode=${mode}&set=real${shapes ? `&only=${shapes}` : ""}${extra}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await expect(page.locator("[data-quiz-mode]")).not.toHaveAttribute("data-quiz-phase", "loading");
}
const group = (page: Page) => page.getByRole("radiogroup");
const row = (page: Page, number: number) => page.getByRole("radio").nth(number - 1);
const primary = (page: Page) => page.locator("[data-quiz-primary]");
const feedback = (page: Page) => page.locator("[data-quiz-feedback]");
const situation = (page: Page) => page.locator("[data-choice-situation]");
const heading = (page: Page) => page.getByRole("main").getByRole("heading", { level: 2 });
const sample = (key: string) => {
  const found = samples.find((item) => item.key === key);
  if (!found) throw new Error(key);
  return found;
};
/** Pick a row that isn't the right one. */
const wrongNumber = (key: string) => (sample(key).correctIndex === 0 ? 2 : 1);
const rightNumber = (key: string) => sample(key).correctIndex + 1;
const activeRow = (page: Page) =>
  page.evaluate(() => Array.from(document.querySelectorAll('[role="radio"]')).indexOf(document.activeElement!) + 1);

test.describe("roles", () => {
  test("a radio group named by its own question, with radios and one tab stop", async ({ page }) => {
    await open(page, "practice-batch", "situation-sentence");
    const item = sample("situation-sentence");
    await expect(group(page)).toHaveCount(1);
    const name = await group(page).evaluate((el) =>
      (el.getAttribute("aria-labelledby") ?? "")
        .split(" ")
        .map((id) => document.getElementById(id)?.textContent ?? "")
        .join(" "),
    );
    expect(name).toContain("Le collègue voudrait");
    expect(name).toContain("Choisissez la forme");
    expect(name).toContain("le collègue");
    await expect(page.getByRole("radio")).toHaveCount(item.options.length);
    for (const [index, option] of item.options.entries())
      await expect(row(page, index + 1)).toHaveAccessibleName(new RegExp(option));
    await expect(group(page).locator('[tabindex="0"]')).toHaveCount(1);
    await expect(row(page, 1)).toHaveAttribute("tabindex", "0");
    await expect(row(page, 1)).toHaveAttribute("aria-checked", "false");

    await row(page, 3).click();
    await expect(row(page, 3)).toHaveAttribute("aria-checked", "true");
    await expect(row(page, 3)).toHaveAttribute("tabindex", "0");
    await expect(row(page, 1)).toHaveAttribute("tabindex", "-1");
    await expect(group(page).locator('[aria-checked="true"]')).toHaveCount(1);
  });

  test("only answers live in the group: its buttons are beside it, and no tab stop is inside a row", async ({ page }) => {
    await open(page, "practice-batch", "english-options");
    await expect(group(page).locator("button:not([role=radio])")).toHaveCount(0);
    await expect(group(page).locator('[role="radio"] [tabindex], [role="radio"] button, [role="radio"] a')).toHaveCount(0);
    for (const number of [1, 2, 3, 4]) {
      const tools = page.getByRole("group", { name: `Aides pour la réponse ${number}` });
      await expect(tools.getByRole("button", { name: `Écouter la réponse ${number}` })).toBeVisible();
      await expect(tools.getByRole("button", { name: `Afficher la traduction de la réponse ${number}` })).toBeVisible();
    }
  });

  test("the skill shows once, in the shell's head", async ({ page }) => {
    await open(page, "practice-batch", "plain");
    await expect(page.locator("[data-quiz-mode]").getByText("Compréhension écrite")).toHaveCount(1);
    await expect(page.locator("[data-choice-question]").getByText("Compréhension écrite")).toHaveCount(0);
    await expect(page.locator("[data-choice-question] h2")).toHaveCount(1);
  });
});

test.describe("keys", () => {
  test("up and down move and choose, wrap round, and left and right still change question", async ({ page }) => {
    await open(page, "practice-batch", ["plain", "short-options"]);
    await row(page, 4).focus();
    await page.keyboard.press("ArrowDown");
    expect(await activeRow(page)).toBe(1);
    await expect(row(page, 1)).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("ArrowUp");
    expect(await activeRow(page)).toBe(4);
    await expect(row(page, 4)).toHaveAttribute("aria-checked", "true");
    await expect(row(page, 1)).toHaveAttribute("aria-checked", "false");
    await page.keyboard.press("ArrowUp");
    expect(await activeRow(page)).toBe(3);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("[data-quiz-count]")).toHaveText("Question 2 sur 2");
    await page.keyboard.press("ArrowLeft");
    await expect(row(page, 3)).toHaveAttribute("aria-checked", "true");
  });

  test("up and down on a row don't scroll the page, and a modifier leaves them alone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 500 });
    await open(page, "practice-batch", "long-option");
    await row(page, 1).focus();
    await page.evaluate(() => window.scrollTo(0, 0));
    await row(page, 1).evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }));
    await page.keyboard.press("Shift+ArrowDown");
    expect(await activeRow(page)).toBe(1);
    await expect(row(page, 1)).toHaveAttribute("aria-checked", "false");
    const prevented = await row(page, 1).evaluate((el) => {
      const event = new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true });
      el.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(prevented).toBe(true);
  });

  test("Tab: the question's help, once to the answers, then each row's buttons in order", async ({ page }) => {
    await open(page, "practice-batch", "english-options");
    await row(page, 3).click();
    await page.locator("[data-quiz-question]").focus();
    const reached: string[] = [];
    for (let step = 0; step < 10; step += 1) {
      await page.keyboard.press("Tab");
      reached.push(
        await page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          return el.getAttribute("role") === "radio" ? `radio ${el.getAttribute("aria-checked")}` : (el.getAttribute("aria-label") ?? "");
        }),
      );
    }
    expect(reached.slice(0, 2)).toEqual(["Afficher la traduction de la question", "radio true"]);
    expect(reached.slice(2)).toEqual([
      "Écouter la réponse 1",
      "Afficher la traduction de la réponse 1",
      "Écouter la réponse 2",
      "Afficher la traduction de la réponse 2",
      "Écouter la réponse 3",
      "Afficher la traduction de la réponse 3",
      "Écouter la réponse 4",
      "Afficher la traduction de la réponse 4",
    ]);
  });

  test("Space or Enter chooses the focused row; Enter on the chosen row checks it", async ({ page }) => {
    await open(page, "practice-immediate", ["plain", "short-options"]);
    await row(page, 2).focus();
    await page.keyboard.press("Space");
    await expect(row(page, 2)).toHaveAttribute("aria-checked", "true");
    await row(page, 1).focus();
    await page.keyboard.press("Enter");
    await expect(row(page, 1)).toHaveAttribute("aria-checked", "true");
    await expect(feedback(page)).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(feedback(page)).toBeVisible();
    await expect(feedback(page)).toBeFocused();
  });

  test("numbers 1 to 4 choose, and locked rows keep moving focus but never change", async ({ page }) => {
    await open(page, "practice-immediate", ["plain", "short-options"]);
    await page.keyboard.press("2");
    await expect(row(page, 2)).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Enter");
    await expect(feedback(page)).toBeVisible();
    await expect(row(page, 2)).toHaveAttribute("aria-disabled", "true");
    await row(page, 2).focus();
    await page.keyboard.press("ArrowDown");
    expect(await activeRow(page)).toBe(3);
    await expect(row(page, 2)).toHaveAttribute("aria-checked", "true");
    await expect(row(page, 3)).toHaveAttribute("aria-checked", "false");
    await page.keyboard.press("1");
    await expect(row(page, 1)).toHaveAttribute("aria-checked", "false");
    await row(page, 4).click({ force: true });
    await expect(row(page, 4)).toHaveAttribute("aria-checked", "false");
  });
});

test.describe("the question", () => {
  test("the situation box appears for a real situation and nowhere else", async ({ page }) => {
    for (const key of ["situation-sentence", "situation-task-sentence", "situation-only", "long-stem", "notice-and-situation"]) {
      await open(page, "practice-batch", key);
      await expect(situation(page), key).toHaveCount(1);
      await expect(situation(page)).toContainText("La situation");
    }
    for (const key of ["ask-sentence", "ask-dialogue", "framing-laquelle", "colon-laquelle", "plain", "old-straight-quotes"]) {
      await open(page, "practice-batch", key);
      await expect(situation(page), key).toHaveCount(0);
      await expect(page.locator("[data-choice-question]").getByText("La situation")).toHaveCount(0);
    }
  });

  test("the asking line becomes the heading, with the consigne quietly under it", async ({ page }) => {
    await open(page, "practice-batch", "ask-sentence");
    await expect(heading(page)).toHaveText("Quelle forme complète la phrase ?");
    await expect(page.locator("[data-choice-instruction]")).toHaveText("Complétez la phrase.");
    await expect(page.locator("[data-choice-sentence]")).toContainText("il faut que");
  });

  test("no double-angle or guillemet marks anywhere, on any real shape", async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "review");
    for (let index = 0; index < samples.length; index += 1) {
      const key = samples[index].key;
      await expect(page.locator("[data-quiz-count]")).toHaveText(`Question ${index + 1} sur ${samples.length}`);
      const text = await page.locator("[data-choice-question]").innerText();
      expect(text, key).not.toMatch(/[«»]|<<|>>/);
      const feedbackText = await feedback(page).innerText().catch(() => "");
      expect(feedbackText, `${key} correction`).not.toMatch(/[«»]|<<|>>/);
      await page.keyboard.press("ArrowRight");
    }
  });

  test("older blanks are drawn as blanks, not as raw dashes or dots", async ({ page }) => {
    await open(page, "practice-batch", "old-dashes");
    await expect(page.locator("[data-choice-sentence]")).not.toContainText("---");
    await expect(page.locator('[data-choice-sentence] [role="img"][aria-label="Partie à compléter"]')).toHaveCount(1);
    await open(page, "practice-batch", "old-straight-quotes");
    await expect(page.locator("[data-choice-sentence]")).not.toContainText("___");
    await expect(page.locator("[data-choice-sentence]")).not.toContainText("'");
  });

  test("quoted terms are emphasised, and the error passage is marked", async ({ page }) => {
    await open(page, "practice-batch", "guillemet-inline");
    await expect(page.locator("[data-choice-question] h2 em").first()).toBeVisible();
    await open(page, "practice-batch", "error-span");
    await expect(page.locator("[data-choice-sentence] mark")).toBeVisible();
    await expect(page.locator("[data-choice-sentence] mark")).toContainText(sample("error-span").errorSpan!.split(" ")[0]);
  });

  test("a long question at phone width: nothing overflows, on any real shape, in both themes", async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 390, height: 844 });
    for (const theme of ["light", "dark"]) {
      await open(page, "review", "", "&english=1", theme);
      for (let index = 0; index < samples.length; index += 1) {
        const key = samples[index].key;
        // The step's slide must not widen the page either, so this reads it before the slide ends.
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${key} sliding`).toBeLessThanOrEqual(0);
        await page.evaluate(() => Promise.all(document.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity).map((animation) => animation.finished.catch(() => {}))));
        const wide = await page.evaluate(() => {
          const box = document.querySelector("[data-choice-question]")!.getBoundingClientRect();
          const past = Array.from(document.querySelectorAll("[data-choice-question] *")).filter((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.right > box.right + 1;
          });
          const covered = Array.from(document.querySelectorAll("[data-choice-row-tools]")).flatMap((tools) => {
            const box = tools.getBoundingClientRect();
            const index = Number(tools.getAttribute("data-choice-row-tools")) - 1;
            const answer = document.querySelectorAll('[role="radio"]')[index];
            return Array.from(answer.querySelectorAll("[data-choice-option-text], [data-choice-option-english]"))
              .filter((text) => {
                const rect = text.getBoundingClientRect();
                return rect.right > box.left && rect.left < box.right && rect.bottom > box.top && rect.top < box.bottom;
              })
              .map(() => `row ${index + 1}`);
          });
          return {
            covered,
            page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            past: past.map((el) => el.tagName + "." + String(el.className).slice(0, 30)),
            wider: Array.from(document.querySelectorAll("body *"))
              .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5)
              .map((el) => el.tagName + "." + String(el.className).slice(0, 40))
              .slice(0, 8)
              .join(" "),
          };
        });
        expect(wide.page, `${key} ${wide.past.join(" ")} ${wide.wider}`).toBeLessThanOrEqual(0);
        expect(wide.past, key).toEqual([]);
        expect(wide.covered, `${key} text under buttons`).toEqual([]);
        expect(await lowContrast(page), `${theme} ${key}`).toEqual([]);
        await page.keyboard.press("ArrowRight");
      }
    }
  });

  test("a word in a question or an answer keeps its hover, and a click on it chooses the answer", async ({ page }) => {
    await page.route("**/api/vocabulary/**", (route) => route.fulfill({ json: { entries: [], word: null } }));
    await open(page, "practice-batch", "plain");
    await expect(page.locator("[data-choice-question] h2 .interactive-word").first()).toBeVisible();
    const word = row(page, 2).locator(".interactive-word").first();
    await expect(word).toBeVisible();
    await word.hover();
    await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible({ timeout: 10_000 });
    // The popup is drawn elsewhere on the page, yet its clicks travel through the row in React.
    await page.locator(".interactive-word-hover-tooltip").dispatchEvent("click");
    await expect(row(page, 2)).toHaveAttribute("aria-checked", "false");
    await word.click();
    await expect(row(page, 2)).toHaveAttribute("aria-checked", "true");
  });
});

test.describe("the correction", () => {
  test("immediate, wrong: the right answer comes from the grade, with words and icons", async ({ page }) => {
    await open(page, "practice-immediate", "plain");
    const wrong = wrongNumber("plain");
    const right = rightNumber("plain");
    await row(page, wrong).click();
    await expect(page.locator('[data-state="right"]')).toHaveCount(0);
    await primary(page).click();
    await expect(row(page, wrong)).toHaveAttribute("data-state", "wrong");
    await expect(row(page, wrong)).toContainText("Votre réponse");
    await expect(row(page, wrong)).toHaveAttribute("aria-checked", "true");
    await expect(row(page, right)).toHaveAttribute("data-state", "right");
    await expect(row(page, right)).toContainText("Bonne réponse");
    await expect(row(page, right)).toHaveAttribute("aria-checked", "false");
    await expect(row(page, right).locator("svg")).toHaveCount(1);
    await expect(feedback(page)).toContainText("Faux");
    await expect(page.locator('[data-state="right"]')).toHaveCount(1);
  });

  test("immediate, right: one right row, marked as the learner's own", async ({ page }) => {
    await open(page, "practice-immediate", "plain");
    await row(page, rightNumber("plain")).click();
    await primary(page).click();
    await expect(row(page, rightNumber("plain"))).toContainText("Votre réponse, juste");
    await expect(row(page, rightNumber("plain"))).toHaveAttribute("aria-checked", "true");
    await expect(page.locator('[data-state="wrong"]')).toHaveCount(0);
    await expect(feedback(page)).toContainText("Juste");
  });

  test("another try: a wrong answer doesn't reveal the right one", async ({ page }) => {
    await open(page, "practice-immediate", "plain", "&retry=1");
    await row(page, wrongNumber("plain")).click();
    await primary(page).click();
    await expect(row(page, wrongNumber("plain"))).toHaveAttribute("data-state", "wrong");
    await expect(page.locator('[data-state="right"]')).toHaveCount(0);
    await expect(page.getByText("Bonne réponse")).toHaveCount(0);
    await expect(feedback(page)).not.toContainText(sample("plain").explanation.slice(0, 20));
  });

  for (const mode of ["practice-batch", "exam"]) {
    test(`${mode}: nothing is revealed before the end, and the page holds no key`, async ({ page }) => {
      await open(page, mode, ["plain", "short-options"]);
      await row(page, wrongNumber("plain")).click();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowLeft");
      await expect(row(page, wrongNumber("plain"))).toHaveAttribute("data-state", "picked");
      await expect(page.locator('[data-state="right"], [data-state="wrong"]')).toHaveCount(0);
      await expect(feedback(page)).toHaveCount(0);
      const html = await page.locator("[data-quiz-mode]").innerHTML();
      expect(html).not.toContain("Bonne réponse");
      expect(html).not.toContain(sample("plain").explanation.slice(0, 20));
      const calls = await page.evaluate(() => window.__quizSample!.calls.grade.length);
      expect(calls).toBe(0);
    });
  }

  test("exam: no translation, hint or sound of the answers, but the correction comes after the end", async ({ page }) => {
    await open(page, "exam", ["english-options", "plain"]);
    await expect(page.locator("[data-choice-row-tools], [data-choice-question-tools]")).toHaveCount(0);
    await expect(page.locator("[data-choice-english]")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Écouter|traduction|indice/ })).toHaveCount(0);
    await row(page, wrongNumber("english-options")).click();
    await page.keyboard.press("ArrowRight");
    await row(page, 1).click();
    await primary(page).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Terminer l’épreuve" }).click();
    await page.getByRole("button", { name: "Revoir les questions" }).click();
    await expect(row(page, rightNumber("english-options"))).toHaveAttribute("data-state", "right");
    await expect(row(page, wrongNumber("english-options"))).toHaveAttribute("data-state", "wrong");
  });

  test("review: a blank answer says so and shows the right one, with no replayed movement", async ({ page }) => {
    await open(page, "review", ["plain", "short-options", "long-stem", "ask-dialogue"]);
    await expect(row(page, rightNumber("plain"))).toHaveAttribute("data-state", "right");
    await expect(page.locator('[role="radio"].motion-settle, [role="radio"].motion-sway')).toHaveCount(0);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('[data-state="wrong"]')).toHaveCount(1);
    await expect(page.locator('[data-state="right"]')).toHaveCount(1);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(feedback(page)).toContainText("Sans réponse");
    await expect(page.locator('[role="radio"][aria-checked="true"]')).toHaveCount(0);
    await expect(row(page, rightNumber("ask-dialogue"))).toContainText("Bonne réponse");
  });

  test("a long correction keeps its lines, and its translation opens on request", async ({ page }) => {
    await open(page, "review", "listen-choose");
    expect(sample("listen-choose").explanation).toContain("\n");
    await expect(feedback(page).locator("p").nth(1)).toBeVisible();
    await open(page, "review", "english-options");
    await expect(page.locator("[data-choice-why-english]")).toHaveCount(0);
    await feedback(page).getByRole("button", { name: "Afficher la traduction" }).click();
    await expect(page.locator("[data-choice-why-english]")).toHaveText(sample("english-options").explanationEnglish!);
  });

  test("movement respects reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "practice-immediate", "plain");
    await row(page, wrongNumber("plain")).click();
    await primary(page).click();
    await expect(row(page, wrongNumber("plain"))).toHaveAttribute("data-state", "wrong");
    const travel = await row(page, wrongNumber("plain")).evaluate((el) =>
      el
        .getAnimations()
        .flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes())
        .map((frame) => String(frame.transform ?? "none")),
    );
    for (const value of travel) expect(value).toMatch(/none|0px|matrix\(1, 0, 0, 1, 0, 0\)/);
  });
});

test.describe("help", () => {
  test("each answer opens its own translation under it, and the question its own", async ({ page }) => {
    await open(page, "practice-batch", "english-options");
    const item = sample("english-options");
    await expect(page.locator("[data-choice-english], [data-choice-option-english]")).toHaveCount(0);
    const second = page.getByRole("button", { name: "Afficher la traduction de la réponse 2" });
    await expect(second).toHaveAttribute("aria-pressed", "false");
    await second.click();
    await expect(page.locator("[data-choice-option-english]")).toHaveCount(1);
    await expect(row(page, 2).locator("[data-choice-option-english]")).toHaveText(item.optionsEnglish![1]);
    await expect(row(page, 2).locator("[data-choice-option-english]")).toHaveAttribute("lang", "en");
    await expect(page.locator("[data-choice-english]")).toHaveCount(0);
    await page.getByRole("button", { name: "Afficher la traduction de la réponse 4" }).click();
    await expect(page.locator("[data-choice-option-english]")).toHaveCount(2);
    const close = page.getByRole("button", { name: "Masquer la traduction de la réponse 2" });
    await expect(close).toHaveAttribute("aria-pressed", "true");
    await close.click();
    await expect(row(page, 2).locator("[data-choice-option-english]")).toHaveCount(0);
    await expect(row(page, 4).locator("[data-choice-option-english]")).toHaveCount(1);
    await page.getByRole("button", { name: "Afficher la traduction de la question" }).click();
    await expect(page.locator("[data-choice-english]")).toHaveText(item.questionEnglish!);

    await open(page, "practice-batch", "plain");
    await expect(page.getByRole("button", { name: /traduction/ })).toHaveCount(0);
  });

  test("the learner's translation preference opens them at the start", async ({ page }) => {
    await open(page, "practice-batch", "english-options", "&english=1");
    await expect(page.locator("[data-choice-english]")).toBeVisible();
    await expect(page.locator("[data-choice-option-english]")).toHaveCount(4);
  });

  test("pressing an answer's buttons never picks it; the rest of the row still does", async ({ page }) => {
    await page.route("**/api/vocabulary/audio**", (route) => route.fulfill({ status: 500, json: { error: "test" } }));
    await open(page, "practice-batch", "english-options");
    const saves = () => page.evaluate(() => window.__quizSample!.calls.save.length);
    const before = await saves();
    for (const name of ["Écouter la réponse 2", "Afficher la traduction de la réponse 2"]) {
      await page.getByRole("button", { name }).click();
      await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
    }
    expect(await saves()).toBe(before);
    // Lower edge of the row, away from its text: a click there still chooses.
    const box = (await row(page, 2).boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height - 3);
    await expect(row(page, 2)).toHaveAttribute("aria-checked", "true");
    await row(page, 3).locator("[data-choice-option-text]").click();
    await expect(row(page, 3)).toHaveAttribute("aria-checked", "true");
  });

  test("on a phone, an answer's two buttons stack in one narrow column, leaving the width to the French", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "practice-batch", "english-options");
    const tools = (await page.locator('[data-choice-row-tools="1"]').boundingBox())!;
    expect(tools.height).toBeGreaterThan(tools.width);
    const reserved = await row(page, 1).evaluate((el) => parseFloat(getComputedStyle(el).paddingRight));
    expect(reserved).toBeLessThan(60);
  });

  test("the buttons work on a marked row too, and never change it", async ({ page }) => {
    await open(page, "review", "english-options");
    const picked = await page.getByRole("radio", { checked: true }).count();
    await page.getByRole("button", { name: "Afficher la traduction de la réponse 1" }).click();
    await expect(row(page, 1).locator("[data-choice-option-english]")).toHaveCount(1);
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(picked);
  });

  test("the icons rest as the shared round button, and change on hover and focus, in both themes", async ({ page }) => {
    for (const theme of ["light", "dark"]) {
      await open(page, "practice-batch", "plain", "", theme);
      const button = page.getByRole("button", { name: "Écouter la réponse 1" });
      // The shared round icon button (icons pass): a line icon in the screen's tint on its circle.
      // What it looks like at rest is the shared button's business; here it must change on hover and focus.
      const look = () =>
        button.evaluate((el) => {
          const cs = getComputedStyle(el);
          return [cs.color, cs.backgroundColor, cs.boxShadow, cs.outlineStyle].join("|");
        });
      await page.mouse.move(0, 0);
      const rest = await look();
      await button.hover();
      await expect.poll(look).not.toBe(rest);
      await page.mouse.move(0, 0);
      await expect.poll(look).toBe(rest);
      await row(page, 1).focus();
      await page.keyboard.press("Tab");
      await expect(button).toBeFocused();
      await expect.poll(look).not.toBe(rest);
    }
  });

  test("the hint stays hidden until asked for, and the help buttons have tooltips", async ({ page }) => {
    await page.goto("/design/quiz?mode=practice-batch");
    await expect(page.locator("[data-choice-hint]")).toHaveCount(0);
    const hint = page.getByRole("button", { name: "Afficher l’indice" });
    await hint.hover();
    await expect(page.getByRole("tooltip").filter({ hasText: "Afficher l’indice" })).toBeVisible();
    await hint.click();
    await expect(page.locator("[data-choice-hint]")).toContainText("Cherchez ce qu’ils font");
    await page.getByRole("button", { name: "Masquer l’indice" }).click();
    await expect(page.locator("[data-choice-hint]")).toHaveCount(0);
    const sound = page.getByRole("button", { name: "Écouter la réponse 1" });
    await sound.hover();
    await expect(page.getByRole("tooltip").filter({ hasText: "Écouter la réponse 1" })).toBeVisible();
  });

  test("the question and each answer can be heard from their own button", async ({ page }) => {
    const heard: string[] = [];
    await page.route("**/api/vocabulary/audio**", async (route) => {
      heard.push(new URL(route.request().url()).searchParams.get("text") ?? route.request().url());
      await route.fulfill({ status: 500, json: { error: "test" } });
    });
    await open(page, "practice-batch", "plain");
    const item = sample("plain");
    await page.getByRole("button", { name: "Écouter la réponse 2" }).click();
    await expect.poll(() => heard.join("|")).toContain(item.options[1]);
    await expect(page.locator("[data-choice-question] [role=alert]")).toContainText("Audio indisponible");
    await page.locator("[data-choice-question-tools]").getByRole("button", { name: "Écouter la question" }).click();
    await expect.poll(() => heard.join("|")).toContain(item.question);
  });

  test("listen and choose: one sound to hear, and the answers can't be heard", async ({ page }) => {
    await open(page, "practice-batch", "listen-choose");
    await expect(page.locator("[data-choice-listen]")).toContainText("Écouter la phrase");
    await expect(page.getByRole("button", { name: /Écouter la réponse|Écouter la question/ })).toHaveCount(0);
    // The sentence to recognise isn't written out on the page either.
    await expect(page.locator("[data-choice-sentence]")).toHaveCount(0);
  });

  test("a sentence with a blank can't be read aloud, so its question has no sound", async ({ page }) => {
    await open(page, "practice-batch", "old-dashes");
    await expect(page.getByRole("button", { name: "Écouter la question" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Écouter la réponse 1" })).toBeVisible();
  });
});

test.describe("screenshots", () => {
  test.skip(!dir, "capture only, with FRENCHPREP_CHOICE_SHOTS_DIR");
  test.setTimeout(900_000);

  const check = async (page: Page, number: number) => {
    await row(page, number).click();
    await primary(page).click();
    await expect(feedback(page)).toBeVisible();
  };
  const stages: {
    name: string;
    mode: string;
    only: string | string[];
    extra?: string;
    feedback?: boolean;
    act?: (page: Page) => Promise<void>;
  }[] = [
    { name: "immediate-short", mode: "practice-immediate", only: "short-options", act: (page) => row(page, 2).click() },
    { name: "immediate-long-situation", mode: "practice-immediate", only: "long-stem", act: (page) => row(page, 3).click() },
    {
      name: "immediate-wrong-shows-right",
      mode: "practice-immediate",
      only: "ask-dialogue",
      act: (page) => check(page, wrongNumber("ask-dialogue")),
    },
    {
      name: "immediate-wrong-correction",
      mode: "practice-immediate",
      only: "long-stem",
      feedback: true,
      act: (page) => check(page, wrongNumber("long-stem")),
    },
    { name: "immediate-right", mode: "practice-immediate", only: "plain", act: (page) => check(page, rightNumber("plain")) },
    { name: "immediate-audio", mode: "practice-immediate", only: "listen-choose" },
    { name: "batch-situation-sentence", mode: "practice-batch", only: "situation-sentence", act: (page) => row(page, 2).click() },
    { name: "batch-no-situation", mode: "practice-batch", only: "ask-sentence", act: (page) => row(page, 1).click() },
    { name: "batch-long-answers", mode: "practice-batch", only: "long-option", act: (page) => row(page, 1).click() },
    {
      name: "batch-english-open",
      mode: "practice-batch",
      only: "english-options",
      extra: "&english=1",
    },
    {
      name: "batch-one-answer-translated",
      mode: "practice-batch",
      only: "english-options",
      act: (page) => page.getByRole("button", { name: "Afficher la traduction de la réponse 2" }).click(),
    },
    { name: "batch-old-shape", mode: "practice-batch", only: "old-straight-quotes" },
    { name: "batch-reported-speech", mode: "practice-batch", only: "notice-and-situation" },
    { name: "batch-error-passage", mode: "practice-batch", only: "error-span" },
    { name: "exam-long", mode: "exam", only: "long-stem", act: (page) => row(page, 4).click() },
    { name: "exam-short", mode: "exam", only: "short-options", act: (page) => row(page, 1).click() },
    { name: "exam-situation", mode: "exam", only: "situation-task-sentence" },
    { name: "exam-audio", mode: "exam", only: "listen-choose", act: (page) => row(page, 2).click() },
    { name: "review-right", mode: "review", only: "plain" },
    {
      name: "review-wrong-long",
      mode: "review",
      only: ["plain", "long-option"],
      act: async (page) => {
        await page.keyboard.press("ArrowRight");
      },
    },
    {
      name: "review-blank",
      mode: "review",
      only: ["plain", "short-options", "long-stem", "situation-sentence"],
      act: async (page) => {
        for (let step = 0; step < 3; step += 1) await page.keyboard.press("ArrowRight");
      },
    },
  ];

  for (const theme of ["light", "dark"])
    for (const [label, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]] as const)
      test(`screenshots: ${theme} ${label}`, async ({ page }) => {
        fs.mkdirSync(dir!, { recursive: true });
        await page.setViewportSize({ width, height });
        for (const stage of stages) {
          await open(page, stage.mode, stage.only, stage.extra ?? "", theme);
          await stage.act?.(page);
          await settle(page, theme);
          await page.mouse.move(0, 0);
          await page.waitForTimeout(400);
          // Focus handed to the question or correction would scroll it; start from the question.
          await page.locator("[data-quiz-mode]").evaluate((el) =>
            window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 16),
          );
          await page.waitForTimeout(100);
          if (stage.feedback) await feedback(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
          await page.waitForTimeout(100);
          await page.screenshot({ path: path.join(dir!, `${stage.name}-${theme}-${label}.png`) });
        }
      });
});
