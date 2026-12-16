// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { paragraphs } from "../src/lib/exams/paragraphs";

/* 13.7: exam documents render real breaks, and an old set's literal "\n" is a break, never shown. */

test("real paragraph breaks give paragraphs, blank lines dropped", () => {
  assert.deepEqual(paragraphs("Un.\n\nDeux.\nTrois.\n\n\n"), ["Un.", "Deux.", "Trois."]);
});

test("a literal backslash-n from an older set is read as a break", () => {
  assert.deepEqual(paragraphs("Bonjour,\n\nJe vous écris.\nMerci."), ["Bonjour,", "Je vous écris.", "Merci."]);
  assert.ok(!paragraphs("a\nb").some((part) => part.includes("\\")));
});

test("text with no break stays one paragraph", () => {
  assert.deepEqual(paragraphs("  Une phrase.  "), ["Une phrase."]);
});
