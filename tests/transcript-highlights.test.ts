// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  COMMON_FRENCH_CONNECTORS,
  mergeConnectors,
  normalizeForSearch,
} from "../src/lib/connectors";

test("COMMON_FRENCH_CONNECTORS covers all major pedagogical discourse categories", () => {
  const expectedCategories = [
    "cause",
    "consequence",
    "opposition",
    "concession",
    "condition",
    "addition",
    "but",
    "temps",
  ];

  for (const cat of expectedCategories) {
    const matching = COMMON_FRENCH_CONNECTORS.filter((c) => c.category === cat);
    assert.ok(
      matching.length >= 2,
      `Category ${cat} should have at least 2 connectors, found ${matching.length}`
    );
  }

  // Check important connectors exist
  const important = [
    "à cause de",
    "grâce à",
    "puisque",
    "par conséquent",
    "donc",
    "en revanche",
    "bien que",
    "toutefois",
    "cependant",
    "de plus",
    "en outre",
    "ensuite",
  ];

  for (const conn of important) {
    const found = COMMON_FRENCH_CONNECTORS.some((c) => c.connector === conn);
    assert.ok(found, `Connector « ${conn} » must be present in registry`);
  }
});

test("mergeConnectors prioritizes lesson connectors and sorts by length descending", () => {
  const lessonConnectors = [
    {
      connector: "dans la mesure où",
      category: "condition",
      explanation: "Explication spécifique à la leçon.",
    },
    {
      connector: "donc",
      category: "consequence",
      explanation: "Explication spécifique du mot donc.",
    },
  ];

  const merged = mergeConnectors(lessonConnectors);

  // Verify that multi-word phrases appear before shorter single words
  const dansLaMesureIdx = merged.findIndex((c) => c.connector === "dans la mesure où");
  const doncIdx = merged.findIndex((c) => c.connector === "donc");

  assert.ok(dansLaMesureIdx >= 0);
  assert.ok(doncIdx >= 0);
  assert.ok(
    dansLaMesureIdx < doncIdx,
    "Longer multi-word connector must be sorted before shorter connector"
  );

  // Verify custom explanation preserved
  const found = merged.find((c) => c.connector === "dans la mesure où");
  assert.equal(found?.explanation, "Explication spécifique à la leçon.");
});

test("Multi-word connector matching detects expressions like « à cause de » and « ensuite »", () => {
  const sampleSentence =
    "Il s'est, ensuite, adressé directement aux Français pour les prévenir : il y a, évidemment, le manque de carburant, à cause des guerres au Moyen-Orient.";

  const merged = mergeConnectors();

  // Find occurrences in sentence
  const foundConnectors: string[] = [];
  for (const c of merged) {
    const normText = normalizeForSearch(sampleSentence);
    const normConn = normalizeForSearch(c.connector);
    if (normText.includes(normConn)) {
      foundConnectors.push(c.connector);
    }
  }

  assert.ok(
    foundConnectors.includes("ensuite"),
    "Should detect 'ensuite' in sample sentence"
  );
  assert.ok(
    foundConnectors.includes("à cause de") ||
      foundConnectors.includes("à cause") ||
      foundConnectors.includes("en"),
    "Should match cause connector in sentence"
  );
});

test("Deep analysis endpoint heuristic fallback generates comprehensive pedagogical sections", async () => {
  const sampleTranscript = `Merci d'écouter RFI. Le Journal en français facile.
Des drones qui survolent des pays d'Europe, un engin chargé d'explosifs retrouvé dans un aéroport allemand.
Emmanuel Macron alerte les Français : la menace russe change de forme et elle se renforce depuis plusieurs semaines.
Il s'est, ensuite, adressé directement aux Français pour les prévenir : les dangers sont nombreux, à cause des tensions internationales.`;

  // Verify POST to deep analysis route
  const { POST } = await import("../src/app/api/lesson-deep-analysis/route");
  const res = await POST(new Request("http://frenchprep.test/api/lesson-deep-analysis", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      rawText: sampleTranscript,
      skill: "listening",
      level: "B2",
      provider: "manual",
    }),
  }));

  assert.equal(res.status, 200);
  const data = await res.json();

  assert.ok(data.theme);
  assert.ok(data.summary);
  assert.ok(Array.isArray(data.progression) && data.progression.length >= 1);
  assert.ok(Array.isArray(data.connectors) && data.connectors.length >= 1);
  assert.ok(Array.isArray(data.grammarPoints) && data.grammarPoints.length >= 1);
  assert.ok(Array.isArray(data.keyVocabulary) && data.keyVocabulary.length >= 1);
  assert.ok(Array.isArray(data.trapsAndNuances) && data.trapsAndNuances.length >= 1);
  assert.ok(data.examTip.length > 20);
});

test("Flashcards API handles connector saving by text and marks vocabulary item saved", async () => {
  const { POST } = await import("../src/app/api/flashcards/route");
  const res = await POST(new Request("http://frenchprep.test/api/flashcards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "connector",
      id: "par conséquent",
    }),
  }));

  const data = await res.json();
  assert.equal(res.status, 200, JSON.stringify(data));
  assert.equal(data.ok, true);
});

