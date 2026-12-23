// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { measureTextContrast } from "./text-contrast";

/**
 * The grid, the rail, the row on three sides, and what they must leave alone on every screen.
 * Shots only with FRENCHPREP_SIDEBAR_SHOTS_DIR.
 */
const dir = process.env.FRENCHPREP_SIDEBAR_SHOTS_DIR;
const desk = { width: 1440, height: 900 };
const screens = ["/", "/easy-news", "/tutor", "/daily-french", "/vocabulary", "/grammar", "/text-analysis", "/listening", "/reading", "/writing", "/speaking", "/lessons", "/flashcards", "/schedule", "/serie", "/progress", "/aide", "/settings"];

const prepare = (page: Page, { compact = false as boolean | "rail", side = "left", theme = "light" } = {}) =>
  page.addInitScript(
    ([compact, side, theme]) => {
      if (sessionStorage.getItem("sidebar-prepared")) return;
      sessionStorage.setItem("sidebar-prepared", "1");
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green", shelfSide: side }));
      localStorage.setItem("frenchprep:sidebar-hidden", compact);
    },
    [String(compact), side, theme],
  );

const shot = async (page: Page, name: string) => {
  if (dir) await page.screenshot({ path: path.join(dir, `${name}.png`) });
};

const menuOf = (page: Page, kind: string) => page.locator(`[data-app-menu="${kind}"]`);
const PLACES = ["/", "/schedule", "/flashcards", "/listening", "/speaking", "/reading", "/writing", "/vocabulary", "/grammar", "/easy-news", "/daily-french", "/text-analysis", "/tutor", "/progress", "/serie", "/mes-erreurs", "/lessons", "/aide"];

test.describe("the grid", () => {
  test("the circle opens the whole menu, each place really goes there, and it folds", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, { compact: true });
    await page.goto("/grammar");
    const circle = page.locator("[data-menu-circle]");
    const plan = page.locator('[data-menu-drop="/schedule"]');
    await expect(circle).toBeVisible();
    await expect(plan).toHaveCount(0);
    await circle.click();
    await expect(plan).toBeVisible();
    await expect(plan).toHaveText("Planifier");
    await expect(page.locator('[data-menu-drop="/grammar"]')).toHaveAttribute("aria-current", "page");
    await shot(page, "grid-light-1440");
    await plan.click();
    await expect(page).toHaveURL(/\/schedule$/);
    await expect(plan).toHaveCount(0);
    await circle.click();
    await expect(plan).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");
    await expect(plan).toHaveCount(0);
    await circle.click();
    await expect(plan).toBeVisible();
    await page.mouse.click(1000, 40);
    await expect(plan).toHaveCount(0);
  });

  test("by keyboard: Enter opens it, Tab goes in, Escape comes back to the circle", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, { compact: true });
    await page.goto("/");
    await expect(page.locator("[data-shelf-capsule]")).toBeVisible();
    await page.locator("[data-menu-circle]").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-menu-drop="/"]')).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.locator('[data-menu-drop="/"]')).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-menu-circle]")).toBeFocused();
  });

  for (const size of [desk, { width: 1440, height: 780 }, { width: 1280, height: 640 }])
    test(`${size.width} by ${size.height}: it clears the row, and its last place can be reached`, async ({ page }) => {
      await page.setViewportSize(size);
      await prepare(page, { compact: true });
      await page.goto("/");
      await expect(page.locator("[data-shelf-capsule]")).toBeVisible();
      await page.locator("[data-menu-circle]").click();
      await page.waitForTimeout(700);
      const sheet = (await menuOf(page, "grid").locator("nav").boundingBox())!;
      const row = (await page.locator("[data-shelf-capsule]").boundingBox())!;
      expect(sheet.y + sheet.height).toBeLessThanOrEqual(row.y);
      await page.locator('[data-menu-drop="/aide"]').click();
      await expect(page).toHaveURL(/\/aide$/);
    });
});

