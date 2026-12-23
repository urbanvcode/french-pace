// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "@playwright/test";

/** The three menus: real links, the choice in Réglages, and a phone's circle. */
const setting = "[data-menu-layout-setting]";

test("the full menu goes everywhere and says where you are, and makes an activity", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/vocabulary");
  const menu = page.getByRole("complementary", { name: "Navigation principale" });
  await expect(menu).toHaveCount(1);
  await expect(menu.getByRole("link", { name: "Vocabulaire", exact: true })).toHaveAttribute("aria-current", "page");
  await menu.getByRole("link", { name: "Grammaire", exact: true }).click();
  await expect(page).toHaveURL(/\/grammar$/);
  await expect(menu.getByRole("link", { name: "Grammaire", exact: true })).toHaveAttribute("aria-current", "page");
  await menu.getByRole("button", { name: "Créer une activité" }).click();
  await expect(page.getByRole("dialog").first()).toBeVisible();
  await expect(page).toHaveURL(/\/grammar$/);
});

test("the choice is in Réglages, and it stays, before the first paint too", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/settings");
  const html = page.locator("html");
  for (const [name, kind] of [["Grille", "grid"], ["Rail", "rail"], ["Complet", "full"]]) {
    await page.locator(setting).getByRole("button", { name }).click();
    await expect(html).toHaveAttribute("data-menu", kind);
    await expect(page.locator("[data-app-menu]:visible")).toHaveCount(1);
    await expect(page.locator(`[data-app-menu="${kind}"]`)).toBeVisible();
    await page.route("**/_next/static/**", (route) => (route.request().resourceType() === "script" ? route.abort() : route.continue()));
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(html).toHaveAttribute("data-menu", kind);
    await expect(page.locator(`[data-app-menu="${kind}"]`)).toBeVisible();
    await page.unroute("**/_next/static/**");
    await page.goto("/settings");
  }
});

test("a phone has the circle whatever was chosen, saves nothing, and follows reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/vocabulary");
  const circle = page.locator("[data-menu-circle]");
  await expect(circle).toBeVisible();
  await circle.click();
  const sheet = page.locator('[data-app-menu="grid"] nav');
  await expect(sheet).toBeVisible();
  const box = (await sheet.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(await sheet.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await sheet.evaluate((element) => getComputedStyle(element.parentElement!).animationName)).toBe("none");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await circle.click();
  await sheet.getByRole("link", { name: "Planifier", exact: true }).click();
  await expect(page).toHaveURL(/\/schedule$/);
  await expect(sheet).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("frenchprep:sidebar-hidden"))).toBeNull();
});

test("a waiting update puts a dot on Aide, in every menu", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route("**/api/notifications", (route) =>
    route.fulfill({ json: { notices: [{ id: "available:9.9.9", kind: "update", title: "Nouvelle version : 9.9.9", line: "Découvrez ce qui change." }] } }),
  );
  await page.goto("/settings");
  for (const [name, kind] of [["Complet", "full"], ["Rail", "rail"], ["Grille", "grid"]]) {
    await page.locator(setting).getByRole("button", { name }).click();
    await expect(page.locator(`[data-app-menu="${kind}"] [data-update-waits]`)).toBeVisible();
  }
});
