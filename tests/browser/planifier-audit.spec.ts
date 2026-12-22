// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { addDays, localDate, weekday } from "../../src/lib/schedule/planner";

/**
 * Review evidence for 12.13: every state of the Planifier and everything it opens, light and dark.
 * Runs only with FRENCHPREP_PLANIFIER_AUDIT_DIR set (outside the repository):
 *   FRENCHPREP_PLANIFIER_AUDIT_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/planifier-audit.spec.ts
 */
const dir = process.env.FRENCHPREP_PLANIFIER_AUDIT_DIR;
test.skip(!dir, "Set FRENCHPREP_PLANIFIER_AUDIT_DIR to capture the Planifier's states.");

const TITLE = "Planifier audit fixture";
const today = localDate();
const monday = addDays(today, 1 - weekday(today) - 7);

async function seed() {
  await db.studySchedule.deleteMany({ where: { title: TITLE } });
  const days = Array.from({ length: 28 }, (_, index) => {
    const dateKey = addDays(monday, index);
    const rest = weekday(dateKey) > 5;
    const past = dateKey < today;
    const activities = rest
      ? []
      : (["listening", "grammar", "reading", "vocabulary"] as const).map((skill, n) => ({
          id: `audit-${index}-${n}`,
          skill,
          title: ["Écouter un bulletin météo", "Le passé composé avec être", "Lire l’échange entre deux voisins", "Les mots du logement"][n],
          minutes: [20, 15, 20, 10][n],
          cefrLevel: "B1",
          guidance: "Une consigne.",
          // Two past days left half done, so « À rattraper » has entries.
          checked: past && !(index % 3 === 0 && n > 1),
          // The day's thread, so « Fil du jour » shows.
          brief: {
            version: "brief-v1",
            threadId: `audit-thread-${index}`,
            dayRole: (["input", "grammar", "output", "input"] as const)[n],
            theme: "Le logement",
            mission:
              n === 0
                ? { topic: "Trouver un logement", situation: "Vous visitez un appartement et posez vos questions au propriétaire." }
                : undefined,
            targets: { words: ["un loyer", "les charges", "un bail"], grammarTitle: "Les questions avec est-ce que" },
            operation: "discover",
            sourceActivityIds: [],
            successEvidence: "Trois questions posées.",
          },
        }));
    return {
      dateKey,
      weekNumber: Math.floor(index / 7) + 1,
      dayLabel: "Séance",
      totalMinutes: activities.reduce((sum, a) => sum + a.minutes, 0),
      activitiesJson: JSON.stringify(activities),
      themeLabel: rest ? null : "Le logement",
      isRestDay: rest,
      completed: past && !rest && activities.every((a) => a.checked),
      notesJson: index === 7 ? JSON.stringify({ text: "Revoir « être » au passé composé." }) : "{}",
    };
  });
  await db.studySchedule.create({
    data: {
      title: TITLE,
      track: "exam",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: monday,
      endDate: addDays(monday, 27),
      profileJson: "{}",
      summaryJson: JSON.stringify({ warning: "Rythme élevé : quelques jours dépassent 3 h 30." }),
      active: true,
      days: { create: days },
    },
  });
}

async function open(page: Page, theme: string, width: number) {
  await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.goto("/schedule");
  await expect(page.getByRole("region", { name: "Mon parcours" })).toBeVisible();
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await page.waitForTimeout(1200);
}

async function shot(page: Page, name: string, full = true) {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(500);
  if (full) {
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.addStyleTag({ content: `.page-wash { position: absolute !important; height: ${height}px !important; }` });
  }
  await page.screenshot({ path: path.join(dir!, `${name}.png`), fullPage: full, animations: "disabled" });
}

test.beforeEach(seed);
test.afterAll(async () => {
  await db.studySchedule.deleteMany({ where: { title: TITLE } });
});

for (const width of [1440, 390])
 for (const base of ["light", "dark"])
  test(`every state: ${base} ${width}`, async ({ page }) => {
    test.setTimeout(240_000);
    fs.mkdirSync(dir!, { recursive: true });
    await open(page, base, width);
    const theme = `${base}-${width}`;
    await shot(page, `${theme}-01-today`);
    // A study day of next week, so the session has cards to tick (12.13c: the week's tiles are in Semaine).
    await page.getByRole("tab", { name: "Semaine", exact: true }).click();
    await page.getByRole("button", { name: "Semaine suivante", exact: true }).click();
    await page.locator("[data-part=week-day]").first().click();
    await shot(page, `${theme}-02-week-study-day`);
    for (const [view, name] of [["Semaine", "03-semaine"], ["Mois", "04-mois"]] as const) {
      await page.getByRole("tab", { name: view, exact: true }).click();
      await shot(page, `${theme}-${name}`);
    }
    await page.getByRole("tab", { name: /^À rattraper/ }).click();
    await shot(page, `${theme}-05-rattraper`);
    await page.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
    await shot(page, `${theme}-06-toutes`);
    await page.getByRole("tab", { name: "Grille", exact: true }).click();
    // Dialogs from the path card.
    for (const [label, name] of [
      ["Vos programmes", "09-historique"],
      ["Supprimer le programme", "10-supprimer"],
    ] as const) {
      await page.locator("[data-part=programme-menu]").click();
      await page.getByRole("menuitem", { name: label, exact: true }).click();
      await expect(page.getByRole("dialog").or(page.getByRole("alertdialog")).first()).toBeVisible();
      await shot(page, `${theme}-${name}`, false);
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog:modal")).toHaveCount(0);
    }
    // An activity's popup, from a card's info button.
    await page.getByRole("tab", { name: "Semaine", exact: true }).click();
    await page.getByRole("button", { name: "Semaine suivante", exact: true }).click();
    await page.locator("[data-part=week-day]").first().click();
    await page.getByRole("button", { name: /^Voir les consignes/ }).first().click();
    await expect(page.locator("dialog:modal")).toBeVisible();
    await shot(page, `${theme}-11-activite`, false);
    await page.keyboard.press("Escape");
    // The setup wizard.
    await page.locator("[data-part=programme-menu]").click();
    await page.getByRole("menuitem", { name: "Nouveau programme", exact: true }).click();
    await shot(page, `${theme}-12-nouveau`);
    for (const step of ["13-nouveau-2", "14-nouveau-3"]) {
      await page.getByRole("button", { name: "Continuer", exact: true }).click();
      await shot(page, `${theme}-${step}`);
    }
  });
