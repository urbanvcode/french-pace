// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { lexicalMatches, validatedFormMatches } from "../src/lib/lexical-match";
import { analyzeFrenchForm } from "../src/lib/french-morphology";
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

test("attested conjugations reject incorrect saved aliases and family links", async () => {
  const wrong = {
    french: "retenir",
    partOfSpeech: "verbe",
    detailsJson: JSON.stringify({
      lookupForms: ["tenons"],
      wordFamily: ["tenons"],
    }),
  };
  const correct = { french: "tenir", partOfSpeech: "verbe" };
  const analyses = await analyzeFrenchForm("tenons");
  assert.deepEqual(validatedFormMatches([wrong, correct], analyses), [correct]);
  assert.deepEqual(
    validatedFormMatches(lexicalMatches("tenons", [wrong]), analyses),
    [],
  );
});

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
test("word-family members retain separate lexical identities", () => {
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
  assert.deepEqual(lexicalMatches("signalement", [verb]), []);
  assert.deepEqual(lexicalMatches("signalisation", [verb]), []);
  const noun = { french: "signalement", partOfSpeech: "nom" };
  assert.deepEqual(lexicalMatches("signalement", [verb, noun]), [noun]);
});

test("legacy noun aliases cannot override verbs or adjectives", async () => {
  const noun = {
    french: "soutien",
    partOfSpeech: "nom",
    detailsJson: JSON.stringify({ lookupForms: ["soutenir"] }),
  };
  assert.deepEqual(
    validatedFormMatches(
      lexicalMatches("soutenir", [noun]),
      await analyzeFrenchForm("soutenir"),
    ),
    [],
  );
  const happiness = {
    french: "bonheur",
    partOfSpeech: "nom",
    detailsJson: JSON.stringify({ lookupForms: ["heureux", "heureusement"] }),
  };
  for (const query of ["heureux", "heureusement"]) {
    assert.deepEqual(
      validatedFormMatches(
        lexicalMatches(query, [happiness]),
        await analyzeFrenchForm(query),
      ),
      [],
    );
  }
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

test("a required plural noun matches the saved singular card", () => {
  const charge = { french: "la charge", partOfSpeech: "nom", detailsJson: "{}" };
  assert.deepEqual(lexicalMatches("les charges", [charge]), [charge]);
  const animal = { french: "un cheval", partOfSpeech: "nom", detailsJson: null };
  assert.deepEqual(lexicalMatches("des chevaux", [animal]), [animal]);
  const bureau = { french: "un bureau", partOfSpeech: "nom" };
  assert.deepEqual(lexicalMatches("les bureaux", [bureau]), [bureau]);
  // Only an explicit plural article links a plural to a singular card.
  assert.deepEqual(lexicalMatches("charges", [charge]), []);
  // A verb or another word is not pulled in.
  const verb = { french: "charger", partOfSpeech: "verbe", detailsJson: "{}" };
  assert.deepEqual(lexicalMatches("les charges", [verb]), []);
});
