// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { measureTextContrast, type Reading } from "./text-contrast";
import { expectConformance, type ConformanceState } from "./design-conformance";
import { mockSettings, settle, SETTINGS_TABS } from "./settings-fixture";

/**
 * 12.10, Réglages on the design language: every section, sub-tab and dialog through the shared
 * conformance check, contrast at 4.5 on the real page, no sideways scroll, clear of the menu's circle
 * and the bottom row, and every setting kept across a reload.
 */
const SCOPE = ["[data-page=settings]"];

async function open(page: Page, theme: string, tab: string) {
  await mockSettings(page, theme);
  await page.goto(`/settings?tab=${tab}`);
  await expect(page.locator(`[data-settings-section=${tab}]`)).toBeVisible();
  await settle(page);
}

const tabState = (tab: string): ConformanceState => ({
  name: tab,
  open: async (page) => {
    await page.locator(`[data-tab=${tab}]`).click();
    await expect(page.locator(`[data-settings-section=${tab}]`)).toBeVisible();
    await page.waitForTimeout(500);
  },
});

const dialogState = (name: string, opener: (page: Page) => Promise<void>): ConformanceState => ({
  name,
  open: opener,
  close: async (page) => {
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  },
});

/** Flips a Toggle by its visible name: the real checkbox sits under the drawn track. */
async function flip(page: Page, name: RegExp | string) {
  await page.locator("label", { has: page.getByRole("switch", { name }) }).click();
}

function report(readings: Reading[], least = 3) {
  expect(readings.length, "text was found to measure").toBeGreaterThanOrEqual(least);
  expect(readings.filter((r) => r.ratio < 4.5), "text below 4.5").toEqual([]);
}

for (const theme of ["light", "dark"]) {
  test(`every section, sub-tab and dialog is on the design language: ${theme}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await open(page, theme, "appearance");
    await expectConformance(page, SCOPE, [
      ...SETTINGS_TABS.map(tabState),
      tabState("ai"),
      { name: "ai: change", open: async (p) => void (await p.getByRole("button", { name: "Changer" }).click()) },
      dialogState("ai: key", async (p) => {
        await p.getByRole("button", { name: /Configurer/ }).first().click();
        await expect(p.locator("dialog[open]")).toHaveCount(1);
      }),
      tabState("audio"),
      ...(["speaking", "cache"] as const).map((sub) => ({
        name: `audio: ${sub}`,
        open: async (p: Page) => void (await p.locator(`[data-tab=${sub}]`).click()),
      })),
      tabState("data"),
      dialogState("data: section reset", async (p) => {
        await p.getByRole("button", { name: "Réinitialiser la rubrique" }).click();
        await expect(p.locator("dialog[open]")).toHaveCount(1);
      }),
      dialogState("data: reset everything", async (p) => {
        await p.getByRole("button", { name: "Tout réinitialiser" }).click();
        await expect(p.locator("dialog[open]")).toHaveCount(1);
      }),
      tabState("learning"),
      dialogState("learning: forget suggestions", async (p) => {
        await p.getByRole("button", { name: "Réinitialiser les suggestions apprises" }).click();
        await expect(p.locator("dialog[open]")).toHaveCount(1);
      }),
    ]);
  });

  test(`text reads at 4.5 or more on every section, and nothing clips: ${theme}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1440, height: 3200 });
    for (const tab of SETTINGS_TABS) {
      await open(page, theme, tab);
      // The glass preview's sample text sits on purpose over bright bands; it is decoration (aria-hidden).
      await page.addStyleTag({ content: "[data-frost-setting] [aria-hidden=true] { visibility: hidden !important; }" });
      report(await measureTextContrast(page, SCOPE));
    }
  });

  test(`no sideways scroll, clear of the menu's circle and the bottom row: ${theme}`, async ({ page }) => {
    test.setTimeout(240_000);
    for (const width of [1440, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const tab of SETTINGS_TABS) {
        await open(page, theme, tab);
        const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
        expect(fits, `${tab} at ${width}`).toBe(true);
        const clear = await page.evaluate(() => {
          const title = document.querySelector("[data-page=settings] h1")!.getBoundingClientRect();
          const circle = document.querySelector("[data-compact-menu], [data-menu-circle]")?.getBoundingClientRect();
          return !circle || title.left >= circle.right || title.top >= circle.bottom;
        });
        expect(clear, `${tab} at ${width}: the title is under the menu's circle`).toBe(true);
      }
    }
    // The bottom row never covers the last panel: the page's end can scroll above it.
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, theme, "appearance");
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const covered = await page.evaluate(() => {
      const panels = [...document.querySelectorAll("[data-page=settings] .material-panel")];
      const last = panels[panels.length - 1].getBoundingClientRect();
      const row = document.querySelector("[data-shelf-capsule]")?.getBoundingClientRect();
      return row ? last.bottom > row.top && last.right > row.left && last.left < row.right : false;
    });
    expect(covered).toBe(false);
  });
}

