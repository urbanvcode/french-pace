// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { measureTextContrast } from "./text-contrast";

/**
 * « Mes leçons » (12.22): one list of everything the learner made or practised, with the kinds as
 * icon tabs, sortable columns, one search row, filters and selection behind two round buttons.
 */
const prefix = "Spec bibliothèque";
const grammarTitle = `${prefix} : le subjonctif`;
const seriesTitle = `${prefix} : la cuisine`;
const writingTitle = `${prefix} : une lettre au maire`;

async function clean() {
  await db.grammarLesson.deleteMany({
    where: { titleFrench: { startsWith: prefix } },
  });
  await db.dailyWordSet.deleteMany({
    where: { theme: { startsWith: prefix } },
  });
  await db.writingPrompt.deleteMany({
    where: { title: { startsWith: prefix } },
  });
}
async function seed() {
  await clean();
  await db.grammarLesson.create({
    data: {
      concept: "subjonctif",
      titleFrench: grammarTitle,
      level: "B1",
      summaryFrench: "Exprimer un souhait ou une obligation.",
      lessonJson: "{}",
      createdAt: new Date(Date.now() - 3 * 86_400_000),
    },
  });
  await db.dailyWordSet.create({
    data: {
      dateKey: "2099-12-31",
      cefrLevel: "B2",
      theme: seriesTitle,
      wordIdsJson: "[]",
      createdAt: new Date(),
    },
  });
  await db.writingPrompt.create({
    data: {
      promptType: "tcf_task2",
      title: writingTitle,
      instructions: "Écrivez au maire pour proposer un jardin partagé.",
      generated: true,
      targetCefr: "B1",
      createdAt: new Date(Date.now() - 86_400_000),
    },
  });
}

