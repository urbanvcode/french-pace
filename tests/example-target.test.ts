// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { exampleTargetParts } from "../src/lib/example-target";

test("example emphasis finds complete accented words, expressions and inflected focus forms", () => {
  const parts = exampleTargetParts(
    "Pourtant, pourtanté et POURTANT sont différents.",
    "pourtant",
  );
  assert.deepEqual(
    parts.filter((part) => part.highlighted).map((part) => part.text),
    ["Pourtant", "POURTANT"],
  );
  assert.equal(
    parts.map((part) => part.text).join(""),
    "Pourtant, pourtanté et POURTANT sont différents.",
  );
  assert.deepEqual(
    exampleTargetParts("Nous avions prévu cela.", "prévoir", "prévu")
      .filter((part) => part.highlighted)
      .map((part) => part.text),
    ["prévu"],
  );
  assert.equal(
    exampleTargetParts("Il s’en sort bien.", "s'en sortir", "s'en sort").filter(
      (part) => part.highlighted,
    )[0]?.text,
    "s’en sort",
  );
  assert.equal(
    exampleTargetParts("C’est grâce à elle.", "grâce à").filter(
      (part) => part.highlighted,
    )[0]?.text,
    "grâce à",
  );
  assert.equal(
    exampleTargetParts("La côte reste belle.", "cote").some(
      (part) => part.highlighted,
    ),
    false,
  );
  assert.equal(
    exampleTargetParts("été", "e\u0301te\u0301").filter(
      (part) => part.highlighted,
    )[0]?.text,
    "été",
  );
});
