// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { questionFitPasses, questionFitPrompt, readQuestionFit, type FitExercise } from "../src/lib/generation/eval/question-fit-reader";

const secretWhy = "EXPLICATION-SECRETE";
const exercise = {
  title: "Le déménagement",
  speakers: [{ id: "a", name: "Nora" }],
  turns: [
    { speakerId: "a", text: "D’abord, j’ai appelé le plombier. Ensuite, on a porté les cartons." },
    { speakerId: "a", text: "Le voisin arrose ses plantes et il lit le journal." },
  ],
  questions: [
    { id: "q1", question: "Qui Nora appelle-t-elle ?", options: ["Le voisin", "Le plombier", "Sa sœur", "Le patron"], correctIndex: 1, explanation: secretWhy, evidence: secretWhy, listeningObjective: "inference" },
    {
      id: "q2",
      question: "Dans quel ordre les choses se passent-elles ?",
      options: [],
      correctIndex: 0,
      expectedAnswer: secretWhy,
      task: { kind: "chronology", items: [{ id: "a", text: "Zéro : appeler le plombier", evidence: secretWhy }, { id: "b", text: "Avant tout : porter les cartons", evidence: secretWhy }], correctOrder: ["a", "b"] },
    },
    {
      id: "q3",
      question: "Qui fait quoi ?",
      options: [],
      correctIndex: 0,
      task: { kind: "classification", items: [{ id: "a", text: "Arroser" }, { id: "b", text: "Appeler" }], categories: [{ id: "v", label: "Voisin" }, { id: "n", label: "Nora" }], correctCategories: { a: "v", b: "n" } },
    },
  ],
} as unknown as FitExercise;

const mission = { title: "Déménager", objective: "Comprendre", deliverable: "Un quiz corrigé", listeningObjectives: ["details"] };
// In the prompt the items sort by text, so q2's a is e2 and b is e1, and q3's a is e2 and b is e1.
const right = { order: ["e2", "e1"], orderStated: true };
const reply = (overrides: { q1?: object; q2?: object; q3?: object; questionFaults?: object[]; missionFit?: boolean; missionIssues?: string[] } = {}) =>
  JSON.stringify({
    solved: [
      { id: "q1", answers: [1], quote: "j’ai appelé le plombier", ...overrides.q1 },
      { id: "q2", quote: "D’abord, j’ai appelé le plombier", ...right, ...overrides.q2 },
      { id: "q3", quote: "il lit le journal", categories: [{ item: "e2", category: "v" }, { item: "e1", category: "n" }], ...overrides.q3 },
    ],
    questionFaults: overrides.questionFaults ?? [],
    missionFit: overrides.missionFit ?? true,
    missionIssues: overrides.missionIssues ?? [],
  });
const read = (text: string) => {
  const verdict = readQuestionFit(text, exercise);
  assert.ok(verdict.readable);
  return verdict;
};
const codes = (text: string) => read(text).faults.map((fault) => `${fault.id}:${fault.code}`);

test("the prompt never shows a key, an explanation or a tag", () => {
  const prompt = questionFitPrompt(exercise, mission);
  assert.ok(!prompt.includes(secretWhy));
  assert.ok(!/correctIndex|correctOrder|correctCategories|listeningObjective|inference/u.test(prompt));
  assert.ok(prompt.includes("Le plombier"));
});

test("a list to sort shows neutral ids in a neutral order, not the key's", () => {
  const prompt = questionFitPrompt(exercise, mission);
  assert.ok(prompt.includes("e1 : Avant tout : porter les cartons"));
  assert.ok(prompt.includes("e2 : Zéro : appeler le plombier"));
  assert.ok(prompt.indexOf("e1 : Avant tout") < prompt.indexOf("e2 : Zéro"));
  assert.ok(!/\ba : /u.test(prompt));
});

test("a clean reply passes, and the same answers in the real ids still read", () => {
  const verdict = read(reply());
  assert.equal(verdict.rejected, false);
  assert.deepEqual(verdict.faults, []);
  assert.equal(read(reply({ q2: { order: ["a", "b"] } })).rejected, false);
});

test("code compares the blind answers with the key", () => {
  assert.deepEqual(codes(reply({ q1: { answers: [2] } })), ["q1:wrong_key"]);
  assert.deepEqual(codes(reply({ q1: { answers: [1, 2] } })), ["q1:second_answer"]);
  assert.deepEqual(codes(reply({ q1: { answers: [] } })), ["q1:no_support"]);
  assert.deepEqual(codes(reply({ q2: { order: ["e1", "e2"] } })), ["q2:wrong_key"]);
  assert.deepEqual(codes(reply({ q3: { categories: [{ item: "e2", category: "n" }, { item: "e1", category: "n" }] } })), ["q3:wrong_key"]);
  assert.equal(read(reply({ q1: { answers: [2] } })).answerSupport, false);
  assert.equal(read(reply({ q1: { answers: [2] } })).missionFit, true);
});

