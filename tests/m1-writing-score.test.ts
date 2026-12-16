// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { criterionGroup, faultOutcome, mostCommon, overlap, readsFrom, sameCorrection } from "../scripts/m1-writing-score.mjs";

const correction = (original: string, corrected: string, kind = "error") => ({ original, corrected, kind, explanation: "…" });
const read = (corrections: ReturnType<typeof correction>[], result: object = {}, marker = "practice") => ({ marker, corrections, result });

test("a split level takes the lower one, so a tie never flatters the learner", () => {
  assert.deepEqual(mostCommon(["B1", "B2"]), ["B1", 1]);
  assert.deepEqual(mostCommon(["B2", "A2", "B2"]), ["B2", 2]);
});

test("corrections match on half of the shorter's words, and two empty reads say nothing", () => {
  assert.equal(sameCorrection(correction("les voisins du dessus fait", "x"), correction("dessus fait un peu", "y")), true);
  assert.equal(sameCorrection(correction("de épices", "x"), correction("Nous avons resté", "y")), false);
  assert.equal(overlap([], []), null);
  assert.equal(overlap([correction("de épices", "x")], [correction("de épices", "y"), correction("Nous avons resté", "z")]), 0.5);
});

test("a grammar fault needs a right fix flagged as an error", () => {
  const fault = { kind: "gender", span: "le santé", fix: "la santé" };
  const text = "Je pense que le santé des habitants est importante.";
  assert.equal(faultOutcome(read([correction("le", "la"), correction("le santé", "la santé")]), fault, text), "caught");
  assert.equal(faultOutcome(read([correction("le santé", "la santé", "suggestion")]), fault, text), "seen");
  assert.equal(faultOutcome(read([correction("le santé", "les santés")]), fault, text), "seen");
  assert.equal(faultOutcome(read([]), fault, text), "missed");
});

test("a correction elsewhere in the text doesn't catch a fault, even with the right word nearby", () => {
  const fault = { kind: "accent", span: "tres", fix: "très" };
  const text = "Il est très gentil et ce n'était pas tres cher.";
  assert.equal(faultOutcome(read([correction("gentil", "gentille")]), fault, text), "missed");
});

test("register and connector count a quote in the marker's own words; exam only ever quotes", () => {
  const fault = { kind: "connector", span: "Puisque" };
  assert.equal(faultOutcome(read([], { connectorAudit: "« Puisque » ne convient pas ici." }), fault, "Puisque ceci."), "caught");
  assert.equal(faultOutcome(read([], {}), fault, "Puisque ceci."), "missed");
  const exam = read([], { criteria: [{ label: "Organisation", feedback: "Bien.", evidence: "« Puisque ceci »" }] }, "exam");
  assert.equal(faultOutcome(exam, fault, "Puisque ceci."), "quoted");
});

test("M.2: an exam task with corrections is scored like the other markers; one without is scored as in M.1", () => {
  const fault = { kind: "gender", span: "le santé", fix: "la santé" };
  const text = "Je pense que le santé des habitants est importante.";
  const [withCorrections, without] = readsFrom([
    {
      ok: true,
      marker: "exam",
      ids: ["T1"],
      read: 1,
      job: "exam:T1::1",
      result: { evaluation: { tasks: [{ id: "u1", cefr: "B1", criteria: [{ label: "Grammaire", feedback: "« le santé »", evidence: "le santé" }], summary: "", corrections: [correction("le santé", "la santé")] }] } },
    },
    {
      ok: true,
      marker: "exam",
      ids: ["T1"],
      read: 2,
      job: "exam:T1::2",
      result: { evaluation: { tasks: [{ id: "u1", cefr: "B1", criteria: [{ label: "Grammaire", feedback: "« le santé »", evidence: "le santé" }], summary: "" }] } },
    },
  ]);
  assert.equal(faultOutcome(withCorrections, fault, text), "caught");
  assert.equal(faultOutcome(without, fault, text), "quoted");
  assert.equal(faultOutcome({ ...withCorrections, corrections: [] }, fault, text), "seen", "a quote alone is no longer a catch");
});

test("an exam call becomes one read per task, in the order the candidate wrote them", () => {
  const reads = readsFrom([
    { ok: true, marker: "exam", ids: ["T1", "T2"], read: 2, job: "exam:T1+T2::2", result: { evaluation: { tasks: [{ id: "u2", cefr: "B2", criteria: [], summary: "" }, { id: "u1", cefr: "A2", criteria: [], summary: "" }] } } },
    { ok: false, marker: "free", ids: ["T3"], read: 1, job: "free:T3::1" },
  ]);
  assert.deepEqual(reads.map((item: { id: string; level: string }) => [item.id, item.level]), [["T1", "A2"], ["T2", "B2"]]);
});

test("exam's changing labels fall into groups", () => {
  assert.equal(criterionGroup("Grammaire et maîtrise de la langue"), "grammar");
  assert.equal(criterionGroup("Vocabulaire et registre"), "vocabulary");
  assert.equal(criterionGroup("Organisation et cohérence"), "organisation");
  assert.equal(criterionGroup("Respect de la consigne et du genre"), "task");
});
