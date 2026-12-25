// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { NOTION_EXAMPLES, NOTION_NAMES } from "../src/lib/grammar-lab/notions";
import { GRAMMAR_TOPICS } from "../src/lib/grammar-topics";

test("every notion of the catalogue has a short name and a sentence that lights what it teaches", () => {
  const ids = GRAMMAR_TOPICS.map((topic) => topic.id).sort();
  assert.deepEqual(Object.keys(NOTION_NAMES).sort(), ids);
  assert.deepEqual(Object.keys(NOTION_EXAMPLES).sort(), ids);
  for (const id of ids) {
    assert.ok(NOTION_NAMES[id].length <= 22, `${id}: ${NOTION_NAMES[id]}`);
    const stars = NOTION_EXAMPLES[id].split("*").length - 1;
    assert.ok(stars >= 2 && stars % 2 === 0, `${id}: ${NOTION_EXAMPLES[id]}`);
  }
  assert.equal(new Set(Object.values(NOTION_NAMES)).size, ids.length, "two notions never share a short name");
});
