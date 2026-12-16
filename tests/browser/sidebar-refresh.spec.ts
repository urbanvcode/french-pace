// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "@playwright/test";

/** The menu: real links, full or compact from Réglages, and a phone's drawer with its own tab. */
test("the full menu goes everywhere, says where you are, and the theme stays in Profil", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/vocabulary");
  const sidebar = page.getByRole("complementary", { name: "Navigation principale" });
  await expect(sidebar.getByRole("link", { name: "Vocabulaire", exact: true })).toHaveAttribute("aria-current", "page");
  await sidebar.getByRole("button", { name: "Compétences", exact: true }).click();
  await expect(sidebar.getByRole("link", { name: "Expression orale", exact: true })).toBeVisible();
  await sidebar.getByRole("link", { name: "Grammaire", exact: true }).click();
  await expect(page).toHaveURL(/\/grammar$/);
  await expect(sidebar.getByRole("link", { name: "Grammaire", exact: true })).toHaveAttribute("aria-current", "page");
  await page.locator('[data-shelf-button="user"]').click();
  const user = page.locator('[data-shelf-panel="user"]');
  await user.getByRole("tab", { name: "Sombre" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await user.getByRole("tab", { name: "Clair" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("no tab on a computer: the choice is in Réglages, and it stays", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Masquer la barre latérale" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Afficher la barre latérale" })).toHaveCount(0);
  await page.locator("[data-menu-layout-setting]").getByRole("tab", { name: "Compact" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-sidebar-hidden", "true");
  await expect.poll(() => page.locator(".main").evaluate((element) => getComputedStyle(element).marginLeft)).toBe("0px");
  await expect(page.locator("#app-sidebar")).toHaveAttribute("inert", "");
  await page.reload();
  await expect(page.locator("[data-menu-circle]")).toBeVisible();
  // Before the first paint too: with the app's scripts blocked, only the inline script can say so.
  await page.route("**/_next/static/**", (route) => route.abort());
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-sidebar-hidden", "true");
  await page.unroute("**/_next/static/**");
  await page.goto("/settings");
  await page.locator("[data-menu-layout-setting]").getByRole("tab", { name: "Complet" }).click();
  await expect(page.locator("#app-sidebar")).toBeVisible();
  await expect(page.locator("[data-menu-circle]")).toBeHidden();
});

test("a phone: the drawer dismisses with Escape, follows reduced motion, and saves nothing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/vocabulary");
  const reopen = page.getByRole("button", { name: "Afficher la barre latérale", exact: true });
  await expect(reopen).toBeVisible();
  await expect(page.locator("[data-menu-circle]")).toBeHidden();
  await reopen.click();
  const sidebar = page.getByRole("complementary", { name: "Navigation principale" });
  await expect(sidebar).toBeVisible();
  expect(await sidebar.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await sidebar.evaluate((element) => getComputedStyle(element).transitionDuration)).toBe("0s");
  await page.keyboard.press("Escape");
  await expect(reopen).toBeVisible();
  await reopen.click();
  await page.getByRole("button", { name: "Masquer la barre latérale", exact: true }).click();
  await expect(reopen).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("frenchprep:sidebar-hidden"))).toBeNull();
});

test("a phone: the left edge opens the drawer by dragging, after scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/vocabulary");
  await page.evaluate(() => {
    document.body.style.minHeight = "3000px";
    window.scrollTo(0, 1200);
  });
  const opener = page.getByRole("button", { name: "Afficher la barre latérale", exact: true });
  await expect(opener).toBeVisible();
  const box = await opener.boundingBox();
  expect(box?.y).toBe(0);
  expect(box?.width).toBeLessThanOrEqual(16);
  await page.mouse.move(8, 450);
  await page.mouse.down();
  await page.mouse.move(100, 450, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator("html")).toHaveAttribute("data-sidebar-hidden", "false");
  await expect(page.getByRole("complementary", { name: "Navigation principale" })).toBeVisible();
});