test.describe("the rail", () => {
  test("every place is in all three menus", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, { compact: "rail" });
    await page.goto("/");
    const hrefs = (scope: ReturnType<typeof menuOf>, mark: string) => scope.locator(`[${mark}]`).evaluateAll((items) => items.map((item) => item.getAttribute("href")!));
    expect(await hrefs(menuOf(page, "full"), "data-menu-row")).toEqual(PLACES);
    const rail = menuOf(page, "rail");
    const found = new Set<string>();
    for (const group of ["skills", "explore", "yours"]) {
      await rail.locator(`[data-menu-group="${group}"]`).click();
      await expect(rail.locator(`[data-menu-group="${group}"]`)).toHaveAttribute("aria-expanded", "true");
      for (const href of await hrefs(rail, "data-menu-row")) found.add(href);
    }
    expect([...found].sort()).toEqual([...PLACES].sort());
    await page.evaluate(() => localStorage.setItem("frenchprep:sidebar-hidden", "true"));
    await page.reload();
    await page.locator("[data-menu-circle]").click();
    expect(await hrefs(menuOf(page, "grid"), "data-menu-drop")).toEqual(PLACES);
  });

  test("a group widens the rail and the page moves over; it closes on a choice, Escape, or the page", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, { compact: "rail" });
    await page.goto("/schedule");
    const rail = menuOf(page, "rail");
    const main = () => page.locator("main").evaluate((element) => element.getBoundingClientRect().left);
    const edge = async () => { const box = (await rail.boundingBox())!; return box.x + box.width; };
    const skills = rail.locator('[data-menu-group="skills"]');
    const closed = await edge();
    await skills.click();
    const listening = rail.locator('[data-menu-row="/listening"]');
    await expect(listening).toBeVisible();
    await page.waitForTimeout(700);
    expect(await edge()).toBeGreaterThan(closed + 200);
    expect(await main()).toBeGreaterThanOrEqual(await edge());
    await shot(page, "rail-open-light-1440");
    await page.keyboard.press("Escape");
    await expect(listening).toHaveCount(0);
    await skills.click();
    await page.mouse.click(1000, 40);
    await expect(listening).toHaveCount(0);
    await skills.click();
    await listening.click();
    await expect(page).toHaveURL(/\/listening$/);
    await expect(listening).toHaveCount(0);
    await expect(skills).toHaveAttribute("data-here", "true");
  });
});

test.describe("« Mes progrès » in the menu", () => {
  for (const theme of ["light", "dark"])
    test(`full, ${theme}: it goes there, shows it's the current page, and the page starts after the menu`, async ({ page }) => {
      await page.setViewportSize(desk);
      await prepare(page, { theme });
      await page.goto("/");
      const menu = page.locator("#app-sidebar");
      await menu.getByRole("link", { name: "Mes progrès", exact: true }).click();
      await expect(page).toHaveURL(/\/progress$/);
      await expect(menu.locator('[data-menu-row="/progress"]')).toHaveAttribute("aria-current", "page");
      const edge = (await menu.boundingBox())!;
      const title = (await page.getByRole("heading", { level: 1 }).first().boundingBox())!;
      expect(title.x).toBeGreaterThan(edge.x + edge.width);
    });
});

test.describe("on every screen, in compact", () => {
  for (const route of screens)
    test(`${route}: the top line clears the circle, and the page is centred`, async ({ page }) => {
      await page.setViewportSize(desk);
      await prepare(page, { compact: true });
      await page.goto(route);
      await expect(page.locator("[data-menu-circle]")).toBeVisible();
      await page.waitForTimeout(800);
      const seen = await page.evaluate(() => {
        const circle = document.querySelector("[data-menu-circle]")!.getBoundingClientRect();
        const under: string[] = [];
        const walker = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.textContent?.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const box = range.getBoundingClientRect();
          if (box.width && box.left < circle.right && circle.left < box.right && box.top < circle.bottom && circle.top < box.bottom)
            under.push(node.textContent.trim().slice(0, 30));
        }
        const main = document.querySelector("main")!.getBoundingClientRect();
        const pageBox = document.querySelector(".page")!.getBoundingClientRect();
        return { under, left: pageBox.left, right: innerWidth - pageBox.right, mainLeft: main.left };
      });
      expect(seen.under, "text under the circle").toEqual([]);
      expect(seen.mainLeft).toBe(0);
      const scrollbar = await page.evaluate(() => innerWidth - document.documentElement.clientWidth);
      expect(Math.abs(seen.left - (seen.right - scrollbar)), JSON.stringify(seen)).toBeLessThanOrEqual(1);
    });
});

