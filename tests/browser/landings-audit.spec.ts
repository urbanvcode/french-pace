import fs from "node:fs";
import path from "node:path";
import { test, type Page } from "./fixtures";
import { clearLandings, openLanding, seedLandings } from "./landings-fixture";

/**
 * Review evidence for the skill landings (12.2): every reachable state of the listening, reading
 * and writing landings and their shared library, before the rebuild. Runs only with
 * FRENCHPREP_LANDINGS_AUDIT_DIR set (outside the repository):
 *   FRENCHPREP_LANDINGS_AUDIT_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/landings-audit.spec.ts
 * It also writes facts.json: what the page is made of, counted from the DOM.
 */
const dir = process.env.FRENCHPREP_LANDINGS_AUDIT_DIR;
test.skip(!dir, "Set FRENCHPREP_LANDINGS_AUDIT_DIR to capture the landings' states.");

const skills = ["listening", "reading", "writing"] as const;
test.afterAll(async () => {
  await clearLandings();
});
const shot = (page: Page, name: string, fullPage = true) =>
  page.screenshot({ path: path.join(dir!, `${name}.png`), fullPage });

function note(name: string, value: unknown) {
  const file = path.join(dir!, "facts.json");
  const known = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  known[name] = value;
  fs.writeFileSync(file, JSON.stringify(known, null, 2));
}

/** Counts what the old page is made of, for the notes. */
const facts = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector("main") || document.body;
    const all = [...main.querySelectorAll("*")].filter((el) => (el as HTMLElement).offsetParent !== null);
    const sizes = new Set<string>();
    let uppercase = 0;
    for (const el of all) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
      if (!own) continue;
      const style = getComputedStyle(el);
      sizes.add(style.fontSize);
      if (style.textTransform === "uppercase") uppercase++;
    }
    return {
      rawButtons: [...main.querySelectorAll("button")].filter((b) => !/ControlButton|Chip|Tabs|SurfaceButton/.test(b.className)).length,
      nativeInputs: main.querySelectorAll("input, select").length,
      fontSizes: [...sizes].sort(),
      uppercaseTexts: uppercase,
      inlineStyles: main.querySelectorAll("[style]").length,
      sidewaysScroll: document.documentElement.scrollWidth > innerWidth,
      height: document.documentElement.scrollHeight,
    };
  });

for (const theme of ["light", "dark"] as const)
  for (const width of [1440, 390])
    for (const skill of skills) {
      const tag = `${skill}-${theme}-${width}`;
      test(`audit ${tag}: many`, async ({ page }) => {
        await seedLandings("many");
        await openLanding(page, `/${skill}`, theme, width);
        await shot(page, `${tag}-01-many`);
        note(tag, await facts(page));
        const library = page.locator(".skill-library");
        // The whole library.
        await library.locator(".skill-library-toggle").click();
        await page.waitForTimeout(400);
        await shot(page, `${tag}-02-expanded`);
        // Filters and sort.
        await library.locator(".skill-library-controls-toggle").click();
        await page.waitForTimeout(500);
        await shot(page, `${tag}-03-filters-open`);
        await library.getByRole("button", { name: "Format examen", exact: true }).click();
        await page.waitForTimeout(300);
        await shot(page, `${tag}-04-filter-exam`);
        await library.getByRole("button", { name: "Effacer les filtres" }).click();
        await library.getByRole("button", { name: "A–Z" }).click();
        await page.waitForTimeout(300);
        await shot(page, `${tag}-05-sort-title`);
        // Search, with and without results.
        await library.getByLabel("Rechercher un exercice").fill("tcf");
        await page.waitForTimeout(300);
        await shot(page, `${tag}-06-search`);
        await library.getByLabel("Rechercher un exercice").fill("zzzz");
        await page.waitForTimeout(300);
        await shot(page, `${tag}-07-search-none`);
        // A row hovered and focused by keyboard.
        await library.getByLabel("Rechercher un exercice").fill("");
        await library.locator(".skill-library-item").first().hover();
        await page.waitForTimeout(250);
        await shot(page, `${tag}-08-row-hover`, false);
        await library.locator(".skill-library-item").first().focus();
        await shot(page, `${tag}-09-row-focus`, false);
        // What opens from the page: the creator.
        await page.locator(".skill-landing-hero button").first().click();
        await page.waitForTimeout(1200);
        await shot(page, `${tag}-10-create-open`, false);
      });
      test(`audit ${tag}: few and none`, async ({ page }) => {
        await seedLandings("few");
        await openLanding(page, `/${skill}`, theme, width);
        await shot(page, `${tag}-11-few`);
        await seedLandings("none");
        await page.reload();
        await page.waitForTimeout(700);
        await shot(page, `${tag}-12-none`);
      });
    }

test("audit: where a row leads, and the writing landing with ?lesson and ?prompt", async ({ page }) => {
  await seedLandings("many");
  await openLanding(page, "/writing", "light", 1440);
  const links = await page.locator(".skill-library-item").evaluateAll((rows) => rows.map((a) => a.getAttribute("href")));
  await page.locator(".skill-library-item").first().click();
  await page.waitForURL(/prompt=/);
  await page.waitForTimeout(1500);
  await shot(page, "writing-light-1440-13-exercise-open");
  const out: Record<string, unknown> = { writing: links };
  for (const skill of ["listening", "reading"] as const) {
    await page.goto(`/${skill}`);
    out[skill] = await page.locator(".skill-library-item").evaluateAll((rows) => rows.map((a) => a.getAttribute("href")));
  }
  note("row-links", out);
});
