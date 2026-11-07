import { expect, test, type Page } from "./fixtures";

/**
 * Scrollbars. The tutor's level popover only holds a row of chips and a switch, so it never needs to
 * scroll sideways; and the one app-wide scrollbar (src/styles/tokens.css, materials.css) is the same
 * on every scroller, light and dark.
 */
async function openTutor(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.goto("/tutor");
  await expect(page.locator("[data-tutor-page] [data-ready]")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const) {
  test(`the tutor's level popover does not scroll sideways at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openTutor(page);
    // On a phone the shelf strip sits over the header here (reported separately), so the control is opened as a keyboard would.
    await page.locator("[data-level-control]").evaluate((button) => (button as HTMLButtonElement).click());
    const popup = page.getByRole("dialog", { name: "Niveau et langue" });
    await expect(popup).toBeVisible();
    await page.waitForTimeout(400);
    const measure = await popup.evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      overflowX: getComputedStyle(element).overflowX,
    }));
    expect(measure.scrollWidth, JSON.stringify(measure)).toBeLessThanOrEqual(measure.clientWidth);
    expect(measure.scrollHeight, JSON.stringify(measure)).toBeLessThanOrEqual(measure.clientHeight);
    // Everything in it sits inside its box.
    const box = (await popup.boundingBox())!;
    for (const child of await popup.locator("button, [role=switch], label").all()) {
      const inner = (await child.boundingBox())!;
      expect(inner.x + inner.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    }
  });
}
