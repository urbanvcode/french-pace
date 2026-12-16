// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

test("AI status stays above native dialogs, survives navigation and can stop on mobile", async ({
  page,
}) => {
  let running = true;
  let stopped = false;
  // The bar shows the shared AI queue; stopping goes through its PATCH action.
  const snapshot = () => ({
    jobs: running
      ? [{ id: "bar-job", label: "Test generation", status: "processing", createdAt: new Date().toISOString() }]
      : [],
    words: [],
    settings: { paused: false, autoClose: false },
  });
  await page.route("**/api/ai/queue", async (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      if (body.action === "stop" && body.id === "bar-job") {
        stopped = true;
        running = false;
      }
    }
    await route.fulfill({ json: snapshot() });
  });
  await page.goto("/schedule");
  const bar = page.locator(".ai-job-bar");
  await expect(bar).toBeVisible();
  await page.evaluate(() => {
    const dialog = document.createElement("dialog");
    dialog.id = "test-modal";
    dialog.innerHTML = "<h2>Test modal</h2>";
    document.body.append(dialog);
    dialog.showModal();
  });
  await expect(
    page.locator("#test-modal > [data-floating-layer]:popover-open .ai-job-bar"),
  ).toBeVisible();
  await page.evaluate(() => {
    const dialog = document.createElement("dialog");
    dialog.id = "second-modal";
    document.body.append(dialog);
    dialog.showModal();
  });
  await expect(
    page.locator("#second-modal > [data-floating-layer]:popover-open .ai-job-bar"),
  ).toBeVisible();
  await expect(bar).toContainText("Test generation");
  await page.evaluate(() => {
    (document.querySelector("#second-modal") as HTMLDialogElement).close();
  });
  await expect(
    page.locator("#test-modal > [data-floating-layer]:popover-open .ai-job-bar"),
  ).toBeVisible();
  await page.evaluate(() => {
    (document.querySelector("#test-modal") as HTMLDialogElement).close();
    (document.querySelector("#second-modal") as HTMLDialogElement).showModal();
    (document.querySelector("#test-modal") as HTMLDialogElement).showModal();
  });
  await expect(
    page.locator("#test-modal > [data-floating-layer]:popover-open .ai-job-bar"),
  ).toBeVisible();
  await page.goto("/writing");
  await expect(bar).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const box = await bar.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  // Reduced motion: nothing in the bar keeps a CSS animation running.
  expect(
    await bar.evaluate((root) =>
      [root, ...root.querySelectorAll("*")].filter((element) => {
        const style = getComputedStyle(element);
        return (
          style.animationName !== "none" &&
          style.animationPlayState === "running" &&
          parseFloat(style.animationDuration) > 0.01
        );
      }).length,
    ),
  ).toBe(0);
  await page.evaluate(() => {
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    dialog.showModal();
  });
  await expect(bar).toBeVisible();
  // The dock starts as a pill; open the list to reach the job's actions.
  const showQueue = bar.getByRole("button", { name: "Afficher la file", exact: true });
  if (await showQueue.count()) await showQueue.click();
  await bar.getByRole("button", { name: /^Actions pour / }).first().click();
  await bar.getByRole("button", { name: /^Arrêter / }).first().click();
  await expect.poll(() => stopped).toBe(true);
  await expect(bar).toHaveCount(0);
});
