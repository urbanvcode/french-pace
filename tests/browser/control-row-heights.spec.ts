// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { controlRows, expectControlRowsMatch } from "./control-rows";

/**
 * Controls in one row share one height. A ControlGroup capsule is 46 px (34 px icons, 5 px
 * padding, 1 px border); a pill or round icon button beside it takes size="row" (the
 * --control-row-h token) to match. Easy News and Daily French check their own rows in their own
 * specs, where their data is seeded.
 */
const phone = { width: 390, height: 844 };
const desktop = { width: 1440, height: 900 };

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); // no entrance scale while measuring
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
});

test("the row size is the capsule's height, and the default pill keeps its own", async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto("/design/kit");
  const row = await controlRows(page);
  const capsule = row.find((entry) => entry.group === "Outils" && entry.neighbours.length);
  expect(capsule, "the kit row with a capsule and a standalone icon").toBeTruthy();
  expect(capsule!.height).toBeCloseTo(46, 0);
  expect(capsule!.neighbours.map((neighbour) => Math.round(neighbour.height))).toEqual([46]);
  // The token is the single source: capsule icon + 2 x padding + 2 x border.
  const token = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.height = "var(--control-row-h)";
    document.body.append(probe);
    const height = probe.getBoundingClientRect().height;
    probe.remove();
    return height;
  });
  expect(token).toBeCloseTo(46, 0);
});

for (const direction of ["thread", "desk", "page"] as const)
  for (const form of ["full", "mini"] as const)
    for (const viewport of [desktop, phone])
      test(`tutor ${direction} ${form} at ${viewport.width}: the level control is as tall as the capsule beside it`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await page.goto(`/design/tutor?bare=1&d=${direction}&form=${form}&scene=chat`);
        const level = page.locator("[data-level-control]");
        await expect(level).toBeVisible();
        await expectControlRowsMatch(page, 1);
        const box = await level.boundingBox();
        expect(box!.height).toBeCloseTo(46, 0);
        expect(await overflow(page), "no sideways scroll").toBeLessThanOrEqual(0);
      });

for (const viewport of [desktop, phone])
  test(`text analysis at ${viewport.width}: the mode pills match the capsule and nothing scrolls sideways`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/text-analysis");
    await expect(page.getByRole("group", { name: "Actions du texte" })).toBeVisible();
    if (viewport.width > 600) await expectControlRowsMatch(page, 1);
    // 12.17: the modes are a Tabs bar; the bar stands in the row at the capsule's height.
    const modes = page.getByRole("tablist", { name: "Mode de texte" });
    expect((await modes.boundingBox())!.height).toBeCloseTo(46, 0);
    expect(await overflow(page), "no sideways scroll").toBeLessThanOrEqual(0);
  });
