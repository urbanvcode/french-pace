// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { isPronunciationFixture, verifiedActivityFeedback } from "../src/lib/learning-evidence";

test("a summary count that disagrees with verdicts is corrected and the original kept", () => {
  const answers = [...Array(6)].map(() => ({ verdict: "correct" })).concat([{ verdict: "incorrect" }, { verdict: "incorrect" }]);
  const fixed = verifiedActivityFeedback({ summary: "7 réponses correctes sur 8. Bien joué.", answers });
  assert.match(fixed.summary, /^6 réponses correctes sur 8\. Bien joué\./);
  assert.equal(fixed.reportRevision.originalSummary, "7 réponses correctes sur 8. Bien joué.");
  assert.equal(fixed.reportRevision.corrected, true);
  const again = verifiedActivityFeedback(fixed);
  assert.equal(again.summary, fixed.summary);
  assert.equal(again.reportRevision.originalSummary, "7 réponses correctes sur 8. Bien joué.");
});

test("a consistent summary is left as written", () => {
  const fixed = verifiedActivityFeedback({ summary: "2 réponses correctes sur 2.", answers: [{ verdict: "correct" }, { verdict: "correct" }] });
  assert.equal(fixed.summary, "2 réponses correctes sur 2.");
  assert.equal(fixed.reportRevision.corrected, false);
});

test("only the exact old test fixture is recognised as a fixture", () => {
  const fixture = {
    kind: "pronunciation_test",
    promptId: null,
    transcript: "C'est une exellente nouvelle pour l'avancement du",
    durationSec: 4,
    score: 82,
    feedbackJson: JSON.stringify({ alignments: [{ word: "projet.", status: "missed" }] }),
  };
  assert.equal(isPronunciationFixture(fixture), true);
  assert.equal(isPronunciationFixture({ ...fixture, transcript: "Bonjour" }), false);
  assert.equal(isPronunciationFixture({ ...fixture, kind: "guided_lesson" }), false);
});
