// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { parseClosedJson, parseGeneratedJson, generateValidatedJson, isRefusal } from "../src/lib/ai/validated-json";
import { laidOver, liftRounds, onlyAgreementDiffers, solveBlind, withNewExplanation, withoutBadPieces } from "../src/lib/atelier/write";
import type { AtelierStep } from "../src/lib/atelier/schema";
import { canRepairInParts, mergePartialRepair } from "../src/lib/schedule/partial-repair";
import { generateActivityJson } from "../src/lib/schedule/activity-generation";
import { reviewActivityEditorial } from "../src/lib/schedule/activity-editorial";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";
import { familyCandidates } from "../src/lib/server/vocabulary-search";
import type { Activity } from "../src/lib/schedule/planner";
import { reviewSchema } from "../src/lib/schedule/listening-quality";
import { listeningActivity } from "./fixtures/listening-activity";
import { modernListeningExercise } from "./fixtures/listening-modern";

test("missing closing brackets are put back, a reply cut inside its text is still refused", () => {
  const whole = { use: { steps: [{ id: "u1" }], production: { model: "Fini." } } };
  const text = JSON.stringify(whole);
  assert.throws(() => parseGeneratedJson(text.slice(0, -1)));
  assert.deepEqual(parseClosedJson(text.slice(0, -1)), whole);
  assert.deepEqual(parseClosedJson('{"steps":[{"moves":[{"why":"a"},{"why":"b"]}]}'), { steps: [{ moves: [{ why: "a" }, { why: "b" }] }] });
  assert.deepEqual(parseClosedJson('{"moves":[{"why_not":{"1":"Faux.","},"valid":[0]}]}'), { moves: [{ why_not: { 1: "Faux." }, valid: [0] }] });
  // A list left open before the next part: the part ends up inside, and goes back to its place later.
  assert.deepEqual(parseClosedJson('{"play":{"steps":[{"id":"p1"},{"id":"p2"},"use":{"steps":[1]}}}'), { play: { steps: [{ id: "p1" }, { id: "p2" }], use: { steps: [1] } } });
  assert.throws(() => parseClosedJson('{"use":{"model":"Une phrase cou'));
  assert.throws(() => parseClosedJson('{"steps":[{"id":"u1"},'));
  assert.throws(() => parseClosedJson("Je ne peux pas."));
});

test("a refusal gets the same request again, never « repair this refusal »", async () => {
  assert.ok(isRefusal("Je ne peux pas générer le JSON demandé dans cet environnement."));
  assert.ok(!isRefusal('Je ne peux pas faire mieux : {"ok":true}'));
  assert.ok(isRefusal("Désolé, je ne peux pas produire le JSON complet dans cette réponse."));
  assert.ok(!isRefusal("Bonjour"));
  const prompts: string[] = [];
  const result = await generateValidatedJson(
    "DEMANDE",
    async (prompt) => {
      prompts.push(prompt);
      return prompts.length < 3 ? "Je ne peux pas générer le JSON demandé : l’accès aux fichiers est en lecture seule." : '{"ok":true}';
    },
    (value) => value,
    () => "RÉPARATION",
  );
  assert.deepEqual(result, { ok: true });
  assert.ok(prompts[1].startsWith("DEMANDE"));
  assert.match(prompts[1], /aucun fichier à lire/u);
  assert.equal(prompts[2], prompts[1], "the note is added once");
});

const step = (id: string): AtelierStep => ({
  id,
  point: "a",
  text: "Louise prend ___.",
  result: "Louise prend un abonnement.",
  moves: [{ kind: "choice", ask: "Quel mot ?", options: ["un abonnement", "une séance", "un vestiaire"], correct: 0, why: "Louise prend un abonnement." }],
});

