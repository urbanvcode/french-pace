import path from "node:path";
import { test, expect } from "./fixtures";

// Always launched through run-isolated-tests.mjs; never reads the study database.
test.beforeEach(async ({ page }) => {
  expect(process.env.FRENCHPREP_TEST_DATABASE_URL).toBeTruthy();
  expect(process.env.FRENCHPREP_BLOCK_AI).toBe("1");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/ai/queue", route => route.fulfill({ json: {
    jobs: [], words: [], settings: { paused: false, autoClose: true },
  } }));
});

const surfaces = [
  ["grammar-library", "/grammar", ".grammar-studio-library, main h1"],
  ["grammar-lesson", "/grammar/cmuwnfb38003hk6v4613atx3j", "#regle"],
  ["grammar-studio", "/grammar-lab/studio?lesson=pronouns", "main h1"],
  ["word-card", "/vocabulary?q=aller", ".word-tile"],
  ["planifier", "/schedule", "main h1"],
  ["dashboard", "/", ".home-dashboard"],
  ["vocabulary", "/vocabulary", ".vocabulary-workspace"],
  ["revision-flashcard", "/flashcards?tab=revision", ".revision-studio"],
  ["essentials-colours", "/vocabulary?mode=essentials", ".essentials-topic-list"],
] as const;

for (const theme of ["light", "dark"] as const) {
  for (const [name, url, ready] of surfaces) {
    test(`${name} ${theme} review`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.emulateMedia({ colorScheme: theme });
      await page.addInitScript(theme => {
        localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
        localStorage.setItem("grammar-lesson-view", "full");
      }, theme);
      if (name === "revision-flashcard") {
        const session = {
          id: "green-sweep-flashcard", kind: "flashcards", status: "in_progress",
          createdAt: "2026-11-04T12:00:00.000Z", completedAt: null,
          questionCount: 1, score: 0, durationSeconds: null,
          meta: { mode: "flashcards", targetMode: "count", targetValue: 1, topicTitles: [], wordTitles: ["aller"] },
          questions: [{ id: "green-sweep-card", kind: "flashcards", responseType: "flashcard",
            title: "aller", question: "aller", front: "aller", back: "to go", cefrLevel: "A1",
            contextSentence: "Nous allons partir en vacances demain soir.",
            notes: "Verbe irrégulier du troisième groupe.", options: [], answer: null }],
        };
        await page.route("**/api/practice**", route => route.fulfill({ json:
          route.request().url().includes("sessionId=") ? { session } : {
            savedCount: 1, dueCount: 1, active: session,
            history: { items: [], page: 1, pageSize: 20, total: 0, pageCount: 1 },
          },
        }));
      }
      await page.goto(url);
      await expect(page.locator(ready).first()).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      if (name === "word-card") {
        await page.locator(".word-tile").filter({ has: page.getByRole("heading", { name: "aller", exact: true }) }).first().click();
        await expect(page.getByRole("button", { name: "Fermer la fiche", exact: true })).toBeVisible();
      }
      if (name === "revision-flashcard") {
        await page.getByRole("button", { name: "Reprendre", exact: true }).click();
        await page.getByRole("button", { name: "Retourner la carte" }).click();
        await expect(page.locator(".revision-flashcard.flipped")).toBeVisible();
        await expect(page.locator(".revision-flashcard h2")).toHaveCSS("max-width", "680px");
        await expect(page.locator(".revision-flashcard-back")).toHaveText("to go");
        await expect(page.locator(".revision-flashcard-grade")).toHaveCount(4);
      }
      if (name === "essentials-colours") {
        await page.locator(".essentials-category-filters").getByRole("button", { name: /^Couleurs/ }).click();
        await page.getByRole("button", { name: /Les couleurs courantes et leurs nuances/ }).click();
        await expect(page.locator(".essentials-color-grid")).toBeVisible();
        await expect(page.locator(".essentials-color-grid .essentials-color-swatch").first()).toBeVisible();
      }
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(0, 0);
      // Allow hover UI and transitions to settle with the pointer off the content.
      await page.waitForTimeout(700);
      expect(errors).toEqual([]);
      const phase = process.env.FRENCHPREP_REVIEW_PHASE;
      if (phase === "before" || phase === "after") {
        await page.screenshot({ path: path.resolve(process.env.FRENCHPREP_REVIEW_DIR || "docs/overhaul/REVIEW", `9.2-${name}-${theme}-${phase}.png`), fullPage: true, animations: "disabled" });
      }
      if (phase === "fixes" && ["revision-flashcard", "essentials-colours", "word-card"].includes(name)) {
        if (name === "word-card" && theme === "dark")
          await expect(page.locator(".word-card-modern .lexical-meta-line")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        await page.screenshot({ path: path.resolve("docs/overhaul/REVIEW", `fixes-${name}-${theme}.png`), fullPage: true, animations: "disabled" });
      }
    });
  }
}
