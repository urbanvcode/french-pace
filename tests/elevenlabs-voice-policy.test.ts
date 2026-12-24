// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { allowedElevenVoice } from "../src/lib/elevenlabs-voice-policy";
import { activityVoiceCast } from "../src/lib/activity-voice-cast";

test("Gaëlle is excluded from new casts even when saved as an explicit choice", () => {
  for (const name of ["Gaëlle - Storyteller", "Gaelle", " GAËLLE – Storyteller "]) assert.equal(allowedElevenVoice({ name }), false);
  const voices = [{ id: "gaelle", name: "Gaëlle - Storyteller", gender: "female", language: "fr", accent: "France" }, { id: "other", name: "Claire", gender: "female", language: "fr", accent: "France" }];
  assert.deepEqual(activityVoiceCast([{ id: "ines", gender: "female" }], voices, { ines: "gaelle" }), { ines: "other" });
});

test("the voice Adam - warm and friendly is excluded, another Adam is not", () => {
  for (const name of ["Adam - warm and friendly", "ADAM – Warm and Friendly"]) assert.equal(allowedElevenVoice({ name }), false);
  for (const name of ["Adam", "Adam - Narrator", "Steve - warm and friendly"]) assert.equal(allowedElevenVoice({ name }), true);
});
