// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  paragraphContinuations,
  paragraphRelevance,
} from "../src/lib/writing/paragraph-suggestions";
import {
  rankWritingSuggestions,
  type WritingSuggestion,
} from "../src/lib/writing/suggestions";

test("discourse suggestions follow an explicit connector and the nearby topic", () => {
  const contrast = paragraphContinuations(
    "Le festival était intéressant, mais ",
    "",
  );
  assert.ok(
    contrast.some((item) => item.text.includes("organisation pourrait")),
  );
  assert.ok(contrast.every((item) => item.hint?.startsWith("Nuancer")));
  const example = paragraphContinuations(
    "La pollution est un problème. Par exemple, ",
    "",
  );
  assert.ok(example.some((item) => item.text.includes("transports en commun")));
  assert.deepEqual(
    paragraphContinuations("Le festival était intéressant. ", ""),
    [],
  );
  assert.deepEqual(paragraphContinuations("Je suis heureux, mais ", ""), []);
  assert.deepEqual(
    paragraphContinuations("Le festival était intéressant, mais nous ", ""),
    [],
  );
});

test("discourse completions preserve a typed prefix and midword suffix boundaries", () => {
  const before = "Le festival était intéressant, mais son org";
  const item = paragraphContinuations(before, "anisation existe.").find(
    (item) => item.text === "son organisation pourrait être améliorée",
  );
  // Only complete from the connector boundary; never overwrite already completed words.
  assert.equal(item, undefined);
  const partial = paragraphContinuations(
    "Le festival était intéressant, mais so",
    "n choix.",
  )[0];
  assert.equal(partial.text, "son organisation pourrait être améliorée");
  assert.equal(partial.deleteBefore, 2);
  assert.equal(partial.deleteAfter, 1);
});

test("nearby repetition lowers the same phrase but preserves useful alternatives", () => {
  const item: WritingSuggestion = {
    text: "en revanche",
    kind: "phrase",
    score: 110,
    deleteBefore: 2,
    deleteAfter: 0,
  };
  assert.equal(
    paragraphRelevance("En revanche, le festival est utile. En re", item),
    -38,
  );
  assert.equal(
    paragraphRelevance("En revanche, le festival est utile. En re", {
      ...item,
      text: "en résumé",
    }),
    0,
  );
});

test("grammar formulas remain explicit completions with concise explanations", () => {
  for (const [before, expected] of [
    ["ce dont nous av", "avons besoin"],
    ["si nous avions le temps, nous pour", "pourrions"],
    ["pour que ce so", "soit"],
    ["je vous serais reconnaissant de bi", "bien vouloir"],
  ]) {
    const items = rankWritingSuggestions(before, "", [], [], {}, [], 30);
    assert.ok(
      items.some((item) => item.text === expected && item.hint),
      `${before}: ${JSON.stringify(items)}`,
    );
    assert.ok(items.every((item) => !item.hint || !/[«»<>]/.test(item.hint)));
  }
});
