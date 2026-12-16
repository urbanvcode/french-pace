// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";

/**
 * The 10.1 quiz shell on /design/quiz. Behaviour tests always run. Screenshots run only when
 * FRENCHPREP_QUIZ_SHOTS_DIR is set:
 *   FRENCHPREP_QUIZ_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/design-quiz.spec.ts -g screenshots
 */
const dir = process.env.FRENCHPREP_QUIZ_SHOTS_DIR;
const themes = ["light", "dark"] as const;

async function prepare(page: Page, theme: string) {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
}
async function ready(page: Page, theme: string) {
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await expect(shell(page)).not.toHaveAttribute("data-quiz-phase", "loading");
}
const shell = (page: Page) => page.locator("[data-quiz-mode]");
const url = (mode: string, extra = "") => `/design/quiz?mode=${mode}${extra}`;
async function open(page: Page, mode: string, extra = "", theme = "light") {
  await prepare(page, theme);
  await page.goto(url(mode, extra));
  await ready(page, theme);
}
async function reload(page: Page, theme = "light") {
  await page.reload();
  await ready(page, theme);
}
const count = (page: Page) => page.locator("[data-quiz-count]");
const row = (page: Page, number: number) => page.getByRole("radio").nth(number - 1);
const primary = (page: Page) => page.locator("[data-quiz-primary]");
const feedback = (page: Page) => page.locator("[data-quiz-feedback]");
const pickedRow = (page: Page) => page.locator('[role="radio"][data-state="picked"]');
const calls = (page: Page) =>
  page.evaluate(() => {
    const sample = window.__quizSample!.calls;
    return { load: sample.load, save: sample.save, grade: sample.grade, finish: sample.finish };
  });
const clearFault = (page: Page, fault: string) =>
  page.evaluate((fault) => window.__quizSample!.faults.delete(fault as never), fault);
const focused = (page: Page) =>
  page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    return {
      question: active?.hasAttribute("data-quiz-question") ?? false,
      feedback: active?.hasAttribute("data-quiz-feedback") ?? false,
      results: active?.hasAttribute("data-quiz-results") ?? false,
      primary: active?.getAttribute("data-quiz-primary") ?? null,
      tag: active?.tagName,
    };
  });
/** Takes the focus to the quiz but off any button, as a learner who has moved on would be. */
const focusQuestion = (page: Page) => page.locator("[data-quiz-question]").focus();

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
});

