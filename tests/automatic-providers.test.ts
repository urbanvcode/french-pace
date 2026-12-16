// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  AUTOMATIC_PROVIDERS,
  AUTOMATIC_RESPONSE_ERROR,
  assertAutomaticResponse,
  preferredAutomaticProvider,
} from "../src/lib/ai/automatic-providers";
import { providerStatus } from "../src/lib/ai/client";

test("provider availability lists real connections without a manual provider", () => {
  assert.deepEqual(
    providerStatus().map((item) => item.id),
    [...AUTOMATIC_PROVIDERS],
  );
});

test("retired browser choices migrate to an available automatic connection", () => {
  assert.equal(
    preferredAutomaticProvider(
      [
        { id: "manual", configured: true },
        { id: "unknown", configured: true },
        { id: "codex-cli", configured: true },
      ],
      "manual",
    ),
    "codex-cli",
  );
  assert.equal(
    preferredAutomaticProvider(
      [
        { id: "codex-cli", configured: true },
        { id: "gemini", configured: true },
      ],
      "manual",
    ),
    "gemini",
  );
  assert.equal(
    preferredAutomaticProvider([{ id: "manual", configured: true }], "manual"),
    "gemini",
  );
});

test("an explicit CLI choice survives an outage instead of falling back to a paid API", () => {
  assert.equal(
    preferredAutomaticProvider(
      [
        { id: "codex-cli", configured: false },
        { id: "gemini", configured: true },
      ],
      "codex-cli",
    ),
    "codex-cli",
  );
});

test("old prompt-only responses become retry/settings errors without exposing a JSON exchange", () => {
  assert.throws(
    () =>
      assertAutomaticResponse({
        prompt: "Private generation prompt",
        error: "Paste JSON",
      }),
    { message: AUTOMATIC_RESPONSE_ERROR },
  );
  assert.doesNotThrow(() =>
    assertAutomaticResponse({
      prompt: { id: "writing-task", instructions: "Écrivez un message." },
    }),
  );
  assert.doesNotThrow(() =>
    assertAutomaticResponse({
      result: { explanation: "Une explication enregistrée." },
    }),
  );
});
