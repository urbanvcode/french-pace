// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect } from "./fixtures";
import { readPaintedBoxes } from "./design-conformance";

/**
 * Dark mode across the app's main routes (dark grey boxes removed, 2026-11-08). On every route,
 * no field's input and no table cell's content paints a box of its own inside it, which the legacy
 * dark rules used to do. FRENCHPREP_DARK_BOXES_DIR=<dir> also writes shots at 1440 and 390 and
 * the findings per route, for a before and after comparison.
 */
const dir = process.env.FRENCHPREP_DARK_BOXES_DIR;
const routes = [
  "/",
  "/schedule",
  "/vocabulary",
  "/grammar",
  "/flashcards",
  "/lessons",
  "/easy-news",
  "/daily-french",
  "/listening",
  "/reading",
  "/writing",
  "/speaking",
  "/text-analysis",
  "/mes-erreurs",
  "/progress",
  "/aide",
  "/aide/planifier",
  "/settings",
];

for (const route of routes)
  test(`dark: no painted box inside a field or cell on ${route}`, async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "dark" })),
    );
    const found: string[] = [];
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(route);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await page.waitForTimeout(1200);
      const boxes = await readPaintedBoxes(page, ["main"]);
      // A field's own input: the box the user saw. Table cells are listed too.
      found.push(...boxes.map((b) => `${width}: ${b.what}`));
      if (dir) {
        fs.mkdirSync(dir, { recursive: true });
        const name = route === "/" ? "home" : route.slice(1).replace(/\//g, "-");
        await page.screenshot({ path: path.join(dir, `${name}-${width}.png`), fullPage: true, animations: "disabled" });
      }
    }
    if (dir)
      fs.appendFileSync(path.join(dir, "findings.txt"), `${route}\t${found.length}\n${found.map((f) => `  ${f}`).join("\n")}\n`);
    expect(found, `${route}: painted inner boxes`).toEqual([]);
  });
