// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import appPackage from "../../package.json";
import { measureTextContrast as measure, type Reading } from "./text-contrast";
import { expectConformance, type ConformanceState } from "./design-conformance";
import { mockApp, settle, openSearch, closeSearch, palette, selectText, type SearchMode } from "./small-pages-fixture";

/**
 * 12.18: the 404, the error page, /import, « Rechercher partout » and the selection toolbar on the
 * design language, light and dark: the conformance check on every state, text contrast, widths,
 * whole result rows, and the ways back.
 */
async function open(page: Page, theme: string, path: string, width = 1440, mode: { search: SearchMode } = { search: "ok" }) {
  await page.setViewportSize({ width, height: 900 });
  await mockApp(page, theme, mode);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("main h1").first()).toBeVisible();
  await settle(page);
}

/** The shelf (notifications, messages, profile) moves into an open dialog to stay reachable; it is not this chunk's. */
async function inDialog(page: Page) {
  // Measured with every row in view: text scrolled under the footer would read the footer's pixels.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 1600 });
  await page.addStyleTag({
    content: "[data-search-dialog] [data-shelf-capsule] { visibility: hidden !important; } [data-search-dialog] > div { max-height: none !important; } [data-search-dialog] { max-height: none !important; }",
  });
  await page.waitForTimeout(300);
  return measure(page, ["[data-search-dialog]"]);
}

function report(readings: Reading[], least = 3) {
  expect(readings.length, "text was found to measure").toBeGreaterThanOrEqual(least);
  expect(readings.filter((r) => r.ratio < 4.5), "text below 4.5").toEqual([]);
}

const typed = (query: string): ConformanceState["open"] => async (page) => {
  await palette(page).getByRole("combobox").fill(query);
  await expect(palette(page).getByRole("status")).toHaveCount(0);
};

