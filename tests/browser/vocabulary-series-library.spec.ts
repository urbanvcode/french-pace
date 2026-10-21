import { test, expect } from "@playwright/test";

// Inspect existing series without renaming or deleting any user records.
test("series names and contained words are searchable, and names can be edited", async ({
  page,
}) => {
  await page.goto("/vocabulary?mode=daily");
  const library = page.locator(
    '.series-library[aria-labelledby="series-library-title"]',
  );
  const cards = library.locator(".series-library-item");
  test.skip(
    (await cards.count()) === 0,
    "An existing series is needed for this read-only check.",
  );
  const first = cards.first();
  const name = await first.locator(".series-library-copy > strong").innerText();
  const preview = await first.locator("small").first().innerText();
  const word = preview.split(" · ")[0];
  await library
    .getByRole("textbox", {
      name: "Rechercher une série par nom, thème ou mot",
    })
    .fill(word);
  await expect(library).toContainText(name);
  await library
    .getByRole("textbox", {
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
  await expect(dialog.getByLabel("Nom de la série")).toHaveValue(name);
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
