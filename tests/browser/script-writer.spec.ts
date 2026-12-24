// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";

/** Who writes the dialogues: said once on a listening activity, and kept in Réglages. */
async function answers(page: Page) {
  const state = { writer: "astra", told: false, used: 3, cap: 15, last: null as null | { reason: string; at: string } };
  await page.addInitScript(() => localStorage.setItem("frenchprep:ai-provider", "codex-cli"));
  await page.route("**/api/script-writer", (route) => {
    if (route.request().method() === "PATCH") { state.writer = route.request().postDataJSON().writer; state.told = true; }
    return route.fulfill({ json: state });
  });
  return state;
}

test("Réglages: Astra is recommended, Luna is one press away, and the week's count is shown", async ({ page }) => {
  const state = await answers(page);
  await page.goto("/settings?tab=ai");
  const panel = page.locator("[data-script-writer]");
  await expect(panel.getByRole("tab", { name: "Astra (recommandé)" })).toHaveAttribute("aria-selected", "true");
  await expect(panel.locator("[data-astra-used]")).toHaveText("3 / 15");
  await expect(panel).toContainText("votre usage peut être différent");
  await panel.getByRole("tab", { name: "Luna" }).click();
  await expect(panel.getByRole("tab", { name: "Luna" })).toHaveAttribute("aria-selected", "true");
  await expect(panel.locator("[data-astra-used]")).toHaveCount(0);
  expect(state).toMatchObject({ writer: "luna", told: true });
});

test("a script Luna wrote in Astra's place says why", async ({ page }) => {
  (await answers(page)).last = { reason: "refused", at: "2026-12-24T20:00:00Z" };
  await page.goto("/settings?tab=ai");
  await expect(page.locator("[data-script-writer]")).toContainText("Votre abonnement Codex ne le comprend peut-être pas.");
});