test.describe("the row, on its three sides", () => {
  const seedJob = () =>
    db.generationJob.create({
      data: {
        owner: "ai-request",
        recipe: "ai-request",
        provider: "codex-cli",
        status: "paused",
        deadlineAt: new Date(Date.now() + 86_400_000),
        telemetryJson: JSON.stringify({ input: { path: "/api/explain", method: "POST", body: "{}", contentType: "application/json" }, budgetMs: 86_400_000, label: "Le télétravail en France" }),
        parts: { create: { key: "request", inputHash: "", status: "pending" } },
      },
    });

  test("chosen in Réglages, it moves at once and stays, before the first paint too", async ({ page }) => {
    await page.setViewportSize(desk);
    await page.goto("/settings");
    const setting = page.locator("[data-menu-layout-setting]");
    const row = page.locator("[data-shelf-capsule]");
    await expect(row).toBeVisible();
    expect((await row.boundingBox())!.x, "beside the full menu").toBeLessThan(340);
    await setting.getByRole("tab", { name: "Droite" }).click();
    await expect.poll(async () => { const box = (await row.boundingBox())!; return Math.round(desk.width - box.x - box.width); }).toBe(16);
    await setting.getByRole("tab", { name: "Centre" }).click();
    await page.waitForTimeout(400);
    const main = (await page.locator("main.main").boundingBox())!;
    const box = (await row.boundingBox())!;
    expect(Math.abs(box.x + box.width / 2 - (main.x + main.width / 2))).toBeLessThanOrEqual(2);
    await page.route("**/_next/static/**", (route) => route.abort());
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("data-shelf-side", "center");
    await page.unroute("**/_next/static/**");
  });

  for (const side of ["left", "center", "right"])
    for (const compact of [false, true])
      test(`${side}, ${compact ? "compact" : "full"}: its panels open on screen, above the row, clear of the menu`, async ({ page }) => {
        await seedJob();
        await page.setViewportSize(desk);
        await prepare(page, { compact, side });
        await page.goto("/grammar");
        await expect(page.locator("[data-shelf-button=bell]")).toBeVisible();
        await shot(page, `row-${side}-${compact ? "compact" : "full"}-light-1440`);
        const row = (await page.locator("[data-shelf-capsule]").boundingBox())!;
        for (const kind of ["bell", "mail", "user"]) {
          await page.locator(`[data-shelf-button=${kind}]`).click();
          const panel = page.locator(`[data-shelf-panel=${kind}]`);
          await expect(panel).toBeVisible();
          const box = (await panel.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(desk.width);
          expect(box.y).toBeGreaterThanOrEqual(0);
          const overRow = box.y + box.height > row.y && box.x < row.x + row.width && row.x < box.x + box.width;
          expect(overRow, kind).toBe(false);
          if (!compact && side === "left") expect(box.x, "clear of the menu").toBeGreaterThanOrEqual(284);
          await page.keyboard.press("Escape");
        }
        await page.locator("[data-shelf-button=queue]").click();
        const queue = page.locator("[data-shelf-panel=queue]");
        await expect(queue).toBeVisible();
        const box = (await queue.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(desk.width);
      });

  for (const side of ["center", "right"])
    test(`${side}: the tutor's mini window doesn't sit on the row, or the row on it`, async ({ page }) => {
      for (const size of [desk, { width: 1024, height: 768 }]) {
        await page.setViewportSize(size);
        await prepare(page, { side });
        await page.goto("/grammar");
        await expect(page.locator("[data-shelf-capsule]")).toBeVisible();
        await page.waitForTimeout(500);
        await page.locator("[data-tutor-launcher]").click();
        const dock = page.locator("[data-tutor-dock]");
        await expect(dock).toBeVisible();
        await page.waitForTimeout(500);
        const a = (await dock.boundingBox())!;
        const row = (await page.locator("[data-shelf-capsule]").boundingBox())!;
        expect(row.y, `${size.width}`).toBeGreaterThanOrEqual(a.y + a.height);
        expect(row.x).toBeGreaterThanOrEqual(0);
        await shot(page, `mini-${side}-${size.width}`);
        await page.getByRole("button", { name: /Fermer le tuteur/ }).first().click();
      }
    });

  for (const side of ["center", "right"])
    test(`${side}: at the end of each page nothing is left under the row`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize(desk);
      await prepare(page, { side });
      const covered: string[] = [];
      for (const route of screens) {
        await page.goto(route);
        await page.waitForTimeout(700);
        const found = await page.evaluate(async () => {
          window.scrollTo(0, document.documentElement.scrollHeight);
          await new Promise((resolve) => setTimeout(resolve, 150));
          const row = document.querySelector("[data-shelf-capsule]")!.getBoundingClientRect();
          return [...document.querySelectorAll("main button, main a[href], main input, main textarea, main select")]
            .filter((control) => {
              const box = control.getBoundingClientRect();
              return box.width && box.height && box.left < row.right && row.left < box.right && box.top < row.bottom && row.top < box.bottom;
            })
            .map((control) => (control.getAttribute("aria-label") || control.textContent || control.tagName).trim().slice(0, 30));
        });
        for (const name of found) covered.push(`${route}: ${name}`);
      }
      expect(covered).toEqual([]);
    });

  test("a backup holding the side is accepted, and a wrong side is refused", async ({ request }) => {
    // A real archive's shape, with one bad row, so nothing can be restored over the test data.
    const names = Object.keys((await (await request.get("/api/data/backup")).json()).database);
    const restore = (appearance: unknown) =>
      request.post("/api/data/backup", {
        data: {
          format: "frenchprep-portable-backup",
          version: 6,
          createdAt: new Date().toISOString(),
          database: Object.fromEntries(names.map((name, index) => [name, index ? [] : [1]])),
          media: [],
          preferences: { "frenchprep:appearance": JSON.stringify(appearance) },
        },
      });
    expect((await (await restore({ shelfSide: "right" })).json()).error).toContain("invalid record");
    expect((await (await restore({ shelfSide: "top" })).json()).error).toContain("invalid preferences");
  });
});

test.describe("contrast", () => {
  for (const theme of ["light", "dark"])
    for (const route of ["/", "/grammar", "/settings"])
      test(`${route}, ${theme}: the menu's words are readable`, async ({ page }) => {
        await page.setViewportSize(desk);
        await prepare(page, { theme });
        await page.goto(route);
        await expect(page.locator("#app-sidebar nav a").first()).toBeVisible();
        await page.waitForTimeout(500);
        const low = (await measureTextContrast(page, ["#app-sidebar"])).filter((reading) => reading.ratio < reading.needs);
        expect(low).toEqual([]);
      });
  for (const theme of ["light", "dark"])
    test(`${theme}: the grid's and the rail's words are readable`, async ({ page }) => {
      await page.setViewportSize(desk);
      await prepare(page, { theme, compact: "rail" });
      await page.goto("/");
      await page.locator('[data-menu-group="skills"]').click();
      await page.waitForTimeout(600);
      const low = async (scope: string) => (await measureTextContrast(page, [scope])).filter((reading) => reading.ratio < reading.needs);
      expect(await low('[data-app-menu="rail"]')).toEqual([]);
      await page.evaluate(() => localStorage.setItem("frenchprep:sidebar-hidden", "true"));
      await page.reload();
      await page.locator("[data-menu-circle]").click();
      await page.waitForTimeout(600);
      expect(await low('[data-app-menu="grid"]')).toEqual([]);
    });
});

/** Text cut off by the window, not counting what sits in a row that scrolls sideways. */
const cutOff = (page: Page) =>
  page.evaluate(() => {
    const scrolls = (element: Element | null) => {
      for (let el = element; el && el !== document.body; el = el.parentElement) {
        const style = getComputedStyle(el);
        if (/auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth) return true;
      }
      return false;
    };
    const found: string[] = [];
    const walker = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!node.textContent?.trim() || !parent) continue;
      const style = getComputedStyle(parent);
      if (style.visibility === "hidden" || style.display === "none" || style.position === "absolute") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      if (box.width && (box.left < -1 || box.right > innerWidth + 1) && !scrolls(parent)) found.push(node.textContent.trim().slice(0, 30));
    }
    return { found, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });

