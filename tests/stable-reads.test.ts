// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { bands, citationCounts, citedQuestions, panelAgreement, readRate, readRateRange, verdictOf } from "../src/lib/generation/eval/stable-reads";

const yes = true;
const no = false;

test("a verdict needs more than half of the reads, and exactly half is a split", () => {
  assert.equal(verdictOf([yes, yes, no]), "reject");
  assert.equal(verdictOf([yes, no, no]), "pass");
  assert.equal(verdictOf([yes, yes, no, no]), "split");
});

test("the read rate weighs each set the same, however many reads it has", () => {
  assert.equal(readRate([{ id: "a", rejected: [yes, yes, yes, yes] }, { id: "b", rejected: [no, no] }]), 0.5);
});

test("the read rate's range holds the rate and repeats for the same reads", () => {
  const sets = Array.from({ length: 20 }, (_, at) => ({ id: `s${at}`, rejected: [at % 2 === 0, at % 3 === 0] }));
  const [low, high] = readRateRange(sets);
  assert.ok(low < readRate(sets) && readRate(sets) < high);
  assert.deepEqual(readRateRange(sets), [low, high]);
});

test("two panels that agree on every set are stable", () => {
  const result = panelAgreement([{ id: "a", rejected: [yes, yes, yes, yes] }, { id: "b", rejected: [no, no, no, no] }], 2);
  assert.equal(result.agreeing, 2);
  assert.equal(result.rateStable, true);
  assert.equal(result.verdictStable, true);
});

test("the rate can hold while the verdicts don't, and the margin tells them apart", () => {
  const result = panelAgreement([{ id: "a", rejected: [yes, yes, no, no] }, { id: "b", rejected: [no, no, yes, yes] }], 2);
  assert.equal(result.rateGap, 0);
  assert.equal(result.rateStable, true);
  assert.equal(result.agreement, 0);
  assert.equal(result.verdictStable, false);
});

test("a split against a verdict is a disagreement, and two splits agree", () => {
  assert.equal(panelAgreement([{ id: "a", rejected: [yes, no, yes, yes] }], 2).agreeing, 0);
  assert.equal(panelAgreement([{ id: "a", rejected: [yes, no, no, yes] }], 2).agreeing, 1);
});

test("the rate margin is an upper bound, set by its numbers", () => {
  const sets = [{ id: "a", rejected: [yes, no, no, no] }];
  assert.equal(panelAgreement(sets, 2, 0.5).rateStable, true);
  assert.equal(panelAgreement(sets, 2, 0.49).rateStable, false);
});

test("a set short of two whole panels is left out, not counted as agreeing", () => {
  const result = panelAgreement([{ id: "a", rejected: [yes, yes, yes] }], 2);
  assert.equal(result.sets, 0);
  assert.equal(result.rateStable, false);
  assert.equal(result.verdictStable, false);
});

test("bands take firm as at least three reads in four", () => {
  assert.deepEqual(bands([{ id: "a", rejected: [yes, yes, yes, no] }, { id: "b", rejected: [yes, no, no, no] }, { id: "c", rejected: [yes, yes, no, no] }]), { firmReject: 1, firmPass: 1, between: 1 });
});

test("citations count a question once per read, most named first", () => {
  assert.deepEqual(citedQuestions(["q6 : la preuve manque, voir Q6 et q12", "turns[5] ne prouve rien"]), ["q6", "q12"]);
  assert.deepEqual(citationCounts([["q1 et q2"], ["q2"], ["q2 q1 q1"], []]), [["q2", 3], ["q1", 2]]);
});
