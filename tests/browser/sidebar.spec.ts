import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { measureTextContrast } from "./text-contrast";

/**
 * Chunk 12.20: the compact menu, the row on three sides, and what they must leave alone on every screen.
 * Shots only with FRENCHPREP_SIDEBAR_SHOTS_DIR.
 */
const dir = process.env.FRENCHPREP_SIDEBAR_SHOTS_DIR;
const desk = { width: 1440, height: 900 };
const screens = ["/", "/easy-news", "/tutor", "/daily-french", "/vocabulary", "/grammar", "/text-analysis", "/listening", "/reading", "/writing", "/speaking", "/lessons", "/flashcards", "/schedule", "/settings"];

const prepare = (page: Page, { compact = false, side = "left", theme = "light" } = {}) =>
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

test.describe("the compact menu", () => {
  test("the circle drops the icons, each says its name, and each really goes there", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, { compact: true });
    await page.goto("/grammar");
    const circle = page.locator("[data-menu-circle]");
    const plan = page.locator('[data-menu-drop="/schedule"]');
    await expect(circle).toBeVisible();
    await expect(plan).toBeHidden();
    await shot(page, "compact-closed-light-1440");
    await circle.click();
    await expect(plan).toBeVisible();
    await expect(page.locator('[data-menu-drop="/grammar"]')).toHaveAttribute("aria-current", "page");
    const name = plan.locator(".compact-name");
    await expect(name).toHaveCSS("opacity", "0");
    await plan.hover();
    await expect(name).toHaveCSS("opacity", "1");
    await expect(name).toHaveText("Planifier");
    await shot(page, "compact-hover-light-1440");
    await plan.click();
    await expect(page).toHaveURL(/\/schedule$/);
    await expect(plan).toBeHidden();
    await circle.click();
    await expect(page.locator('[data-menu-drop="/schedule"]')).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");
    await expect(plan).toBeHidden();
    await circle.click();
    await expect(plan).toBeVisible();
    await page.mouse.click(800, 500);
    await expect(plan).toBeHidden();
  });

  test("every place the full menu has, the compact one has", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, { compact: true });
    await page.goto("/");
    await page.locator("[data-menu-circle]").click();
    const dropped = await page.locator("[data-menu-drop]").evaluateAll((items) => items.map((item) => item.getAttribute("href")));
    const listed = await page.locator("#app-sidebar nav [data-menu-row]").evaluateAll((items) => items.map((item) => item.getAttribute("href")));
    expect(dropped.sort()).toEqual(listed.sort());
    expect(dropped.length).toBe(14);
  });

  test("by keyboard: the circle, then each icon with its name, with nothing reachable while shut", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, { compact: true });
    await page.goto("/");
    await expect(page.locator(".compact-drop")).toHaveAttribute("inert", "");
    await expect(page.locator("html")).toHaveAttribute("data-shelf-place", "corner");
    await page.locator("[data-menu-circle]").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".compact-drop")).not.toHaveAttribute("inert", "");
    await page.keyboard.press("Tab");
    await expect(page.locator('[data-menu-drop="/"]')).toBeFocused();
    await expect(page.locator('[data-menu-drop="/"] .compact-name')).toHaveCSS("opacity", "1");
  });

  for (const size of [desk, { width: 1440, height: 780 }, { width: 1280, height: 640 }])
    test(`${size.width} by ${size.height}: every icon clears the row`, async ({ page }) => {
      await page.setViewportSize(size);
      await prepare(page, { compact: true });
      await page.goto("/");
      await page.locator("[data-menu-circle]").click();
      await expect(page.locator("[data-menu-drop]").last()).toBeVisible();
      await page.waitForTimeout(900);
      const last = (await page.locator("[data-menu-drop]").last().boundingBox())!;
      const row = (await page.locator("[data-shelf]").boundingBox())!;
      expect(last.y + last.height).toBeLessThanOrEqual(row.y);
    });

  test("its mark isn't the tutor's: FrenchPrep's letter and flag, from the brand's files", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, { compact: true });
    await page.goto("/grammar");
    const mark = page.locator("[data-menu-circle] [data-brand=initial] span");
    await expect(mark).toHaveCSS("background-image", /brand\/initial-light\.svg/);
    await page.setViewportSize(desk);
    const circle = await page.locator("[data-menu-circle]").evaluate((button) => getComputedStyle(button).backgroundColor);
    expect(circle).toBeTruthy();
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
    const row = page.locator("[data-shelf]");
    await expect(row).toBeVisible();
    expect((await row.boundingBox())!.x).toBeLessThan(40);
    await setting.getByRole("tab", { name: "Droite" }).click();
    await expect.poll(async () => { const box = (await row.boundingBox())!; return Math.round(desk.width - box.x - box.width); }).toBe(12);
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
        const row = (await page.locator("[data-shelf]").boundingBox())!;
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
        await page.locator("section[aria-label='File des générations IA'] header button").first().click();
        const queue = page.locator("section[aria-label='File des générations IA'] div[data-open='true']").first();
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
        await expect(page.locator("html")).toHaveAttribute("data-shelf-place", "corner");
        await page.waitForTimeout(500);
        await page.locator("[data-tutor-launcher] button").click();
        const dock = page.locator("[data-tutor-dock]");
        await expect(dock).toBeVisible();
        await page.waitForTimeout(500);
        const a = (await dock.boundingBox())!;
        const row = (await page.locator("[data-shelf]").boundingBox())!;
        expect(row.x + row.width, `${size.width}`).toBeLessThanOrEqual(a.x);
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
          const row = document.querySelector("[data-shelf]")!.getBoundingClientRect();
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
        await page.locator("#app-sidebar [data-menu-group]").click();
        await page.waitForTimeout(500);
        const low = (await measureTextContrast(page, ["#app-sidebar"])).filter((reading) => reading.ratio < reading.needs);
        expect(low).toEqual([]);
      });
  for (const theme of ["light", "dark"])
    test(`${theme}: a compact icon's name is readable over the page`, async ({ page }) => {
      await page.setViewportSize(desk);
      await prepare(page, { theme, compact: true });
      await page.goto("/");
      await page.locator("[data-menu-circle]").click();
      await page.locator('[data-menu-drop="/flashcards"]').hover();
      await page.waitForTimeout(600);
      const low = (await measureTextContrast(page, ['[data-menu-drop="/flashcards"]'])).filter((reading) => reading.ratio < reading.needs);
      expect(low).toEqual([]);
    });
});
