import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";
import { seedLandings } from "./landings-fixture";

/**
 * Chunk 12.2, part 1: the two landing samples at /design/samples/landings render cleanly in both
 * directions and all three competences, light and dark, at 1440 and 390, and their text reads at 4.5
 * or more over each competence's wash. FRENCHPREP_LANDINGS_SAMPLE_DIR=<folder> also saves shots.
 */
const shots = process.env.FRENCHPREP_LANDINGS_SAMPLE_DIR;
const SCOPE = ['[data-page="landings-sample"]'];
const skills = [
  ["listening", "Écoute"],
  ["reading", "Lecture"],
  ["writing", "Écriture"],
] as const;

async function open(page: Page, theme: "light" | "dark", width: number, height = width > 500 ? 1000 : 844) {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width, height });
  await page.addInitScript(
    (value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" })),
    theme,
  );
  const response = await page.goto("/design/samples/landings");
  expect(response?.status()).toBe(200);
  await expect(page.locator(SCOPE[0])).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher], nextjs-portal { display: none !important; }" });
  return errors;
}

async function choose(page: Page, direction: "a" | "b", skill: string) {
  await page.getByRole("tablist", { name: "Direction" }).getByRole("tab").nth(direction === "a" ? 0 : 1).click();
  await page.getByRole("tablist", { name: "Compétence" }).getByRole("tab", { name: skill }).click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(700);
}

const noSideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test.beforeEach(async () => {
  await seedLandings("many");
});

for (const theme of ["light", "dark"] as const)
  for (const width of [1440, 390])
    test(`samples render ${theme} ${width}: both directions, three skills, no console errors, no sideways scroll`, async ({ page }) => {
      const errors = await open(page, theme, width);
      for (const direction of ["a", "b"] as const)
        for (const [id, name] of skills) {
          await choose(page, direction, name);
          await expect(page.locator(SCOPE[0])).toHaveAttribute("data-skill", id);
          await expect(page.getByText(`Échantillon ${direction.toUpperCase()} ·`)).toBeVisible();
          await expect(page.locator(".page-wash")).toHaveAttribute("data-skill", id);
          expect(await noSideways(page), `${direction} ${id}`).toBe(true);
          if (shots)
            await page.screenshot({ path: path.join(shots, `${direction}-${id}-${theme}-${width}.png`), fullPage: true });
        }
      // The empty library, in both directions.
      await page.getByRole("button", { name: "Bibliothèque vide" }).click();
      for (const direction of ["a", "b"] as const) {
        await choose(page, direction, "Écoute");
        expect(await noSideways(page)).toBe(true);
        if (shots)
          await page.screenshot({ path: path.join(shots, `${direction}-empty-${theme}-${width}.png`), fullPage: true });
      }
      expect(errors).toEqual([]);
    });

for (const theme of ["light", "dark"] as const)
  test(`samples read at 4.5 over each wash, ${theme}`, async ({ page }) => {
    await open(page, theme, 1440, 1700);
    const low: string[] = [];
    for (const direction of ["a", "b"] as const)
      for (const [id, name] of skills) {
        await choose(page, direction, name);
        for (const reading of await measureTextContrast(page, SCOPE))
          if (reading.ratio < reading.needs) low.push(`${direction} ${id}: « ${reading.text} » ${reading.ratio}`);
      }
    expect(low).toEqual([]);
  });

for (const theme of ["light", "dark"] as const)
  test(`samples follow the design language, ${theme}`, async ({ page }) => {
    await open(page, theme, 1440);
    const states = (["a", "b"] as const).flatMap((direction) =>
      skills.map(([id, name]) => ({ name: `${direction} ${id}`, open: (p: Page) => choose(p, direction, name) })),
    );
    await expectConformance(page, SCOPE, [
      ...states,
      {
        name: "a listening, a filter open",
        open: async (p) => {
          await choose(p, "a", "Écoute");
          await p.getByRole("button", { name: "Filtrer : Niveau" }).click();
        },
        close: (p) => p.keyboard.press("Escape"),
      },
    ]);
  });

test("a row opens its item, a way in opens the creator, the library filters", async ({ page }) => {
  await open(page, "light", 1440);
  await choose(page, "a", "Écriture");
  // The draft leads direction A.
  const lead = page.getByRole("region", { name: "Reprendre" });
  await expect(lead.getByRole("heading", { name: "Inviter un ami à un événement" })).toBeVisible();
  await expect(lead.getByRole("link", { name: "Continuer" })).toHaveAttribute("href", /\/writing\?prompt=/);
  // « Faites » shows the corrected exercise with its count.
  const library = page.getByRole("region", { name: "Bibliothèque" });
  await library.getByRole("tab", { name: /Faites/ }).click();
  await expect(library.getByText("2 corrections")).toBeVisible();
  // Search narrows the list.
  await library.getByRole("tab", { name: /Tout/ }).click();
  await library.getByLabel("Rechercher dans la bibliothèque").fill("télétravail");
  await expect(library.locator("li")).toHaveCount(1);
  // Direction B on listening: the shelves and the status chips filter.
  await choose(page, "b", "Écoute");
  const shelf = page.getByRole("region", { name: "Bibliothèque" });
  await shelf.getByRole("tab", { name: "TEF Canada" }).click();
  await expect(shelf.getByText("Entretien : changer de métier à quarante ans")).toBeVisible();
  await expect(shelf.getByText("Journal en français facile : la rentrée des classes")).toHaveCount(0);
  // A way in opens the real creator.
  await page.getByRole("region", { name: "Commencer" }).getByRole("button", { name: /Un fichier audio/ }).click();
  await expect(page.getByText("Créer une séance d’écoute")).toBeVisible();
});