test("order not stated rejects, even though no order was given", () => {
  assert.deepEqual(codes(reply({ q2: { order: null, orderStated: false } })), ["q2:order_not_stated"]);
});

test("every step of an order needs a mark that is really in the document", () => {
  assert.deepEqual(codes(reply({ q2: { orderLinks: ["Ensuite"] } })), []);
  assert.deepEqual(codes(reply({ q2: { orderLinks: [null] } })), ["q2:order_not_stated"]);
  assert.deepEqual(codes(reply({ q2: { orderLinks: ["par la suite"] } })), ["q2:order_not_stated"]);
  assert.deepEqual(codes(reply({ q2: { orderLinks: [] } })), ["q2:order_not_stated"]);
});

test("categories given as a map read the same as a list", () => {
  assert.equal(read(reply({ q3: { categories: { e2: "v", e1: "n" } } })).rejected, false);
  assert.deepEqual(codes(reply({ q3: { categories: { e2: "n", e1: "n" } } })), ["q3:wrong_key"]);
});

test("a quote cut with a bracketed ellipsis, in either form, is found", () => {
  for (const cut of ["[…]", "[...]", "…", "..."]) {
    const verdict = read(reply({ q1: { answers: [0, 1], quote: `D’abord, j’ai appelé le plombier. ${cut} il lit le journal` } }));
    assert.deepEqual(verdict.faults.map((fault) => fault.code), ["second_answer"], cut);
  }
});

test("the reader is told day words aren't the questions' job", () => {
  assert.match(questionFitPrompt(exercise, mission), /mots du jour.*jamais un défaut/u);
});

test("a question fault needs a closed code and a quote that can be found", () => {
  const faults = [{ id: "q1", code: "false_premise", quote: "Qui Nora appelle-t-elle", reason: "Motif absent." }];
  assert.deepEqual(codes(reply({ questionFaults: faults })), ["q1:false_premise"]);
  const noQuote = read(reply({ questionFaults: [{ id: "q1", code: "unclear", quote: "", reason: "Flou." }] }));
  assert.equal(noQuote.rejected, false);
  assert.equal(noQuote.unquoted.length, 1);
  const invented = read(reply({ q1: { answers: [2], quote: "une phrase que personne n’a dite" } }));
  assert.equal(invented.rejected, false);
  assert.equal(invented.unquoted[0].code, "wrong_key");
  assert.equal(read(reply({ questionFaults: [{ id: "q1", code: "locating_not_inference", quote: "Qui Nora appelle-t-elle", reason: "Repérage." }] })).rejected, false);
  assert.equal(read(reply({ questionFaults: [{ id: "q9", code: "unclear", quote: "Qui Nora appelle-t-elle", reason: "Flou." }] })).rejected, false);
});

test("missionFit stands apart from the questions, and either one rejects", () => {
  const verdict = read(reply({ missionFit: false, missionIssues: ["Le livrable manque."] }));
  assert.equal(verdict.missionFit, false);
  assert.equal(verdict.answerSupport, true);
  assert.equal(verdict.rejected, true);
});

test("a reply that can't count is unreadable, never a pass", () => {
  assert.equal(readQuestionFit("pas du json", exercise).readable, false);
  assert.equal(readQuestionFit(JSON.stringify({ solved: [], missionFit: true }), exercise).readable, false);
  assert.equal(readQuestionFit(JSON.stringify({ solved: [{ id: "q1", answers: [1] }], questionFaults: [] }), exercise).readable, false);
});

test("a question it couldn't solve is counted and doesn't block", () => {
  const verdict = read(reply({ q1: { answers: null }, q2: { order: ["e1"] }, q3: { categories: null } }));
  assert.deepEqual(verdict.unsolved, ["q1", "q2", "q3"]);
  assert.equal(verdict.rejected, false);
});

test("the pass rule sits exactly on its two limits", () => {
  assert.equal(questionFitPasses({ reads: 18, rejected: 2 }, { reads: 36, caught: 33 }).passes, true);
  assert.equal(questionFitPasses({ reads: 18, rejected: 3 }, { reads: 36, caught: 33 }).cleanMet, false);
  assert.equal(questionFitPasses({ reads: 18, rejected: 2 }, { reads: 36, caught: 32 }).caughtMet, false);
  assert.equal(questionFitPasses({ reads: 20, rejected: 3 }, { reads: 10, caught: 9 }).passes, true);
  assert.equal(questionFitPasses({ reads: 0, rejected: 0 }, { reads: 36, caught: 36 }).passes, false);
  assert.equal(questionFitPasses({ reads: 18, rejected: 0 }, { reads: 0, caught: 0 }).passes, false);
});
