// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";

/**
 * T.2: the tutor directions on /design/tutor. Behaviour tests always run. Screenshots run only when
 * FRENCHPREP_TUTOR_SHOTS_DIR is set; FRENCHPREP_TUTOR_SHOTS_ONLY limits them to names that contain
 * one of its comma-separated words:
 *   FRENCHPREP_TUTOR_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/design-tutor.spec.ts
 */
const dir = process.env.FRENCHPREP_TUTOR_SHOTS_DIR;
const only = process.env.FRENCHPREP_TUTOR_SHOTS_ONLY?.split(",") ?? [];
const directions = ["thread", "desk", "page"] as const;
const themes = ["light", "dark"] as const;
const scenes = ["first", "chat", "long", "wait", "error", "offline", "history"] as const;
const forms = ["full", "mini"] as const;

async function prepare(page: Page, theme: string) {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
}

async function open(page: Page, query: string, theme = "light") {
  await prepare(page, theme);
  await page.goto(`/design/tutor?bare=1&${query}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("[data-sample-root]")).toBeVisible();
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
});

test.describe("every direction", () => {
  for (const direction of directions) {
    test(`${direction}: each moment renders in both forms with no sideways scroll on a phone`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await prepare(page, "light");
      for (const form of forms)
        for (const scene of scenes) {
          await page.goto(`/design/tutor?bare=1&d=${direction}&form=${form}&scene=${scene}`);
          await expect(page.locator(`[data-sample-root][data-scene="${scene}"]`)).toBeVisible();
          expect(await overflow(page), `${form} ${scene}`).toBeLessThanOrEqual(0);
        }
    });

    test(`${direction}: every labelled button in the reply has an icon, and icon buttons have names`, async ({ page }) => {
      await open(page, `d=${direction}&scene=chat&at=actions`);
      const buttons = page.locator("[data-action]");
      await expect(buttons.first()).toBeVisible();
      for (const button of await buttons.all()) await expect(button.locator("svg")).toHaveCount(1);
      const unnamed = await page.evaluate(() =>
        [...document.querySelectorAll("[data-sample-root] button")]
          .filter((el) => !el.textContent?.trim() && !el.getAttribute("aria-label"))
          .map((el) => el.outerHTML.slice(0, 80)),
      );
      expect(unnamed).toEqual([]);
    });

    test(`${direction}: the actions act only on a click, and show their result`, async ({ page }) => {
      await open(page, `d=${direction}&scene=chat&at=actions`);
      const action = page.locator('[data-action="Garder en note"]');
      await expect(action).toBeEnabled();
      await expect(page.getByText("Note gardée")).toHaveCount(0);
      await action.click();
      await expect(page.getByText("Note gardée")).toBeVisible();
    });

    test(`${direction}: the in-chat quiz is choices only and marks the answer`, async ({ page }) => {
      await open(page, `d=${direction}&scene=chat&at=quiz`);
      if (direction === "desk") await expect(page.locator("[data-sheet]")).toBeVisible();
      const quiz = page.locator('[data-part="quiz"]');
      await expect(quiz.getByRole("radio")).toHaveCount(3);
      await expect(quiz.locator("input, textarea")).toHaveCount(0);
      await quiz.getByRole("radio").nth(1).click();
      await expect(quiz.getByRole("radio").nth(1)).toHaveAttribute("data-state", "wrong");
      await expect(quiz.getByRole("radio").nth(0)).toHaveAttribute("data-state", "right");
    });

    test(`${direction}: the attached items show and come off`, async ({ page }) => {
      await open(page, `d=${direction}&form=mini&scene=first`);
      await expect(page.locator("[data-lesson]")).toBeVisible();
      const row = page.locator("[data-attached]");
      await expect(row.getByText("Leçon : Travailler quatre jours")).toBeVisible();
      await page.getByRole("button", { name: "Retirer : Leçon : Travailler quatre jours" }).click();
      await expect(row.getByText("Leçon : Travailler quatre jours")).toHaveCount(0);
    });

    test(`${direction}: level and French-only sit in one small control`, async ({ page }) => {
      await open(page, `d=${direction}&scene=chat`);
      const control = page.locator("[data-level-control]");
      await expect(control).toContainText("B2 · Français");
      await control.click();
      const popup = page.getByRole("dialog", { name: "Niveau et langue" });
      await popup.getByRole("button", { name: "C1" }).click();
      await popup.getByRole("switch").uncheck({ force: true });
      await expect(control).toHaveText("C1");
    });

    test(`${direction}: the picture control shows only on a connection that accepts images`, async ({ page }) => {
      await open(page, `d=${direction}&scene=chat`);
      await expect(page.locator("[data-composer]")).toBeVisible();
      await expect(page.locator("[data-image-control]")).toHaveCount(0);
      await page.goto(`/design/tutor?bare=1&d=${direction}&scene=chat&images=1`);
      await expect(page.locator("[data-image-control]")).toBeVisible();
    });

    test(`${direction}: waiting shows time and can be cancelled, and the question comes back`, async ({ page }) => {
      await open(page, `d=${direction}&scene=wait`);
      const wait = page.locator("[data-wait]");
      await expect(wait.getByRole("status")).toBeVisible();
      await expect(wait).toContainText(/\d+ s/);
      await wait.getByRole("button", { name: "Annuler" }).click();
      await expect(page.locator("[data-cancelled]")).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Votre message au tuteur" })).toHaveValue(/quoique/);
    });

    test(`${direction}: an error isn't a chat turn, keeps the question and offers a retry`, async ({ page }) => {
      await open(page, `d=${direction}&scene=error`);
      await expect(page.locator("[role=alert][data-error]")).toContainText("n’a pas pu répondre");
      await expect(page.getByRole("textbox", { name: "Votre message au tuteur" })).toHaveValue(/quoique/);
      await page.getByRole("button", { name: "Réessayer" }).click();
      await expect(page.locator("[data-wait]")).toBeVisible();
    });

    test(`${direction}: with no connection, the writing area says why and is off`, async ({ page }) => {
      await open(page, `d=${direction}&scene=offline`);
      await expect(page.locator("[data-offline]")).toContainText("Aucune connexion");
      await expect(page.getByRole("textbox", { name: "Votre message au tuteur" })).toBeDisabled();
      await expect(page.locator("[data-offline]")).not.toContainText(/API|Codex|Gemini|modèle/);
    });

    test(`${direction}: history searches, and notes have a place`, async ({ page }) => {
      await open(page, `d=${direction}&scene=history`);
      const history = page.locator("[data-history]");
      await history.getByRole("searchbox").fill("chiffres");
      await expect(history.getByText("Les chiffres à l’oral")).toBeVisible();
      await expect(history.getByText("Préparer l’expression orale")).toHaveCount(0);
      await history.getByRole("tab", { name: "Notes" }).click();
      await expect(history.locator("[data-notes]")).toContainText("néanmoins");
    });

    test(`${direction}: no guillemets show, and no provider names, in either theme`, async ({ page }) => {
      for (const theme of themes) {
        await open(page, `d=${direction}&scene=chat&at=rule`, theme);
        await expect(page.locator(".inline-quoted-term").first()).toBeAttached();
        const text = await page.locator("[data-sample-root]").innerText();
        expect(text).not.toMatch(/[«»]|Codex|Gemini|tuteur d.élite/);
      }
    });

    test(`${direction}: text stays readable in both themes`, async ({ page }) => {
      for (const theme of themes) {
        for (const query of ["scene=first", "scene=chat&at=rule", "scene=error", "form=mini&scene=chat"]) {
          await open(page, `d=${direction}&${query}`, theme);
          await settle(page, theme);
          expect(await lowContrast(page), `${theme} ${query}`).toEqual([]);
        }
      }
    });
  }
});