test.describe("modes", () => {
  test("practice-immediate reveals after checking, then locks the answer", async ({ page }) => {
    await open(page, "practice-immediate");
    await expect(primary(page)).toHaveText("Vérifier");
    await expect(primary(page)).toHaveAttribute("aria-disabled", "true");
    await primary(page).click({ force: true });
    await expect(page.locator("[data-quiz-note]")).toHaveText("Choisissez d’abord une réponse.");
    expect((await calls(page)).grade).toEqual([]);

    await row(page, 2).click();
    await expect(feedback(page)).toHaveCount(0);
    await primary(page).click();
    await expect(feedback(page)).toContainText("Juste");
    await expect(row(page, 2)).toHaveAttribute("data-state", "right");
    await expect(primary(page)).toHaveText("Suivant");
    await row(page, 3).click({ force: true });
    await expect(row(page, 2)).toHaveAttribute("data-state", "right");
    await expect(row(page, 3)).toHaveAttribute("data-state", "idle");
  });

  test("practice-batch shows nothing until the end, refuses gaps, then corrects", async ({ page }) => {
    await open(page, "practice-batch", "&n=3");
    await row(page, 1).click();
    await expect(feedback(page)).toHaveCount(0);
    await expect(pickedRow(page)).toHaveCount(1);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(count(page)).toHaveText("Question 3 sur 3");
    await expect(primary(page)).toHaveText("Corriger");
    await primary(page).click();
    await expect(count(page)).toHaveText("Question 2 sur 3");
    await expect(page.locator("[data-quiz-note]")).toHaveText("Il reste 2 questions à faire.");
    await row(page, 3).click();
    await page.keyboard.press("ArrowRight");
    await row(page, 3).click();
    await expect(feedback(page)).toHaveCount(0);
    await primary(page).click();
    await expect(page.locator("[data-quiz-results]")).toContainText("sur 3");
    expect((await calls(page)).grade).toEqual([]);
  });

  test("exam reveals nothing before the end, asks first, and can end with blanks", async ({ page }) => {
    await open(page, "exam", "&n=3");
    await row(page, 1).click();
    await expect(pickedRow(page)).toHaveCount(1);
    await expect(feedback(page)).toHaveCount(0);
    await expect(page.locator('[role="radio"][data-state="right"],[role="radio"][data-state="wrong"]')).toHaveCount(0);
    const text = await page.locator("main, body").first().innerText();
    expect(text).not.toContain("Le texte dit qu");
    expect(await page.content()).not.toContain("correctIndex");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(primary(page)).toHaveText("Terminer l’épreuve");
    await primary(page).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("Il reste 2 questions sans réponse");
    await dialog.getByRole("button", { name: "Continuer l’épreuve" }).click();
    await expect(dialog).toHaveCount(0);
    expect((await calls(page)).finish).toBe(0);
    await primary(page).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Terminer l’épreuve" }).click();
    await expect(page.locator("[data-quiz-results]")).toBeVisible();

    // Only now.
    await page.getByRole("button", { name: "Revoir les questions" }).click();
    await expect(shell(page)).toHaveAttribute("data-quiz-phase", "reviewing");
    await expect(feedback(page)).toBeVisible();
    await expect(row(page, 1)).toHaveAttribute("data-state", "wrong");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(primary(page)).toHaveText("Retour aux résultats");
    await primary(page).click();
    await expect(page.locator("[data-quiz-results]")).toBeVisible();
  });

  test("review only reads: corrections show, nothing saves, answers can't change", async ({ page }) => {
    await open(page, "review");
    await expect(shell(page)).toHaveAttribute("data-quiz-phase", "reviewing");
    await expect(feedback(page)).toContainText("Juste");
    await expect(page.locator("[data-quiz-save-status]")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Marquer pour y revenir" })).toHaveCount(0);
    await row(page, 1).click({ force: true });
    await page.keyboard.press("1");
    await expect(row(page, 2)).toHaveAttribute("data-state", "right");
    await page.keyboard.press("ArrowRight");
    await expect(count(page)).toHaveText("Question 2 sur 5");
    await expect(feedback(page)).toContainText("Faux");
    expect((await calls(page)).save).toEqual([]);
  });

  test("the one count and progress display says the same in text and for screen readers", async ({ page }) => {
    await open(page, "practice-batch");
    await expect(page.getByText(/Question \d+ sur \d+/)).toHaveCount(1);
    const bar = page.getByRole("progressbar");
    await expect(bar).toHaveCount(1);
    await expect(bar).toHaveAttribute("aria-valuenow", "0");
    await expect(bar).toHaveAttribute("aria-valuemax", "5");
    await row(page, 1).click();
    await expect(bar).toHaveAttribute("aria-valuenow", "1");
    await expect(bar).toHaveAttribute("aria-label", "1 question faite sur 5");
    const scale = await bar.locator("span").evaluate((el) => (el as HTMLElement).style.transform);
    expect(scale).toBe("scaleX(0.2)");
  });

  test("a locked row keeps its colour under the pointer, in both themes", async ({ page }) => {
    for (const theme of themes) {
      await open(page, "review", "", theme);
      const right = row(page, 2);
      const before = await right.evaluate((el) => getComputedStyle(el).backgroundColor);
      await right.hover();
      await page.waitForTimeout(300);
      expect(await right.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(before);
    }
  });

  test("all questions: the panel jumps, shows state, and hides verdicts in an exam", async ({ page }) => {
    await open(page, "exam", "&n=6");
    await row(page, 1).click();
    await page.getByRole("button", { name: "Marquer pour y revenir" }).click();
    await page.getByRole("button", { name: "Toutes les questions" }).click();
    const grid = page.locator("[data-quiz-grid]");
    await expect(grid.getByRole("button")).toHaveCount(6);
    await expect(grid.getByRole("button", { name: "Question 1, faite, marquée" })).toHaveAttribute("aria-current", "true");
    await expect(grid.locator("svg")).toHaveCount(1); // the flag, and no verdict icon
    await grid.getByRole("button", { name: "Question 4, à faire" }).click();
    await expect(count(page)).toHaveText("Question 4 sur 6");

    await open(page, "review");
    await page.getByRole("button", { name: "Toutes les questions" }).click();
    await expect(page.getByRole("button", { name: "Question 1, réponse juste" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Question 2, réponse fausse" })).toBeVisible();
  });
});

test.describe("keyboard", () => {
  test("1 to 4 pick, arrows move, Enter checks and goes on", async ({ page }) => {
    await open(page, "practice-immediate");
    await page.keyboard.press("3");
    await expect(row(page, 3)).toHaveAttribute("data-state", "picked");
    await page.keyboard.press("2");
    await expect(row(page, 2)).toHaveAttribute("data-state", "picked");
    await page.keyboard.press("Enter");
    await expect(feedback(page)).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(count(page)).toHaveText("Question 2 sur 5");
    await page.keyboard.press("ArrowLeft");
    await expect(count(page)).toHaveText("Question 1 sur 5");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(count(page)).toHaveText("Question 3 sur 5");
  });

  test("shortcuts don't fire in a text field, inside or outside the quiz", async ({ page }) => {
    await open(page, "practice-batch");
    for (const where of ["[data-quiz-question]", "body"]) {
      await page.evaluate((where) => {
        const field = document.createElement("input");
        field.id = "probe";
        document.querySelector(where)!.appendChild(field);
      }, where);
      await page.locator("#probe").focus();
      await page.keyboard.type("12");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("Enter");
      await expect(page.locator("#probe")).toHaveValue("12");
      await expect(pickedRow(page)).toHaveCount(0);
      await expect(count(page)).toHaveText("Question 1 sur 5");
      await page.evaluate(() => document.querySelector("#probe")!.remove());
    }
    await page.evaluate(() => {
      const box = document.createElement("div");
      box.id = "probe";
      box.setAttribute("contenteditable", "true");
      document.querySelector("[data-quiz-question]")!.appendChild(box);
    });
    await page.locator("#probe").focus();
    await page.keyboard.type("3");
    await expect(page.locator("#probe")).toHaveText("3");
    await expect(pickedRow(page)).toHaveCount(0);
  });

  test("Enter presses the focused button, not the main action", async ({ page }) => {
    await open(page, "practice-batch");
    await page.keyboard.press("ArrowRight");
    await expect(count(page)).toHaveText("Question 2 sur 5");
    await page.getByRole("button", { name: "Question précédente" }).focus();
    await page.keyboard.press("Enter");
    await expect(count(page)).toHaveText("Question 1 sur 5");
  });

  test("a control elsewhere on the page, the dialog and the panel keep their keys", async ({ page }) => {
    await open(page, "exam");
    await page.evaluate(() => {
      const link = document.createElement("a");
      link.id = "outside";
      link.href = "#x";
      link.textContent = "ailleurs";
      document.body.appendChild(link);
    });
    await page.locator("#outside").focus();
    await page.keyboard.press("1");
    await page.keyboard.press("ArrowRight");
    await expect(pickedRow(page)).toHaveCount(0);
    await expect(count(page)).toHaveText("Question 1 sur 5");

    await page.getByRole("button", { name: "Toutes les questions" }).click();
    await page.keyboard.press("1");
    await page.keyboard.press("ArrowRight");
    await expect(pickedRow(page)).toHaveCount(0);
    await expect(count(page)).toHaveText("Question 1 sur 5");
    await page.keyboard.press("Escape");

    await page.locator("[data-quiz-grid]").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Toutes les questions" }).click();
    await page.getByRole("button", { name: /Question 5/ }).click();
    await primary(page).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("1");
    await page.keyboard.press("ArrowLeft");
    await expect(count(page)).toHaveText("Question 5 sur 5");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });

  test("a held key, browser shortcuts and a handled key do nothing; up and down scroll", async ({ page }) => {
    await open(page, "practice-batch");
    await page.evaluate(() => {
      const fire = (init: KeyboardEventInit) =>
        document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
      fire({ key: "1", repeat: true });
      fire({ key: "2", ctrlKey: true });
      fire({ key: "ArrowRight", altKey: true });
      fire({ key: "ArrowRight", metaKey: true });
      fire({ key: "ArrowDown" });
    });
    await expect(pickedRow(page)).toHaveCount(0);
    await expect(count(page)).toHaveText("Question 1 sur 5");
    await page.evaluate(() => {
      const box = document.querySelector("[data-quiz-question]")!;
      box.addEventListener("keydown", (event) => event.preventDefault(), { once: true });
      box.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
    });
    await expect(count(page)).toHaveText("Question 1 sur 5");
  });

  test("a held Enter can't run through the quiz", async ({ page }) => {
    await open(page, "practice-batch");
    await page.keyboard.press("1");
    await focusQuestion(page);
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await expect(count(page)).toHaveText("Question 2 sur 5");
  });

  test("the last Enter in batch goes to the button first, so one key can't end the attempt", async ({ page }) => {
    await open(page, "practice-batch", "&n=2");
    await page.keyboard.press("1");
    await page.keyboard.press("Enter");
    await page.keyboard.press("1");
    await focusQuestion(page);
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-quiz-note]")).toHaveText("Appuyez encore sur Entrée pour corriger.");
    expect((await focused(page)).primary).toBe("finish");
    expect((await calls(page)).finish).toBe(0);
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-quiz-results]")).toBeVisible();
  });
});

test.describe("focus", () => {
  test("moving focus: next question, correction, results, review", async ({ page }) => {
    await open(page, "practice-immediate", "&n=2");
    expect((await focused(page)).question).toBe(false); // opening doesn't take the focus
    await row(page, 2).click();
    await primary(page).click();
    await expect(feedback(page)).toBeVisible();
    await expect.poll(async () => (await focused(page)).feedback).toBe(true);
    await primary(page).click();
    await expect(count(page)).toHaveText("Question 2 sur 2");
    await expect.poll(async () => (await focused(page)).question).toBe(true);
    await row(page, 1).click();
    await primary(page).click();
    await expect(feedback(page)).toBeVisible();
    await primary(page).click();
    await expect(page.locator("[data-quiz-results]")).toBeVisible();
    await expect.poll(async () => (await focused(page)).results).toBe(true);
    await page.getByRole("button", { name: "Revoir les questions" }).click();
    await expect.poll(async () => (await focused(page)).question).toBe(true);
    await expect(page.locator("[data-quiz-question]")).toHaveAttribute("aria-label", "Question 1 sur 2");
  });

  test("the question's focus target shows no ring of its own; real controls do", async ({ page }) => {
    await open(page, "practice-batch");
    await page.keyboard.press("ArrowRight");
    const outline = await page.locator("[data-quiz-question]").evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).toBe("none");
    await page.keyboard.press("Tab");
    const ring = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
    expect(ring).not.toBe("none");
  });

  test("Tab reaches every control in order, with no trap", async ({ page }) => {
    await open(page, "practice-batch");
    await page.keyboard.press("ArrowRight");
    const reached: string[] = [];
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press("Tab");
      reached.push(
        await page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          return el.getAttribute("aria-label") || el.innerText?.slice(0, 12) || el.tagName;
        }),
      );
    }
    expect(reached).toContain("Question précédente");
    expect(reached.some((name) => name === "Suivant")).toBe(true);
    expect(new Set(reached).size).toBeGreaterThan(6);
  });
});

