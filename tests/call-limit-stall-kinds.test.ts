// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  callLimit,
  reportCallDuration,
  resetCallLimits,
} from "../src/lib/generation/providers/call-limits";

const provider = "codex-cli";

afterEach(() => resetCallLimits());

test("a long draft among quick reviews is not a stall", () => {
  const before = callLimit(provider);
  for (let i = 0; i < 10; i++) reportCallDuration(provider, 10_000, "activity-review");
  assert.equal(reportCallDuration(provider, 60_000, "activity-draft"), false);
  assert.equal(callLimit(provider), before);
});

test("a call far slower than others of its own kind is still a stall", () => {
  const before = callLimit(provider);
  for (let i = 0; i < 10; i++) reportCallDuration(provider, 10_000, "activity-review");
  assert.equal(reportCallDuration(provider, 60_000, "activity-review"), true);
  assert.equal(callLimit(provider), before - 1);
});
