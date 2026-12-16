// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { compileGenerationRecipe, readGenerationResult, type GenerationRecipe } from "../src/lib/generation/engine";
import { apiRecipes } from "../src/lib/generation/api/recipes";
import { engineFor } from "../src/lib/generation/flags";
import { isStrictSchema } from "../src/lib/generation/providers/codex-cli";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import {
  lengthRules,
  lineLengthDefects,
  pressuresFor,
  longestSharedRun,
  speakingInputOf,
  speakingPlanOf,
  speakingRecipe,
  tilesOf,
  tipFits,
  trapPositions,
  type SpeakingInput,
  type SpeakingResult,
  type TurnDraft,
} from "../src/lib/generation/recipes/speaking";
import { learnerQuestions } from "../src/lib/generation/eval/speaking-cells";
import { enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import {
  checkedSpeakingProgress,
  emptySpeakingProgress,
  modelOptionIndex,
  scoreSpeakingExercise,
  speakingExerciseSchema,
  speakingScript,
  speakingStages,
  validateSpeakingExercise,
} from "../src/lib/schedule/speaking-content";
import { speakingActivity } from "./fixtures/speaking-activity";

// Chunk 6.5: the speaking recipe. Fake provider only; the live run is a separate command.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const dialogue: SpeakingInput = { exam: "tcf", task: "task2", level: "B1", topic: "Un atelier de cuisine" };
const monologue: SpeakingInput = { exam: "tcf", task: "task3", level: "B2", topic: "Le télétravail" };

const scene = (input: SpeakingInput, count: number) => ({
  title: "Se renseigner sur un atelier de cuisine",
  activityMission: "Vous appelez une association pour savoir si son atelier de cuisine vous convient.",
  instructions: "Vous téléphonez à l’association et vous posez vos questions sur l’atelier du samedi.",
  instructionsEnglish: "You call the association and ask your questions about the Saturday workshop.",
  situation: "Annonce : atelier de cuisine le samedi matin au centre du quartier, trente euros, tous niveaux, inscription obligatoire avant jeudi soir.",
  role: "Vous appelez l’association du quartier.",
  goal: "Savoir si l’atelier vous convient et comment vous inscrire.",
  ...(input.task === "task3" ? {} : { partner: { name: "Camille", gender: "female", role: "Accueil de l’association" } }),
  plan: Array.from({ length: count }, (_, at) => `Moment numéro ${at + 1}`),
});

const way = (french: string, english: string, note: string) => ({ french, english, note });
const turn = (at: number, input: SpeakingInput) => ({
  id: `t${at}`,
  ...(input.task === "task3" ? {} : { partnerFrench: `Bonjour, voici la réplique ${at}.`, partnerEnglish: `Hello, here is line ${at}.` }),
  cueEnglish: `Ask about point ${at}.`,
  // A 4:30 monologue develops each moment (see `speakingLineLength`); an exchange keeps one reply.
  natural:
    input.task === "task3"
      ? way(
          `Je voudrais d’abord préciser le point ${at}, parce qu’il compte beaucoup pour notre équipe. Par exemple, quand nous travaillons chez nous deux jours par semaine, nous avançons plus vite sur les dossiers calmes. Cela dit, il faut garder un jour commun au bureau pour que tout le monde reste bien informé des projets.`,
          `First I would like to clarify point ${at}, because it matters a lot to our team. For example, when we work from home two days a week, we move faster on quiet files. That said, we need to keep one shared day at the office so that everyone stays informed about the projects.`,
          "Développé et clair.",
        )
      : way(`Pourriez-vous préciser le point ${at} ?`, `Could you clarify point ${at}?`, "Direct et poli."),
  variant: way(`Excusez-moi, j’aimerais connaître le point ${at}.`, `Excuse me, I would like to know point ${at}.`, "Plus développé."),
  trap: way(`Je vous propose un autre atelier ${at}.`, `I suggest another workshop ${at}.`, "Vous changez de sujet."),
  keyPhrase: { french: `préciser le point ${at}`, english: `clarify point ${at}`, distractors: ["expliquer", "chose"] },
  sayIt: "Montez la voix à la fin de la question.",
});
const turns = (input: SpeakingInput, count: number) => Array.from({ length: count }, (_, at) => turn(at + 1, input));
const notes = () => ({
  phraseBank: Array.from({ length: 6 }, (_, at) => ({ french: `Expression ${at}`, english: `Phrase ${at}`, use: "Pour relancer." })),
  checklist: ["J’ai posé mes questions.", "J’ai relancé.", "J’ai remercié.", "J’ai gardé le bon ton."],
});
const followUps = (count = 3) =>
  Array.from({ length: count }, (_, at) => ({
    turnId: `t${at + 1}`,
    french: `Et pour le point ${at} ?`,
    english: `And for point ${at}?`,
    answerFrench: "Je préfère le samedi.",
    answerEnglish: "I prefer Saturday.",
  }));

type Replies = Partial<Record<"situation" | "turns" | "notes", (call: number, request: CompletionRequest) => unknown>>;

function fakeProvider(input: SpeakingInput, count: number, replies: Replies = {}) {
  const requests: CompletionRequest[] = [];
  const seen = { situation: 0, turns: 0, notes: 0 };
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request) {
      requests.push(request);
      const name = (request.responseFormat as { name: string }).name.replace("speaking_", "") as keyof typeof seen;
      seen[name] += 1;
      const custom = replies[name]?.(seen[name], request);
      const fallback = name === "situation" ? scene(input, count) : name === "turns" ? { turns: turns(input, count), followUps: followUps() } : notes();
      const body = custom === undefined ? fallback : custom;
      return {
        text: typeof body === "string" ? body : JSON.stringify(body),
        finish: "stop",
        model: "fake",
        usage: null,
        timing: { totalMs: 0, attempts: 1, slow: false },
      };
    },
  };
  return { provider, requests, seen };
}

