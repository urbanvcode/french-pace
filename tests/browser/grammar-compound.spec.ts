// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
const lesson = "/grammar/cmv0sqlg0000uk6q0qyqj5upi";
test("compound lesson highlights construction and contrast, colours forms and pads sound buttons", async ({
  page,
}) => {
  await page.goto(lesson);
  await page.getByRole("tab", { name: "Construction", exact: true }).click();
  for (const phrase of ["avait mangé", "était partie", "étaient allées"])
    await expect(
      page
        .locator("#construction .grammar-usage-highlight")
        .filter({ hasText: phrase }),
    ).toBeVisible();
  await page
    .getByRole("tab", { name: "À ne pas confondre", exact: true })
    .click();
  await expect(
    page
      .locator("#comparaisons .grammar-usage-highlight")
      .filter({ hasText: "ai mangé" }),
  ).toBeVisible();
  await expect(
    page
      .locator("#comparaisons .grammar-usage-highlight")
      .filter({ hasText: "avais mangé" }),
  ).toBeVisible();
  await page
    .getByRole("tab", { name: "Conjugaison et formes", exact: true })
    .click();
  await expect(page.locator(".grammar-conjugation-legend")).toHaveText(
    /Auxiliaire.*Participe passé/,
  );
  await expect(page.locator("tbody .conjugation-stem")).toHaveCount(6);
  await expect(page.locator("tbody .conjugation-ending")).toHaveCount(6);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const padding = await page
      .locator(".grammar-conjugation-audio-cell")
      .first()
      .evaluate((el) => {
        const cell = el.getBoundingClientRect();
        const btn = el.querySelector("button")!.getBoundingClientRect();
        return { left: btn.left - cell.left, right: cell.right - btn.right };
      });
    expect(padding.left).toBeGreaterThanOrEqual(10);
    expect(padding.right).toBeGreaterThanOrEqual(10);
  }
  await page
    .getByRole("button", { name: "Masquer les couleurs", exact: true })
    .click();
  await expect(page.locator("tbody .conjugation-stem")).toHaveCount(0);
  await page
    .getByRole("button", {
      name: "Colorer auxiliaire et participe passé",
      exact: true,
    })
    .click();
  await expect(page.locator("tbody .conjugation-stem")).toHaveCount(6);
  await page.screenshot({ path: "test-results/grammar-compound-mobile.png" });
});
test("shared audio buttons clear loading on start, replacement, completion and stop", async ({
  page,
}) => {
  await page.addInitScript(() => {
    class TestAudio extends EventTarget {
      preload = "";
      playbackRate = 1;
      src = "";
      paused = true;
      ended = false;
      duration = 1;
      currentTime = 0;
      timer = 0;
      async play() {
        this.paused = false;
        this.dispatchEvent(new Event("play"));
        this.timer = window.setTimeout(() => {
          this.ended = true;
          this.paused = true;
          this.dispatchEvent(new Event("ended"));
        }, 1000);
      }
      pause() {
        clearTimeout(this.timer);
        this.paused = true;
        this.dispatchEvent(new Event("pause"));
      }
      removeAttribute() {}
      load() {}
    }
    window.Audio = TestAudio as unknown as typeof Audio;
  });
  await page.route("**/api/vocabulary/audio?**", async (route) => {
    await new Promise((r) => setTimeout(r, 200));
    await route.fulfill({
      status: 200,
      contentType: "audio/wav",
      body: "fake",
    });
  });
  await page.goto(lesson + "#formes");
  const buttons = page.locator(".grammar-conjugation-audio-cell button");
  await buttons.nth(0).click();
  await expect(buttons.nth(0)).toHaveAttribute("aria-busy", "true");
  await expect(buttons.nth(0)).toHaveAttribute("aria-label", /^Arrêter/);
  await buttons.nth(1).click();
  await expect(buttons.nth(0)).toHaveAttribute("aria-busy", "false");
  await expect(buttons.nth(0)).toHaveAttribute("aria-label", /^Écouter/);
  await expect(buttons.nth(1)).toHaveAttribute("aria-label", /^Arrêter/);
  await expect(buttons.nth(1)).toHaveAttribute("aria-label", /^Écouter/);
  await buttons.nth(2).click();
  await expect(buttons.nth(2)).toHaveAttribute("aria-label", /^Arrêter/);
  await buttons.nth(2).click();
  await expect(buttons.nth(2)).toHaveAttribute("aria-label", /^Écouter/);
  await expect(
    page.locator(".grammar-conjugation-audio-cell button[aria-busy=true]"),
  ).toHaveCount(0);
});