test("a weak explanation is replaced and its question stays word for word", () => {
  const old = step("p1");
  const short = withNewExplanation(old, { id: "p1", moves: [{ why: "On paie un abonnement pour une période.", wrong: ["", "Une seule fois.", "On s’y change."] }] });
  assert.deepEqual(short.moves[0], { ...old.moves[0], why: "On paie un abonnement pour une période.", wrong: ["", "Une seule fois.", "On s’y change."] });
  // A reply that shuffles the options: each note follows its own option.
  const shuffled = withNewExplanation(old, { text: "Autre phrase", moves: [{ why: "Pour une période.", options: ["un vestiaire", "un abonnement", "une séance"], correct: 1, wrong: ["On s’y change.", "", "Une fois."] }] });
  assert.equal(shuffled.text, old.text);
  assert.deepEqual((shuffled.moves[0] as { wrong?: string[] }).wrong, ["", "Une fois.", "On s’y change."]);
  assert.deepEqual(withNewExplanation(old, {}), old);
});

test("one bad label or step leaves the atelier, and is asked for by name", () => {
  const draft = {
    skill: "grammar",
    discover: { steps: [step("d1"), step("d2")], formula: [{ label: "auxiliaire", sample: "x".repeat(40) }, { label: "participe", sample: "fini" }] },
    play: { steps: [step("p1"), { id: "p2" }, step("p3")] },
    use: { steps: [step("u1")] },
  };
  const rescued = withoutBadPieces(draft, false)!;
  assert.equal((rescued.value.discover as { formula?: unknown }).formula, undefined);
  assert.deepEqual((rescued.value.play as { steps: { id: string }[] }).steps.map((item) => item.id), ["p1", "p3"]);
  assert.match(rescued.missing[0], /^formula : /u);
  assert.match(rescued.missing[1], /^play : un step mal formé/u);
  assert.equal(withoutBadPieces(draft, true), null, "a story whose steps follow each other can't lose one");
  assert.equal(withoutBadPieces({ discover: {}, play: {} }, false), null);
});

const question = (id: string, text: string) => ({ id, question: text, options: ["a", "b"], correctIndex: 0, explanation: "Parce que." });
test("a partial repair changes only what it names", () => {
  const draft = { title: "T", turns: [{ text: "un" }, { text: "deux", emotion: "calm" }], questions: [{ ...question("q1", "Une ?"), task: { kind: "x" } }, question("q2", "Deux ?")] };
  assert.ok(canRepairInParts(draft));
  assert.ok(!canRepairInParts({ questions: [{ id: "q1" }, { id: "q1" }] }));
  assert.ok(!canRepairInParts({ title: "T" }));
  const merged = mergePartialRepair(draft, {
    repair: { turns: [{ index: 1, emotion: "amused" }], questions: [question("q1", "Un, enfin ?"), question("q3", "Trois ?"), { id: "q9", options: [] }], removeQuestions: ["q2"], fields: { title: "Nouveau", questions: [] } },
  })!;
  assert.deepEqual(merged.turns, [{ text: "un" }, { text: "deux", emotion: "amused" }]);
  assert.deepEqual(merged.questions, [question("q1", "Un, enfin ?"), question("q3", "Trois ?")], "a whole question keeps nothing stale");
  assert.equal(merged.title, "Nouveau");
  assert.equal(draft.title, "T", "the draft itself is untouched");
  assert.equal(mergePartialRepair(draft, { repair: {} }), null);
  assert.equal(mergePartialRepair(draft, { repair: { questions: [{ question: "sans id" }] } }), null);
  const whole = { format: "listening", title: "Tout", questions: [question("q1", "Une ?")] };
  assert.equal(mergePartialRepair(draft, whole), whole);
});

test("a listening repair sends back one question, and the whole activity is checked again", async () => {
  const prompts: string[] = [];
  const checked: number[] = [];
  const first = structuredClone(modernListeningExercise);
  const id = first.questions[0].id;
  const result = await generateActivityJson(
    "original",
    listeningActivity,
    async (prompt) => {
      prompts.push(prompt);
      if (prompts.length === 1) return JSON.stringify(first);
      if (prompts.length === 2) return "réponse illisible {";
      return JSON.stringify({ repair: { questions: [{ id, explanation: "Une explication corrigée." }] } });
    },
    (value) => {
      const draft = validateActivityExercise(value, "listening");
      if (draft.format !== "listening") throw new Error("format");
      checked.push(draft.questions.length);
      if (draft.questions[0].explanation !== "Une explication corrigée.") throw new Error(`Contrôle qualité de l’écoute (answerSupport) : ${id} à revoir`);
      return draft;
    },
  );
  assert.equal(prompts.length, 3);
  assert.match(prompts[1], /RÉPONSE COURTE OBLIGATOIRE/u);
  assert.match(prompts[1], /"index":0/u);
  assert.match(prompts[2], new RegExp(`${id} à revoir`, "u"), "an unreadable repair asks for the same faults");
  assert.deepEqual(checked, [first.questions.length, first.questions.length]);
  assert.deepEqual(result.turns.map((turn) => turn.text), first.turns.map((turn) => turn.text));
});