test.describe("between a phone and a computer", () => {
  for (const size of [{ width: 800, height: 700 }, { width: 1024, height: 768 }, { width: 1100, height: 768 }])
    test(`${size.width}: the menu closes itself to the circle, and nothing is clipped`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize(size);
      await prepare(page);
      await page.goto("/");
      await expect(page.locator("#app-sidebar")).toBeHidden();
      await expect(page.locator("[data-menu-circle]")).toBeVisible();
      await expect.poll(() => page.locator(".main").evaluate((main) => main.getBoundingClientRect().left)).toBe(0);
      for (const route of screens) {
        await page.goto(route);
        await page.waitForTimeout(600);
        const seen = await cutOff(page);
        expect(seen.found, route).toEqual([]);
        expect(seen.overflow, route).toBeLessThanOrEqual(0);
        const line = await page.locator(".main > .topbar span").first().evaluate((text) => (text as HTMLElement).offsetParent ? text.getBoundingClientRect().left : 999);
        const circle = (await page.locator("[data-menu-circle]").boundingBox())!;
        expect(line, route).toBeGreaterThan(circle.x + circle.width);
      }
      await page.locator("[data-menu-circle]").click();
      const plan = page.locator('[data-menu-drop="/schedule"]');
      await expect(plan).toBeVisible();
      await plan.click();
      await expect(page).toHaveURL(/\/schedule$/);
      await shot(page, `between-${size.width}`);
    });

  test("the learner's full menu comes back when the window grows, and the choice was never changed", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await prepare(page);
    await page.goto("/settings");
    await expect(page.locator("[data-menu-circle]")).toBeVisible();
    await expect(page.locator("[data-menu-layout-setting]").getByRole("button", { name: "Complet" })).toHaveAttribute("aria-pressed", "true");
    await page.setViewportSize(desk);
    await expect(page.locator("#app-sidebar")).toBeVisible();
    await expect(page.locator("[data-menu-circle]")).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem("frenchprep:sidebar-hidden"))).toBe("false");
  });

  test("768, a phone's circle: its sheet is wholly on screen, over a page that isn't clipped, gone on choosing", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await prepare(page);
    await page.goto("/");
    expect((await cutOff(page)).found).toEqual([]);
    await page.locator("[data-menu-circle]").click();
    const sheet = menuOf(page, "grid").locator("nav");
    await page.waitForTimeout(500);
    const box = (await sheet.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    await sheet.getByRole("link", { name: "Planifier", exact: true }).click();
    await expect(page).toHaveURL(/\/schedule$/);
    await expect(sheet).toHaveCount(0);
  });
});

