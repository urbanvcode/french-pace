import { test, expect } from "./fixtures";

test("visible study choices update the existing form and replace native dropdowns", async ({page}) => {
  await page.goto("/settings");
  await page.getByRole("tab", {name: "Apprentissage et accessibilité", exact: true}).click();
  const level = page.getByRole("radiogroup", {name: "Niveau CECR par défaut", exact: true});
  await level.getByRole("radio", {name: "B2", exact: true}).click();
  await expect(level.getByRole("radio", {name: "B2", exact: true})).toBeChecked();
  await level.getByRole("radio", {name: "B2", exact: true}).press("ArrowRight");
  await expect(level.getByRole("radio", {name: "C1", exact: true})).toBeChecked();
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