async function runJob(t: { after(fn: () => Promise<void>): void }, provider: GenerationProvider, input: SpeakingInput) {
  const recipe: GenerationRecipe = { ...speakingRecipe, name: `speaking-test-${Math.random().toString(36).slice(2)}`, provider };
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "codex-cli", input });
  const worker = createGenerationWorker({
    recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]),
    leaseMs: 5_000,
    heartbeatMs: 80,
    pollMs: 20,
  });
  t.after(() => worker.close());
  await waitFor("job end", async () => ["completed", "failed"].includes((await db.generationJob.findUniqueOrThrow({ where: { id } })).status));
  return id;
}
const shipped = async (id: string) => {
  const result = await readGenerationResult(id);
  assert.ok(result, "the job should have shipped");
  return { ...(result.value as SpeakingResult), defects: result.defects };
};

test("a dialogue ships in three calls, in order, and reads back as a saved exercise", async (t) => {
  const { provider, requests } = fakeProvider(dialogue, 7);
  const { exercise, reviewed, trapPositions: positions } = await shipped(await runJob(t, provider, dialogue));
  assert.equal(requests.length, 3);
  const asked = requests.map((request) => (request.responseFormat as { name: string }).name);
  assert.equal(asked[0], "speaking_situation");
  assert.deepEqual(asked.slice(1).sort(), ["speaking_notes", "speaking_turns"]);
  assert.equal(reviewed, false);
  assert.ok(speakingExerciseSchema.safeParse(exercise).success);
  assert.ok(validateSpeakingExercise(exercise));
  assert.deepEqual(exercise.task, { exam: "tcf", task: "task2" });
  assert.equal(exercise.partner?.name, "Camille");
  assert.equal(exercise.turns[0].intent, "Moment numéro 1");
  assert.equal(exercise.turns.filter((item) => item.followUp).length, 3);
  // Later prompts are built from the scene that ships, and both follow it.
  for (const request of requests.slice(1)) assert.ok(request.prompt.includes("Annonce : atelier de cuisine"));
  // The legacy rewrite loop isn't reachable from here.
  for (const request of requests) assert.doesNotMatch(request.prompt, /RÉPARATION CIBLÉE D’ACTIVITÉ|BROUILLON À CORRIGER/u);
  // Traps are spread evenly, and the first natural way stays the model.
  const counts = [0, 1, 2].map((at) => positions.filter((position) => position === at).length);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
  for (const [at, item] of exercise.turns.entries()) {
    assert.equal(item.options[positions[at]].fits, false);
    assert.equal(item.options[modelOptionIndex(item)].french, `Pourriez-vous préciser le point ${at + 1} ?`);
  }
});

