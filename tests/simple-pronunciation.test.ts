// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { cleanPronunciation, simplifyIpa } from "../src/lib/simple-pronunciation";

test("IPA fallback produces readable ordinary-letter pronunciation", () => {
  assert.equal(simplifyIpa("/nɔ̃/"), "non");
  assert.equal(simplifyIpa("/bɔ̃.ʒuʁ/"), "bon-zhour");
  assert.equal(simplifyIpa(""), "");
});

test("pronunciation display removes IPA delimiters and empty slash-only values", () => {
  assert.equal(cleanPronunciation(" /nɔ̃/ "), "nɔ̃");
  assert.equal(cleanPronunciation("//"), "");
  assert.equal(cleanPronunciation(null), "");
});
