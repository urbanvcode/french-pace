import { test, expect } from "@playwright/test";

test("sidebar hides, reclaims space and remembers visibility without losing navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/vocabulary");
  const sidebar = page.getByRole("complementary", {
    name: "Navigation principale",
  });
  await expect(
    sidebar.getByRole("link", { name: "Vocabulaire", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await sidebar
    .getByRole("button", { name: "Compétences", exact: true })
    .click();
  await expect(
    sidebar.getByRole("link", { name: "Expression orale", exact: true }),
  ).toBeVisible();
  await sidebar
    .getByRole("button", { name: "Masquer la barre latérale", exact: true })
    .click();
  const reopen = page.getByRole("button", {
    name: "Afficher la barre latérale",
    exact: true,
  });
  await expect(reopen).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".main")
        .evaluate((element) => getComputedStyle(element).marginLeft),
    )
    .toBe("0px");
  await expect(page.locator("#app-sidebar")).toHaveAttribute("inert", "");
  await page.reload();
  await expect(reopen).toBeVisible();
  await reopen.click();
  await expect(sidebar).toBeVisible();
  await sidebar.getByRole("link", { name: "Grammaire", exact: true }).click();
  await expect(page).toHaveURL(/\/grammar$/);
  await expect(
    sidebar.getByRole("link", { name: "Grammaire", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await sidebar.locator(".sidebar-theme-switch").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await sidebar.locator(".sidebar-theme-switch").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("mobile navigation is an overlay, dismisses with Escape and follows reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/vocabulary");
  const reopen = page.getByRole("button", {
    name: "Afficher la barre latérale",
    exact: true,
  });
  await expect(reopen).toBeVisible();
  await reopen.click();
  const sidebar = page.getByRole("complementary", {
    name: "Navigation principale",
  });
  await expect(sidebar).toBeVisible();
  expect(
    await sidebar.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  expect(
    await sidebar.evaluate(
      (element) => getComputedStyle(element).transitionDuration,
    ),
  ).toBe("0s");
  await page.keyboard.press("Escape");
  await expect(reopen).toBeVisible();
  await reopen.click();
  await sidebar.getByRole("link", { name: "Vocabulaire", exact: true }).click();
  // Same-route navigation need not hide an open drawer; its dismissal remains available.
  await page
    .getByRole("button", { name: "Fermer la navigation", exact: true })
    // The scrim's centre sits under the open drawer; tap its visible edge.
    .click({ position: { x: 370, y: 420 } });
  await expect(reopen).toBeVisible();
});