test("the prompts carry what the first live read found missing", async (t) => {
  const c1 = { ...dialogue, level: "C1" };
  const { provider, requests } = fakeProvider(c1, 7);
  await shipped(await runJob(t, provider, c1));
  const promptOf = (list: CompletionRequest[], name: string) => list.find((request) => (request.responseFormat as { name: string }).name === name)!.prompt;
  const turnsCall = promptOf(requests, "speaking_turns");
  assert.match(promptOf(requests, "speaking_situation"), /La scène laisse ouvertes/u);
  assert.match(turnsCall, /Répliques de niveau C1/u);
  assert.match(turnsCall, /ne donne jamais d’avance ce que l’élève va demander/u);
  assert.match(turnsCall, /en vouvoyant l’élève/u);
  assert.match(turnsCall, /Jamais une question que l’élève poserait lui-même/u);
  assert.match(turnsCall, /Jamais une absurdité/u);
  const { provider: alone, requests: aloneRequests } = fakeProvider(monologue, 6);
  await shipped(await runJob(t, alone, monologue));
  assert.doesNotMatch(promptOf(aloneRequests, "speaking_turns"), /ORDRE DE L’ÉCHANGE/u);
  assert.doesNotMatch(promptOf(aloneRequests, "speaking_situation"), /La scène laisse ouvertes/u);
});

test("what ships works in all four workshop stages, with nothing recorded", async (t) => {
  const { provider, requests } = fakeProvider(dialogue, 6);
  const { exercise } = await shipped(await runJob(t, provider, dialogue));
  assert.equal(speakingStages.length, 4);
  const progress = emptySpeakingProgress(exercise);
  const score = scoreSpeakingExercise(exercise, { ...progress, stagesDone: [...speakingStages] });
  assert.deepEqual(score.stagesDone, [...speakingStages]);
  const lines = speakingScript(exercise);
  assert.equal(lines.length, 12);
  assert.deepEqual(lines.slice(0, 2).map((line) => line.speakerId), ["partner", "you"]);
  assert.ok(checkedSpeakingProgress(exercise, progress));
  assert.doesNotMatch(JSON.stringify(exercise), /enregistrez|transcrivez/iu);
  assert.match(requests[0].prompt, /Rien n’est enregistré, transcrit, saisi ni jugé/u);
});

test("a monologue has no partner, in its reply shape or in what ships", async (t) => {
  const { provider, requests } = fakeProvider(monologue, 6);
  const { exercise } = await shipped(await runJob(t, provider, monologue));
  assert.equal(exercise.partner, undefined);
  for (const item of exercise.turns) assert.equal(item.partnerFrench, undefined);
  assert.doesNotMatch(JSON.stringify(requests.map((request) => request.responseFormat)), /partner/iu);
});

test("Codex accepts every reply shape: a shape it refuses would quietly lose the strict reply", async (t) => {
  for (const input of [dialogue, monologue]) {
    const { provider, requests } = fakeProvider(input, 6);
    await runJob(t, provider, input);
    for (const request of requests) assert.ok(isStrictSchema((request.responseFormat as { schema: unknown }).schema));
  }
});

test("the baseline's one-field failure is fixed by code, with no repair call", async (t) => {
  const { provider, requests } = fakeProvider(dialogue, 6, {
    turns: () => ({
      turns: turns(dialogue, 6).map((item, at) => {
        if (at === 0) return { ...item, keyPhrase: { ...item.keyPhrase, french: "j’aimerais connaître le point 1", distractors: ["point", "parfois"] } }; // from the other way
        if (at === 1) return { ...item, keyPhrase: { ...item.keyPhrase, french: "« préciser le point 2 ? »" } };
        return item;
      }),
    }),
  });
  const { exercise } = await shipped(await runJob(t, provider, dialogue));
  assert.equal(requests.length, 3);
  const first = exercise.turns[0];
  assert.match(first.options[modelOptionIndex(first)].french, /j’aimerais connaître le point 1/u);
  assert.deepEqual(first.keyPhrase.distractors, ["parfois"]);
  assert.deepEqual(first.keyPhrase.tiles, ["j’aimerais", "connaître", "le", "point", "1"]);
  assert.equal(exercise.turns[1].keyPhrase.french, "préciser le point 2");
});

