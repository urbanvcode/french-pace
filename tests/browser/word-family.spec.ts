// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import {
  installGrammarFixture,
  grammarFixtureId,
} from "./isolated-grammar-fixture";
installGrammarFixture();

function details(french: string, partOfSpeech: string) {
  return {
    french,
    partOfSpeech,
    english: "support",
    cefrLevel: "B1",
    definitionFrench: "Une aide utile.",
    grammarFrench: "Usage en contexte.",
    pronunciation: "sutyɛ̃",
    pronunciationSimple: "soo-tyan",
    gender: partOfSpeech === "nom" ? "masculin" : "sans objet",
    plural: partOfSpeech === "nom" ? `${french}s` : "",
    register: "courant",
    notes: "Une explication claire.",
    examples: [
      { french: "Une aide utile.", english: "Useful help." },
      { french: "Une aide adaptée.", english: "Appropriate help." },
    ],
    collocations: ["aide utile"],
    wordFamily: [],
    commonMistake: "Choisir la bonne catégorie.",
    tags: [],
    conjugations:
      partOfSpeech === "verbe"
        ? [
            "présent",
            "passé composé",
            "imparfait",
            "futur simple",
            "conditionnel présent",
            "subjonctif présent",
          ].map((tense) => ({
            tense,
            forms: ["je", "tu", "il/elle/on", "nous", "vous", "ils/elles"].map(
              (pronoun) => ({ pronoun, form: `${pronoun} ${french}` }),
            ),
          }))
        : [],
    exercise: {
      question: "Choisissez la bonne réponse.",
      options: ["aide", "maison", "livre", "route"],
      correctIndex: 0,
      explanation: "Une aide est utile.",
    },
  };
}

test("one generated response saves the original entry and keeps family members as previews", async ({
  request,
}) => {
  const database = db;
  const prefix = `zz-family-${Date.now()}`;
  const primary = details(`${prefix}-nom`, "nom");
  const familyEntries = [
    details(`${prefix}-verbe`, "verbe"),
    details(`${prefix}-forme`, "adjectif"),
    details(`${prefix}-forme`, "adverbe"),
  ];
  try {
    const response = await request.post("/api/vocabulary/search", {
      data: {
        query: primary.french,
        provider: "manual",
        response: JSON.stringify({
          didYouMean: null,
          word: primary,
          familyEntries,
        }),
      },
    });
    expect(response.ok(), await response.text()).toBe(true);
    const records = await database.vocabularyItem.findMany({
      where: { french: { startsWith: prefix } },
    });
    expect(records).toHaveLength(1);
    expect(JSON.parse(records[0].detailsJson!).familyPreviews).toHaveLength(3);
    for (const entry of [primary]) {
      const result = await request.post("/api/vocabulary/search", {
        data: {
          query: entry.french,
          partOfSpeech: entry.partOfSpeech,
          provider: "manual",
        },
      });
      const saved = await result.json();
      expect(saved.existing).toBe(true);
      expect(saved.word.partOfSpeech).toBe(entry.partOfSpeech);
      const data = JSON.parse(saved.word.detailsJson);
      expect(data.familyCards).toHaveLength(4);
      expect(data.conjugations).toHaveLength(
        entry.partOfSpeech === "verbe" ? 6 : 0,
      );
    }
  } finally {
    await database.vocabularyItem.deleteMany({
      where: { french: { startsWith: prefix } },
    });
  }
});

test("generation cannot replace an attested noun with its related verb", async ({
  request,
}) => {
  const response = await request.post("/api/vocabulary/search", {
    data: {
      query: "soutien",
      partOfSpeech: "nom",
      provider: "manual",
      completeFamily: true,
      response: JSON.stringify({
        didYouMean: null,
        word: details("soutenir", "verbe"),
        familyEntries: [],
      }),
    },
  });
  expect(response.ok()).toBe(false);
});

test("the family selector switches noun and verb grammar in the same full card", async ({
  page,
}) => {
  const familyCards = [
    { french: "soutien", partOfSpeech: "nom" },
    { french: "soutenir", partOfSpeech: "verbe" },
  ];
  const word = (french: string, partOfSpeech: string) => ({
    id: `family-${partOfSpeech}`,
    saved: true,
    french,
    partOfSpeech,
    cefrLevel: "B1",
    english: "support",
    definitionFrench: "Une aide utile.",
    detailsJson: JSON.stringify({
      ...details(french, partOfSpeech),
      familyCards,
    }),
  });
  await page.route("**/api/vocabulary/search?**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const verb = params.get("query") === "soutenir";
    return route.fulfill({
      json: {
        word: word(verb ? "soutenir" : "soutien", verb ? "verbe" : "nom"),
        matches: [],
      },
    });
  });
  await page.route("**/api/vocabulary/search", (route) => {
    const body = route.request().postDataJSON();
    return route.fulfill({
      json: { word: word(body.query, body.partOfSpeech), existing: true },
    });
  });
  await page.route("**/api/vocabulary/lists?**", (route) =>
    route.fulfill({ json: { lists: [] } }),
  );
  await page.goto(`/grammar/${grammarFixtureId}`);
  await expect(
    page.getByRole("tab", { name: "La règle", exact: true }),
  ).toBeEnabled();
  await page.locator("#regle .interactive-word").first().click();
  await page
    .locator(".global-word-menu")
    .getByRole("button", { name: "Ouvrir la fiche", exact: true })
    .click();
  const family = page.getByRole("group", {
    name: "Entrées de la famille de mots",
  });
  await expect(page.locator("#lexical-word-title")).toHaveText("un soutien");
  await family
    .getByRole("button", { name: "soutenir verbe", exact: true })
    .click();
  await expect(page.locator("#lexical-word-title")).toHaveText("soutenir");
  await expect(page.locator(".lexical-tabs")).toContainText("Conjugaison");
  await family
    .getByRole("button", { name: /^(?:un )?soutien nom$/ })
    .click();
  await expect(page.locator("#lexical-word-title")).toHaveText("un soutien");
  await expect(page.locator(".lexical-tabs")).not.toContainText("Conjugaison");
  await page.screenshot({ path: "test-results/word-family-selector.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await family.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/word-family-selector-mobile.png",
  });
});
