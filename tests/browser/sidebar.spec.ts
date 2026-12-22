// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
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
const screens = ["/", "/easy-news", "/tutor", "/daily-french", "/vocabulary", "/grammar", "/text-analysis", "/listening", "/reading", "/writing", "/speaking", "/lessons", "/flashcards", "/schedule", "/serie", "/progress", "/aide", "/settings"];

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
    expect(dropped.length).toBe(18);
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

  test("its mark isn't the tutor's: FrenchPace's letter and flag, from the brand's files", async ({ page }) => {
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

test.describe("« Mes progrès » in the menu (12.14)", () => {
  for (const theme of ["light", "dark"])
    test(`full, ${theme}: under « Votre espace » after Planifier, it goes there and shows it's the current page`, async ({ page }) => {
      await page.setViewportSize(desk);
      await prepare(page, { theme });
      await page.goto("/");
      const menu = page.locator("#app-sidebar");
      const names = await menu.locator("[data-menu-row]").evaluateAll((rows) => rows.map((row) => row.getAttribute("data-menu-row")));
      expect(names.slice(names.indexOf("/schedule"), names.indexOf("/progress") + 1)).toEqual(["/schedule", "/serie", "/progress"]);
      const entry = menu.getByRole("link", { name: "Mes progrès", exact: true });
      await expect(entry).toBeVisible();
      await entry.click();
      await expect(page).toHaveURL(/\/progress$/);
      await expect(menu.locator('[data-menu-row="/progress"]')).toHaveAttribute("aria-current", "page");
      // The page starts after the full menu, in dark too (12.14 traced a full-page capture artefact).
      const edge = (await menu.boundingBox())!;
      const title = (await page.getByRole("heading", { level: 1, name: "Mes progrès" }).boundingBox())!;
      expect(title.x).toBeGreaterThan(edge.x + edge.width);
    });
  test("compact: its icon says its name, goes there and shows it's the current page", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, { compact: true });
    await page.goto("/grammar");
    const circle = page.locator("[data-menu-circle]");
    await circle.click();
    const entry = page.locator('[data-menu-drop="/progress"]');
    await expect(entry).toBeVisible();
    await entry.hover();
    await expect(entry.locator(".compact-name")).toHaveText("Mes progrès");
    await expect(entry.locator(".compact-name")).toHaveCSS("opacity", "1");
    await entry.click();
    await expect(page).toHaveURL(/\/progress$/);
    await circle.click();
    await expect(page.locator('[data-menu-drop="/progress"]')).toHaveAttribute("aria-current", "page");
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
    await expect(page.locator("[data-menu-layout-setting]").getByRole("tab", { name: "Complet" })).toHaveAttribute("aria-selected", "true");
    await page.setViewportSize(desk);
    await expect(page.locator("#app-sidebar")).toBeVisible();
    await expect(page.locator("[data-menu-circle]")).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem("frenchprep:sidebar-hidden"))).toBe("false");
  });

  test("768, a phone's drawer: wholly on screen, over a page that isn't clipped, gone on choosing", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await prepare(page);
    await page.goto("/");
    expect((await cutOff(page)).found).toEqual([]);
    await page.getByRole("button", { name: "Afficher la barre latérale", exact: true }).click();
    const menu = page.locator("#app-sidebar");
    await expect(menu).toBeVisible();
    await page.waitForTimeout(500);
    const box = (await menu.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    await shot(page, "between-768-open");
    await menu.getByRole("link", { name: "Planifier", exact: true }).click();
    await expect(page).toHaveURL(/\/schedule$/);
    await expect(menu).toBeHidden();
  });
});

test.describe("a phone's strip", () => {
  for (const width of [390, 320])
    test(`${width}: nothing clickable sits under it, on any screen, resting or scrolled`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height: 844 });
      await prepare(page);
      const covered: string[] = [];
      for (const route of ["/tutor", ...screens.filter((one) => one !== "/tutor")]) {
        await page.goto(route);
        await expect(page.locator("[data-shelf]")).toHaveAttribute("data-place", "strip");
        await page.waitForTimeout(600);
        const under = (stuckOnly: boolean) =>
          page.evaluate((stuckOnly) => {
            const pieces = [...document.querySelectorAll("[data-shelf] > *")].map((piece) => piece.getBoundingClientRect()).filter((box) => box.width && box.height);
            const stuck = (control: Element) => {
              for (let el: Element | null = control; el && el !== document.body; el = el.parentElement)
                if (/fixed|sticky/.test(getComputedStyle(el).position)) return true;
              return false;
            };
            return [...document.querySelectorAll("main button, main a[href], main input, main textarea, main select, main [role=button]")]
              .filter((control) => {
                if (stuckOnly && !stuck(control)) return false;
                const box = control.getBoundingClientRect();
                return box.width && box.height && pieces.some((row) => box.left < row.right && row.left < box.right && box.top < row.bottom && row.top < box.bottom);
              })
              .map((control) => (control.getAttribute("aria-label") || control.textContent || control.tagName).trim().slice(0, 30));
          }, stuckOnly);
        for (const name of await under(false)) covered.push(`${route}: ${name}`);
        await page.evaluate(() => window.scrollTo(0, 400));
        await page.waitForTimeout(100);
        for (const name of await under(true)) covered.push(`${route}, scrolled: ${name}`);
      }
      expect(covered).toEqual([]);
    });

  test("the tutor's level control takes a real click on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await prepare(page);
    await page.goto("/tutor");
    await expect(page.locator("html")).toHaveAttribute("data-shelf-place", "strip");
    await page.waitForTimeout(500);
    const level = page.getByRole("button", { name: /B1|niveau/i }).first();
    await expect(level).toBeVisible();
    await level.click({ timeout: 5000 });
    await shot(page, "phone-tutor-level");
  });
});
