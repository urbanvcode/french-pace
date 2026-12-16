// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import { test } from "./fixtures";
import { readConformance } from "./design-conformance";

/**
 * A survey, not a gate (12.13c, for the manager): where do controls in one row have different
 * heights on other screens? Writes the « row height » findings to FRENCHPREP_ROW_SURVEY (a JSON file).
 */
const out = process.env.FRENCHPREP_ROW_SURVEY;
const routes = ["/flashcards", "/listening", "/reading", "/writing", "/speaking", "/vocabulary", "/grammar", "/settings"];

test("row heights on other screens", async ({ page }) => {
  test.skip(!out, "set FRENCHPREP_ROW_SURVEY to run the survey");
  test.setTimeout(240_000);
  const found: Record<string, string[]> = {};
  for (const theme of ["light"])
    for (const width of [1440, 390])
      for (const route of routes) {
        await page.setViewportSize({ width, height: 1000 });
        await page.addInitScript((theme) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme })), theme);
        await page.goto(route);
        await page.waitForTimeout(1500);
        const rows = (await readConformance(page, ["main"])).filter((v) => v.rule === "row height").map((v) => v.what);
        found[`${route} ${width}`] = rows;
      }
  fs.writeFileSync(out!, JSON.stringify(found, null, 2));
});