test.describe("motion", () => {
  test("moving between questions uses the shared step, forward and back", async ({ page }) => {
    await open(page, "practice-batch");
    await page.keyboard.press("ArrowRight");
    const forward = page.locator("[data-quiz-question]");
    await expect(forward).toHaveClass(/motion-step-forward/);
    const name = await forward.evaluate((el) => getComputedStyle(el).animationName);
    expect(name).toBe("motion-step-forward");
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("[data-quiz-question]")).toHaveClass(/motion-step-back/);
  });

  test("reduced motion: no movement, a short fade at most, from the device or Réglages", async ({ page }) => {
    const measure = async () => {
      await page.keyboard.press("ArrowRight");
      const { duration, travel } = await page.locator("[data-quiz-question]").evaluate(async (el) => {
        const animation = el.getAnimations()[0];
        const timing = animation?.effect?.getComputedTiming();
        const keyframes = (animation?.effect as KeyframeEffect | undefined)?.getKeyframes() ?? [];
        return {
          duration: Number(timing?.duration ?? 0),
          travel: keyframes.map((frame) => String(frame.transform ?? "")).join(" "),
        };
      });
      const meter = await page
        .locator("[role=progressbar] span")
        .evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration) * 1000);
      return { duration, travel, meter };
    };
    await open(page, "practice-batch");
    const normal = await measure();
    expect(normal.duration).toBeGreaterThan(100);
    expect(normal.meter).toBeGreaterThan(100);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await reload(page);
    const device = await measure();
    expect(device.duration).toBeLessThanOrEqual(100);
    expect(device.meter).toBeLessThanOrEqual(100);
    expect(device.travel).toMatch(/0px/);
    const moved = await page.locator("[data-quiz-question]").evaluate((el) => getComputedStyle(el).transform);
    expect(moved === "none" || moved === "matrix(1, 0, 0, 1, 0, 0)").toBe(true);
  });
});