test("a new situation is still written whole", async () => {
  const prompts: string[] = [];
  await generateActivityJson(
    "original",
    listeningActivity,
    async (prompt) => {
      prompts.push(prompt);
      return JSON.stringify(modernListeningExercise);
    },
    (value) => {
      if (prompts.length === 1) throw new Error("freshSituation : déjà vu");
      return value;
    },
  );
  assert.doesNotMatch(prompts[1], /RÉPONSE COURTE/u);
  assert.match(prompts[1], /Retourne tout l’objet JSON complet/u);
});

test("a planned writing task is reviewed as writing, a click activity as clicks", async () => {
  const brief = { dayRole: "output", operation: "produce", targets: { words: [] } };
  const asked = async (skill: string) => {
    let prompt = "";
    await reviewActivityEditorial({ format: skill }, { id: "a", title: "T", minutes: 20, skill, brief } as unknown as Activity, async (text) => {
      prompt = text;
      return '{"approved":true,"issues":[]}';
    });
    return prompt;
  };
  const writing = await asked("writing");
  assert.match(writing, /CONTRAT D’EXPRESSION ÉCRITE/u);
  assert.doesNotMatch(writing, /formats sans saisie uniquement/u);
  assert.match(await asked("reading"), /formats sans saisie uniquement/u);
});

test("an ordering task without its answer text gets it from its own order", () => {
  const draft = structuredClone(modernListeningExercise) as unknown as { questions: Record<string, unknown>[]; turns: { text: string }[] };
  draft.questions[0] = {
    id: "ordre", question: "Remettez dans l’ordre.", questionEnglish: "Put in order.", options: [], correctIndex: 0, explanation: "L’ordre du dialogue.", evidenceTurnIndex: 0,
    task: { kind: "chronology", items: [0, 1, 2].map((at) => ({ id: `e${at}`, text: `étape ${at}`, evidenceTurnIndex: at })), correctOrder: ["e1", "e0", "e2"] },
  };
  const read = validateActivityExercise(draft, "listening");
  assert.ok(read.format === "listening");
  assert.equal(read.questions[0].expectedAnswer, "étape 1 → étape 0 → étape 2");
});

test("a word's request names only the saved cards that could be its family", () => {
  const cards = [["soutenir", "verbe"], ["un soutien", "nom"], ["le soutien", "nom"], ["maison", "nom"], ["se souvenir", "verbe"]].map(([french, partOfSpeech]) => ({ french, partOfSpeech }));
  assert.deepEqual(familyCandidates(cards, ["soutien"]).map((card) => card.french), ["soutenir", "un soutien"]);
  assert.deepEqual(familyCandidates(cards, ["se souvenir"]).map((card) => card.french), ["se souvenir"]);
});

test("a review whose issues are objects is read at once, not asked for again", async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      reviewActivityEditorial({ format: "writing" }, { id: "a", title: "T", minutes: 20, skill: "writing" } as Activity, async () => {
        calls++;
        return JSON.stringify({ approved: false, issues: [{ field: "instructions", problem: "Mot hors sujet." }], suggestions: [{ field: "title" }] });
      }),
    /instructions — Mot hors sujet\./u,
  );
  assert.equal(calls, 1);
});

test("a step sent back with only some fields keeps the others", () => {
  const old = step("d2");
  const notes = ["", "Une fois.", "On s’y change."];
  assert.deepEqual(laidOver(old, { id: "d2", moves: [{ wrong: notes }] }), { ...old, moves: [{ ...old.moves[0], wrong: notes }] });
  const whole = { ...step("d2"), text: "Autre ___.", point: undefined };
  assert.equal(laidOver(old, whole).text, "Autre ___.");
});