test.describe("a phone's circle", () => {
  test("no page's first line sits behind it", async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await prepare(page);
    const under: string[] = [];
    for (const route of screens) {
      await page.goto(route);
      await expect(page.locator("[data-menu-circle]")).toBeVisible();
      await page.waitForTimeout(600);
      const found = await page.evaluate(() => {
        const circle = document.querySelector("[data-menu-circle]")!.getBoundingClientRect();
        const names: string[] = [];
        const walker = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const parent = node.parentElement;
          if (!node.textContent?.trim() || !parent?.checkVisibility()) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const box = range.getBoundingClientRect();
          if (box.width > 2 && box.left < circle.right && circle.left < box.right && box.top < circle.bottom && circle.top < box.bottom) names.push(node.textContent.trim().slice(0, 30));
        }
        return names;
      });
      for (const name of found) under.push(`${route}: ${name}`);
    }
    expect(under).toEqual([]);
  });
});

test.describe("a phone's row", () => {
  for (const width of [390, 320])
    test(`${width}: at the end of each page nothing is left under it`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height: 844 });
      await prepare(page);
      const covered: string[] = [];
      for (const route of ["/tutor", ...screens.filter((one) => one !== "/tutor")]) {
        await page.goto(route);
        await expect(page.locator("[data-shelf-capsule]")).toBeVisible();
        await page.waitForTimeout(600);
        const found = await page.evaluate(async () => {
          window.scrollTo(0, document.documentElement.scrollHeight);
          await new Promise((resolve) => setTimeout(resolve, 150));
          const row = document.querySelector("[data-shelf-capsule]")!.getBoundingClientRect();
          return [...document.querySelectorAll("main button, main a[href], main input, main textarea, main select")]
            .filter((control) => {
              const box = control.getBoundingClientRect();
              return box.width && box.height && box.left < row.right && row.left < box.right && box.top < row.bottom && row.top < box.bottom;
            })
            .map((control) => (control.getAttribute("aria-label") || control.textContent || control.tagName).trim().slice(0, 30));
        });
        for (const name of found) covered.push(`${route}: ${name}`);
      }
      expect(covered).toEqual([]);
    });

  test("the tutor's level control takes a real click on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await prepare(page);
    await page.goto("/tutor");
    await expect(page.locator("[data-shelf-capsule]")).toBeVisible();
    await page.waitForTimeout(500);
    const level = page.getByRole("button", { name: /B1|niveau/i }).first();
    await expect(level).toBeVisible();
    await level.click({ timeout: 5000 });
    await shot(page, "phone-tutor-level");
  });
});
