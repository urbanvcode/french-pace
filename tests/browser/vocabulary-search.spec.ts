// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

test("live dictionary search resolves unaccented conjugations and typos to saved cards", async ({
  page,
  request,
}) => {
  await page.goto("/vocabulary?q=etaient");
  await expect(page.locator(".word-tile h2")).toHaveText(["être"]);
  // 12.9: the shared SearchField, its round search button inside it.
  const search = page.getByRole("searchbox", { name: "Mot à chercher" });
  await search.fill("etaietn");
  await expect(page).toHaveURL(/q=etaietn/);
  await expect(page.locator(".word-tile h2")).toHaveText(["être"]);
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  const card = page.getByRole("dialog").filter({ has: page.locator("#lexical-word-title") });
  await expect(card).toBeVisible();
  await expect(card.locator("#lexical-word-title")).toHaveText("être");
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