test("a key phrase the model re-conjugated becomes the part the line really has, with no repair", async (t) => {
  // The live failure: « fassions » came back as « faire », then « faisions », through both repairs.
  const line = "Bonjour Claire. J’aimerais que nous fassions le point sur la possibilité de télétravailler.";
  const { provider, requests, seen } = fakeProvider(dialogue, 6, {
    turns: () => ({
      turns: turns(dialogue, 6).map((item, at) =>
        at === 0
          ? {
              ...item,
              natural: { ...item.natural, french: line },
              keyPhrase: { ...item.keyPhrase, french: "faire le point sur la possibilité", english: "to take stock of the possibility" },
            }
          : item,
      ),
      followUps: followUps(),
    }),
  });
  const { exercise, remarks } = await shipped(await runJob(t, provider, dialogue));
  assert.equal(seen.turns, 1);
  assert.equal(requests.length, 3);
  const first = exercise.turns[0].keyPhrase;
  assert.equal(first.french, "le point sur la possibilité");
  assert.deepEqual(first.tiles, ["le", "point", "sur", "la", "possibilité"]);
  // Its translation was for other words, so it isn't kept.
  assert.equal(first.english, undefined);
  assert.equal(exercise.turns[1].keyPhrase.english, "clarify point 2");
  assert.ok(remarks.some((remark) => remark.includes("t1")));
});

test("a phrase with fewer than three words in common still goes to a repair", () => {
  assert.equal(longestSharedRun("demander un rendez-vous", "Pourriez-vous me donner un rendez-vous demain ?"), "un rendez-vous");
  assert.equal(longestSharedRun("autre chose", "Merci beaucoup."), "");
});

test("a phrase doesn't stop on a word that needs the next one", async (t) => {
  const { provider } = fakeProvider(dialogue, 6, {
    turns: () => ({
      turns: turns(dialogue, 6).map((item, at) =>
        at === 0 ? { ...item, natural: { ...item.natural, french: "Je l’envoie par courriel avant le lundi." }, keyPhrase: { ...item.keyPhrase, french: "par courriel avant le" } } : item,
      ),
      followUps: followUps(),
    }),
  });
  const { exercise } = await shipped(await runJob(t, provider, dialogue));
  assert.equal(exercise.turns[0].keyPhrase.french, "par courriel avant");
});

test("a delivery tip quoting another line's words is removed, and a bank placeholder goes back", async (t) => {
  assert.equal(tipFits("Accentuez « préciser », sans vous presser.", "Pourriez-vous préciser le point ?"), true);
  assert.equal(tipFits("Montez la voix à la fin.", "Pourriez-vous préciser le point ?"), true);
  assert.equal(tipFits("Détachez « si je récapitule ».", "Pourriez-vous préciser le point ?"), false);
  const { provider, seen } = fakeProvider(dialogue, 6, {
    turns: () => ({
      turns: turns(dialogue, 6).map((item, at) => (at === 0 ? { ...item, sayIt: "Détachez « si je récapitule »." } : item)),
      followUps: followUps(),
    }),
    notes: (call) =>
      call === 1 ? { ...notes(), phraseBank: notes().phraseBank.map((item, at) => (at === 0 ? { ...item, french: "L’option de [heure] me convient." } : item)) } : undefined,
  });
  const { exercise, remarks } = await shipped(await runJob(t, provider, dialogue));
  assert.equal(seen.notes, 2);
  assert.equal(exercise.turns[0].sayIt, undefined);
  assert.equal(exercise.turns[1].sayIt, "Montez la voix à la fin de la question.");
  assert.ok(remarks.some((remark) => remark.includes("Conseil retiré") && remark.includes("t1")));
  assert.ok(exercise.phraseBank.every((item) => !item.french.includes("[")));
});

test("a phrase isn't trimmed below three words", async (t) => {
  const { provider } = fakeProvider(dialogue, 6, {
    turns: () => ({
      turns: turns(dialogue, 6).map((item, at) =>
        at === 0 ? { ...item, natural: { ...item.natural, french: "Serait-il possible d’en réserver un pour demain ?" }, keyPhrase: { ...item.keyPhrase, french: "d’en réserver un" } } : item,
      ),
      followUps: followUps(),
    }),
  });
  const { exercise } = await shipped(await runJob(t, provider, dialogue));
  assert.equal(exercise.turns[0].keyPhrase.french, "d’en réserver un");
});

test("tiles keep a detached mark on its word, and rebuild the phrase", () => {
  assert.deepEqual(tilesOf("Comment puis-je m’inscrire ?"), ["Comment", "puis-je", "m’inscrire?"]);
  assert.deepEqual(tilesOf("Bonjour , madame"), ["Bonjour,", "madame"]);
});

