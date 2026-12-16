// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { clauseStyle, conceptRoles } from "../src/lib/grammar-lab/concept-roles";

const concepts = [
  { id: "proposition-si", label: "La proposition en « si »" },
  { id: "resultat", label: "La proposition de résultat" },
  { id: "condition-ouverte", label: "Condition ouverte" },
  { id: "hypothese", label: "Hypothèse" },
  { id: "present", label: "Présent" },
  { id: "imparfait", label: "Imparfait" },
  { id: "futur", label: "Futur et conditionnel présent" },
] as never;
const sentence = (text: string, annotations: [string, string][]) => ({
  text,
  english: "",
  annotations: annotations.map(([part, conceptId]) => ({ text: part, conceptId, occurrence: 0 })),
}) as never;

const sentences = [
  sentence("Si j’ai le temps ce soir, je passerai vous voir.", [
    ["Si j’ai le temps ce soir", "proposition-si"],
    ["Si j’ai le temps ce soir", "condition-ouverte"],
    ["ai", "present"],
    ["je passerai vous voir", "resultat"],
    ["passerai", "futur"],
  ]),
  sentence("Si j’avais le temps ce soir, je passerais vous voir.", [
    ["Si j’avais le temps ce soir", "proposition-si"],
    ["Si j’avais le temps ce soir", "hypothese"],
    ["avais", "imparfait"],
    ["je passerais vous voir", "resultat"],
    ["passerais", "futur"],
  ]),
  sentence("Si nous habitions près du musée, nous y irions à pied demain.", [
    ["Si nous habitions près du musée", "proposition-si"],
    ["Si nous habitions près du musée", "hypothese"],
    ["habitions", "imparfait"],
    ["nous y irions à pied demain", "resultat"],
    ["irions", "futur"],
  ]),
];

test("verb forms are coloured, clauses underlined, meanings become tags", () => {
  const roles = conceptRoles(sentences, concepts);
  assert.deepEqual(Object.fromEntries(roles), {
    "proposition-si": "clause",
    resultat: "clause",
    "condition-ouverte": "meaning",
    hypothese: "meaning",
    present: "form",
    imparfait: "form",
    futur: "form",
  });
  assert.equal(clauseStyle(roles, concepts, "proposition-si"), "solid");
  assert.equal(clauseStyle(roles, concepts, "resultat"), "dashed");
});

test("a lesson that only marks verbs keeps its coloured highlights", () => {
  const roles = conceptRoles(
    [
      sentence("Hier, j’ai mangé pendant qu’il pleuvait.", [
        ["ai mangé", "present"],
        ["pleuvait", "imparfait"],
      ]),
    ],
    concepts,
  );
  assert.equal(roles.get("present"), "form");
  assert.equal(roles.get("imparfait"), "form");
});

test("a single sentence still separates its clause from its meaning", () => {
  const roles = conceptRoles([sentences[1]], concepts);
  assert.equal(roles.get("proposition-si"), "clause");
  assert.equal(roles.get("hypothese"), "meaning");
});