test("every setting survives a reload", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, "light", "appearance");
  const display = page.locator("[data-appearance-display]");
  await display.getByRole("tab", { name: "Sombre" }).click();
  await display.getByRole("button", { name: "Océan" }).click();
  await page.getByRole("tab", { name: "Classique" }).click();
  await flip(page, "Verre qui courbe le fond");
  await page.locator("[data-menu-layout-setting]").getByRole("tab", { name: "Droite" }).click();
  await page.locator("[data-mark-look-setting]").getByRole("tab", { name: "En traits simples" }).click();
  await page.reload();
  await settle(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-accent", "blue");
  await expect(display.getByRole("button", { name: "Océan" })).toHaveAttribute("aria-pressed", "true");
  // 12.19: the word card's moving colours were removed at the user's request, and their switch with them.
  await expect(page.getByRole("switch", { name: /Couleurs en mouvement/ })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Classique" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("switch", { name: "Verre qui courbe le fond" })).not.toBeChecked();
  await expect(page.locator("[data-menu-layout-setting]").getByRole("tab", { name: "Droite" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("[data-mark-look-setting]").getByRole("tab", { name: "En traits simples" })).toHaveAttribute("aria-selected", "true");

  await page.locator("[data-tab=learning]").click();
  await page.getByRole("tab", { name: "C1" }).click();
  await page.getByRole("tab", { name: "Encore plus grand" }).click();
  await flip(page, "Réduire les animations");
  await page.reload();
  await expect(page.locator("[data-settings-section=learning]")).toBeVisible();
  await expect(page.getByRole("tab", { name: "C1" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("html")).toHaveAttribute("data-text-size", "largest");
  await expect(page.getByRole("switch", { name: "Réduire les animations" })).toBeChecked();

  await page.locator("[data-tab=experimental]").click();
  if (!(await page.getByRole("switch", { name: "Recherche universelle" }).isChecked())) await flip(page, "Recherche universelle");
  await page.getByRole("tab", { name: /Maj \+ F/ }).click();
  await page.reload();
  await expect(page.getByRole("tab", { name: /Maj \+ F/ })).toHaveAttribute("aria-selected", "true");

  await page.locator("[data-tab=audio]").click();
  await page.locator("[data-tab=speaking]").click();
  await flip(page, /Ponctuation/);
  await page.reload();
  await expect(page.locator("[data-tab=speaking]")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("switch", { name: /Ponctuation/ })).not.toBeChecked();
  // The settings keep their keys, so the backup (which copies these keys) carries them.
  const keys = await page.evaluate(() => Object.keys(localStorage));
  for (const key of ["frenchprep:appearance", "frenchprep:learning-preferences", "frenchprep_asr_settings", "frenchprep_settings_active_tab"])
    expect(keys).toContain(key);
});

test("theme and Réglages stay reachable from « Vous »", async ({ page }) => {
  await open(page, "light", "appearance");
  await page.locator('[data-shelf-button="user"]').click();
  await page.getByRole("tab", { name: "L’application" }).click();
  await expect(page.locator("[data-theme-switch]")).toBeVisible();
  await expect(page.getByRole("link", { name: "Tous les réglages" })).toHaveAttribute("href", "/settings");
});

for (const theme of ["light", "dark"]) {
  test(`every section tab is reachable and fully visible, FR and EN, at every width: ${theme}`, async ({ page }) => {
    test.setTimeout(180_000);
    for (const language of ["fr", "en"]) {
      await page.addInitScript((language) => localStorage.setItem("frenchprep:settings-language", language), language);
      for (const width of [1440, 1024, 768, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await open(page, theme, "appearance");
        const bar = page.locator("[data-page=settings] [role=tablist]").nth(1);
        const tabs = bar.getByRole("tab");
        await expect(tabs).toHaveCount(8);
        // On arrival the selected section's tab is in full view, not cut at either edge.
        expect(
          await tabs.first().evaluate((el) => {
            const box = el.getBoundingClientRect();
            const frame = el.closest("[role=tablist]")!.getBoundingClientRect();
            return box.left >= frame.left - 1 && box.right <= frame.right + 1;
          }),
          `${language} at ${width}: the selected tab on arrival`,
        ).toBe(true);
        for (let index = 0; index < 8; index++) {
          // Reach it as a learner would: the scroll buttons when the row is cut, else directly.
          const tab = tabs.nth(index);
          const next = bar.locator("xpath=..").getByRole("button", { name: /^(Défiler vers la droite|Scroll right)$/ });
          const previous = bar.locator("xpath=..").getByRole("button", { name: /^(Défiler vers la gauche|Scroll left)$/ });
          for (let tries = 0; tries < 6; tries++) {
            const box = await tab.boundingBox();
            const frame = await bar.boundingBox();
            if (box && frame && box.x >= frame.x - 1 && box.x + box.width <= frame.x + frame.width + 1) break;
            await (box && frame && box.x < frame.x ? previous : next).click();
            await page.waitForTimeout(400);
          }
          await tab.click();
          await page.waitForTimeout(300);
          const shown = await tab.evaluate((el) => {
            const box = el.getBoundingClientRect();
            const frame = el.closest("[role=tablist]")!.getBoundingClientRect();
            return box.left >= frame.left - 1 && box.right <= frame.right + 1 && box.right <= innerWidth;
          });
          expect(shown, `${language} at ${width}: tab ${index + 1} fully visible once selected`).toBe(true);
          await expect(tab).toHaveAttribute("aria-selected", "true");
        }
      }
    }
  });
}
