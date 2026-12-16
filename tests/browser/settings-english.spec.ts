// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { mockSettings, settle, SETTINGS_TABS } from "./settings-fixture";
import { AVAILABLE_VOICES } from "../../src/lib/audio-options";

/**
 * 12.10: with Réglages in English, nothing French is left: names, helpers, info tooltips, group
 * labels, dialogs, confirmations and aria labels. Text a learner reads in French on purpose (the
 * voice test's sample sentences, the glass preview's paragraph) is marked lang="fr" and skipped;
 * the voice and model catalogue's own descriptions are data shared with the lab, listed as known.
 */
const FRENCH = /(^|[\s(«'’])(le|la|les|des|du|une|vous|votre|vos|est|sont|pour|avec|sans|dans|sur|cet|cette|et|à|aux|ou|ne|pas|plus|qui|que|leur|leurs|chaque|toutes?|tous)(?=[\s,.:;!?)»]|$)/i;

const catalogue = new Set<string>([
  ...AVAILABLE_VOICES.flatMap((voice) => [voice.description, voice.accent, voice.name]),
]);

async function frenchLeft(page: Page) {
  return page.evaluate(
    ({ pattern, known }) => {
      const french = new RegExp(pattern, "i");
      const skip = new Set(known);
      const found: string[] = [];
      const roots = [...document.querySelectorAll("[data-page=settings], dialog[open], [role=tooltip]")];
      const isKnown = (text: string) => [...skip].some((item) => item && text.includes(item));
      for (const root of roots) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const parent = node.parentElement;
          const text = node.textContent?.trim() || "";
          if (!parent || !text || parent.closest("[lang=fr]")) continue;
          const style = getComputedStyle(parent);
          if (style.display === "none" || style.visibility === "hidden") continue;
          if (french.test(text) && !isKnown(text)) found.push(text.slice(0, 80));
        }
        for (const el of root.querySelectorAll("[aria-label], [title], [placeholder]")) {
          if (el.closest("[lang=fr]")) continue;
          for (const name of ["aria-label", "title", "placeholder"]) {
            const value = el.getAttribute(name);
            if (value && french.test(value) && !isKnown(value)) found.push(`${name}: ${value.slice(0, 80)}`);
          }
        }
      }
      return [...new Set(found)];
    },
    { pattern: FRENCH.source, known: [...catalogue] },
  );
}

test("every section of Réglages reads in English when the interface is in English", async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addInitScript(() => localStorage.setItem("frenchprep:settings-language", "en"));
  await mockSettings(page, "light");
  const left: string[] = [];
  const check = async (state: string) => {
    await page.waitForTimeout(400);
    for (const text of await frenchLeft(page)) left.push(`${state}: ${text}`);
  };
  for (const tab of SETTINGS_TABS) {
    await page.goto(`/settings?tab=${tab}`);
    await expect(page.locator(`[data-settings-section=${tab}]`)).toBeVisible();
    await settle(page);
    await check(tab);
    if (tab === "appearance") {
      // A control: the same pattern does catch French, here in the glass preview's French paragraph.
      expect(await page.locator("[data-frost-setting] [lang=fr]").textContent()).toMatch(FRENCH);
      expect(await frenchLeft(page)).toEqual([]);
    }
    if (tab === "ai") {
      await page.getByRole("button", { name: "Change" }).click();
      await check("ai: change");
      await page.getByRole("button", { name: "Diagnostic" }).click();
      await check("ai: diagnostic");
      await page.getByRole("button", { name: /^Configure/ }).first().click();
      await check("ai: key dialog");
      await page.keyboard.press("Escape");
    }
    if (tab === "audio") {
      for (const sub of ["speaking", "cache"]) {
        await page.locator(`[data-tab=${sub}]`).click();
        await check(`audio: ${sub}`);
      }
      await page.getByRole("button", { name: "Purge all" }).click();
      await check("audio: purge dialog");
      await page.keyboard.press("Escape");
      await page.locator("[data-tab=vocal]").click();
    }
    if (tab === "data") {
      await page.getByRole("button", { name: "Reset section" }).click();
      await check("data: section reset");
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Reset everything" }).click();
      await check("data: reset everything");
      await page.keyboard.press("Escape");
    }
    if (tab === "learning") {
      await page.getByRole("button", { name: "Reset learned suggestions" }).click();
      await check("learning: forget suggestions");
      await page.keyboard.press("Escape");
    }
  }
  expect(left, left.join("\n")).toEqual([]);
});
