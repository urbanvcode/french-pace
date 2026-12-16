// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { cleanHeadline } from "../src/lib/news-title";

test("headlines drop layout whitespace and live badges", () => {
  assert.equal(
    cleanHeadline("•\n        Direct\n\n\n  \n  Tempête Austen : près de 300 000 foyers"),
    "Tempête Austen : près de 300 000 foyers",
  );
  assert.equal(cleanHeadline("  Directives européennes  "), "Directives européennes");
  assert.equal(cleanHeadline("EN DIRECT - Budget 2027"), "Budget 2027");
});
