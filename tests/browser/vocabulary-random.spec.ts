// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import { card } from "../fixtures/vocabulary-card";
import { normalizeCatalogueWord } from "../../src/lib/frequency";

test.skip(!process.env.FRENCHPREP_TEST_DATABASE_URL, "Requires isolated database.");
test("random creation excludes dictionary variants, creates a complete unsaved preview, and random view opens in place", async ({ request, page }) => {
  const ids: string[] = [], jobs: string[] = [];
  try {
    const first = await request.post("/api/vocabulary/random", { data: { provider: "manual" } });
    expect(first.ok(), await first.text()).toBe(true);
    const chosen = await first.json();
    expect(chosen.prompt).toContain(chosen.candidate);
    const before = await db.vocabularyItem.findMany({ select: { french: true } });
    expect(before.some((word) => normalizeCatalogueWord(word.french) === normalizeCatalogueWord(chosen.candidate))).toBe(false);
    const blocked = await db.vocabularyItem.create({ data: {
      french: `Le ${chosen.candidate.toUpperCase()}`, english: "test", cefrLevel: "B1", saved: false,
    } });
    ids.push(blocked.id);
    expect((await request.post("/api/vocabulary/random", { data: { provider: "manual", candidate: chosen.candidate } })).ok()).toBe(false);
    await db.vocabularyItem.delete({ where: { id: blocked.id } });

    const details = card(chosen.candidate);
    const prepared = await request.post("/api/vocabulary/random", { data: {
      provider: "manual", candidate: chosen.candidate, response: JSON.stringify(details),
    } });
    expect(prepared.ok(), await prepared.text()).toBe(true);
    const draft = await prepared.json(); jobs.push(draft.draftId);
    const complete = await request.post("/api/vocabulary/random", { data: { provider: "manual", draftId: draft.draftId } });
    expect(complete.ok(), await complete.text()).toBe(true);
    const result = await complete.json();
    expect(result.ready).toBe(true);
    expect(result.preview.french).toBe(chosen.candidate);
    expect(await db.vocabularyItem.count({ where: { french: chosen.candidate } })).toBe(0);
    const saved = await request.post("/api/vocabulary/family/save", { data: { details: result.preview } });
    expect(saved.ok(), await saved.text()).toBe(true);
    const word = (await saved.json()).word; ids.push(word.id);
    const viewed = await request.get("/api/vocabulary/random");
    expect(viewed.ok(), await viewed.text()).toBe(true);
    expect((await viewed.json()).word.saved).toBe(true);

    await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "manual", configured: true }] }));
    await page.route("**/api/vocabulary/random", (route) => route.request().method() === "GET"
      ? route.fulfill({ json: { word } }) : route.continue());
    await page.goto("/vocabulary?mode=dictionary&view=collection&sort=oldest");
    const oldUrl = page.url();
    const creator = page.getByRole("button", { name: "Créer un nouveau mot au hasard", exact: true });
    const randomView = page.getByRole("button", { name: "Ouvrir une fiche au hasard", exact: true });
    const refresh = page.getByRole("button", { name: "Actualiser les fiches", exact: true });
    const sizes = await Promise.all([creator, randomView, refresh].map((button) => button.boundingBox()));
    expect(sizes[0]?.width).toBe(sizes[2]?.width);
    expect(sizes[1]?.height).toBe(sizes[2]?.height);
    await randomView.click();
    const dialog = page.getByRole("dialog").filter({ has: page.locator(".lexical-head") });
    await expect(dialog.getByRole("heading", { name: new RegExp(`^(?:(?:un|une|le|la|les|des) |l’)?${chosen.candidate}$`) })).toBeVisible();
    expect(page.url()).toBe(oldUrl);
  } finally {
    await db.practiceSession.deleteMany({ where: { id: { in: jobs } } });
    await db.vocabularyItem.deleteMany({ where: { id: { in: ids } } });
  }
});
