// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

test("visible study choices update the existing form and replace native dropdowns", async ({page}) => {
  await page.goto("/settings");
  // 12.10: the tab is « Apprentissage », and the level is the shared Tabs (role tab), not radio tiles.
  await page.getByRole("tab", {name: "Apprentissage", exact: true}).click();
  const level = page.getByRole("tablist", {name: "Niveau CECR par défaut", exact: true});
  await level.getByRole("tab", {name: "B2", exact: true}).click();
  await expect(level.getByRole("tab", {name: "B2", exact: true})).toHaveAttribute("aria-selected", "true");
  await level.getByRole("tab", {name: "B2", exact: true}).press("ArrowRight");
  await expect(level.getByRole("tab", {name: "C1", exact: true})).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("select")).toHaveCount(0);
  await page.screenshot({path: "test-results/visible-creation-options.png", fullPage:true});
  await page.setViewportSize({width:390,height:844});
  // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
});

test("settings and study pages show graphical choices with no native dropdowns", async ({page}) => {
  for (const path of ["/settings", "/writing", "/vocabulary"]) {
    await page.goto(path);
    await expect(page.locator("select")).toHaveCount(0);
    await page.screenshot({path: "test-results/visible-options-"+path.slice(1)+".png", fullPage:true});
    await page.setViewportSize({width:390,height:844});
    // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
    await page.setViewportSize({width:1280,height:720});
  }
});
