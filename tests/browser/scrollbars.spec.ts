// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { expect, test, type Page } from "./fixtures";

/**
 * Scrollbars. The tutor's level popover only holds a row of chips and a switch, so it never needs to
 * scroll sideways; and the one app-wide scrollbar (src/styles/tokens.css, materials.css) is the same
 * on every scroller, light and dark.
 */
// Playwright hides scrollbars in a headless browser; these tests need the real ones.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

async function openTutor(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.goto("/tutor");
  await expect(page.locator("[data-tutor-page] [data-ready]")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const) {
  test(`the tutor's level popover does not scroll sideways at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openTutor(page);
    // On a phone the shelf strip sits over the header here (reported separately), so the control is opened as a keyboard would.
    await page.locator("[data-level-control]").evaluate((button) => (button as HTMLButtonElement).click());
    const popup = page.getByRole("dialog", { name: "Niveau et langue" });
    await expect(popup).toBeVisible();
    await page.waitForTimeout(400);
    const measure = await popup.evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      overflowX: getComputedStyle(element).overflowX,
    }));
    expect(measure.scrollWidth, JSON.stringify(measure)).toBeLessThanOrEqual(measure.clientWidth);
    expect(measure.scrollHeight, JSON.stringify(measure)).toBeLessThanOrEqual(measure.clientHeight);
    // Everything in it sits inside its box.
    const box = (await popup.boundingBox())!;
    for (const child of await popup.locator("button, [role=switch], label").all()) {
      const inner = (await child.boundingBox())!;
      expect(inner.x + inner.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    }
  });
}

/** The job panel with enough jobs to scroll: the place where the old grey scrollbar showed. */
async function openJobPanel(page: Page) {
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: Array.from({ length: 14 }, (_, index) => ({
          id: `scroll-job-${index}`,
          label: `Génération ${index + 1} : le télétravail en France`,
          status: index === 0 ? "processing" : "queued",
          createdAt: new Date(Date.now() - index * 1000).toISOString(),
        })),
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.goto("/");
  const queue = page.getByRole("region", { name: "File des générations IA" });
  await expect(queue).toBeVisible({ timeout: 8000 });
  await queue.getByRole("button", { name: "Afficher la file", exact: true }).click();
  const scroller = queue.locator('[class*="WordQueuePanel-module"][class*="groups"]').first();
  await expect(scroller).toBeVisible();
  await expect.poll(() => scroller.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  return scroller;
}

/** What the browser draws for one scroller: the pseudo-element's own style, and the lane it takes. */
const bar = (scroller: import("@playwright/test").Locator) =>
  scroller.evaluate((element) => {
    const style = (pseudo: string) => getComputedStyle(element, pseudo);
    return {
      lane: (element as HTMLElement).offsetWidth - element.clientWidth,
      width: style("::-webkit-scrollbar").width,
      radius: style("::-webkit-scrollbar-thumb").borderTopLeftRadius,
      thumb: style("::-webkit-scrollbar-thumb").backgroundColor,
      track: style("::-webkit-scrollbar-track").backgroundColor,
      button: style("::-webkit-scrollbar-button").display,
      standardWidth: getComputedStyle(element).scrollbarWidth,
      standardColour: getComputedStyle(element).scrollbarColor,
    };
  });

for (const theme of ["light", "dark"] as const) {
  test(`the job panel's scrollbar is the shared one, from the tokens, in ${theme}`, async ({ page }) => {
    await page.addInitScript((theme) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
    }, theme);
    const scroller = await openJobPanel(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const seen = await bar(scroller);
    // Thin, rounded, no arrows, a clear track, and nothing set on the element itself.
    expect(seen.lane).toBe(10);
    expect(seen.width).toBe("10px");
    expect(seen.radius).not.toBe("0px");
    expect(seen.button).toBe("none");
    expect(seen.track).toBe("rgba(0, 0, 0, 0)");
    expect(seen.standardWidth).toBe("auto");
    expect(seen.standardColour).toBe("auto");
    // The thumb is what the token says, so a swapped token swaps the bar.
    const token = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.backgroundColor = getComputedStyle(document.documentElement).getPropertyValue("--scrollbar-thumb");
      document.body.append(probe);
      const colour = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return colour;
    });
    expect(seen.thumb).toBe(token);
    expect(seen.thumb).not.toBe("rgba(0, 0, 0, 0)");
    // Dark thumbs are made of light ink, light ones of dark ink.
    // (A mixed colour is written `color(srgb 0.9 0.9 0.9 / 0.22)`, so its channels run 0 to 1.)
    const [first] = seen.thumb.replace(/^[a-z]+\((srgb )?/, "").match(/[\d.]+/g)!.map(Number);
    const light = seen.thumb.startsWith("color(") ? first > 0.5 : first > 128;
    expect(light).toBe(theme === "dark");
    // Hovering the thumb makes it firmer: the hover token is a stronger version of the same ink.
    const hover = await page.evaluate(() => {
      const probe = document.createElement("div");
      document.body.append(probe);
      const root = getComputedStyle(document.documentElement);
      probe.style.backgroundColor = root.getPropertyValue("--scrollbar-thumb-hover");
      const strong = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return strong;
    });
    const alpha = (colour: string) => Number(colour.match(/[\d.]+/g)![3] ?? 1);
    expect(alpha(hover)).toBeGreaterThan(alpha(seen.thumb));
  });
}

