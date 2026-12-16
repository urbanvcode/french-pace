// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import type { ListeningExercise } from "../src/lib/schedule/listening-content";
import {
  checkConversationChannels,
  checkListeningContinuation,
  listeningContinuationGuidance,
  listeningRoster,
} from "../src/lib/schedule/listening-continuation";

const version = (
  speakers: Partial<ListeningExercise["speakers"][number]>[],
  text = "Bonjour.",
) =>
  ({
    title: "Les menus de la cantine",
    scene: { setting: "school", description: "Dans le bureau de l’école." },
    speakers: speakers.map((speaker) => ({
      role: "Rôle",
      channel: "direct",
      ...speaker,
    })),
    turns: speakers.map((speaker) => ({ speakerId: speaker.id, text })),
  }) as unknown as ListeningExercise;

const morning = version([
  { id: "sara", name: "Sara", gender: "female" },
  { id: "mme_diallo", name: "Mme Diallo", gender: "female" },
]);
const second = version([
  { id: "sara", name: "Sara", gender: "female" },
  { id: "paul", name: "Paul", gender: "male" },
]);

test("the roster keeps everyone who appeared, so a character can come back later", () => {
  const roster = listeningRoster([second, morning]).map((speaker) => speaker.name);
  assert.deepEqual(roster, ["Sara", "Paul", "Mme Diallo"]);
  const guidance = listeningContinuationGuidance([second, morning]);
  assert.match(guidance, /SUITE DE L’HISTOIRE \(épisode 3\)/);
  assert.match(guidance, /Mme Diallo/);
  assert.match(guidance, /faire revenir quelqu’un d’un épisode plus ancien/);
});

test("a continuation may change the cast but returning people stay the same", () => {
  // Mme Diallo returns after an absence, with a newcomer: allowed.
  checkListeningContinuation(
    version([
      { id: "mme_diallo", name: "Mme Diallo", gender: "female" },
      { id: "lea", name: "Léa", gender: "female" },
    ]),
    [second, morning],
  );
  assert.throws(
    () =>
      checkListeningContinuation(
        version([{ id: "x", name: "Samira", gender: "female" }]),
        [morning],
      ),
    /au moins une personne/,
  );
  assert.throws(
    () =>
      checkListeningContinuation(
        version([{ id: "sara_b", name: "Sara", gender: "female" }]),
        [morning],
      ),
    /id="sara"/,
  );
});

test("several people answering each other is not a recorded message", () => {
  const recorded = version([
    { id: "a", name: "Samira", gender: "female", channel: "loudspeaker" },
    { id: "b", name: "Mme Roussel", gender: "female", channel: "loudspeaker" },
  ]);
  assert.throws(() => checkConversationChannels(recorded, "dialogue"), /deliveryFit/);
  checkConversationChannels(recorded, "news");
  checkConversationChannels(morning, "dialogue");
});