test("trap positions are stable for a seed and spread for any length", () => {
  assert.deepEqual(trapPositions(8, "seed"), trapPositions(8, "seed"));
  for (const count of [6, 7, 8, 9, 10]) {
    const positions = trapPositions(count, `s${count}`);
    const counts = [0, 1, 2].map((at) => positions.filter((position) => position === at).length);
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
  }
});

test("one bad moment is replaced alone, with its neighbours in the prompt, and no other moves", async (t) => {
  const bad = (item: ReturnType<typeof turn>) => ({ ...item, keyPhrase: { ...item.keyPhrase, french: "phrase tout autre ici" } });
  const { provider, requests, seen } = fakeProvider(dialogue, 7, {
    turns: (call) =>
      call === 1
        ? { turns: turns(dialogue, 7).map((item, at) => (at === 3 ? bad(item) : item)), followUps: followUps() }
        : // The reply also rewrites a kept moment. That must be ignored.
          { turns: [{ ...turn(4, dialogue), partnerFrench: "Réplique réparée." }, { ...turn(5, dialogue), partnerFrench: "Réécrite sans qu’on le demande." }] },
  });
  const { exercise, defects } = await shipped(await runJob(t, provider, dialogue));
  assert.equal(seen.turns, 2);
  assert.equal(requests.length, 4);
  const repair = requests.find((request) => request.prompt.startsWith("Remplace"))!;
  assert.match(repair.prompt, /Remplace le moment refusé/u);
  assert.match(repair.prompt, /turn_rule/u);
  // Neighbours are there as lines; their options and notes are not resent.
  assert.ok(repair.prompt.includes("Pourriez-vous préciser le point 3 ?"));
  assert.ok(!repair.prompt.includes("Je vous propose un autre atelier 3."));
  assert.equal(exercise.turns[3].partnerFrench, "Réplique réparée.");
  assert.equal(exercise.turns[4].partnerFrench, "Bonjour, voici la réplique 5.");
  assert.equal(defects.filter((defect) => defect.severity === "critical").length, 0);
  // The first reply's follow-ups survive a repair that didn't touch them.
  assert.equal(exercise.turns.filter((item) => item.followUp).length, 3);
});

test("a moment that can't be fixed fails an exchange, rather than leaving a hole in the dialogue", async (t) => {
  const bad = (item: ReturnType<typeof turn>) => ({ ...item, keyPhrase: { ...item.keyPhrase, french: "phrase tout autre ici" } });
  const { provider, seen } = fakeProvider(dialogue, 7, {
    turns: (call) => (call === 1 ? { turns: turns(dialogue, 7).map((item, at) => (at === 3 ? bad(item) : item)) } : { turns: [bad(turn(4, dialogue))] }),
  });
  const id = await runJob(t, provider, dialogue);
  assert.equal(seen.turns, 3); // first try, low, high: the two repairs are the whole budget
  assert.equal(await readGenerationResult(id), null);
  assert.equal((await db.generationJob.findUniqueOrThrow({ where: { id } })).status, "failed");
});

test("TEF A keeps its ten moments, and a moment with no question goes back alone", async (t) => {
  const tefA: SpeakingInput = { exam: "tef", task: "sectionA", level: "B1" };
  const noQuestion = (item: ReturnType<typeof turn>) => ({ ...item, natural: { ...item.natural, french: `Je voudrais préciser le point ${item.id.slice(1)}.` } });
  const { provider, requests, seen } = fakeProvider(tefA, 10, {
    situation: () => {
      const base = scene(tefA, 10);
      return { ...base, situation: `${base.situation} Le centre se trouve au 12 rue des Lilas, à deux pas de la gare, et il ouvre ses portes dès huit heures.` };
    },
    turns: (call) =>
      call === 1
        ? {
            // The last moment may close without a question; the fourth may not.
            turns: turns(tefA, 10).map((item, at) => (at === 3 || at === 9 ? noQuestion(item) : item)),
            followUps: followUps(),
          }
        : { turns: [turn(4, tefA)] },
  });
  const { exercise } = await shipped(await runJob(t, provider, tefA));
  assert.equal(seen.turns, 2);
  assert.equal(exercise.turns.length, 10);
  assert.match(requests.find((request) => request.prompt.startsWith("Remplace"))!.prompt, /no_question/u);
  assert.equal(learnerQuestions(exercise), 9);
  assert.match(requests[0].prompt, /exactement 10 moments/u);
});

