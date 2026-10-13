import { test, expect } from "@playwright/test";

test("AI status stays above native dialogs, survives navigation and can stop on mobile", async ({
  page,
}) => {
  let running = true;
  let stopped = false;
  await page.route("**/api/providers/local-request", async (route) => {
    if (route.request().method() === "DELETE") {
      stopped = true;
      running = false;
    }
    await route.fulfill({
      json: {
        running,
        provider: "gemini",
        model: "Test model",
        startedAt: Date.now() - 5000,
      },
    });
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
    page.locator("#test-modal > .ai-job-bar:popover-open"),
  ).toBeVisible();
  await page.evaluate(() => {
    const dialog = document.createElement("dialog");
    dialog.id = "second-modal";
    document.body.append(dialog);
    dialog.showModal();
  });
  await expect(
    page.locator("#second-modal > .ai-job-bar:popover-open"),
  ).toBeVisible();
  await expect(
    bar.getByRole("button", { name: "Arrêter", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    (document.querySelector("#second-modal") as HTMLDialogElement).close();
  });
  await expect(
    page.locator("#test-modal > .ai-job-bar:popover-open"),
  ).toBeVisible();
  await page.evaluate(() => {
    (document.querySelector("#test-modal") as HTMLDialogElement).close();
    (document.querySelector("#second-modal") as HTMLDialogElement).showModal();
    (document.querySelector("#test-modal") as HTMLDialogElement).showModal();
  });
  await expect(
    page.locator("#test-modal > .ai-job-bar:popover-open"),
  ).toBeVisible();
  await page.goto("/writing");
  await expect(bar).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const box = await bar.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  await expect(bar.locator(".spin")).toHaveCSS("animation-name", "none");
  await page.evaluate(() => {
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    dialog.showModal();
  });
  await expect(bar).toBeVisible();
  await bar.getByRole("button", { name: "Arrêter", exact: true }).click();
  expect(stopped).toBe(true);
  await expect(bar).toHaveCount(0);
});
