// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { activitySignals, activityWordBoost } from "../src/lib/writing/activity-context";
import { writingContext } from "../src/lib/writing/suggestion-context";

test("activity topics and target words contribute without imposing a tense on mixed exercises", () => {
  const activity = { instructions: "Racontez un festival : imparfait et passé composé.", focusItems: ["organiser une exposition"] };
  assert.equal(activitySignals(activity).tense, undefined);
  assert.ok(writingContext("Nous organis", [], activity).topics.includes("culture"));
  assert.equal(activityWordBoost("organiserons une exposition", activity), 12);
  assert.equal(activityWordBoost("un autre sujet", activity), 0);
  assert.equal(activityWordBoost("y penser", { focusItems: ["y accorder du temps"] }), 0);
});