test("the sample's picker changes direction, form and moment", async ({ page }) => {
  await prepare(page, "light");
  await page.goto("/design/tutor");
  const root = page.locator("[data-sample-root]");
  await page.getByRole("button", { name: "B · Le bureau" }).click();
  await expect(root).toHaveAttribute("data-direction", "desk");
  await page.getByRole("button", { name: "Fenêtre" }).click();
  await expect(root).toHaveAttribute("data-form", "mini");
  await page.getByRole("button", { name: "Attente" }).click();
  await expect(root).toHaveAttribute("data-scene", "wait");
});

test("B opens a card from the conversation into the sheet", async ({ page }) => {
  await open(page, "d=desk&scene=chat");
  await page.locator('[data-token="trap"]').click();
  await expect(page.locator('[data-token="trap"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-sheet] [data-part="trap"]')).toBeInViewport();
});

test("C moves between questions, one at a time", async ({ page }) => {
  await open(page, "d=page&scene=chat&at=word");
  await expect(page.locator("[data-exchange]")).toHaveCount(1);
  await expect(page.locator("[data-exchange]")).toHaveAttribute("data-exchange", "word");
  const contents = page.getByRole("navigation", { name: "Questions de cette conversation" });
  await contents.getByRole("button").nth(2).click();
  await expect(page.locator("[data-exchange]")).toHaveAttribute("data-exchange", "rule");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Question suivante" }).click();
  await expect(page.locator("[data-exchange]")).toHaveAttribute("data-exchange", "quiz");
});

