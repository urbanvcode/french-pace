// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { readConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";

/*
 * 12.11, the grammar lessons on the design language: the Studio lesson (/grammar?lesson=…) and the
 * workshop's lesson (/grammar-lab/…), layout kept, restyled. Quiet chrome over a quiet wash (the user:
 * "for lessons lets not use so bright colours for styling"), glass for the step bar, the slide or
 * steps and the footer, shared controls in the head and footer. Light and dark, every width the
 * standard names, text contrast measured on the real page, no sideways scroll.
 */
const LESSONS = [
  { name: "Studio lesson", path: "/grammar?lesson=pronouns", root: "[data-grammar-studio]", ready: 'nav[aria-label="Sections de la leçon"]' },
  { name: "workshop lesson", path: "/grammar-lab/demo-past-contrast", root: '[data-grammar-lab="reader"]', ready: 'nav[aria-label="Étapes de la leçon"]' },
];

/** Anything past the window's edge; the page wash parks its blobs there on purpose, clipped. */
const overflowing = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth)
      found.push(`page ${document.documentElement.scrollWidth} > ${innerWidth}`);
    for (const wash of document.querySelectorAll<HTMLElement>(".page-wash")) {
      const style = getComputedStyle(wash);
      if (style.position !== "fixed" || style.overflow !== "hidden")
        found.push(`page-wash not clipped: ${style.position} ${style.overflow}`);
    }
    return found;
  });

async function open(page: Page, path: string, ready: string, theme: "light" | "dark", width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
  await page.addInitScript((value) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
  }, theme);
  await page.goto(path);
  await expect(page.locator(ready)).toBeVisible();
  // The tutor's launcher, the app's floating bottom row and the lesson's floating footer are set aside: text passing under a floating
  // glass bar is hidden by design, not unreadable.
  await page.addStyleTag({
    content: '.smart-tutor, [data-shelf] { display: none !important; } [class*="floatingFooter"] { position: static !important; }',
  });
  await page.waitForTimeout(1200);
}

for (const lesson of LESSONS)
  test.describe(lesson.name, () => {
    for (const theme of ["light", "dark"] as const)
      for (const width of [1440, 1024, 768, 664, 390])
        test(`${theme} ${width}: quiet chrome, contrast, no sideways scroll`, async ({ page }) => {
          test.setTimeout(120_000);
          await open(page, lesson.path, lesson.ready, theme, width);
          const root = page.locator(lesson.root);
          // The head: a way back, the shared mode switch, the lesson's title.
          await expect(page.getByRole("link", { name: /Toutes les leçons|L’atelier/ })).toBeVisible();
          await expect(root.getByRole("tablist").first()).toBeVisible();
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          // No uppercase labels anywhere in the lesson.
          const shouting = await root.evaluate((el) =>
            [...el.querySelectorAll("*")]
              .filter((node) => getComputedStyle(node).textTransform === "uppercase" && node.textContent?.trim())
              .map((node) => node.textContent!.trim().slice(0, 30)),
          );
          expect(shouting).toEqual([]);
          // The wash is the competence's, at a lesson's quieter share.
          const wash = page.locator('.page-wash[data-skill="grammar"]');
          await expect(wash).toHaveCount(1);
          expect(await overflowing(page)).toEqual([]);
          const low = (await measureTextContrast(page, [lesson.root])).filter((r) => r.ratio < r.needs);
          expect(low).toEqual([]);
          // No glass inside glass and no uppercase eyebrows in the lesson (the older inner figures keep
          // their own sizes and buttons for 14.0).
          const found = (await readConformance(page, [lesson.root])).filter((v) =>
            ["card in a card", "uppercase"].includes(v.rule),
          );
          expect(found, found.map((v) => `${v.rule}: ${v.what}`).join("\n")).toEqual([]);
        });
  });

test("the Studio lesson's step bar marks the current step and the steps behind it", async ({ page }) => {
  await open(page, "/grammar?lesson=pronouns", 'nav[aria-label="Sections de la leçon"]', "light", 1440);
  const steps = page.getByRole("navigation", { name: "Sections de la leçon" }).getByRole("button");
  await steps.nth(3).click();
  await expect(steps.nth(3)).toHaveAttribute("aria-current", "step");
  for (const i of [0, 1, 2]) await expect(steps.nth(i)).toHaveAttribute("data-passed", "true");
  await expect(steps.nth(4)).not.toHaveAttribute("data-passed", /.*/);
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(steps.nth(4)).toHaveAttribute("aria-current", "step");
  await page.getByRole("tab", { name: /Exercices/ }).click();
  await expect(page.getByRole("tab", { name: /Exercices/ })).toHaveAttribute("aria-selected", "true");
});