test("no screen sets a scrollbar of its own: every scroller is the shared one or hides its bar", async ({ page }) => {
  const stray: string[] = [];
  for (const route of ["/", "/tutor", "/flashcards", "/vocabulary", "/grammar", "/schedule", "/settings", "/exams"]) {
    await page.goto(route);
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(300);
    const found = await page.evaluate(() => {
      const out: string[] = [];
      for (const element of document.querySelectorAll("*")) {
        const style = getComputedStyle(element);
        const where = `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 40)}`;
        if (style.scrollbarWidth === "thin") out.push(`${where}: scrollbar-width thin`);
        if (style.scrollbarColor !== "auto") out.push(`${where}: scrollbar-color ${style.scrollbarColor}`);
        const scrolls = /auto|scroll/.test(style.overflowX + style.overflowY);
        if (scrolls && style.scrollbarWidth !== "none") {
          const width = getComputedStyle(element, "::-webkit-scrollbar").width;
          if (width !== "10px") out.push(`${where}: scrollbar ${width}`);
        }
      }
      return out;
    });
    stray.push(...found.map((line) => `${route} ${line}`));
  }
  expect(stray).toEqual([]);
});

/** Shots only with FRENCHPREP_SCROLLBAR_SHOTS_DIR: the job panel, the tutor popover, a long page on the wash. */
const shots = process.env.FRENCHPREP_SCROLLBAR_SHOTS_DIR;
test.describe("screenshots", () => {
  test.skip(!shots, "Only when asked for, with FRENCHPREP_SCROLLBAR_SHOTS_DIR.");
  for (const theme of ["light", "dark"] as const) {
    test(`job panel, tutor popover and a long page, ${theme}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.addInitScript((theme) => {
        localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      }, theme);
      const scroller = await openJobPanel(page);
      await page.waitForTimeout(600);
      await scroller.evaluate((element) => (element.scrollTop = 40));
      await page.screenshot({ path: `${shots}/job-panel-${theme}.png` });
      await page.unroute("**/api/ai/queue");
      await page.goto("/tutor");
      await expect(page.locator("[data-tutor-page] [data-ready]")).toBeVisible();
      await page.locator("[data-level-control]").click();
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${shots}/tutor-popover-${theme}.png` });
      await page.goto("/design/frost");
      await page.waitForTimeout(1500);
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${shots}/long-page-wash-${theme}.png` });
    });
  }
});
