// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { speakingPlanOf, turnsPrompt, withScript, type SpeakingInput, type SpeakingSituation } from "../src/lib/generation/recipes/speaking";
import { partsMatch } from "../src/lib/schedule/speaking-content";
import { speakingScriptRequest } from "../src/lib/server/speaking-scripts";
import { speakingScriptFaults, speakingScriptPrompt, stepsOf, writeSpeakingScript, type SpeakingScript } from "../src/lib/spoken-script/speaking";

const input: SpeakingInput = { exam: "tcf", task: "task2", level: "B1", topic: "La piscine", mission: JSON.stringify({ title: "S’inscrire", guidance: "Employez le subjonctif partout.", brief: { theme: "Loisirs", mission: { topic: "Un cours", situation: "À l’accueil.", task: "Demandez." }, targets: { grammarTitle: "Le subjonctif" } } }) };
const request = speakingScriptRequest(input);
const script = (count = request.size.moments.min): SpeakingScript => ({
  title: "À la piscine", situation: "Vous êtes à l’accueil de la piscine et vous parlez avec Axelle.", role: "Un adulte qui sait un peu nager", goal: "Trouver un cours",
  partner: { name: "Axelle", gender: "female", role: "Employée" },
  moments: Array.from({ length: count }, (_, at) => ({ intent: `Demander la chose ${at}`, partner: `Ah, pour ça, il faut voir le jour ${at}.`, you: `D’accord. Et le jour ${at}, je peux venir après le travail ?` })),
});

test("the day's subject reaches the script, its grammar lesson doesn't", () => {
  const prompt = speakingScriptPrompt(request);
  assert.match(prompt, /Un cours/u);
  assert.doesNotMatch(prompt, /subjonctif/iu);
  assert.ok(prompt.length < 6500, `${prompt.length}: a short brief wrote better than a long one`);
});

test("asked for twice at most, then left to the recipe", async () => {
  let calls = 0;
  const good = await writeSpeakingScript(request, async () => { calls++; return JSON.stringify(calls === 1 ? script(2) : script()); });
  assert.equal(calls, 2);
  assert.equal(good?.moments.length, request.size.moments.min);
  calls = 0;
  assert.equal(await writeSpeakingScript(request, async () => { calls++; return "pas de JSON"; }), null);
  assert.equal(calls, 2);
});

test("what code can prove about an exchange", () => {
  assert.deepEqual(speakingScriptFaults(script(), request), []);
  const silent = script(); silent.moments[1].partner = undefined;
  assert.match(speakingScriptFaults(silent, request).join(), /réplique de l’autre/u);
  const long = script(); long.moments[0].you = "mot ".repeat(200);
  assert.match(speakingScriptFaults(long, request).join(), /au plus/u);
  const ten = speakingScriptRequest({ exam: "tef", task: "sectionA", level: "B1" }), plain = script(10);
  plain.situation = "Annonce. ".repeat(30); plain.moments[3].you = "Je voudrais savoir le prix.";
  assert.match(speakingScriptFaults(plain, ten).join(), /moment 4 : il manque une vraie question/u);
});

test("the exercise can't change a word of what is said", () => {
  const given = script(), said = "Je dépose ma fille. Ensuite, je prends le bus. Voilà.";
  given.moments[0].you = said;
  const turn = withScript({ id: "t1", intent: "Autre", partnerFrench: "Bonjour, je vous écoute.", natural: { french: "Il est important de préciser.", english: "x", note: "x", parts: [{ role: "Idée", french: "Autre chose." }, { role: "Raison", french: "Et encore." }] } }, given, 0) as { intent: string; partnerFrench: string; natural: { french: string; parts: { french: string }[] } };
  assert.equal(turn.natural.french, said);
  assert.equal(turn.partnerFrench, given.moments[0].partner);
  assert.equal(turn.intent, given.moments[0].intent);
  assert.ok(partsMatch(turn.natural.parts, said), "steps that aren't its own are cut again from the line");
  const kept = withScript({ natural: { parts: [{ role: "Idée", french: "Je dépose ma fille." }, { role: "Conclusion", french: "Ensuite, je prends le bus. Voilà." }] } }, given, 0) as typeof turn;
  assert.equal(kept.natural.parts.length, 2, "good steps stay");
  assert.ok(partsMatch(stepsOf("Une. Deux ! Trois ? Quatre. Cinq. Six. Sept."), "Une. Deux ! Trois ? Quatre. Cinq. Six. Sept."));
  assert.deepEqual(withScript({ a: 1 }, undefined, 0), { a: 1 }, "no script, nothing changes");
});

test("with a script the request gives the lines and asks for the rest only", () => {
  const given = script(), spec = speakingPlanOf(input), situation = { ...given, activityMission: "x", instructions: "x", instructionsEnglish: "x", plan: given.moments.map(({ intent }, at) => ({ id: `t${at + 1}`, intent })) } as unknown as SpeakingSituation;
  const prompt = turnsPrompt({ ...input, script: given }, spec, situation, null);
  assert.match(prompt, /ÉCRITES ET DÉFINITIVES/u);
  assert.ok(prompt.includes(given.moments[2].you));
  assert.doesNotMatch(prompt, /MISSION \(données\)/u);
});
