import { test, expect } from "@playwright/test";
test("section resets confirm scope and fit mobile without mutating live data", async ({
  page,
}) => {
  const deleted: string[] = [];
  await page.route("**/api/data", async (route) => {
    if (route.request().method() === "DELETE") {
      deleted.push(route.request().postDataJSON().scope);
      await route.fulfill({ json: { ok: true } });
    } else await route.continue();
  });
  await page.goto("/settings?tab=data");
  const data = await (await page.request.get("/api/data")).json();
  expect(data.revisionSessions).toBe(data.sectionStats.revision.metrics[0].value);
  const tabs = page.getByRole("tablist", {
    name: "Rubriques de l’application",
  });
  await expect(tabs.getByRole("tab")).toHaveCount(14);
  for (const tab of await tabs.getByRole("tab").all()) {
    await tab.click();
    await expect(page.getByRole("region", { name: "Statistiques de la rubrique" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Réinitialiser la rubrique", exact: true })).toBeVisible();
  }
  await tabs.getByRole("tab", { name: "Planifier", exact: true }).click();
  await expect(page.getByRole("progressbar", { name: "Activités validées", exact: true })).toHaveAttribute("value", String(data.sectionStats.planner.progress.value));
  await page
    .getByRole("button", {
      name: "Réinitialiser : Validation et régularité",
      exact: true,
    })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Les programmes et notes sont conservés",
  );
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  expect(deleted).toEqual([]);
  await tabs.getByRole("tab", { name: "Vocabulaire", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Réinitialiser : Progression des mots",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", { name: "Confirmer la suppression", exact: true })
    .click();
  expect(deleted).toEqual(["vocabulary-progress"]);
  await page.screenshot({
    path: "test-results/data-controls-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/data-controls-mobile.png",
    fullPage: true,
  });
  await page.evaluate(() => { localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "dark", accent: "green" })); });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({ path: "test-results/data-controls-dark.png", fullPage: true });
});