async function open(
  page: Page,
  theme = "light",
  width = 1440,
  extra: Record<string, unknown> = {},
) {
  await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(
    ([theme, extra]) =>
      localStorage.setItem(
        "frenchprep:appearance",
        JSON.stringify({ theme, accent: "green", ...extra }),
      ),
    [theme, extra] as const,
  );
  await page.goto("/lessons");
  await expect(
    page.getByRole("heading", { level: 1, name: /Mes leçons/ }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.addStyleTag({
    content: "[data-tutor-launcher] { display: none !important; }",
  });
}
const table = (page: Page) =>
  page.getByRole("region", { name: "Contenus de la bibliothèque" });
const titles = (page: Page) => table(page).locator("tbody a");

test.beforeEach(seed);
test.afterAll(clean);

test("the library lists every kind, sorts by its columns and narrows by kind and search", async ({
  page,
}) => {
  await open(page);
  const kinds = page.getByRole("tablist", { name: "Genre de contenu" });
  await expect(
    kinds.getByRole("tab", { name: /Tous les contenus/ }),
  ).toHaveAttribute("aria-selected", "true");
  for (const title of [grammarTitle, seriesTitle, writingTitle])
    await expect(titles(page).filter({ hasText: title })).toHaveCount(1);
  // Each row opens where its item lives.
  await expect(titles(page).filter({ hasText: grammarTitle })).toHaveAttribute(
    "href",
    /^\/grammar\//,
  );
  await expect(titles(page).filter({ hasText: seriesTitle })).toHaveAttribute(
    "href",
    /^\/vocabulary\?mode=daily&set=/,
  );
  await expect(titles(page).filter({ hasText: writingTitle })).toHaveAttribute(
    "href",
    /^\/writing\?prompt=/,
  );
  // No charcoal or raw controls: the main action is the white pill with its icon.
  await expect(
    page.getByRole("link", { name: "Nouvelle leçon" }),
  ).toHaveAttribute("href", "/new");

  // A kind narrows the list.
  await whenHydrated(kinds.getByRole("tab").first());
  await kinds.getByRole("tab", { name: /Grammaire/ }).click();
  await expect(titles(page).filter({ hasText: prefix })).toHaveText([
    grammarTitle,
  ]);
  await kinds.getByRole("tab", { name: /Tous les contenus/ }).click();

  // The search finds across kinds; then the Titre column sorts both ways.
  // « / » jumps to the search; Ctrl K stays the app-wide search's.
  await page.keyboard.press("/");
  await expect(
    page.getByRole("searchbox", { name: "Rechercher dans les leçons" }),
  ).toBeFocused();
  await page.keyboard.type(prefix);
  await expect(titles(page)).toHaveCount(3);
  await expect(titles(page)).toHaveText([
    seriesTitle,
    writingTitle,
    grammarTitle,
  ]);
  const titleHead = table(page).getByRole("button", { name: "Titre" });
  await titleHead.click();
  await expect(titles(page)).toHaveText([
    seriesTitle,
    grammarTitle,
    writingTitle,
  ]);
  await expect(
    table(page).getByRole("columnheader", { name: "Titre" }),
  ).toHaveAttribute("aria-sort", "ascending");
  await titleHead.click();
  await expect(titles(page)).toHaveText([
    writingTitle,
    grammarTitle,
    seriesTitle,
  ]);

  // The filters wait behind one round button, in one row.
  await page.getByRole("button", { name: "Filtres" }).click();
  for (const name of ["Compétence", "Niveau", "Examen"])
    await expect(
      page.getByRole("button", { name: `Filtrer : ${name}` }),
    ).toBeVisible();
});

test("deleting asks first with the shared dialog, and selection deletes several", async ({
  page,
}) => {
  await open(page);
  const row = table(page).locator("tbody tr").filter({ hasText: grammarTitle });
  await row.hover();
  await row.getByRole("button", { name: `Supprimer ${grammarTitle}` }).click();
  const dialog = page.getByRole("alertdialog", {
    name: new RegExp(`Supprimer .*${grammarTitle.slice(prefix.length + 3)}`),
  });
  await dialog.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toBeVisible();
  await row.hover();
  await row.getByRole("button", { name: `Supprimer ${grammarTitle}` }).click();
  await dialog.getByRole("button", { name: "Supprimer", exact: true }).click();
  await expect(row).toHaveCount(0);
  expect(
    await db.grammarLesson.count({ where: { titleFrench: grammarTitle } }),
  ).toBe(0);

  await page.getByRole("button", { name: "Sélectionner des contenus" }).click();
  for (const title of [seriesTitle, writingTitle])
    await table(page)
      .getByRole("button", { name: `Sélectionner ${title}` })
      .click();
  await expect(page.getByText("2 sélectionnés")).toBeVisible();
  await page.getByRole("button", { name: "Supprimer la sélection" }).click();
  await page
    .getByRole("alertdialog", { name: "Supprimer 2 contenus ?" })
    .getByRole("button", { name: "Supprimer", exact: true })
    .click();
  await expect(titles(page).filter({ hasText: prefix })).toHaveCount(0);
  expect(await db.dailyWordSet.count({ where: { theme: seriesTitle } })).toBe(
    0,
  );
  expect(await db.writingPrompt.count({ where: { title: writingTitle } })).toBe(
    0,
  );
});

test("the page fits from phone to desktop, glass off included", async ({
  page,
}) => {
  for (const width of [390, 664, 768, 1024, 1440]) {
    await open(page, "light", width);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `no sideways page scroll at ${width}`,
    ).toBe(true);
    // Nor inside the table: columns give way instead.
    expect(
      await table(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      `no sideways table scroll at ${width}`,
    ).toBe(true);
  }
  await open(page, "dark", 1024, { pageGlass: false });
  await expect(titles(page).filter({ hasText: grammarTitle })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

for (const theme of ["light", "dark"])
  for (const width of [1440, 390])
    test(`text reads at 4.5 or more with the wash at its strongest: ${theme} ${width}`, async ({
      page,
    }) => {
      await open(page, theme, width);
      for (const aura of ["--aura-sky", "--aura-rose"]) {
        await page.addStyleTag({
          content: `.page-wash i { display: none !important; } .page-wash { background: color-mix(in srgb, var(${aura}) calc(var(--wash-share) * 100%), var(--surface-page)) !important; }`,
        });
        await page.waitForTimeout(150);
        const readings = await measureTextContrast(page, [
          "[data-screen=lessons]",
        ]);
        expect(readings.length, "text was found to measure").toBeGreaterThan(8);
        expect(
          readings.filter((reading) => reading.ratio < reading.needs),
          `${theme} ${width} ${aura}`,
        ).toEqual([]);
      }
    });
