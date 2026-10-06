import { test } from "node:test";
import assert from "node:assert/strict";
import { lexicalMatches } from "../src/lib/lexical-match";
const noun = {
  french: "un travail",
  partOfSpeech: "nom",
  detailsJson: JSON.stringify({ plural: "les travaux" }),
};
const verb = {
  french: "travailler",
  partOfSpeech: "verbe",
  detailsJson: JSON.stringify({
    conjugations: [{ forms: [{ pronoun: "nous", form: "nous travaillons" }] }],
  }),
};

test("expressions and constituent nouns keep separate meanings even with bad recorded aliases", () => {
  const grace = {
    french: "grâce",
    partOfSpeech: "nom",
    detailsJson: JSON.stringify({ lookupForms: ["grâce à"] }),
  };
  const cause = {
    french: "cause",
    partOfSpeech: "nom",
    detailsJson: JSON.stringify({ wordFamily: ["à cause de"] }),
  };
  const expression = { french: "grâce à", partOfSpeech: "locution" };
  assert.deepEqual(lexicalMatches("grâce à", [grace, expression]), [
    expression,
  ]);
  assert.deepEqual(lexicalMatches("grâce", [grace, expression]), [grace]);
  assert.deepEqual(lexicalMatches("à cause de", [cause]), []);
  assert.deepEqual(lexicalMatches("cause", [cause]), [cause]);
  assert.deepEqual(
    lexicalMatches("cas échéant", [
      { french: "le cas échéant", partOfSpeech: "locution" },
    ]),
    [],
  );
});
test("articles, casing, spacing and recorded irregular plurals reuse nouns", () => {
  for (const query of [
    "travail",
    " LE TRAVAIL ",
    "un travail",
    "les travaux",
    "travaux",
  ])
    assert.deepEqual(lexicalMatches(query, [noun, verb]), [noun]);
  assert.equal(
    lexicalMatches("l’arbre", [{ french: "un arbre", partOfSpeech: "nom" }])
      .length,
    1,
  );
});
test("recorded conjugations resolve verbs without suffix guessing", () => {
  assert.deepEqual(lexicalMatches("travaillons", [noun, verb]), [verb]);
  assert.equal(
    lexicalMatches("avions", [{ french: "avier", partOfSpeech: "verbe" }])
      .length,
    0,
  );
});
test("recorded derivations reuse their canonical word card", () => {
  const verb = {
    french: "signaler",
    partOfSpeech: "verbe",
    detailsJson: JSON.stringify({
      wordFamily: ["signalement"],
      wordFamilyRelations: [
        {
          form: "signalisation",
          relationType: "nominalisation",
          partOfSpeech: "nom",
        },
      ],
    }),
  };
  assert.deepEqual(lexicalMatches("signalement", [verb]), [verb]);
  assert.deepEqual(lexicalMatches("signalisation", [verb]), [verb]);
});
test("homographs stay ambiguous without grammatical evidence", () => {
  const entries = [
    { french: "la marche", partOfSpeech: "nom" },
    {
      french: "marcher",
      partOfSpeech: "verbe",
      detailsJson: JSON.stringify({
        conjugations: [{ forms: [{ form: "marche" }] }],
      }),
    },
  ];
  assert.equal(lexicalMatches("marche", entries).length, 2);
  assert.deepEqual(lexicalMatches("la marche", entries), [entries[0]]);
  assert.deepEqual(lexicalMatches("marche", entries, "verbe"), [entries[1]]);
});
test("accents and unrelated endings are not collapsed", () => {
  assert.equal(
    lexicalMatches("cote", [{ french: "côte", partOfSpeech: "nom" }]).length,
    0,
  );
  assert.equal(
    lexicalMatches("mais", [{ french: "mai", partOfSpeech: "nom" }]).length,
    0,
  );
});
