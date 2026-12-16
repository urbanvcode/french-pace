// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { POST } from "../src/app/api/vocabulary/search/route";
import { validateCore } from "../src/lib/vocabulary-cards";
import { parseGeneratedJson } from "../src/lib/ai/validated-json";

test("the failed preparatifs payload can create a complete saved word card without regeneration", async () => {
  const response = readFileSync("tests/fixtures/vocabulary-preparatifs-response.txt", "utf8");
  const decoded = parseGeneratedJson(response) as { word: unknown; familyEntries: unknown[] };
  validateCore(decoded.word);
  decoded.familyEntries.forEach(validateCore);
  const result = await POST(new Request("http://localhost/api/vocabulary/search", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: "préparatifs", provider: "manual", response, requireFullDetails: true,
      contextSentence: "Quelle chronologie correspond aux préparatifs racontés" }),
  }));
  const body = await result.json();
  assert.equal(result.status, 200, JSON.stringify(body));
  assert.equal(body.word.french, "un préparatif");
  assert.ok(body.word.id);
});