test("a solver's answer caught among its reasons by a missing bracket is still read", async () => {
  let calls = 0;
  const issues = await solveBlind([step("p1")], "", async () => {
    calls++;
    return '{"steps":[{"id":"p1","problem":"","moves":[{"why_not":{"1":"Faux.","2":"Faux.","valid":[0],"also":[]}]}]}';
  });
  assert.deepEqual([issues, calls], [[], 1]);
});

test("a first draft that can't be read is asked for with the whole first request, and one a level too deep is unwrapped", async () => {
  const prompts: string[] = [];
  const result = await generateActivityJson(
    "DEMANDE ET SCHÉMA",
    listeningActivity,
    async (prompt) => {
      prompts.push(prompt);
      return prompts.length === 1 ? '{"format":"listening",' : JSON.stringify({ listening: modernListeningExercise });
    },
    (value) => validateActivityExercise(value, "listening"),
  );
  assert.ok(prompts[1].startsWith("DEMANDE ET SCHÉMA"));
  assert.equal(result.format, "listening");
});

test("choices that differ only by agreement are told apart from rival tenses", () => {
  assert.ok(onlyAgreementDiffers(["avait acheté", "avait achetés", "avaient acheté"]));
  assert.ok(onlyAgreementDiffers(["parlait", "parlaient"]));
  assert.ok(!onlyAgreementDiffers(["avait acheté", "a acheté", "achetait"]));
  assert.ok(!onlyAgreementDiffers(["parlaient", "parlé", "parlait"]));
  assert.ok(!onlyAgreementDiffers(["aura fini", "finira", "finirait"]));
});

test("rounds and pieces that slipped a level go back to their place", () => {
  assert.deepEqual(liftRounds({ discover: { steps: [1], play: { steps: [2] } }, use: { steps: [3] }, production: { prompt: "p" }, bank: ["a"] }), {
    discover: { steps: [1] },
    play: { steps: [2] },
    use: { steps: [3], production: { prompt: "p" }, bank: ["a"] },
  });
  const checks = [{ id: "c1" }, { id: "p1" }, { id: "p2" }];
  assert.deepEqual(liftRounds({ discover: { steps: [], checks }, use: {} }), { discover: { steps: [], checks: [{ id: "c1" }] }, play: { steps: [{ id: "p1" }, { id: "p2" }] }, use: {} });
});

test("a review with many remarks is read at once", () => {
  const review = { missionFit: true, answerSupport: false, levelFit: true, freshSituation: true, deliveryFit: true, issues: Array.from({ length: 14 }, (_, n) => `Remarque ${n}`) };
  assert.equal(reviewSchema.parse(review).issues.length, 12);
});

test("a corrected line never lands on another person's turn", () => {
  const draft = { turns: [{ speakerId: "a", text: "Un." }, { speakerId: "b", text: "Deux." }], questions: [question("q1", "Une ?")] };
  assert.equal(mergePartialRepair(draft, { repair: { turns: [{ index: 1, speakerId: "a", text: "Un, bon." }] } }), null);
  const merged = mergePartialRepair(draft, { repair: { turns: [{ index: 0, speakerId: "a", text: "Un, bon." }, { index: 1, speakerId: "a", text: "Perdu." }] } })!;
  assert.deepEqual(merged.turns, [{ speakerId: "a", text: "Un, bon." }, { speakerId: "b", text: "Deux." }]);
});

test("a question refused twice gets another method, not a third patch", async () => {
  const prompts: string[] = [];
  const id = modernListeningExercise.questions[0].id;
  await generateActivityJson(
    "original",
    listeningActivity,
    async (prompt) => {
      prompts.push(prompt);
      return JSON.stringify(prompts.length === 1 ? modernListeningExercise : { repair: { questions: [{ id, explanation: `Essai ${prompts.length}` }] } });
    },
    (value) => {
      if (prompts.length < 3) throw new Error(`Contrôle qualité de l’écoute (answerSupport) : Question \`${id}\` : essai ${prompts.length}`);
      return value;
    },
  );
  assert.doesNotMatch(prompts[1], /change de méthode/u);
  assert.match(prompts[2], /change de méthode/u);
});
