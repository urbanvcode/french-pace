// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { mockApp, settle, openSearch, closeSearch, palette, selectText } from "./small-pages-fixture";

/** 12.18's audit: every state of the small pages, light and dark. Set FRENCHPREP_SMALL_AUDIT_DIR. */
const dir = process.env.FRENCHPREP_SMALL_AUDIT_DIR;
test.skip(!dir, "audit only");

async function shot(page: Page, name: string) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/${name}.png` });
}

for (const theme of ["light", "dark"]) {
  test(`small pages audit, ${theme}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await mockApp(page, theme);
    await page.goto("/no-such-page");
    await settle(page);
    await shot(page, `${theme}-404`);
    await selectText(page, "main .page p");
    await shot(page, `${theme}-selection`);
    await page.getByRole("button", { name: "Plus d’options" }).click();
    await shot(page, `${theme}-selection-more`);
    await page.locator("[data-action=translate]").click();
    await page.waitForTimeout(600);
    await shot(page, `${theme}-selection-translation`);
    await page.keyboard.press("Escape");

    await openSearch(page);
    await shot(page, `${theme}-search-empty`);
    await palette(page).getByRole("combobox").fill("voya");
    await shot(page, `${theme}-search-typing`);
    await palette(page).getByRole("combobox").fill("voyage");
    await page.waitForTimeout(600);
    await shot(page, `${theme}-search-results`);
    await palette(page).getByRole("button", { name: "Leçons", exact: true }).click();
    await shot(page, `${theme}-search-lessons`);
    await palette(page).getByRole("combobox").fill("zzzzqqq");
    await page.waitForTimeout(600);
    await shot(page, `${theme}-search-none`);
    await palette(page).getByRole("option").first().click();
    await shot(page, `${theme}-search-create`);
    await closeSearch(page);

    await page.goto("/design/problem");
    await settle(page);
    await shot(page, `${theme}-error`);

    await page.goto("/import");
    await page.waitForTimeout(2500);
    await settle(page);
    await shot(page, `${theme}-import`);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/no-such-page");
    await settle(page);
    await shot(page, `${theme}-404-390`);
    await openSearch(page);
    await palette(page).getByRole("combobox").fill("voyage");
    await page.waitForTimeout(600);
    await shot(page, `${theme}-search-results-390`);
    expect(true).toBe(true);
  });
}
for (const mode of ["slow", "error"] as const)
  test(`search ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await mockApp(page, "light", { search: mode });
    await page.goto("/no-such-page");
    await settle(page);
    await openSearch(page);
    await page.waitForTimeout(800);
    await shot(page, `light-search-${mode}`);
  });
