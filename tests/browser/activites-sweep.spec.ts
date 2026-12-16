// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { clearActivities, prepare, seedActivities, settle, SCHEDULE } from "./activites-fixture";

/**
 * 12.15 sweep: walks Activités and everything it opens, and lists every visible button or box with
 * square corners: a control that isn't a pill or a circle, or a box (a fill or a border) rounding
 * under 12 px. Writes the list as JSON to
 * FRENCHPREP_ACTIVITES_SWEEP_DIR; runs only when it is set.
 */
const dir = process.env.FRENCHPREP_ACTIVITES_SWEEP_DIR;
test.skip(!dir, "Set FRENCHPREP_ACTIVITES_SWEEP_DIR to sweep the Activités screen.");
test.setTimeout(180_000);
test.afterAll(clearActivities);

type Found = { state: string; what: string; radius: string; size: string };
const found: Found[] = [];

async function sweep(page: Page, state: string) {
  await page.waitForTimeout(400);
  const items = await page.evaluate(() => {
    const out: { what: string; radius: string; size: string }[] = [];
    const roots = [document.querySelector("main") || document.body, ...document.querySelectorAll("dialog[open], [popover]:popover-open")];
    const seen = new Set<Element>();
    for (const root of roots)
      for (const el of root.querySelectorAll("button, a, [role=button], [role=tab], input, select, textarea, summary, article, section, li, div, span")) {
        if (seen.has(el)) continue;
        seen.add(el);
        if (el.closest("[data-tutor-launcher], .page-wash, aside, nav[aria-label='Parcourir FrenchPrep']")) continue;
        const box = el.getBoundingClientRect();
        if (box.width < 16 || box.height < 16) continue;
        const style = getComputedStyle(el);
        if (style.visibility === "hidden" || Number(style.opacity) === 0) continue;
        const fill = style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.backgroundColor !== "transparent";
        const border = ["Top", "Right", "Bottom", "Left"].filter((side) => parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0 && style.getPropertyValue(`border-${side.toLowerCase()}-style`) !== "none").length >= 3;
        if (!fill && !border) continue;
        const radius = parseFloat(style.borderTopLeftRadius);
        const interactive = el.matches("button, a, [role=button], [role=tab], input, select, textarea, summary");
        // Rows and table cells are allowed to be square (dividers, not boxes); everything else should round.
        if (el.matches("td, th, tr, tbody, table, li") && !interactive) continue;
        // A control is a pill or a circle; a box rounds at 12 px or more.
        // A tall choice (a choice card) is a box; any other control is a pill or a circle.
        const pill = interactive && box.height <= 48;
        if (pill ? radius >= Math.min(box.height / 2 - 2, 20) : radius >= 12) continue;
        const label = (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 50);
        const cls =
          (el.getAttribute("class") || "").split(/\s+/).slice(0, 2).join(" ") +
          (el.matches("input") ? ` in ${el.parentElement?.getAttribute("class") || el.parentElement?.tagName} [${el.getAttribute("type") || "text"}]` : "");
        out.push({ what: `${el.tagName.toLowerCase()}.${cls} « ${label} »`, radius: style.borderTopLeftRadius, size: `${Math.round(box.width)}×${Math.round(box.height)}` });
      }
    return out;
  });
  for (const item of items) found.push({ state, ...item });
}

test("sweep every state for square controls and boxes", async ({ page }) => {
  await seedActivities("many");
  await prepare(page, "light");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/flashcards");
  await expect(page.getByRole("region", { name: "Activités planifiées" })).toBeVisible();
  await settle(page);
  await sweep(page, "cards");
  await page.getByRole("button", { name: "Filtres détaillés" }).click();
  await sweep(page, "detailed filters");
  await page.getByRole("group", { name: "Statut" }).getByRole("button").first().click();
  await sweep(page, "a status chosen");
  await page.getByRole("button", { name: /^Dates : / }).click();
  await sweep(page, "date picker open");
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Vue liste" }).click();
  await sweep(page, "list");
  await page.getByRole("tab", { name: "Vue cartes" }).click();
  await page.getByRole("button", { name: "Créer une activité pour aujourd’hui" }).click();
  await sweep(page, "creator step 1");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Continuer" }).click().catch(() => undefined);
  await sweep(page, "creator step 2");
  await page.keyboard.press("Escape");
  const remove = page.getByRole("button", { name: /^Supprimer l’activité personnalisée/ }).first();
  await page.locator("article[data-custom]").first().hover();
  await remove.click();
  await sweep(page, "delete confirm");
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Révision", exact: true }).click();
  await sweep(page, "revision setup");
  await page.getByRole("tab", { name: /Historique/ }).click();
  await sweep(page, "revision history");
  await page.goto(`/flashcards?tab=activities&schedule=${SCHEDULE}&activity=af-0-0`);
  await page.waitForTimeout(2500);
  await sweep(page, "open activity");
  fs.writeFileSync(path.join(dir!, "sweep.json"), JSON.stringify(found, null, 1));
  const byState = found.reduce<Record<string, number>>((all, item) => ({ ...all, [item.state]: (all[item.state] || 0) + 1 }), {});
  console.log("SWEEP", JSON.stringify(byState));
});
