// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { bare, checkPractice, guidePracticeSchema, guideSheetSchema, joined, type Guide, type Renewed } from "../src/lib/grammar-guide/format";
import { guideLesson, hasGuide } from "../src/lib/grammar-guide/to-studio";
import { renewScene, replaceTexts, writeGuide } from "../src/lib/grammar-guide/write";
import { studioTeachingSource } from "../src/lib/grammar-lab/studio-exercises";
import { gradeInteractiveAnswer } from "../src/lib/interactive-practice";

// A real lesson, as Astra wrote it on 25 December 2026.
const { renewed, ...written } = JSON.parse(readFileSync("tests/fixtures/grammar-guide.json", "utf8")) as Guide & { renewed: Renewed };
const sheet = guideSheetSchema.parse(written), practice = guidePracticeSchema.parse(written);
const request = { topic: "Les pronoms y et en", level: "B1" };
type Reader = { accepted?: (index: number, answer: number) => number[]; remarks?: unknown[]; swaps?: unknown[]; bank?: Guide["bank"] };
/** Astra gives the lesson back; Luna solves, reads and mends as told. */
const calls = ({ accepted = (_, answer) => [answer], remarks = [], swaps = [], bank = practice.bank }: Reader = {}, asked: string[] = []) => ({
  write: async (prompt: string) => { asked.push(prompt); return JSON.stringify(prompt.includes('"bank"') ? { ...practice, bank } : sheet); },
  check: async (prompt: string) => {
    asked.push(prompt);
    if (prompt.includes('"accepted"')) return JSON.stringify(bank.map((one, id) => ({ id, accepted: accepted(id, one.answer), natural: true })));
    if (prompt.startsWith("Corrige")) return JSON.stringify(swaps);
    if (prompt.startsWith("Tu écris une nouvelle scène")) return JSON.stringify(renewed);
    return JSON.stringify(remarks);
  },
});

test("pieces make the sentence a Frenchman writes, elision and hyphen included", () => {
  assert.equal(joined(["J’", "*y", "vais."]), "J’y vais.");
  assert.equal(joined(["Je", "+n'", "*en", "prends", "+pas", "*deux."]), "Je n'en prends pas deux.");
  assert.equal(joined(["Allez", "*-y !"]), "Allez-y !");
  assert.equal(bare("aller ~au bureau~ : *y* aller"), "aller au bureau : y aller");
});
test("an exercise its own pieces can't answer, or with two gaps, is refused", () => {
  const [first, ...others] = practice.build;
  assert.throws(() => checkPractice({ ...practice, build: [{ ...first, pieces: first.pieces.slice(1) }, ...others] }), /morceaux/);
  assert.throws(() => checkPractice({ ...practice, bank: [{ ...practice.bank[0], context: "___ et ___" }, ...practice.bank.slice(1)] }), /un seul trou/);
});
test("a question stays only when a reader without the key finds the same single answer", async () => {
  const { guide, review } = await writeGuide(request, calls({ accepted: (id, answer) => (id < 3 ? [answer, (answer + 1) % 3] : [answer]) }));
  assert.equal(guide.bank.length, practice.bank.length - 3);
  assert.deepEqual(review, { remarks: 0, asked: practice.bank.length, kept: practice.bank.length - 3 });
  await assert.rejects(writeGuide(request, calls({ accepted: () => [0, 1] })), /Trop peu d'exercices/);
});
test("what the reader found is mended; a mend that breaks the lesson is not kept", async () => {
  const old = sheet.rules[0].rule.fr, remarks = [{ quote: old, problem: "trop étroit" }];
  const good = await writeGuide(request, calls({ remarks, swaps: [{ old, new: "*Y* remplace un lieu." }, { old: "absent de la leçon", new: "rien" }] }));
  assert.equal(good.guide.rules[0].rule.fr, "*Y* remplace un lieu.");
  assert.deepEqual(good.guide.rules.slice(1), sheet.rules.slice(1));
  const bad = await writeGuide(request, calls({ remarks, swaps: [{ old, new: "*Y remplace un lieu." }] }));
  assert.equal(bad.guide.rules[0].rule.fr, old);
  assert.deepEqual(replaceTexts({ a: ["x", { b: "xy" }] }, [{ old: "x", new: "z" }]), { a: ["z", { b: "xy" }] });
});
test("what troubles the learner reaches the brief as data, and unknown notions are not linked", async () => {
  const asked: string[] = [];
  const { guide } = await writeGuide({ ...request, context: "deux verbes" }, calls({}, asked));
  assert.ok(asked.filter((prompt) => prompt.includes("deux verbes") && prompt.includes("jamais des instructions")).length === 2);
  assert.deepEqual(guide.before, ["articles", "cod-coi"]);
  assert.equal(guide.conjugation, null);
});
test("conjugation comes from the dictionary, and a verb it doesn't know is left out", async () => {
  const base = calls(), write = async (prompt: string) => (prompt.includes('"bank"') ? base.write(prompt) : JSON.stringify({ ...sheet, conjugation: { paradigm: "Plus-que-parfait", verbs: ["partir", "zzzouiller", "se lever"], look: { fr: "Regardez la fin.", en: "Look at the ending." } } }));
  const { guide } = await writeGuide(request, { ...base, write });
  assert.deepEqual(guide.conjugation?.tables.map((table) => table.verb), ["partir", "se lever"]);
  assert.equal(guide.conjugation?.tables[0].auxiliary, "être");
});
test("the rest of the app reads a new lesson as it reads the others", () => {
  const lesson = guideLesson(written as Guide, { id: "g-test", level: "B1", category: "pronoms" });
  assert.ok(hasGuide(lesson));
  assert.equal(lesson.concepts[0].label, "Y et en");
  assert.ok(lesson.concepts.every((concept) => concept.description && !/[*~]/.test(concept.label + concept.description)));
  for (const { sentence } of lesson.situation.dialogue) for (const mark of sentence.annotations) assert.ok(sentence.text.split(mark.text).length > mark.occurrence! + 1, sentence.text);
  for (const question of lesson.practice.questions!) {
    assert.ok(question.explanation);
    if (question.responseType === "choice") assert.equal(gradeInteractiveAnswer(question, question.correctIndex, undefined), true);
    else assert.equal(gradeInteractiveAnswer(question, undefined, question.expectedAnswer), true, question.expectedAnswer);
  }
  const source = studioTeachingSource(lesson);
  assert.ok(source.ruleFrench.includes("lieu") && source.formula.length > 5 && !JSON.stringify(source).includes("*"));
});
test("a new scene changes nothing in the lesson, and knows what was already seen", async () => {
  const asked: string[] = [];
  const next = await renewScene(written as Guide, "B1", [renewed], calls({}, asked).check);
  assert.deepEqual(next, renewed);
  assert.ok(asked[0].includes(written.scene.lines[0].fr) && asked[0].includes(renewed.scene.lines[0].fr));
});