test.describe("saving", () => {
  test("reload restores answers, position and flags through the adapter", async ({ page }) => {
    await open(page, "practice-batch");
    await row(page, 3).click();
    await page.getByRole("button", { name: "Marquer pour y revenir" }).click();
    await page.keyboard.press("ArrowRight");
    await row(page, 2).click();
    await expect(shell(page)).toHaveAttribute("data-quiz-save", "saved");
    await reload(page);
    await expect(count(page)).toHaveText("Question 2 sur 5");
    await expect(row(page, 2)).toHaveAttribute("data-state", "picked");
    await page.keyboard.press("ArrowLeft");
    await expect(row(page, 3)).toHaveAttribute("data-state", "picked");
    await expect(page.getByRole("button", { name: "Retirer le repère" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "2");
  });

  test("reload after a graded answer shows it without grading again", async ({ page }) => {
    await open(page, "practice-immediate");
    await row(page, 2).click();
    await primary(page).click();
    await expect(feedback(page)).toBeVisible();
    await expect(shell(page)).toHaveAttribute("data-quiz-save", "saved");
    await reload(page);
    await expect(feedback(page)).toContainText("Juste");
    expect((await calls(page)).grade).toEqual([]);
  });

  test("reload in an exam restores answers and still reveals nothing", async ({ page }) => {
    await open(page, "exam");
    await row(page, 2).click();
    await expect(shell(page)).toHaveAttribute("data-quiz-save", "saved");
    await reload(page);
    await expect(row(page, 2)).toHaveAttribute("data-state", "picked");
    await expect(feedback(page)).toHaveCount(0);
  });

  test("a failed save is told plainly, keeps the answer, and retrying saves it", async ({ page }) => {
    await open(page, "practice-batch", "&fail=save");
    await row(page, 3).click();
    const alert = page.locator('[data-quiz-alert="save"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveAttribute("role", "alert");
    await expect(alert).toContainText("n’a pas été enregistrée");
    await expect(page.locator("[data-quiz-save-status]")).toHaveText(/Non enregistré/);
    await expect(row(page, 3)).toHaveAttribute("data-state", "picked");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await expect(row(page, 3)).toHaveAttribute("data-state", "picked");

    // Moving tries the save again. Let those tries fail first, or one succeeds and there's nothing to retry.
    await expect
      .poll(async () => {
        const before = (await calls(page)).save.length;
        await page.waitForTimeout(250);
        const state = await shell(page).getAttribute("data-quiz-save");
        return state === "failed" && (await calls(page)).save.length === before;
      })
      .toBe(true);
    await clearFault(page, "save");
    await alert.getByRole("button", { name: "Réessayer" }).click();
    await expect(alert).toHaveCount(0);
    await expect(shell(page)).toHaveAttribute("data-quiz-save", "saved");
    await reload(page);
    await expect(row(page, 3)).toHaveAttribute("data-state", "picked");
  });

  test("leaving during a failed save asks first", async ({ page }) => {
    await open(page, "practice-batch", "&fail=save");
    await row(page, 1).click();
    await expect(page.locator('[data-quiz-alert="save"]')).toBeVisible();
    const prevented = await page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(prevented).toBe(true);
    await clearFault(page, "save");
    await page.locator('[data-quiz-alert="save"]').getByRole("button", { name: "Réessayer" }).click();
    await expect(page.locator('[data-quiz-alert="save"]')).toHaveCount(0);
    const after = await page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(after).toBe(false);
  });

  test("a conflict asks for a reload instead of overwriting", async ({ page }) => {
    await open(page, "practice-batch", "&fail=conflict");
    await row(page, 1).click();
    await expect(page.locator('[data-quiz-alert="conflict"]')).toContainText("dans un autre onglet");
    await page.keyboard.press("ArrowRight");
    await row(page, 2).click();
    expect((await calls(page)).save).toHaveLength(1);
    await expect(page.locator('[data-quiz-alert="conflict"]').getByRole("button", { name: "Recharger" })).toBeVisible();
  });

  test("failed grade, finish and load each say so, keep the answers and can be retried", async ({ page }) => {
    await open(page, "practice-immediate", "&fail=grade");
    await row(page, 2).click();
    await primary(page).click();
    const grade = page.locator('[data-quiz-alert="grade"]');
    await expect(grade).toContainText("Votre réponse est gardée");
    await expect(row(page, 2)).toHaveAttribute("data-state", "picked");
    await clearFault(page, "grade");
    await grade.getByRole("button", { name: "Réessayer" }).click();
    await expect(feedback(page)).toContainText("Juste");

    await open(page, "exam", "&fail=finish&n=1");
    await row(page, 1).click();
    await primary(page).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Terminer l’épreuve" }).click();
    const finish = page.locator('[data-quiz-alert="finish"]');
    await expect(finish).toContainText("Toutes vos réponses sont gardées");
    await expect(row(page, 1)).toHaveAttribute("data-state", "picked");
    await expect(feedback(page)).toHaveCount(0);
    await clearFault(page, "finish");
    await finish.getByRole("button", { name: "Réessayer" }).click();
    await expect(page.locator("[data-quiz-results]")).toBeVisible();

    await open(page, "exam", "&fail=load");
    await expect(shell(page)).toHaveAttribute("data-quiz-phase", "load-failed");
    await expect(shell(page).getByRole("alert")).toContainText("n’a pas pu s’ouvrir");
    await clearFault(page, "load");
    await page.getByRole("button", { name: "Réessayer" }).click();
    await expect(shell(page)).toHaveAttribute("data-quiz-phase", "active");
  });

  test("a double press records once: grade, and finish", async ({ page }) => {
    await open(page, "practice-immediate", "&delay=250&n=1");
    await row(page, 2).click();
    await primary(page).dblclick();
    await expect(feedback(page)).toBeVisible();
    expect((await calls(page)).grade).toEqual(["q1"]);

    await primary(page).dblclick();
    await expect(page.locator("[data-quiz-results]")).toBeVisible();
    expect((await calls(page)).finish).toBe(1);
  });

  test("racing saves can't overlap or leave an old answer behind", async ({ page }) => {
    await open(page, "practice-batch", "&delay=200");
    await page.keyboard.press("1");
    await page.keyboard.press("2");
    await page.keyboard.press("3");
    await page.keyboard.press("4");
    await expect(shell(page)).toHaveAttribute("data-quiz-save", "saved");
    const saves = (await calls(page)).save;
    expect(saves.length).toBeLessThanOrEqual(2);
    expect(saves.at(-1)?.answers.q1).toBe(3);
    await reload(page);
    await expect(row(page, 4)).toHaveAttribute("data-state", "picked");
  });
});

test.describe("design", () => {
  test("every labelled button has an icon, and every round one a name and tooltip", async ({ page }) => {
    await open(page, "practice-batch");
    const buttons = shell(page).getByRole("button");
    for (const button of await buttons.all()) {
      await expect(button.locator("svg")).toHaveCount(1);
      const name = (await button.getAttribute("aria-label")) || (await button.innerText());
      expect(name.trim().length).toBeGreaterThan(0);
    }
    await page.getByRole("button", { name: "Question suivante" }).hover();
    await expect(page.getByRole("tooltip")).toContainText("Question suivante");
    const fill = await primary(page).evaluate((el) => getComputedStyle(el).borderRadius);
    expect(parseFloat(fill)).toBeGreaterThan(15);
  });

  test("readable in both themes, at both widths, in every mode, with no sideways scroll", async ({ page }) => {
    for (const theme of themes) {
      await page.emulateMedia({ colorScheme: theme });
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 844 });
        for (const mode of ["practice-immediate", "practice-batch", "exam", "review"]) {
          await open(page, mode, mode === "exam" ? "&fail=save" : "", theme);
          // The same browser ran this mode at the other width: start it clean.
          if (mode !== "review") {
            await page.getByRole("button", { name: "Recommencer l’exemple" }).click();
            await row(page, 2).click();
          }
          if (mode === "practice-immediate") await primary(page).click();
          if (mode === "exam") await expect(page.locator('[data-quiz-alert="save"]')).toBeVisible();
          await page.waitForTimeout(500);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          expect(overflow, `${theme} ${width} ${mode}`).toBeLessThanOrEqual(0);
          expect(await lowContrast(page), `${theme} ${width} ${mode}`).toEqual([]);
        }
      }
    }
  });
});

