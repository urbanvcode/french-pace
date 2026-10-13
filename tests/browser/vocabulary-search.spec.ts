import { test, expect } from "@playwright/test";

test("live dictionary search resolves unaccented conjugations and typos to saved cards", async ({
  page,
  request,
}) => {
  await page.goto("/vocabulary?q=etaient");
  await expect(page.locator(".word-tile h2")).toHaveText(["être"]);
  const search = page.locator(".dictionary-search-box input");
  await search.fill("etaietn");
  await expect(page).toHaveURL(/q=etaietn/);
  await expect(page.locator(".word-tile h2")).toHaveText(["être"]);
  await page
    .locator(".dictionary-search-box")
    .getByRole("button", { name: "Rechercher", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("dialog").locator("#lexical-word-title"),
  ).toHaveText("être");
  for (const query of ["etaient", "ils etaient", "etaietn"]) {
    const response = await request.post("/api/vocabulary/search", {
      data: { query, previewOnly: true, provider: "manual" },
    });
    expect(response.ok()).toBe(true);
    const result = await response.json();
    expect(result.existing).toBe(true);
    expect(result.word.french).toBe("être");
    expect(result.prompt).toBeUndefined();
  }
  await page.goto("/vocabulary?q=etaient&pos=nom");
  await expect(page.locator(".word-tile")).toHaveCount(0);
});
