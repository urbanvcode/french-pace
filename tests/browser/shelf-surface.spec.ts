import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

/**
 * The row of marks: a tinted circle for every piece, no band of light over its marks, and a theme that
 * every part of the page follows at once.
 */
async function seedJob() {
  await db.generationJob.create({
    data: {
      id: `job-${randomUUID()}`,
      owner: "ai-request",
      recipe: "ai-request",
      provider: "codex-cli",
      status: "paused",
      deadlineAt: new Date(Date.now() + 86_400_000),
      telemetryJson: JSON.stringify({
        input: { path: "/api/explain", method: "POST", body: "{}", contentType: "application/json" },
        budgetMs: 86_400_000,
        label: "Le télétravail en France",
      }),
      parts: { create: { key: "request", inputHash: "", status: "pending" } },
    },
  });
}

const prepare = (page: Page, theme: string) =>
  page.addInitScript((theme) => {
    if (sessionStorage.getItem("shelf-surface-ready")) return;
    sessionStorage.setItem("shelf-surface-ready", "1");
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
    localStorage.setItem("frenchprep:sidebar-hidden", "true");
    localStorage.setItem("frenchprep:mark-look", "lottie");
  }, theme);

// Icons pass (11 Nov): each mark of the row is its own white circle, its mark in a flag colour.
for (const theme of ["light", "dark"])
  test(`${theme}: every mark of the row is a white circle of one size`, async ({ page }) => {
    await seedJob();
    await prepare(page, theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/text-analysis");
    await expect(page.locator(".ai-job-bar")).toBeVisible();
    await expect(page.locator("[data-shelf]")).toHaveAttribute("data-form", "icons");
    const marks = await page.locator("[data-shelf] [data-shelf-mark]").evaluateAll((pieces) =>
      pieces.map((piece) => {
        const own = getComputedStyle(piece);
        return {
          size: `${own.width} ${own.height}`,
          fill: own.backgroundColor,
          ink: own.color,
          round: own.borderTopLeftRadius,
          shadow: own.boxShadow !== "none",
        };
      }),
    );
    // Tutor, queue, bell, messages, profile.
    expect(marks).toHaveLength(5);
    expect(new Set(marks.map((mark) => mark.size)).size, JSON.stringify(marks)).toBe(1);
    for (const mark of marks) {
      expect(mark.fill, "a circle, not see-through").not.toBe("rgba(0, 0, 0, 0)");
      expect(mark.shadow).toBe(true);
    }
    // One white for all; the flag's two colours take turns in the marks.
    expect(new Set(marks.map((mark) => mark.fill)).size).toBe(1);
    expect(new Set(marks.map((mark) => mark.ink)).size).toBeGreaterThan(1);
    await expect(page.locator("[data-shelf] .material-liquid")).toHaveCount(0);
  });

// The user: the band of light over the marks spilled outside them, on all three. It's gone.
for (const kind of ["bell", "mail", "user"])
  test(`the ${kind} has no band of light, even while it moves`, async ({ page }) => {
    await prepare(page, "dark");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/text-analysis");
    const button = page.locator(`[data-shelf-button=${kind}]`);
    await expect(button).toBeVisible();
    await page.waitForTimeout(1500);
    await button.hover();
    await expect(page.locator(`[data-mark=${kind}][data-gesture]`)).toBeAttached();
    const names = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((one) => ((one.effect as KeyframeEffect)?.target as Element | null)?.closest?.("[data-mark]"))
        // Transitions (the icon growing on hover) have no name: only animations are looked at.
        .map((one) => (one as CSSAnimation).animationName ?? ""),
    );
    expect(names.length, "the mark still moves").toBeGreaterThan(0);
    expect(names.filter((name) => name.includes("sweep"))).toEqual([]);
    await expect(page.locator(`[data-mark=${kind}] [data-part=sweep]`)).toHaveCount(0);
  });

test("the theme follows at once, both ways, and after a reload", async ({ page }) => {
  await prepare(page, "light");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("[data-shelf-button=user]")).toBeVisible();
  const read = () =>
    page.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      page: getComputedStyle(document.body).backgroundColor,
      capsule: getComputedStyle(document.querySelector("[data-shelf-button=user]")!).backgroundColor,
      toggle: document.querySelector<HTMLInputElement>("input[data-theme-switch]")?.checked,
    }));
  await page.locator("[data-shelf-button=user]").click();
  const light = await read();
  expect(light.theme).toBe("light");
  expect(light.toggle).toBe(false);
  // 12.10 (dc2e8f3e): a Toggle's checkbox covers its whole label, so the switch itself is what is pressed.
  await page.getByRole("switch", { name: "Mode sombre", exact: true }).click();
  await expect.poll(async () => (await read()).theme).toBe("dark");
  const dark = await read();
  expect(dark.toggle).toBe(true);
  expect(dark.page).not.toBe(light.page);
  expect(dark.capsule).not.toBe(light.capsule);
  // 12.10 (dc2e8f3e): a Toggle's checkbox covers its whole label, so the switch itself is what is pressed.
  await page.getByRole("switch", { name: "Mode sombre", exact: true }).click();
  await expect.poll(async () => (await read()).page).toBe(light.page);
  expect((await read()).toggle).toBe(false);
  // 12.10 (dc2e8f3e): a Toggle's checkbox covers its whole label, so the switch itself is what is pressed.
  await page.getByRole("switch", { name: "Mode sombre", exact: true }).click();
  await expect.poll(async () => (await read()).theme).toBe("dark");
  await page.reload();
  await expect(page.locator("[data-shelf-button=user]")).toBeVisible();
  await page.locator("[data-shelf-button=user]").click();
  const again = await read();
  expect(again.theme).toBe("dark");
  expect(again.page).toBe(dark.page);
  expect(again.toggle).toBe(true);
});