test.describe("screenshots", () => {
  test.skip(!dir, "capture only, with FRENCHPREP_QUIZ_SHOTS_DIR");
  test.setTimeout(600_000);

  const stages: { name: string; mode: string; extra?: string; act?: (page: Page) => Promise<void> }[] = [
    {
      name: "immediate-question",
      mode: "practice-immediate",
      act: async (page) => {
        await row(page, 2).click();
      },
    },
    {
      name: "immediate-checked",
      mode: "practice-immediate",
      act: async (page) => {
        await row(page, 2).click();
        await primary(page).click();
        await expect(feedback(page)).toBeVisible();
      },
    },
    {
      name: "batch",
      mode: "practice-batch",
      act: async (page) => {
        await row(page, 3).click();
        await page.keyboard.press("ArrowRight");
        await expect(count(page)).toHaveText("Question 2 sur 5");
        await row(page, 1).click();
      },
    },
    {
      name: "exam",
      mode: "exam",
      act: async (page) => {
        await row(page, 3).click();
        await page.getByRole("button", { name: "Marquer pour y revenir" }).click();
      },
    },
    {
      name: "exam-confirm",
      mode: "exam",
      extra: "&n=3",
      act: async (page) => {
        await row(page, 1).click();
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("ArrowRight");
        await expect(primary(page)).toHaveText("Terminer l’épreuve");
        await primary(page).click();
        await expect(page.getByRole("alertdialog")).toBeVisible();
      },
    },
    {
      name: "exam-results",
      mode: "exam",
      extra: "&n=2",
      act: async (page) => {
        await row(page, 2).click();
        await page.keyboard.press("ArrowRight");
        await primary(page).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Terminer l’épreuve" }).click();
        await expect(page.locator("[data-quiz-results]")).toBeVisible();
      },
    },
    { name: "review", mode: "review" },
    {
      name: "review-all-questions",
      mode: "review",
      act: async (page) => {
        await page.getByRole("button", { name: "Toutes les questions" }).click();
        await expect(page.locator("[data-quiz-grid]")).toBeVisible();
      },
    },
    {
      name: "failed-save",
      mode: "practice-batch",
      extra: "&fail=save",
      act: async (page) => {
        await row(page, 2).click();
        await expect(page.locator('[data-quiz-alert="save"]')).toBeVisible();
      },
    },
    {
      name: "exam-all-questions",
      mode: "exam",
      extra: "&n=20",
      act: async (page) => {
        await row(page, 1).click();
        await page.getByRole("button", { name: "Marquer pour y revenir" }).click();
        await page.getByRole("button", { name: "Toutes les questions" }).click();
        await expect(page.locator("[data-quiz-grid]")).toBeVisible();
      },
    },
  ];

  for (const theme of themes)
    for (const [label, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]] as const)
      test(`screenshots: ${theme} ${label}`, async ({ page }) => {
        fs.mkdirSync(dir!, { recursive: true });
        await page.setViewportSize({ width, height });
        for (const stage of stages) {
          await open(page, stage.mode, stage.extra ?? "", theme);
          await stage.act?.(page);
          await settle(page, theme);
          await page.mouse.move(0, 0);
          await page.waitForTimeout(400);
          await page.screenshot({ path: path.join(dir!, `${stage.name}-${theme}-${label}.png`) });
        }
      });
});
