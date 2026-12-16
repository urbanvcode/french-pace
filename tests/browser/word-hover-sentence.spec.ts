// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

// Chunk H.1: hover and « Vérifier le sens » send the word's own sentence, a pronominal verb
// keeps its « se », a recheck says whether the sense moved, and a failed check says why.
test("hover and the check send the hovered word's own sentence, not its first match", async ({ page }) => {
  const definition = "Les cours de la Bourse montent. Le professeur donne des cours le soir. Il s'agit d'un test.";
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "gemini", configured: true }] }));
  const lookups: { query: string; context: string }[] = [];
  await page.route("**/api/vocabulary/search*", (route) => {
    if (route.request().method() === "POST")
      return route.fulfill({
        json: { preview: { french: "cours", english: "class", cefrLevel: "A2", definitionFrench: definition, examples: [] } },
      });
    const url = new URL(route.request().url());
    lookups.push({ query: url.searchParams.get("query") || "", context: url.searchParams.get("context") || "" });
    return route.fulfill({ json: { word: null, contextualWord: null, contextHelp: null, matches: [], formAnalysis: null } });
  });
  const checks: Record<string, unknown>[] = [];
  let reply: Record<string, unknown> = {};
  await page.route("**/api/vocabulary/context", async (route) => {
    checks.push(route.request().postDataJSON());
    await route.fulfill(reply);
  });
  await page.goto("/vocabulary?mode=dictionary");
  await page.getByRole("searchbox", { name: "Mot à chercher", exact: true }).fill("cours");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  const words = page.locator("dialog .interactive-word").filter({ hasText: /^cours$/ });
  await expect(words).toHaveCount(2);
  const second = words.nth(1);
  await second.hover();
  await expect.poll(() => lookups.at(-1)?.context).toBe("Le professeur donne des cours le soir");
  expect(lookups.at(-1)?.query).toBe("cours");
  await page.mouse.move(0, 0);
  await page.locator("dialog .interactive-word").filter({ hasText: /^agit$/ }).hover();
  await expect.poll(() => lookups.at(-1)?.query).toBe("s'agit");
  expect(lookups.at(-1)?.context).toBe("Il s'agit d'un test");
  await page.mouse.move(0, 0);

  // The check sends the same sentence; a recheck with the same sense says so.
  await second.click();
  const verify = page.getByRole("button", { name: "Vérifier le sens dans cette phrase", exact: true });
  const help = { construction: "des cours", role: "nom", meaning: "classes", explanation: "Des leçons." };
  reply = { json: { help, cached: false, recheck: "same" } };
  await verify.click();
  await expect(page.locator("[data-context-recheck]")).toHaveText("Même sens que la vérification précédente.");
  expect(checks.at(-1)?.sentence).toBe("Le professeur donne des cours le soir");
  reply = { json: { help: { ...help, meaning: "courses" }, cached: false, recheck: "changed", previous: help } };
  await verify.click();
  await expect(page.locator("[data-context-recheck]")).toContainText("avant : « classes »");
  // A failed check shows the server's reason, here the deadline.
  reply = { status: 400, json: { error: "La vérification a pris trop de temps : l’IA n’a pas répondu en 45 secondes. Réessayez dans un instant." } };
  await verify.click();
  await expect(page.getByRole("alert").filter({ hasText: "45 secondes" })).toBeVisible();
});

// H.1 part 4: the grammar line comes from the word's place in its sentence.
test("the popup labels « le » by its sentence, a locution as one, and a capitalised name", async ({ page }) => {
  // After a subject pronoun « le » is the object; after a noun subject the rule can't tell
  // (« Le chat le voit »), a known limit, so the sentence uses « je ».
  const definition = "Le chat dort ; je le vois à côté de Lula. Il lui parle.";
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "gemini", configured: true }] }));
  await page.route("**/api/vocabulary/search*", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ json: { preview: { french: "chat", english: "cat", cefrLevel: "A1", definitionFrench: definition, examples: [] } } })
      : route.fulfill({ json: { word: null, contextualWord: null, contextHelp: null, matches: [], formAnalysis: null } }),
  );
  await page.goto("/vocabulary?mode=dictionary");
  await page.getByRole("searchbox", { name: "Mot à chercher", exact: true }).fill("chat");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  const hover = page.locator(".interactive-word-hover-tooltip");
  const word = (text: RegExp) => page.locator("dialog .interactive-word").filter({ hasText: text });
  await word(/^Le$/).first().hover();
  await expect(hover).toContainText("article défini");
  await page.mouse.move(0, 0);
  await word(/^le$/).first().hover();
  await expect(hover).toContainText("pronom personnel complément d'objet direct");
  await page.mouse.move(0, 0);
  await word(/^à côté de$/).hover();
  await expect(hover).toContainText("locution prépositive");
  await expect(hover).toContainText("next to");
  await page.mouse.move(0, 0);
  await word(/^Lula$/).hover();
  await expect(hover).toContainText("nom propre");
  // H.1 part 5: a pronoun says its function, and in one line what it stands for.
  await page.mouse.move(0, 0);
  await word(/^lui$/).hover();
  await expect(hover).toContainText("complément d'objet indirect (COI)");
  await expect(hover).toContainText("Lui = à + une personne");
});
