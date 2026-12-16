// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { clearActivities, prepare, seedActivities, settle, SCHEDULE } from "./activites-fixture";

/**
 * Review evidence for 12.15: every reachable state of the Activités screen before its remake,
 * light and dark, at 1440 and 390. Runs only with FRENCHPREP_ACTIVITES_AUDIT_DIR set:
 *   FRENCHPREP_ACTIVITES_AUDIT_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/activites-audit.spec.ts
 */
const dir = process.env.FRENCHPREP_ACTIVITES_AUDIT_DIR;
test.skip(!dir, "Set FRENCHPREP_ACTIVITES_AUDIT_DIR to capture the Activités states.");
test.setTimeout(240_000);
test.afterAll(clearActivities);

const sizes = [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 },
];

function shooter(page: Page, theme: string, width: number) {
  return async (name: string, full = true) => {
    await settle(page);
    await page.screenshot({ path: path.join(dir!, `${name}-${theme}-${width}.png`), fullPage: full, animations: "disabled" });
  };
}

async function openList(page: Page) {
  await page.goto("/flashcards");
  await expect(page.getByRole("region", { name: "Activités planifiées" })).toBeVisible();
}

for (const theme of ["light", "dark"] as const)
  for (const size of sizes) {
    test(`list states ${theme} ${size.width}`, async ({ page }) => {
      await seedActivities("many");
      await prepare(page, theme);
      await page.setViewportSize(size);
      const shot = shooter(page, theme, size.width);
      await openList(page);
      await shot("01-list-today-cards");
      for (const [name, label] of [["02-range-overdue", "Activités manquées et non terminées"], ["03-range-future", "À venir"], ["04-range-done", "Validées"], ["05-range-all-cards", "Toutes les activités"]] as const) {
        await page.getByRole("tab", { name: label, exact: true }).click();
        await shot(name);
      }
      await page.getByRole("tab", { name: "Vue liste" }).click();
      await shot("06-all-table");
      await page.getByRole("button", { name: "Activité", exact: true }).click();
      await shot("07-table-sorted-title", false);
      await page.getByRole("button", { name: "Filtres détaillés" }).click();
      await shot("08-advanced-filters", false);
      const select = page.getByRole("button", { name: /^Dates : / }).first();
      if (await select.isVisible().catch(() => false)) {
        await select.click();
        await shot("09-advanced-select-open", false);
        await page.keyboard.press("Escape");
      }
      await page.getByRole("button", { name: "Grammaire", exact: true }).first().click();
      await shot("10-skill-grammar-table");
      await page.getByRole("tab", { name: "Vue cartes" }).click();
      await shot("11-skill-grammar-cards");
      await page.getByRole("searchbox", { name: "Rechercher une activité" }).first().fill("zzzz");
      await shot("12-search-no-result");
      await page.getByRole("searchbox", { name: "Rechercher une activité" }).first().fill("logement");
      await shot("13-search-logement");
      await page.getByRole("button", { name: "Réinitialiser les filtres" }).first().click();
      // A card's hover and its icon tooltips.
      const card = page.locator("article").first();
      await card.hover();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(dir!, `14-card-hover-${theme}-${size.width}.png`), animations: "disabled" });
      await card.getByRole("button").last().hover();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(dir!, `15-card-action-tooltip-${theme}-${size.width}.png`), animations: "disabled" });
      // Delete on a custom activity.
      const remove = page.getByRole("button", { name: /Supprimer l’activité personnalisée/ }).first();
      if (await remove.count()) {
        await remove.click();
        await shot("16-delete-confirm", false);
        await page.keyboard.press("Escape");
      }
      // The creator.
      await page.getByRole("button", { name: "Créer une activité pour aujourd’hui" }).click();
      await shot("17-create-step-1", false);
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: /Écoute/ }).first().click().catch(() => undefined);
      await shot("18-create-step-1-listening", false);
      await dialog.getByRole("button", { name: "Continuer" }).click().catch(() => undefined);
      await shot("19-create-step-2", false);
      await page.keyboard.press("Escape");
    });

    test(`few, none and revision ${theme} ${size.width}`, async ({ page }) => {
      await prepare(page, theme);
      await page.setViewportSize(size);
      const shot = shooter(page, theme, size.width);
      await seedActivities("few");
      await openList(page);
      await shot("20-few");
      await seedActivities("none");
      await openList(page);
      await shot("21-none");
      await page.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
      await shot("22-none-all");
      await page.getByRole("tab", { name: "Révision", exact: true }).click();
      await page.waitForTimeout(800);
      await shot("23-revision-setup");
      await page.getByRole("tab", { name: /Historique/ }).click();
      await page.waitForTimeout(600);
      await shot("24-revision-history");
    });

    test(`an activity's shell ${theme} ${size.width}`, async ({ page }) => {
      await seedActivities("many");
      await prepare(page, theme);
      await page.setViewportSize(size);
      const shot = shooter(page, theme, size.width);
      const activity = { id: "af-shell", skill: "grammar", title: "Le passé composé avec être", minutes: 15, learningStage: "recall", cefrLevel: "B1", guidance: "Accordez le participe avec le sujet.", focusItems: ["être", "accord"] };
      const task = { scheduleId: SCHEDULE, dateKey: "2026-11-10", activity };
      const exercise = {
        format: "interactive", title: "Une journée au passé", instructions: "Choisissez la bonne forme.", hints: [],
        questions: [0, 1, 2].map((i) => ({ id: `q${i}`, question: `Hier, elle ___ au marché (${i + 1}).`, practiceFormat: "choice", responseType: "choice", options: ["est allée", "a allé", "est allé", "a allée"] })),
      };
      const base = { id: "af-shell-attempt", requestId: "0b1cc982-3a2f-44a0-a03d-b6897a10a402", scheduleId: SCHEDULE, activityId: activity.id, activity, provider: "gemini", responses: {}, revision: 0, feedback: null, helpUsed: false, error: null, createdAt: "2026-11-10T06:00:00Z", completedAt: null, writingPrompt: null, submissions: [] };
      const history = [
        { id: "af-shell-attempt", title: "Une journée au passé", createdAt: "2026-11-10T06:00:00Z", status: "in_progress", helpUsed: false, format: "interactive" },
        { id: "af-shell-old", title: "Raconter un week-end", createdAt: "2026-11-08T06:00:00Z", status: "completed", helpUsed: true, format: "interactive" },
        { id: "af-shell-failed", title: "Préparation", createdAt: "2026-11-07T06:00:00Z", status: "failed", helpUsed: false, format: "" },
      ];
      let current: Record<string, unknown> = { ...base, status: "in_progress", exercise };
      await page.route(/\/api\/scheduled-activities\?.*(schedule|attempt)=/, (route) =>
        route.fulfill({ json: route.request().url().includes("attempt=") ? { attempt: current } : { task, resources: null, history, attempt: current } }),
      );
      const url = `/flashcards?tab=activities&schedule=${SCHEDULE}&activity=${activity.id}`;
      await page.goto(url);
      await expect(page.getByRole("region", { name: "Mission planifiée" })).toBeVisible();
      await shot("30-shell-question");
      await page.getByRole("button", { name: "Consigne et objectifs" }).click();
      await shot("31-shell-brief-open");
      await page.getByRole("button", { name: /Historique \(/ }).click();
      await shot("32-shell-history-menu", false);
      await page.keyboard.press("Escape");
      current = { ...base, status: "generating", exercise: null };
      await page.goto(url);
      await page.waitForTimeout(1200);
      await shot("33-shell-generating");
      current = { ...base, status: "failed", exercise: null, error: "La préparation n’a pas abouti. Réessayez." };
      await page.goto(url);
      await page.waitForTimeout(1200);
      await shot("34-shell-failed");
      current = { ...base, status: "evaluating", exercise };
      await page.goto(url);
      await page.waitForTimeout(1200);
      await shot("35-shell-evaluating");
    });
  }
