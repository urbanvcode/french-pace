// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { checkSpokenDialogue } from "../src/lib/schedule/listening-content";

const speakers = [{ id: "a" }, { id: "b" }];
const turn = (speakerId: string, text: string, emotion = "calm") => ({ speakerId, text, emotion });

test("an interview-style dialogue in written French is rejected", () => {
  const turns = [0, 1, 2, 3, 4].flatMap((i) => [
    turn("a", `Et ensuite, qu’est-ce qui s’est passé ${i} ?`, "curious"),
    turn("b", `J’ai organisé le déménagement de façon méthodique ${i}.`),
  ]);
  assert.throws(() => checkSpokenDialogue({ speakers, turns }), /pose[r]? des questions|questions/);
  assert.throws(() => checkSpokenDialogue({ speakers, turns }), /marque/);
});

test("a spoken exchange with reactions passes", () => {
  const turns = [
    turn("a", "Ben alors, ce déménagement ?", "curious"),
    turn("b", "Bah écoute, une catastrophe. Le congélateur a fui toute la nuit.", "amused"),
    turn("a", "Non ! Moi, le mien, je l’ai débranché trois jours avant.", "surprised"),
    turn("b", "Du coup t’as rien eu ? Moi, j’ai perdu des livres.", "annoyed"),
    turn("a", "Rien, en fait. Mais j’avais tout fait la veille.", "amused"),
    turn("b", "Ouais, la prochaine fois je ferai pareil.", "relieved"),
    turn("a", "Et la caution, ils te l’ont rendue ?", "curious"),
    turn("b", "Entière, dix jours après. Ouf.", "relieved"),
  ];
  assert.doesNotThrow(() => checkSpokenDialogue({ speakers, turns }));
});
