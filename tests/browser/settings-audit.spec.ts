// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, type Page } from "./fixtures";
import { mockSettings, settle, SETTINGS_TABS } from "./settings-fixture";

/** 12.10's audit: every tab, sub-tab and dialog of Réglages, light and dark. Set FRENCHPREP_SETTINGS_AUDIT_DIR. */
const dir = process.env.FRENCHPREP_SETTINGS_AUDIT_DIR;
test.skip(!dir, "audit only");

async function shot(page: Page, name: string) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

async function tryClick(page: Page, name: RegExp | string) {
  const target = page.getByRole("button", { name }).first();
  if (await target.isVisible().catch(() => false)) {
    await target.click();
    return true;
  }
  return false;
}

for (const theme of ["light", "dark"]) {
  test(`settings audit, ${theme}`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await mockSettings(page, theme);
    for (const tab of SETTINGS_TABS) {
      await page.goto(`/settings?tab=${tab}`);
      await settle(page);
      await shot(page, `${theme}-${tab}`);
      if (tab === "ai") {
        if (await tryClick(page, /^(Changer|Change)$/)) await shot(page, `${theme}-ai-change`);
        if (await tryClick(page, /^(Configurer|Configure)/)) {
          await shot(page, `${theme}-ai-key-dialog`);
          await page.keyboard.press("Escape");
          await tryClick(page, /^Annuler$/);
        }
      }
      if (tab === "audio") {
        for (const [subName, sub] of [["speaking", /Reconnaissance|Speaking|Oral/i], ["cache", /Cache|Stockage/i]] as const) {
          const target = page.getByRole("tab", { name: sub }).or(page.getByRole("button", { name: sub })).first();
          if (await target.isVisible().catch(() => false)) {
            await target.click();
            await shot(page, `${theme}-audio-${subName}`);
          }
        }
      }
      if (tab === "data") {
        if (await tryClick(page, /Réinitialiser la rubrique|Reset section/)) {
          await shot(page, `${theme}-data-confirm-section`);
          await tryClick(page, /^Annuler$/);
        }
        if (await tryClick(page, /Tout réinitialiser/)) {
          await shot(page, `${theme}-data-confirm-all`);
          await tryClick(page, /^Annuler$/);
        }
      }
    }
    await page.goto("/settings/audio-lab");
    await settle(page);
    await shot(page, `${theme}-audio-lab`);
    await page.setViewportSize({ width: 390, height: 844 });
    for (const tab of ["appearance", "data"]) {
      await page.goto(`/settings?tab=${tab}`);
      await settle(page);
      await shot(page, `${theme}-${tab}-390`);
    }
  });
}
