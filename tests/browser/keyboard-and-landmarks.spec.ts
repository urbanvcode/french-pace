// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";

/**
 * 14.2b: what a keyboard or a screen reader needs on the shared pieces. The shelf's popups take the
 * keyboard in and give it back, the queue closes to its own summary, every page has one main
 * landmark, and no control points at a part that isn't there. Runs in Firefox and WebKit too
 * (FRENCHPREP_E2E_BROWSERS=firefox,webkit). Nothing here calls an AI.
 */
const desk = { width: 1440, height: 900 };
const button = (page: Page, kind: string) => page.locator(`[data-shelf-button="${kind}"]`);
const panel = (page: Page, kind: string) => page.locator(`[data-shelf-panel="${kind}"]`);
const focusedIn = (page: Page, selector: string) =>
  page.evaluate((selector) => !!document.activeElement?.closest(selector), selector);

test("the shelf's bell, messages and profile open into their panel and Tab back out to their button", async ({
  page,
}) => {
  await page.setViewportSize(desk);
  await page.goto("/vocabulary");
  await whenHydrated(button(page, "mail"));
  for (const kind of ["bell", "mail", "user"]) {
    await button(page, kind).focus();
    await page.keyboard.press("Enter");
    await expect(panel(page, kind)).toBeVisible();
    await expect.poll(() => focusedIn(page, `[data-shelf-panel="${kind}"]`)).toBe(true);
    // Shift+Tab goes back through its head, then off its first control to its button.
    for (let step = 0; step < 12 && (await panel(page, kind).count()); step++) await page.keyboard.press("Shift+Tab");
    await expect(panel(page, kind)).toHaveCount(0);
    await expect(button(page, kind)).toBeFocused();
  }
  // Tab past the last control of the messages window comes back too.
  await button(page, "mail").focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => focusedIn(page, `[data-shelf-panel="mail"]`)).toBe(true);
  for (let step = 0; step < 20 && (await panel(page, "mail").count()); step++) await page.keyboard.press("Tab");
  await expect(panel(page, "mail")).toHaveCount(0);
  await expect(button(page, "mail")).toBeFocused();
});

test("the queue closes to its summary, by its « Fermer » and by Escape", async ({ page }) => {
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [{ id: "w1", word: "juge", status: "processing", createdAt: new Date().toISOString() }],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.setViewportSize(desk);
  await page.goto("/");
  const bar = page.locator("[data-shelf]");
  const summary = button(page, "queue");
  await whenHydrated(summary);
  await summary.click();
  await expect(panel(page, "queue")).toBeVisible();
  await panel(page, "queue").getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(panel(page, "queue")).toHaveCount(0);
  await expect(summary).toBeFocused();
  await summary.press("Enter");
  await expect(panel(page, "queue")).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(panel(page, "queue")).toHaveCount(0);
  await expect(summary).toBeFocused();
  // A row's details fold first: the first Escape closes them, the next one the queue.
  await summary.press("Enter");
  const actions = bar.getByRole("button", { name: /^Actions pour/ }).first();
  await actions.click();
  await expect(actions).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(actions).toHaveAttribute("aria-expanded", "false");
  await expect(actions).toBeFocused();
  await expect(panel(page, "queue")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel(page, "queue")).toHaveCount(0);
  await expect(summary).toBeFocused();
});

for (const route of ["/", "/vocabulary", "/grammar", "/settings", "/schedule"])
  test(`${route}: one main landmark, and every reference points at something there`, async ({ page }) => {
    await page.setViewportSize(desk);
    await page.goto(route);
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.getByRole("main")).toHaveCount(1);
    const broken = await page.evaluate(() =>
      [...document.querySelectorAll("[aria-labelledby],[aria-describedby],[aria-controls]")].flatMap((el) =>
        ["aria-labelledby", "aria-describedby", "aria-controls"].flatMap((name) =>
          (el.getAttribute(name) || "")
            .split(/\s+/)
            .filter((id) => id && !document.getElementById(id))
            .map((id) => `${name}=${id} on ${el.tagName} ${el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 30)}`),
        ),
      ),
    );
    expect(broken).toEqual([]);
  });

test("a word opened with Enter takes the keyboard into its menu, and Escape brings it back", async ({ page }) => {
  await page.route("**/api/vocabulary/search*", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { word: null } })
      : route.fulfill({
          json: {
            preview: {
              french: "à mi-chemin",
              english: "halfway",
              cefrLevel: "B1",
              definitionFrench: "À distance égale entre deux points.",
              examples: [{ french: "Nous sommes à mi-chemin.", english: "We are halfway." }],
            },
          },
        }),
  );
  await page.setViewportSize(desk);
  await page.goto("/vocabulary?mode=dictionary");
  await page.getByRole("searchbox", { name: "Mot à chercher", exact: true }).fill("à mi-chemin");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  const word = page.locator("dialog .interactive-word").filter({ hasText: /^égale$/ });
  await word.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("dialog", { name: "Actions pour égale" });
  await expect(menu).toBeVisible();
  await expect.poll(() => menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Tab");
  await expect.poll(() => menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(word).toBeFocused();
  // The preview it sits in is still open: Escape closed only the word's menu.
  await expect(page.locator("dialog[open]")).toHaveCount(1);
});
