// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../../src/lib/db";
import { test, expect } from "./fixtures";

// A series of its own, so the check runs on a fresh test database too (12.9). Read-only on it:
// the rename is cancelled.
test("series names and contained words are searchable, and names can be edited", async ({
  page,
}) => {
  const stamp = Date.now();
  const words = await Promise.all(
    ["un guichet", "une correspondance"].map((french, index) =>
      db.vocabularyItem.create({ data: { french, english: french, saved: true, normalizedKey: `series-library-${stamp}-${index}` } }),
    ),
  );
  await db.dailyWordSet.create({
    data: { dateKey: `series-library-${stamp}`, cefrLevel: "B1", theme: `Gare ${stamp}`, wordIdsJson: JSON.stringify(words.map((word) => word.id)) },
  });
  await page.goto("/vocabulary?mode=daily");
  // 12.9: the series are glass cards with data hooks; the name and the words as pills.
  const library = page.locator("[data-series-library]");
  const cards = library.locator("[data-series-item]");
  await expect(cards.first()).toBeVisible();
  const first = cards.first();
  const name = await first.locator("[data-series-title]").innerText();
  const word = (await first.locator("[data-series-open] [lang=fr] > span").first().innerText()).trim();
  await library
    .getByRole("searchbox", {
      name: "Rechercher une série par nom, thème ou mot",
    })
    .fill(word);
  await expect(library).toContainText(name);
  await library
    .getByRole("searchbox", {
      name: "Rechercher une série par nom, thème ou mot",
    })
    .fill("");
  await library.screenshot({
    path: test.info().outputPath("series-library-names.png"),
  });
  await library
    .getByRole("button", { name: /^Renommer la série/ })
    .first()
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Renommer la série",
    exact: true,
  });
  // The card shows the name before « · »; the field edits the whole name.
  await expect(dialog.getByLabel("Nom de la série")).toHaveValue(new RegExp(`^${name}`));
  await dialog
    .getByLabel("Nom de la série")
    .fill("Mes mots utiles pour les déplacements");
  await expect(
    dialog.getByRole("button", { name: "Enregistrer le nom" }),
  ).toBeEnabled();
  await dialog.getByRole("button", { name: "Annuler", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await library.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    ),
  ).toBe(false);
  await library.screenshot({
    path: test.info().outputPath("series-library-mobile.png"),
  });
});