test("a moment's name follows its own reply, placeholders go back, and the day's words stay out of the scene", async (t) => {
  const withWords: SpeakingInput = { ...dialogue, words: ["déménager", "loyer"] };
  const { provider, requests, seen } = fakeProvider(withWords, 6, {
    turns: (call) =>
      call === 1
        ? {
            turns: turns(withWords, 6).map((item, at) =>
              at === 1
                ? { ...item, intent: "Demander les tarifs" }
                : at === 2
                  ? { ...item, natural: { ...item.natural, french: "Je m’appelle [votre nom], pourriez-vous préciser le point 3 ?" } }
                  : item,
            ),
            followUps: followUps(),
          }
        : { turns: [turn(3, withWords)] },
  });
  const { exercise } = await shipped(await runJob(t, provider, withWords));
  assert.equal(seen.turns, 2);
  assert.equal(exercise.turns[1].intent, "Demander les tarifs");
  assert.equal(exercise.turns[0].intent, "Moment numéro 1");
  assert.doesNotMatch(JSON.stringify(exercise), /\[votre nom\]/u);
  assert.doesNotMatch(requests[0].prompt, /déménager/u);
  const turnsCall = requests.find((request) => (request.responseFormat as { name: string }).name === "speaking_turns")!;
  assert.match(turnsCall.prompt, /déménager/u);
  assert.match(turnsCall.prompt, /N’en force aucun/u);
});

test("the model line and its phrase come first in the reply, so the phrase is taken from it", async (t) => {
  const { provider, requests } = fakeProvider(dialogue, 6);
  await shipped(await runJob(t, provider, dialogue));
  const request = requests.find((item) => (item.responseFormat as { name: string }).name === "speaking_turns")!;
  const schema = request.responseFormat as unknown as { schema: { properties: { turns: { items: { properties: Record<string, unknown> } } } } };
  const fields = Object.keys(schema.schema.properties.turns.items.properties);
  assert.ok(fields.indexOf("keyPhrase") === fields.indexOf("natural") + 1);
  assert.ok(fields.indexOf("sayIt") < fields.indexOf("variant"));
});

test("a monologue step that can't be fixed is dropped if enough remain, and noted", async (t) => {
  const bad = (item: ReturnType<typeof turn>) => ({ ...item, keyPhrase: { ...item.keyPhrase, french: "phrase tout autre ici" } });
  const { provider, seen } = fakeProvider(monologue, 7, {
    turns: (call) => (call === 1 ? { turns: turns(monologue, 7).map((item, at) => (at === 3 ? bad(item) : item)) } : { turns: [bad(turn(4, monologue))] }),
  });
  const { exercise, defects } = await shipped(await runJob(t, provider, monologue));
  assert.equal(seen.turns, 3);
  assert.equal(exercise.turns.length, 6);
  assert.ok(exercise.turns.every((item) => item.intent !== "Moment numéro 4"));
  assert.ok(defects.some((defect) => defect.code === "item_dropped" && defect.path === "t4"));
});

test("a wrong number of moments goes back whole", async (t) => {
  const { provider, requests, seen } = fakeProvider(dialogue, 7, {
    turns: (call) => (call === 1 ? { turns: turns(dialogue, 5) } : undefined),
  });
  const { exercise } = await shipped(await runJob(t, provider, dialogue));
  assert.equal(seen.turns, 2);
  assert.equal(exercise.turns.length, 7);
  const repair = requests.find((request) => request.prompt.includes("PREMIÈRE VERSION REFUSÉE"))!;
  assert.match(repair.prompt, /turn_count/u);
});

test("a scene that breaks the format goes back before any moment is written", async (t) => {
  const { provider, requests, seen } = fakeProvider(dialogue, 7, {
    situation: (call) =>
      call === 1 ? { ...scene(dialogue, 7), instructions: "Enregistrez votre réponse et envoyez-la : l’IA notera votre prononciation." } : undefined,
  });
  await shipped(await runJob(t, provider, dialogue));
  assert.equal(seen.situation, 2);
  assert.match(requests[1].prompt, /forbidden_format/u);
  assert.equal((requests[1].responseFormat as { name: string }).name, "speaking_situation");
  assert.equal(seen.turns, 1);
});

test("too few moments in the plan and a missing partner are caught on the scene", async (t) => {
  const { partner: _partner, ...noPartner } = scene(dialogue, 3) as ReturnType<typeof scene> & { partner?: unknown };
  const { provider, requests, seen } = fakeProvider(dialogue, 7, {
    situation: (call) => (call === 1 ? noPartner : undefined),
  });
  await shipped(await runJob(t, provider, dialogue));
  assert.equal(seen.situation, 2);
  assert.match(requests[1].prompt, /plan_count/u);
  assert.match(requests[1].prompt, /partner_missing/u);
});

