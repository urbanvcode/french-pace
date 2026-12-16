// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { plannedWords } from "../src/lib/atelier/planned-words";

test("an on-demand topic is the theme of a vocabulary atelier, not a word to teach", () => {
  assert.deepEqual(plannedWords({ customTopic: "La maison et les pièces", focusItems: ["La maison et les pièces"] }), []);
});

test("planned words of a study plan are kept", () => {
  assert.deepEqual(plannedWords({ focusItems: ["le loyer", "la caution"] }), ["le loyer", "la caution"]);
});
