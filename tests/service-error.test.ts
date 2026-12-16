// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { SERVICE_ERROR_MESSAGES, serviceError, serviceErrorCode, serviceErrorDetail } from "../src/lib/service-error";

test("provider overload and proxy HTML display readable recovery messages", () => {
  assert.equal(serviceError('{"error":{"code":503,"status":"UNAVAILABLE"}}'), SERVICE_ERROR_MESSAGES.busy);
  assert.match(serviceError("<!DOCTYPE html><html><head>failure</head></html>"), /dernière étape enregistrée/);
  assert.match(serviceError("", 429), /limite/);
  assert.equal(serviceError("Fiche invalide."), "Fiche invalide.");
});

test("every error code maps to a French sentence without technical terms", () => {
  for (const message of Object.values(SERVICE_ERROR_MESSAGES)) {
    assert.match(message, /^[A-ZÉ]/);
    assert.doesNotMatch(message, /Gemini|Codex|OpenAI|Claude|ElevenLabs|CUDA|GPU|API|JSON|HTTP|token|provider/i);
  }
});

test("raw provider and developer text is replaced by a code message", () => {
  assert.equal(serviceErrorCode("Gemini API key not valid", undefined), "auth");
  assert.equal(serviceErrorCode("Request timed out", undefined), "timeout");
  assert.equal(serviceErrorCode("TypeError: Cannot read properties of undefined"), "failed");
  assert.equal(serviceError("did not reply within 120 s"), SERVICE_ERROR_MESSAGES.timeout);
  assert.match(serviceError("did not reply within 120 s"), /pris trop de temps/);
  assert.equal(serviceError("Codex did not reply within 120 s"), SERVICE_ERROR_MESSAGES.timeout);
  assert.equal(serviceError("", 500), SERVICE_ERROR_MESSAGES.failed);
  assert.doesNotMatch(serviceError('{"error":"Gemini overloaded"}'), /Gemini|\{/);
});

test("the original text stays available for Diagnostic", () => {
  assert.match(serviceErrorDetail("Codex did not reply within 120 s", 500), /HTTP 500 · Codex did not reply/);
  assert.equal(serviceErrorDetail("Fiche invalide."), "");
});

test("Codex's own wording for an unreachable network reads as offline (14.2c real outage)", () => {
  // Captured from the real CLI with its network cut (codex exec, turn.failed), 11 Nov 2026.
  for (const text of [
    "Codex could not finish the request: workspace routing discovery failed",
    "Codex could not finish the request: stream disconnected before completion: error sending request for url",
  ]) {
    assert.equal(serviceErrorCode(text), "offline");
    assert.equal(serviceError(text), SERVICE_ERROR_MESSAGES.offline);
  }
});