test("notes that fall short go back alone", async (t) => {
  const { provider, seen } = fakeProvider(dialogue, 6, {
    notes: (call) => (call === 1 ? { ...notes(), checklist: ["J’ai parlé."] } : undefined),
  });
  const { exercise } = await shipped(await runJob(t, provider, dialogue));
  assert.equal(seen.notes, 2);
  assert.equal(seen.turns, 1);
  assert.equal(exercise.checklist.length, 4);
});

test("bad follow-ups are left out and never pay for a rewrite of the moments", async (t) => {
  const { provider, seen } = fakeProvider(dialogue, 6, {
    turns: () => ({ turns: turns(dialogue, 6), followUps: [{ ...followUps(1)[0], turnId: "t99" }, { turnId: "t2" }] }),
  });
  const { exercise, remarks } = await shipped(await runJob(t, provider, dialogue));
  assert.equal(seen.turns, 1);
  assert.equal(exercise.turns.filter((item) => item.followUp).length, 0);
  assert.ok(remarks.some((remark) => remark.includes("relance")));
});

test("an unreadable reply is repaired, not a crash", async (t) => {
  const { provider, seen } = fakeProvider(dialogue, 6, { turns: (call) => (call === 1 ? "pas du JSON" : undefined) });
  await shipped(await runJob(t, provider, dialogue));
  assert.equal(seen.turns, 2);
});

test("a planned activity becomes this recipe's input", () => {
  const input = speakingInputOf({ ...speakingActivity, focusItems: ["atelier", "inscription"] }, { variant: "v2" });
  assert.equal(input.exam, "tcf");
  assert.equal(input.task, "task2");
  assert.equal(input.level, "B1");
  assert.deepEqual(input.words, ["atelier", "inscription"]);
  assert.match(input.mission ?? "", /Poser des questions pour choisir/u);
  assert.equal(input.variant, "v2");
});

test("it stays behind its flag: legacy by default and not startable from the API", () => {
  assert.equal(engineFor("speaking", {}), "legacy");
  assert.equal(engineFor("speaking", { FRENCHPREP_ENGINE_SPEAKING: "v2" }), "v2");
  assert.equal(Object.keys(apiRecipes({})).includes("speaking"), false);
});

test("a long task's lines are sized to its clock; a short one keeps one reply", () => {
  const long = speakingPlanOf(monologue);
  assert.match(lengthRules(long, monologue).join(" "), /environ \d+ mots par moment/u);
  const short = speakingPlanOf(dialogue);
  assert.doesNotMatch(lengthRules(short, dialogue).join(" "), /par moment/u);
  const oneLine = { ...turn(1, dialogue), id: "t1" } as TurnDraft;
  assert.deepEqual(lineLengthDefects(oneLine, long, monologue).map((defect) => defect.code), ["turn_short"]);
  assert.deepEqual(lineLengthDefects(oneLine, short, dialogue), []);
  assert.deepEqual(lineLengthDefects({ ...turn(1, monologue), id: "t1" } as TurnDraft, long, monologue), []);
});

test("a developed moment ships its labelled steps and a second expression; a bad second one is dropped, not repaired", async (t) => {
  const steps = (at: number) => [
    { role: "Idée", french: `Je voudrais d’abord préciser le point ${at}, parce qu’il compte beaucoup pour notre équipe.` },
    { role: "Exemple", french: "Par exemple, quand nous travaillons chez nous deux jours par semaine, nous avançons plus vite sur les dossiers calmes." },
    { role: "Nuance", french: "Cela dit, il faut garder un jour commun au bureau pour que tout le monde reste bien informé des projets." },
  ];
  const developed = (at: number) => {
    const base = turn(at, monologue);
    const { french, ...rest } = base.natural;
    void french;
    return {
      ...base,
      natural: { ...rest, parts: steps(at) },
      keyPhrase2:
        at === 1
          ? { french: `préciser le point ${at}`, english: "overlaps", distractors: ["chose"] }
          : { french: "garder un jour commun au bureau", english: "keep one shared day at the office", distractors: ["semaine", "chez"] },
    };
  };
  const { provider, seen } = fakeProvider(monologue, 7, {
    turns: () => ({ turns: Array.from({ length: 7 }, (_, at) => developed(at + 1)), followUps: followUps() }),
  });
  const { exercise } = await shipped(await runJob(t, provider, monologue));
  assert.equal(seen.turns, 1, "nothing was sent back for repair");
  const model = (item: (typeof exercise.turns)[number]) => item.options[modelOptionIndex(item)];
  assert.deepEqual(model(exercise.turns[1]).parts?.map((part) => part.role), ["Idée", "Exemple", "Nuance"]);
  assert.equal(model(exercise.turns[1]).french, steps(2).map((part) => part.french).join(" "));
  assert.deepEqual(exercise.turns[1].keyPhrase2?.tiles, ["garder", "un", "jour", "commun", "au", "bureau"]);
  assert.equal(exercise.turns[0].keyPhrase2, undefined, "a second expression overlapping the first is left out");
  const script = speakingScript(exercise);
  assert.deepEqual(script[1].chunks, steps(2).map((part) => part.french));
});

