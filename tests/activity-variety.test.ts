// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDayMissions } from "../src/lib/schedule/generation";
import { rejectDayRetelling, sentencesCopiedFromDay, threadContextPrompt } from "../src/lib/schedule/thread-context";

const m = (date: string, setting: string, topic = `Sujet ${date}`) => ({ date, setting, topic });

test("every threaded day needs its own mission", () => {
  assert.throws(() => checkDayMissions(["2026-12-10", "2026-12-11"], [m("2026-12-10", "santé et soins")], []), /il manque 2026-12-11/);
});

test("a topic never returns within two weeks, a setting not within one", () => {
  const earlier = [{ date: "2026-12-05", topic: "Une aide pour acheter un vélo", setting: "transports et voyages" }];
  assert.throws(() => checkDayMissions(["2026-12-10"], [m("2026-12-10", "santé et soins", "Une aide pour acheter un vélo")], earlier), /Mission répétée/);
  assert.throws(() => checkDayMissions(["2026-12-10"], [m("2026-12-10", "transports et voyages")], earlier), /déjà utilisé le 2026-12-05/);
  assert.doesNotThrow(() => checkDayMissions(["2026-12-13"], [m("2026-12-13", "transports et voyages")], earlier));
  assert.throws(
    () => checkDayMissions(["2026-12-10", "2026-12-11"], [m("2026-12-10", "santé et soins"), m("2026-12-11", "santé et soins")], []),
    /déjà utilisé le 2026-12-10/,
  );
});

const day = ["Nadia : Bonjour Julien, tu as vu l’application de covoiturage dont on a parlé dans le groupe ?\nJulien : Oui. Elle met en contact les habitants qui font un trajet semblable, c’est très pratique."];
const vocab = { brief: { dayRole: "vocabulary" } } as never;

test("a vocabulary step that retells the day's text is sent back", () => {
  const copy = { story: { text: "Bonjour Julien, tu as vu l’application de covoiturage dont on a parlé dans le groupe ? Oui. Elle met en contact les habitants qui font un trajet semblable, c’est très pratique." } };
  assert.equal(sentencesCopiedFromDay(copy, day).length, 2);
  assert.throws(() => rejectDayRetelling(vocab, copy, day), /recopie 2 phrases/);
  const fresh = { story: { text: "Au marché, Adèle propose à son voisin Basile de partager le trajet du samedi matin jusqu’à la gare." } };
  assert.doesNotThrow(() => rejectDayRetelling(vocab, fresh, day));
  // The day's own input document and production steps are not language steps.
  assert.doesNotThrow(() => rejectDayRetelling({ brief: { dayRole: "output" } } as never, copy, day));
});

test("language steps are told to build their own situation", () => {
  const source = [{ activityId: "a", skill: "reading", title: "t", document: day[0] }] as never;
  assert.match(threadContextPrompt(source, [], "grammar"), /Crée une situation nouvelle/);
  assert.match(threadContextPrompt(source, [], "output"), /sans les recopier/);
});

test("a right answer far longer than every distractor is sent back", async () => {
  const { lengthGiveaway, validateQuizQuality } = await import("../src/lib/quiz-quality");
  const obvious = { options: ["Le bus.", "Le train.", "À pied.", "En voiture avec sa voisine, parce que le bus ne passe plus le dimanche."], correctIndex: 3 };
  assert.ok(lengthGiveaway(obvious));
  assert.equal(lengthGiveaway({ options: ["Le bus du matin.", "Le train de nuit.", "À pied.", "En voiture."], correctIndex: 0 }), null);
  await assert.rejects(validateQuizQuality([{ question: "Comment vient-elle ?", responseType: "choice", ...obvious }], [], undefined, { lengthCheck: true }), /longueur/);
  await assert.doesNotReject(validateQuizQuality([{ question: "Comment vient-elle ?", responseType: "choice", ...obvious }]));
});

test("grammar layouts move on from the ones used this week", async () => {
  const { grammarSectionPlan } = await import("../src/lib/schedule/grammar-sections");
  const activity = { minutes: 40, steps: ["Choisissez la forme qui convient."] };
  const first = grammarSectionPlan(activity);
  const next = grammarSectionPlan(activity, 0, [], [first]);
  assert.notDeepEqual(next, first);
});
