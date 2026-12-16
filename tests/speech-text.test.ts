// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  frenchPronunciationVoice,
  normalizeSpeechText,
  speechInputText,
} from "../src/lib/speech-text";

test("French currency speech spells out hundreds and decimals without changing source text", () => {
  const sentence = "Un modèle plus solide coûte 125 euros et nécessite moins de réparations.";
  assert.equal(speechInputText(sentence), "Un modèle plus solide coûte cent vingt-cinq euros et nécessite moins de réparations.");
  for (const [amount, words] of [
    ["71 euros", "soixante et onze euros"], ["80 €", "quatre-vingts euros"],
    ["90 euros", "quatre-vingt-dix euros"], ["200 euros", "deux cents euros"],
    ["201 euros", "deux cent un euros"], ["1\u202f250,50 €", "mille deux cent cinquante euros et cinquante centimes"],
    ["80 000 euros", "quatre-vingt mille euros"], ["200 000 euros", "deux cent mille euros"],
    ["1,01 euro", "un euro et un centime"],
  ]) assert.equal(speechInputText(amount), words);
  assert.equal(speechInputText(sentence, "en"), sentence);
  assert.equal(normalizeSpeechText(sentence), sentence);
  assert.equal(speechInputText("En 2026, 125 personnes arrivent à 12:25."), "En 2026, 125 personnes arrivent à 12:25.");
  assert.equal(speechInputText("1 000 000 euros"), "1 000 000 euros");
});

test("copied French layout characters are cleaned without losing accents or punctuation", () => {
  const copied =
    "\ufeff  L’air\u00a0; nous\u202fdevons\u200bnous y inte\u0301resser se\u0301rieusement.\r\nLe cœur et la mo\u00adbilité\u2060.  ";
  assert.equal(
    normalizeSpeechText(copied),
    "L’air ; nous devons nous y intéresser sérieusement.\nLe cœur et la mobilité.",
  );
});

test("ordinary French content and legitimate symbols are preserved", () => {
  const text = "Ça coûte 20 € : œuf, cœur, « déjà », l'été.\n\n© 2026";
  assert.equal(normalizeSpeechText(text), text);
});

test("isolated French words use French-only voices while longer text retains Rémy", () => {
  assert.equal(
    frenchPronunciationVoice("fr-FR-RemyMultilingualNeural", "pain"),
    "fr-FR-HenriNeural",
  );
  assert.equal(
    frenchPronunciationVoice(
      "fr-FR-VivienneMultilingualNeural",
      "plus de pistes",
    ),
    "fr-FR-DeniseNeural",
  );
  assert.equal(
    frenchPronunciationVoice(
      "fr-FR-RemyMultilingualNeural",
      "Nous devons nous y intéresser sérieusement.",
    ),
    "fr-FR-RemyMultilingualNeural",
  );
  assert.equal(
    frenchPronunciationVoice("fr-FR-RemyMultilingualNeural", "pain", "en"),
    "fr-FR-RemyMultilingualNeural",
  );
});
