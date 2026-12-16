// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readFileSync } from "node:fs";
import path from "node:path";
import { test, expect, whenHydrated } from "./fixtures";

/**
 * The starter pack (« Démo », « Voix premium ») and « Suggest an idea » (2.0.10, public release).
 * The pack is added through Réglages › Données's own route and taken away afterwards.
 */
const pack = JSON.parse(readFileSync(path.join(process.cwd(), "starter", "pack.json"), "utf8"));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "frenchprep:onboarding",
      JSON.stringify({ welcomeSeen: true, tourDone: true, lang: "fr" }),
    ),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
});

test("the demo pack is tagged « Démo », its recorded activities « Voix premium », and it can be removed", async ({ page, baseURL }) => {
  const post = (action: string) =>
    page.request.post("/api/starter-pack", { data: { action }, headers: { origin: baseURL! } });
  expect((await post("install")).ok()).toBe(true);

  await page.goto("/flashcards?tab=activities&schedule=starter-pack");
  await expect(page.locator("[data-demo-tag]").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("[data-premium-voice-tag]").first()).toBeVisible();
  // Prepared, never opened: not « Essayée le … ».
  await expect(page.getByText(/Essayée le/)).toHaveCount(0);

  const listening = pack.activities.find((item: { premiumVoice?: boolean; skill: string }) => item.premiumVoice && item.skill === "listening");
  await page.goto(`/flashcards?tab=activities&schedule=starter-pack&activity=${listening.id}`);
  const head = page.locator("header").filter({ has: page.locator("[data-premium-voice-tag]") });
  await expect(head.locator("[data-demo-tag]")).toBeVisible({ timeout: 30_000 });

  await page.goto("/settings");
  await page.getByRole("tab", { name: /Données/ }).first().click();
  const remove = page.locator("[data-starter-remove]");
  await whenHydrated(remove);
  await remove.click();
  await page.getByRole("button", { name: "Retirer", exact: true }).click();
  await expect(page.locator("[data-starter-install]")).toBeVisible();
  expect((await (await page.request.get("/api/starter-pack")).json()).installed).toBe(false);
});

test("« Suggest an idea » opens the GitHub idea form with this version", async ({ page }) => {
  await page.goto("/aide");
  const link = page.locator("[data-suggest-idea]").first();
  await whenHydrated(link);
  const href = await link.getAttribute("href");
  expect(href).toContain("/issues/new?");
  expect(href).toContain("template=idea.yml");
  expect(href).toMatch(/version=\d+\.\d+\.\d+/);
  await expect(link).toHaveAttribute("target", "_blank");
});
