// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

const lesson = "/grammar/cmuwnfb38003hk6v4613atx3j";

test("tabs show one section, support keyboard navigation and retain construction steps", async ({
  page,
}) => {
  await page.goto(lesson);
  const tabs = page.getByRole("tablist", { name: "Contenu de la leçon" });
  await expect(page.locator("#regle")).toBeVisible();
  await expect(page.locator("#construction")).not.toBeVisible();
  const rule = tabs.getByRole("tab", { name: "La règle", exact: true });
  await expect(rule).toBeEnabled();
  await rule.focus();
  await page.keyboard.press("ArrowDown");
  const construction = tabs.getByRole("tab", {
    name: "Construction",
    exact: true,
  });
  await expect(construction).toBeFocused();
  await expect(construction).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#regle")).not.toBeVisible();
  await expect(page.locator("#construction")).toBeVisible();
  await expect(page.locator("#construction li")).toHaveCount(3);
  await expect(page.locator("#construction h3").nth(1)).toHaveText(
    "Choisir le sujet",
  );
  await expect(
    page
      .locator("#construction")
      .getByRole("button", { name: "�tape suivante", exact: true }),
  ).toHaveCount(0);
  await rule.click();
  await construction.click();
  await expect(page.locator("#construction li")).toHaveCount(3);
  for (const tab of await tabs.getByRole("tab").all()) {
    await tab.click();
    await expect(page.getByRole("tabpanel")).toBeVisible();
    const count = await page
      .locator(".grammar-v3-content")
      .evaluate(
        (e) =>
          Array.from(e.children).filter(
            (child) => getComputedStyle(child).display !== "none",
          ).length,
      );
    expect(count).toBe(1);
  }
  await page.screenshot({ path: "test-results/grammar-tabs-desktop.png" });
});

test("full page is optional, remembered, and can return to the selected section", async ({
  page,
}) => {
  await page.goto(lesson);
  await page
    .getByRole("tab", { name: "Exemples en contexte", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Voir toute la leçon", exact: true })
    .click();
  await expect(page.locator("#regle")).toBeVisible();
  await expect(page.locator("#exemples")).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Contenu de la leçon" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Voir toute la leçon", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Lecture par onglets", exact: true })
    .click();
  await expect(
    page.getByRole("tab", { name: "Exemples en contexte", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#regle")).not.toBeVisible();
  await expect(page.locator("#exemples")).toBeVisible();
});

test("mobile tabs and deep links show the requested section without overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${lesson}#erreurs`);
  await expect(page.locator("#erreurs")).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Erreurs à éviter", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page
    .getByRole("tab", { name: "Repères et mémorisation", exact: true })
    .click();
  await expect(page.locator("#reperes")).toBeVisible();
  await expect(page.locator("#erreurs")).not.toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "test-results/grammar-tabs-mobile.png" });
  await page.goto(`${lesson}#historique-exercices`);
  await expect(page.locator("#exercices")).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "S’entraîner", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
});