test("a long task ships an interruption with its way back, push-backs and a request to explain", async (t) => {
  const pressures = [
    { turnId: "t2", kind: "interrupt", french: "Pardon, vous parliez du calme : c’est-à-dire ?", english: "Sorry, you mentioned quiet: meaning?", answerFrench: "Je veux dire moins de bruit.", answerEnglish: "I mean less noise.", recoveryFrench: "Pour revenir à ce que je disais, le télétravail aide.", recoveryEnglish: "To get back to my point, remote work helps." },
    { turnId: "t3", kind: "pushback", french: "Mais le télétravail isole les gens, non ?", english: "But remote work isolates people, doesn’t it?", answerFrench: "C’est vrai qu’on se voit moins, mais un jour commun suffit.", answerEnglish: "True, we see each other less, but one shared day is enough.", recoveryFrench: "", recoveryEnglish: "" },
    { turnId: "t4", kind: "clarify", french: "Qu’entendez-vous par « dossiers calmes » ?", english: "What do you mean by quiet files?", answerFrench: "Autrement dit, des tâches qui demandent de la concentration.", answerEnglish: "In other words, tasks that need focus.", recoveryFrench: "", recoveryEnglish: "" },
    { turnId: "t7", kind: "interrupt", french: "Une seconde : et vous ?", english: "One second: and you?", answerFrench: "Moi, je préfère deux jours.", answerEnglish: "I prefer two days.", recoveryFrench: "Je reviens à ma conclusion.", recoveryEnglish: "Back to my conclusion." },
  ];
  const { provider } = fakeProvider(monologue, 7, { turns: () => ({ turns: turns(monologue, 7), followUps: pressures }) });
  const { exercise } = await shipped(await runJob(t, provider, monologue));
  const kinds = exercise.turns.map((turn) => turn.followUp?.kind ?? null);
  assert.deepEqual(kinds, [null, "interrupt", "pushback", "clarify", null, null, "question"], "an interruption on the last moment becomes a question");
  assert.equal(exercise.turns[1].followUp?.recoveryFrench, "Pour revenir à ce que je disais, le télétravail aide.");
  assert.equal(exercise.turns[2].followUp?.recoveryFrench, undefined, "an empty recovery line is left out");
  assert.equal(exercise.turns[6].followUp?.recoveryFrench, undefined);
});

test("a short task never interrupts and keeps three pressures; a long one interrupts once, one pressure per moment", () => {
  const turnsOf = (count: number) => Array.from({ length: count }, (_, at) => ({ id: `t${at + 1}` }));
  const line = (turnId: string, kind: "question" | "interrupt" | "pushback" | "clarify", recoveryFrench?: string) => ({
    turnId, kind, french: "Et alors ?", english: "So?", answerFrench: "Eh bien…", answerEnglish: "Well…", recoveryFrench, recoveryEnglish: recoveryFrench,
  });
  const short = pressuresFor([line("t1", "interrupt", "Je reviens à mon idée."), line("t2", "pushback"), line("t3", "clarify"), line("t4", "question")], turnsOf(6), false);
  assert.deepEqual(short.map((item) => item.kind), ["question", "pushback", "clarify"]);
  const twice = pressuresFor([line("t1", "interrupt", "A"), line("t2", "interrupt", "B"), line("t2", "pushback")], turnsOf(6), true);
  assert.deepEqual(twice.map((item) => [item.turnId, item.kind]), [["t1", "interrupt"], ["t2", "question"]], "one interruption, one pressure per moment");
});
