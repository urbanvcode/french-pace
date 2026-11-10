import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { clearActivities, prepare, seedActivities, settle } from "./activites-fixture";
import { measureTextContrast } from "./text-contrast";
import { expectConformance } from "./design-conformance";

/**
 * The 12.15 direction samples at /design/samples/activites: both render on real rows from the
 * screen's own loader, light and dark, at 1440 and 390, with no console error, no sideways scroll,
 * readable text, and the design language's rules. With FRENCHPREP_ACTIVITES_SAMPLE_DIR set, it also
 * saves a full-page shot of each.
 */
const SCOPE = ["[data-activites-sample]"];
const shots = process.env.FRENCHPREP_ACTIVITES_SAMPLE_DIR;
test.afterAll(clearActivities);

async function open(page: Page, direction: "a" | "b", theme: "light" | "dark", width: number) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await prepare(page, theme);
  await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
  const response = await page.goto(`/design/samples/activites?direction=${direction}`);
  expect(response?.status()).toBe(200);
  await expect(page.locator(`[data-activites-sample=${direction}]`)).toBeVisible();
  await settle(page);
  return errors;
}

for (const direction of ["a", "b"] as const)
  for (const theme of ["light", "dark"] as const)
    for (const width of [1440, 390]) {
      test(`sample ${direction.toUpperCase()} renders cleanly: ${theme} ${width}`, async ({ page }) => {
        await seedActivities("many");
        const errors = await open(page, direction, theme, width);
        const switcher = page.getByRole("tablist", { name: "Choisir l’échantillon" });
        await expect(switcher.getByRole("tab", { name: new RegExp(`^Échantillon ${direction.toUpperCase()}`) })).toHaveAttribute("aria-selected", "true");
        await expect(page.getByRole("heading", { level: 1, name: "Activités" })).toBeVisible();
        if (direction === "a") {
          // The next activity leads: the in-progress one, with « Reprendre ».
          await expect(page.getByRole("button", { name: "Reprendre", exact: true })).toBeVisible();
          // The head and the panel count today the same way: 7 today, 1 of them validated.
          await expect(page.getByText(/^6 activités sur 7 aujourd’hui/)).toBeVisible();
          await expect(page.getByText("1 sur 7 validées")).toBeVisible();
          await expect(page.getByRole("region", { name: "À rattraper" })).toBeVisible();
          await expect(page.getByRole("region", { name: "Toutes les activités" })).toBeVisible();
        } else {
          await expect(page.getByRole("tablist", { name: "Quelles activités" }).getByRole("tab", { name: /Aujourd’hui/ })).toHaveAttribute("aria-selected", "true");
          await expect(page.getByRole("region", { name: "Grammaire" })).toBeVisible();
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        // B's tab bar scrolls sideways on a phone; text clipped by it would be read against the
        // pixels beyond its edge, so the bar is measured on its own, scrolled to each tab.
        const tabs = page.getByRole("tablist", { name: "Quelles activités" });
        const labels = direction === "b" ? await tabs.getByRole("tab").allInnerTexts() : [];
        const clipped = new Set(labels.flatMap((label) => label.split(/\s+/)));
        const low = (await measureTextContrast(page, SCOPE)).filter((r) => r.ratio < r.needs && !(direction === "b" && clipped.has(r.text)));
        if (direction === "b") {
          for (const tab of await tabs.getByRole("tab").all()) {
            await tab.scrollIntoViewIfNeeded();
            const box = (await tab.boundingBox())!;
            const bar = (await tabs.boundingBox())!;
            expect(box.x).toBeGreaterThanOrEqual(bar.x - 1);
            expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width + 1);
            const word = (await tab.innerText()).split(/\s+/)[0];
            const read = (await measureTextContrast(page, ["[role=tablist][aria-label='Quelles activités']"])).filter((r) => r.ratio < r.needs && r.text === word);
            expect(read).toEqual([]);
          }
          await tabs.evaluate((el) => (el.scrollLeft = 0));
        }
        expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)} < ${r.needs}`).join("\n")).toEqual([]);
        if (shots) {
          const height = await page.evaluate(() => document.documentElement.scrollHeight);
          await page.addStyleTag({ content: `.page-wash { position: absolute !important; height: ${height}px !important; }` });
          await page.screenshot({ path: path.join(shots, `sample-${direction}-${theme}-${width}.png`), fullPage: true, animations: "disabled" });
        }
        expect(errors).toEqual([]);
      });
    }

for (const theme of ["light", "dark"] as const)
  test(`the samples hold the design language: ${theme}`, async ({ page }) => {
    await seedActivities("many");
    await open(page, "a", theme, 1440);
    await expectConformance(page, SCOPE, [
      { name: "A at rest" },
      { name: "A, a row hovered", open: async (p) => p.locator("[data-activites-sample] li a").first().hover() },
      { name: "A, library filtered", open: async (p) => p.getByRole("button", { name: "Grammaire", exact: true }).click() },
    ]);
    await open(page, "b", theme, 1440);
    await expectConformance(page, SCOPE, [
      { name: "B at rest" },
      { name: "B, À rattraper", open: async (p) => p.getByRole("tablist", { name: "Quelles activités" }).getByRole("tab", { name: /À rattraper/ }).click() },
      { name: "B, searched", open: async (p) => p.getByRole("searchbox", { name: "Rechercher une activité" }).fill("logement") },
    ]);
  });

test("the two samples are one tab apart, and the choice stays in the address", async ({ page }) => {
  await seedActivities("many");
  await open(page, "a", "light", 390);
  const switcher = page.getByRole("tablist", { name: "Choisir l’échantillon" });
  await expect(switcher).toBeInViewport();
  // On a phone both tabs fit, with nothing scrolled out of the bar.
  for (const tab of await switcher.getByRole("tab").all()) await expect(tab).toBeInViewport({ ratio: 1 });
  await switcher.getByRole("tab", { name: /^Échantillon B/ }).click();
  await expect(page).toHaveURL(/direction=b/);
  await expect(page.locator("[data-activites-sample=b]")).toBeVisible();
  await expect(switcher.getByRole("tab", { name: /^Échantillon B/ })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(/direction=a/);
  await expect(page.locator("[data-activites-sample=a]")).toBeVisible();
});

test("a row opens the real activity, and its ring validates it for real", async ({ page }) => {
  await seedActivities("many");
  await open(page, "a", "light", 1440);
  const today = page.getByRole("region", { name: "Aujourd’hui" });
  const ring = today.getByRole("button", { name: /^Valider : / }).first();
  const name = (await ring.getAttribute("aria-label"))!.replace("Valider : ", "");
  await ring.click();
  await expect(today.getByRole("button", { name: `Annuler la validation : ${name}` })).toBeVisible();
  const link = today.locator("li a").first();
  const href = await link.getAttribute("href");
  expect(href).toContain("/flashcards?tab=activities&schedule=");
});

test("with no programme, each direction says so calmly", async ({ page }) => {
  await seedActivities("none");
  const errors = await open(page, "a", "light", 1440);
  await expect(page.getByText("Rien de prévu aujourd’hui.", { exact: false }).first()).toBeVisible();
  await open(page, "b", "light", 1440);
  await expect(page.getByText("Rien de prévu aujourd’hui.", { exact: false }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
