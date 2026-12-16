// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { ESSENTIAL_CATEGORIES, ESSENTIAL_TOPICS } from "../src/lib/vocabulary-essentials";

test("essential learning hub covers all twelve practical catalogue groups", () => {
  assert.deepEqual(ESSENTIAL_CATEGORIES.map((category) => category.id), ["numbers", "dates", "space", "colors", "amounts", "alphabet", "clothing", "kitchen", "cooking", "housing", "home", "food"]);
  for (const category of ESSENTIAL_CATEGORIES) {
    assert.ok(ESSENTIAL_TOPICS.some((topic) => topic.category === category.id), `${category.id} has topics`);
  }
});

test("essential topics have individual CEFR levels, bilingual references and checked MCQ drills", () => {
  assert.equal(new Set(ESSENTIAL_TOPICS.map((topic) => topic.id)).size, ESSENTIAL_TOPICS.length);
  for (const topic of ESSENTIAL_TOPICS) {
    assert.match(topic.level, /^[ABC][12]$/);
    assert.ok(topic.lessonFrench.length > 0 && topic.lessonEnglish.length > 0);
    assert.ok(topic.examples.length > 0 && topic.terms.length > 0);
    assert.ok(topic.drills.length >= 4);
    for (const item of topic.drills) {
      assert.equal(item.options.length, 4);
      assert.equal(item.optionsEnglish.length, 4);
      assert.equal(new Set(item.options.map((option) => option.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase())).size, 4);
      assert.ok(item.correctIndex >= 0 && item.correctIndex < 4);
      assert.ok(item.questionEnglish.length > 0 && item.explanation.length > 0);
    }
  }
});

test("position catalogue explicitly includes the requested spatial relations", () => {
  const positions = ESSENTIAL_TOPICS.find((topic) => topic.id === "espace-positions");
  assert.ok(positions);
  const terms = positions.terms.map((term) => term.french);
  for (const term of ["au-dessus de", "à côté de", "en dessous de", "devant", "derrière"]) assert.ok(terms.includes(term), `${term} is included`);
});

test("number references include every written number from zero through one hundred", () => {
  const numbers = ESSENTIAL_TOPICS.find((topic) => topic.id === "nombres-cardinaux");
  assert.ok(numbers);
  assert.equal(numbers.terms.length, 101);
  assert.deepEqual(numbers.terms.map((term) => term.note), Array.from({ length: 101 }, (_, value) => String(value)));
  assert.equal(numbers.terms[71].french, "soixante et onze");
  assert.equal(numbers.terms[80].french, "quatre-vingts");
  assert.equal(numbers.terms[100].french, "cent");
  assert.equal(numbers.terms[100].english, "one hundred");
});

test("English aliases find substantial clothing, cooking, kitchen and housing vocabularies", () => {
  for (const [id, alias, minimumTerms] of [
    ["vetements-base", "clothing items", 30],
    ["cuisine-ustensiles", "cooking items", 30],
    ["cuisson-verbes", "cooking", 30],
    ["logement-pieces", "housing", 30],
  ] as const) {
    const topic = ESSENTIAL_TOPICS.find((item) => item.id === id);
    assert.ok(topic);
    assert.ok(topic.searchTerms?.some((term) => term.includes(alias.split(" ")[0])));
    assert.ok(topic.terms.length >= minimumTerms);
    assert.ok(topic.terms.every((term) => term.french && term.english));
  }
});

test("directions and colors include more than the smallest starter set", () => {
  const directions = ESSENTIAL_TOPICS.find((topic) => topic.id === "directions-itineraire");
  const colors = ESSENTIAL_TOPICS.find((topic) => topic.id === "couleurs-base");
  assert.ok(directions?.terms.some((term) => term.french === "le nord"));
  assert.ok(directions?.terms.some((term) => term.french === "le sud"));
  assert.ok(directions?.terms.some((term) => term.french === "le nord-est"));
  assert.ok(colors && colors.terms.length >= 40);
});

test("calendar and alphabet references list their complete basic sets", () => {
  const calendar = ESSENTIAL_TOPICS.find((topic) => topic.id === "calendrier-dates");
  const alphabet = ESSENTIAL_TOPICS.find((topic) => topic.id === "alphabet-accents");
  assert.ok(calendar && alphabet);
  const calendarWords = new Set(calendar.terms.map((term) => term.french));
  for (const day of ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]) assert.ok(calendarWords.has(day), `${day} is present`);
  for (const month of ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]) assert.ok(calendarWords.has(month), `${month} is present`);
  assert.equal(alphabet.terms.filter((term) => /^[A-Z] \(/.test(term.french)).length, 26);
});
