// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { AVAILABLE_VOICES, resolveLanguageVoice } from "../src/lib/audioSettings";

const SENTENCE = "Je voudrais acheter un vélo pour aller au travail.";
test("a French sentence is read by the voice that was chosen", () => {
  for (const id of ["fr-FR-RemyMultilingualNeural", "fr-FR-VivienneMultilingualNeural", "fr-FR-DeniseNeural", "fr-FR-HenriNeural"])
    assert.equal(resolveLanguageVoice("edge", id, "fr", SENTENCE).voice, id);
});
test("an English voice never reads French", () => {
  const english = AVAILABLE_VOICES.filter((voice) => /english|anglais/i.test(`${voice.name} ${voice.accent} ${voice.description}`) || /(^|-)en(-|$)/i.test(voice.id));
  assert.ok(english.length > 0);
  for (const voice of english) assert.notEqual(resolveLanguageVoice(voice.engine, voice.id, "fr", SENTENCE).voice, voice.id);
});