for (const theme of ["light", "dark"]) {
  test(`404 and error: calm, with ways back: ${theme}`, async ({ page }) => {
    await open(page, theme, "/no-such-page");
    const notFound = page.locator("[data-page=not-found]");
    await expect(notFound.getByRole("heading", { level: 1 })).toHaveText("Cette page est introuvable.");
    for (const [name, href] of [["Retour à l’accueil", "/"], ["Ouvrir le Planifier", "/schedule"], ["Mes leçons", "/lessons"]])
      await expect(notFound.getByRole("link", { name })).toHaveAttribute("href", href);
    await expectConformance(page, ["[data-page=not-found]"], [{ name: "404" }]);
    report(await measure(page, ["[data-page=not-found]"]));

    await open(page, theme, "/design/problem");
    const error = page.locator("[data-page=error]");
    await expect(error.getByRole("heading", { level: 1 })).toHaveText("Cette page n’a pas pu s’ouvrir.");
    await expect(error).not.toContainText(/database|Error|Échec volontaire|stack/i);
    await expect(error.getByRole("button", { name: "Réessayer" })).toBeVisible();
    await expect(error.getByRole("link", { name: "Retour à l’accueil" })).toHaveAttribute("href", "/");
    await expect(error.getByRole("button", { name: "Report a problem" })).toBeVisible();
    await expectConformance(page, ["[data-page=error]"], [{ name: "error" }]);
    report(await measure(page, ["[data-page=error]"]));
  });

  test(`the footer: wordmark, quiet links and the version, no exam notice: ${theme}`, async ({ page }) => {
    await open(page, theme, "/no-such-page");
    const footer = page.locator("[data-footer]");
    await expect(footer).toContainText("Un peu de français, chaque jour.");
    await expect(footer).not.toContainText(/TCF|TEF/);
    await expect(footer.locator(".footer-version")).toHaveText(`Version ${appPackage.version.replace("+", ".")} · non officielle`);
    // A test build is not the release workflow, so it never claims to be official.
    await expect(footer.locator(".footer-version")).toHaveAttribute("data-build", "unofficial");
    for (const [name, href] of [["Planifier", "/schedule"], ["Mes progrès", "/progress"], ["Réglages", "/settings"], ["Conditions d’utilisation", "/conditions"], ["Confidentialité", "/confidentialite"]])
      await expect(footer.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
    await expectConformance(page, ["[data-footer]"], [
      { name: "footer" },
      { name: "a link hovered", open: async (p) => p.locator("[data-footer]").getByRole("link", { name: "Réglages" }).hover() },
    ]);
    report(await measure(page, ["[data-footer]"]), 4);
  });

  test(`search: every state on the design language: ${theme}`, async ({ page }) => {
    test.setTimeout(120_000);
    await open(page, theme, "/no-such-page");
    await expectConformance(page, ["[data-search-trigger]"], [{ name: "the trigger" }]);
    await openSearch(page);
    await expectConformance(page, [], [
      { name: "empty" },
      { name: "typing", open: async (p) => palette(p).getByRole("combobox").fill("voya") },
      { name: "results", open: typed("voyage") },
      {
        name: "a row hovered",
        open: async (p) => palette(p).getByRole("option").nth(1).hover(),
      },
      {
        name: "lessons, by competence",
        open: async (p) => palette(p).getByRole("button", { name: "Leçons", exact: true }).click(),
        close: async (p) => palette(p).getByRole("button", { name: "Tout", exact: true }).click(),
      },
      { name: "no results", open: typed("zzzzqqq") },
      {
        name: "create a word",
        open: async (p) => palette(p).getByRole("option").first().click(),
        close: async (p) => palette(p).getByRole("button", { name: "Résultats" }).click(),
      },
      // Each creation with its own rows: level, competence, length, number of words.
      ...([
        ["grammar: conditionnel", "Créer une leçon de grammaire"],
        ["activité: au marché", "Préparer une activité"],
        ["série: jardinage", "Créer une série de mots"],
      ] as const).map(([query, option]) => ({
        name: `create: ${option}`,
        open: async (p: Page) => {
          await typed(query)!(p);
          await palette(p).getByRole("option").filter({ hasText: option }).click();
          await expect(palette(p).getByRole("group", { name: "Niveau", exact: true })).toBeVisible();
        },
        close: async (p: Page) => palette(p).getByRole("button", { name: "Résultats" }).click(),
      })),
    ]);
    report(await inDialog(page), 5);
    await palette(page).getByRole("combobox").fill("voyage");
    await palette(page).getByRole("option").nth(1).hover();
    report(await inDialog(page), 5);
    await closeSearch(page);
  });

  for (const mode of ["slow", "error"] as const)
    test(`search ${mode === "slow" ? "loading" : "error"}: ${theme}`, async ({ page }) => {
      await open(page, theme, "/no-such-page", 1440, { search: mode });
      await openSearch(page);
      if (mode === "slow") await expect(palette(page).getByRole("status")).toContainText("Recherche dans votre espace");
      else await expect(palette(page).getByRole("alert")).toContainText("La recherche est indisponible");
      await expectConformance(page, [], [{ name: mode }]);
      report(await inDialog(page), 3);
    });

  test(`the selection toolbar is a floating capsule: ${theme}`, async ({ page }) => {
    await open(page, theme, "/no-such-page");
    await selectText(page, "[data-page=not-found] p");
    const scope = [".selection-tutor-popover"];
    await expectConformance(page, scope, [
      { name: "on a selection" },
      { name: "more", open: async (p) => p.getByRole("button", { name: "Plus d’options" }).click() },
      {
        name: "translation",
        open: async (p) => {
          await p.locator("[data-action=translate]").click();
          await expect(p.locator(".selection-quick-translation")).toContainText("This page cannot be found.");
        },
      },
    ]);
    const capsule = page.getByRole("toolbar", { name: "Actions pour le texte sélectionné" });
    await expect(capsule).toHaveClass(/ControlButton-module__.*group/);
    report(await measure(page, scope), 5);
    // Hover in dark (and light) keeps the label readable.
    await capsule.getByRole("button", { name: "Écouter" }).hover();
    await page.waitForTimeout(250);
    report(await measure(page, scope), 5);
  });

  test(`/import opens the lesson creator, and its notice is on the language: ${theme}`, async ({ browser }) => {
    // Without scripts the notice stays, so it can be read; with them the creator opens.
    const still = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
    const page = await still.newPage();
    await page.goto("/import");
    await expect(page.locator("[data-page=import]").first()).toContainText("Ouverture du créateur de leçon");
    await expect(page.locator("[data-page=import]").first().locator(".material-panel")).toHaveCount(1);
    await still.close();
  });
}

test("/import opens the lesson creator over listening", async ({ page }) => {
  await mockApp(page, "light");
  await page.goto("/import");
  await expect(page).toHaveURL(/\/listening$/);
  await expect(page.getByRole("dialog").filter({ hasText: "Créer une séance d’écoute" })).toBeVisible();
});

test("a search result is one target, from any point of its row and by keyboard", async ({ page }) => {
  await open(page, "light", "/no-such-page");
  await openSearch(page);
  await typed("passé")!(page);
  const row = palette(page).getByRole("option").filter({ hasText: "Le passé composé" });
  await expect(row).toBeVisible();
  const box = (await row.boundingBox())!;
  // The far right edge, at mid-height (the very corner is rounded off).
  await page.mouse.click(box.x + box.width - 3, box.y + box.height / 2);
  await expect(page).toHaveURL(/\/grammar\/travel$/);
  await page.goto("/no-such-page");
  await openSearch(page);
  await typed("voyage")!(page);
  await expect(palette(page).getByRole("option").first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(palette(page).getByRole("option").nth(1)).toHaveAttribute("aria-selected", "true");
  const hovered = await palette(page).getByRole("option").nth(1).evaluate((el) => ({
    fill: getComputedStyle(el).backgroundColor,
    radius: getComputedStyle(el).borderRadius,
  }));
  expect(hovered.fill).not.toBe("rgba(0, 0, 0, 0)");
  expect(hovered.radius).not.toBe("0px");
});

for (const width of [1440, 1024, 768, 390])
  for (const path of ["/no-such-page", "/design/problem"])
    test(`${width} ${path}: no sideways scroll, the title clears the circle, nothing under the row`, async ({ page }) => {
      await open(page, "light", path, width);
      const seen = await page.evaluate(async () => {
        const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const circle = document.querySelector("[data-menu-circle]");
        const c = circle && (circle as HTMLElement).offsetParent ? circle.getBoundingClientRect() : null;
        const h1 = document.querySelector("main h1")!.getBoundingClientRect();
        const underCircle = !!c && h1.left < c.right && c.left < h1.right && h1.top < c.bottom && c.top < h1.bottom;
        window.scrollTo(0, document.documentElement.scrollHeight);
        await new Promise((resolve) => setTimeout(resolve, 200));
        const shelf = document.querySelector("[data-shelf-capsule]")?.getBoundingClientRect();
        const underRow = shelf
          ? [...document.querySelectorAll("main [data-page] :is(a[href], button), [data-footer] a[href]")]
              .filter((el) => {
                const b = el.getBoundingClientRect();
                return b.width && b.left < shelf.right && shelf.left < b.right && b.top < shelf.bottom && shelf.top < b.bottom;
              })
              .map((el) => el.textContent?.trim().slice(0, 30))
          : [];
        return { wide, underCircle, underRow };
      });
      expect(seen.wide, "sideways scroll").toBeLessThanOrEqual(0);
      expect(seen.underCircle, "title under the circle").toBe(false);
      expect(seen.underRow, "controls under the row").toEqual([]);
    });

test("390: the search opens and fits", async ({ page }) => {
  await open(page, "light", "/no-such-page", 390);
  await openSearch(page);
  await palette(page).getByRole("combobox").fill("voyage");
  await expect(palette(page).getByRole("option").first()).toBeVisible();
  const fits = await page.evaluate(() => {
    const d = document.querySelector("dialog[open]")!.getBoundingClientRect();
    return d.left >= 0 && d.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
  });
  expect(fits).toBe(true);
});