/** A place to capture: its name, its query, and what to do before the shot. */
const places: { name: string; query: string; forms: readonly ("full" | "mini")[]; act?: (page: Page) => Promise<unknown> }[] = [
  { name: "first", query: "scene=first", forms },
  { name: "correction", query: "scene=chat&at=correction", forms },
  { name: "word", query: "scene=chat&at=word", forms: ["full"] },
  { name: "rule", query: "scene=chat&at=rule", forms: ["full"] },
  { name: "quiz", query: "scene=chat&at=quiz", forms },
  {
    name: "quiz-answered",
    query: "scene=chat&at=quiz",
    forms: ["full"],
    act: (page) => page.locator('[data-part="quiz"]').getByRole("radio").nth(1).click(),
  },
  { name: "actions", query: "scene=chat&at=actions", forms: ["full"] },
  { name: "long", query: "scene=long", forms: ["full"] },
  { name: "wait", query: "scene=wait", forms },
  { name: "error", query: "scene=error", forms },
  { name: "offline", query: "scene=offline", forms: ["full"] },
  { name: "history", query: "scene=history", forms },
  {
    name: "control",
    query: "scene=chat",
    forms: ["full"],
    act: (page) => page.locator("[data-level-control]").click(),
  },
];

test.describe("screenshots", () => {
  test.skip(!dir, "Set FRENCHPREP_TUTOR_SHOTS_DIR to capture.");
  test.setTimeout(1_800_000);
  test("all directions, widths and themes", async ({ page }) => {
    fs.mkdirSync(dir!, { recursive: true });
    for (const theme of themes) {
      await prepare(page, theme);
      for (const width of [1440, 390])
        for (const direction of directions)
          for (const place of places)
            for (const form of place.forms) {
              const name = `${direction}-${form}-${place.name}-${width}-${theme}`;
              if (only.length && !only.some((word) => name.includes(word))) continue;
              await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
              await page.goto(`/design/tutor?bare=1&d=${direction}&form=${form}&${place.query}`);
              await settle(page, theme);
              await place.act?.(page);
              await page.waitForTimeout(place.act ? 500 : 0);
              await page.mouse.move(0, 0);
              await page.screenshot({ path: path.join(dir!, `${name}.png`), animations: "disabled" });
            }
    }
  });
});
