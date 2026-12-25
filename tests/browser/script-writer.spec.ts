// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";

/** Who writes the dialogues: said once on a listening activity, and kept in Réglages. */
async function answers(page: Page) {
  const state = { settings: { plan: "astra", grammar: "astra", listening: "astra", speaking: "astra", reading: "luna", writing: "luna", cap: 15, keep: 20 }, told: false, used: 3, last: null as null | { reason: string; at: string } };
  await page.addInitScript(() => localStorage.setItem("frenchprep:ai-provider", "codex-cli"));
  // Another test may have saved another connection on this server.
  await page.route("**/api/settings/ai-provider", (route) => route.fulfill({ json: { provider: "codex-cli" } }));
  await page.route("**/api/script-writer", (route) => {
    if (route.request().method() === "PATCH") { Object.assign(state.settings, route.request().postDataJSON()); state.told = true; }
    return route.fulfill({ json: state });
  });
  return state;
}

test("Réglages: listening and speaking apart, the learner's own limits, and one press back to ours", async ({ page }) => {
  const state = await answers(page);
  await page.goto("/settings?tab=ai");
  const panel = page.locator("[data-script-writer]"), reset = panel.getByRole("button", { name: "Réglages conseillés" });
  await expect(panel.getByRole("tab", { name: "Astra (recommandé)" })).toHaveCount(4);
  await expect(panel.locator("[data-astra-used]")).toHaveText("3 / 15");
  await expect(panel).toContainText("votre usage peut être différent");
  await expect(reset).toHaveCount(0);
  const limit = panel.getByRole("slider", { name: /Requêtes Astra par semaine/ });
  await limit.focus();
  await page.keyboard.press("ArrowRight");
  await expect(panel.locator("[data-astra-used]")).toHaveText("3 / 20");
  await expect.poll(() => state.settings.cap).toBe(20);
  await expect(panel.getByRole("tab", { name: "Luna (recommandé)" })).toHaveCount(2);
  await panel.getByRole("tablist", { name: "Oral" }).getByRole("tab", { name: "Luna" }).click();
  await expect.poll(() => state.settings).toEqual({ plan: "astra", grammar: "astra", listening: "astra", speaking: "luna", reading: "luna", writing: "luna", cap: 20, keep: 20 });
  await panel.getByRole("tablist", { name: "Écrit" }).getByRole("tab", { name: "Astra" }).click();
  await expect.poll(() => state.settings.writing).toBe("astra");
  await reset.click();
  await expect(panel.locator("[data-astra-used]")).toHaveText("3 / 15");
  await expect.poll(() => state.settings).toEqual({ plan: "astra", grammar: "astra", listening: "astra", speaking: "astra", reading: "luna", writing: "luna", cap: 15, keep: 20 });
  await expect(reset).toHaveCount(0);
});

test("a script Luna wrote in Astra's place says why", async ({ page }) => {
  (await answers(page)).last = { reason: "refused", at: "2026-12-24T20:00:00Z" };
  await page.goto("/settings?tab=ai");
  await expect(page.locator("[data-script-writer]")).toContainText("Votre abonnement Codex ne le comprend peut-être pas.");
});
