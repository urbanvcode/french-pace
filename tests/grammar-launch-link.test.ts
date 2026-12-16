// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { grammarLaunchLink } from "../src/lib/schedule/lesson-draft";

test("missing activity lessons open creation with the readable concept, catalogue ID and level", () => {
  const url = new URL(grammarLaunchLink({ grammarTopicId: "si-hypotheses-1-2" }), "http://localhost");
  assert.equal(url.pathname, "/grammar");
  assert.equal(url.searchParams.get("create"), "1");
  assert.equal(url.searchParams.get("topic"), "Si + présent / futur et Si + imparfait / conditionnel");
  assert.equal(url.searchParams.get("topicId"), "si-hypotheses-1-2");
  assert.equal(url.searchParams.get("level"), "B1");
});

test("custom topic text also opens the creation form", () => {
  const url = new URL(grammarLaunchLink({ grammarTopicId: "Les hypothèses mixtes" }), "http://localhost");
  assert.equal(url.searchParams.get("create"), "1");
  assert.equal(url.searchParams.get("topic"), "Les hypothèses mixtes");
});
