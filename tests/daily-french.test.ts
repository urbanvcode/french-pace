// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { dailyFrenchPersonas } from "../src/lib/daily-french-personas";
import {
  balanceDailyFrenchAnswers,
  dailyFrenchSchema,
  dailyFrenchTurnCount,
  parseDailyFrenchAnswers,
  remapDailyFrenchAnswers,
} from "../src/lib/daily-french";

function sampleConversation() {
  return dailyFrenchSchema.parse({
    titleFrench: "Une conversation d’essai",
    settingFrench: "Deux amis se retrouvent après le travail.",
    objectiveFrench: "Répondre naturellement dans un échange amical.",
    turns: Array.from({ length: 8 }, (_, index) => ({
      speaker: "Camille",
      partnerFrench: `Réplique ${index + 1}.`,
      partnerEnglish: `Line ${index + 1}.`,
      promptFrench: `Question ${index + 1} ?`,
      promptEnglish: `Question ${index + 1}?`,
      options: [0, 1, 2].map((option) => ({
        french: `Choix ${option} du tour ${index}`,
        english: `Choice ${option}`,
        feedbackFrench: `Correction ${option}.`,
      })),
      correctIndex: 0,
      coach: [
        {
          type: "word",
          target: "bonjour",
          title: "Bonjour",
          explanationFrench: "Une salutation.",
          explanationEnglish: "A greeting.",
        },
      ],
    })),
  });
}

test("daily French balances correct options and remaps saved answers without changing their meaning", () => {
  const original = sampleConversation();
  const { content, indexMaps } = balanceDailyFrenchAnswers(
    original,
    "stable-conversation-seed",
  );
  const positions = content.turns.map((turn) => turn.correctIndex);
  const counts = [0, 0, 0];
  positions.forEach((position, index) => {
    counts[position]++;
    assert.notEqual(
      position,
      positions[index - 1],
      "correct-answer position should change every turn",
    );
    assert.equal(content.turns[index].options.length, 3);
  });
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
  assert.deepEqual(
    balanceDailyFrenchAnswers(original, "stable-conversation-seed").content,
    content,
  );

  const oldAnswers = Object.fromEntries(
    original.turns.map((turn, index) => [String(index), index % 3]),
  );
  const newAnswers = remapDailyFrenchAnswers(oldAnswers, indexMaps);
  for (const [turnIndex, oldOptionIndex] of Object.entries(oldAnswers)) {
    const index = Number(turnIndex);
    assert.equal(
      content.turns[index].options[newAnswers[turnIndex]].french,
      original.turns[index].options[oldOptionIndex].french,
    );
  }
  assert.equal(
    content.turns.filter(
      (turn) => turn.options[turn.correctIndex].french === "Choix 0 du tour 0",
    ).length,
    1,
  );
});

test("daily French history tolerates malformed attempts and validates saved answers", () => {
  assert.deepEqual(parseDailyFrenchAnswers("not json"), {});
  assert.deepEqual(parseDailyFrenchAnswers('{"0":2,"1":5,"bad":"1","-1":1}'), {
    "0": 2,
  });
  assert.equal(dailyFrenchTurnCount(JSON.stringify(sampleConversation())), 8);
  assert.equal(dailyFrenchTurnCount("not json"), 8);
});

test("daily French casts saved and new personas consistently without changing legacy conversations", () => {
  const legacy = sampleConversation();
  assert.equal(legacy.personas, undefined);
  const first = dailyFrenchPersonas(legacy, "scene-1");
  assert.deepEqual(first, dailyFrenchPersonas(legacy, "scene-1"));
  assert.equal(first.length, 1);
  assert.equal(first[0].gender, "female");
  const cast = dailyFrenchSchema.parse({
    ...legacy,
    personas: [
      { name: "Camille", gender: "male", roleFrench: "Votre collègue" },
    ],
  });
  const profile = dailyFrenchPersonas(cast, "scene-1")[0];
  assert.equal(profile.gender, "male");
  assert.equal(profile.roleFrench, "Votre collègue");
  assert.equal(profile.seed, first[0].seed);
  assert.notEqual(dailyFrenchPersonas(cast, "scene-2")[0].seed, profile.seed);
});
