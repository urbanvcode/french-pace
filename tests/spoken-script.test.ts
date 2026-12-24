// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readLimits } from "../src/lib/ai/codex-limits";
import { codexModelFor, codexReasoningFor } from "../src/lib/ai/generation-policy";
import type { Activity } from "../src/lib/schedule/planner";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";
import { listeningExercise, listeningSize, scriptKind, writesSpokenScript } from "../src/lib/server/listening-scripts";
import { RECOMMENDED, isRecommended, pickWriter } from "../src/lib/spoken-script/choice";
import { SPOKEN_BRIEF, scriptPrompt } from "../src/lib/spoken-script/prompt";
import { applyFixes, scriptFaults, tidyScript, writeListening, type ScriptCall, type SpokenScript } from "../src/lib/spoken-script/write";

const LINES: [string, string][] = [
  ["a", "Service de l’eau, bonjour."], ["b", "Oui, bonjour madame. Pour les récupérateurs d’eau, vous allez jusqu’à combien ?"],
  ["a", "Alors, on vous rembourse la moitié du prix."], ["b", "Non, pardon, en litres."],
  ["a", "Ah ! Vous pouvez prendre aussi grand que vous voulez."], ["b", "Ma femme est au magasin, elle veut le grand modèle."],
  ["a", "Attendez, il faut avoir notre accord avant de l’acheter."], ["b", "Ah mince. Bougez pas, je lui écris tout de suite."],
];
const script: SpokenScript = {
  title: "Le grand modèle", situation: "Un homme appelle le service de l’eau.", place: "home", placeNote: "Dans sa cuisine.", mode: "phone_call", key: "Il faut l’accord avant d’acheter.",
  speakers: [{ id: "a", name: "Nathalie", gender: "female", role: "Employée du service", wants: "Bien le renseigner.", channel: "phone" }, { id: "b", name: "Gilles", gender: "male", role: "Un habitant", wants: "Acheter aujourd’hui.", channel: "direct" }],
  turns: LINES.map(([who, text]) => ({ who, text })),
};
const TOPICS = [
  ["Que veut savoir Gilles en premier ?", "La taille possible de son réservoir", "Non, pardon, en litres."],
  ["Pourquoi doit-il prévenir sa femme ?", "Elle risque de payer trop tôt", "Bougez pas, je lui écris tout de suite."],
  ["Que répond l’employée sur la taille ?", "Elle ne fixe aucune limite", "Vous pouvez prendre aussi grand que vous voulez."],
  ["Quelle règle Gilles ignorait-il ?", "Une autorisation passe en premier", "il faut avoir notre accord avant de l’acheter."],
  ["Que fait la femme de Gilles ?", "Elle choisit le modèle en ce moment", "Ma femme est au magasin"],
];
const question = ([ask, right, proof]: string[]) => ({ question: ask, english: "x", options: [right, `Un autre jour, ${right.length} fois`, "Le prix de la livraison à domicile", "Le nom de la personne à contacter"], optionsEnglish: ["a", "b", "c", "d"], correct: 0, why: ["w1", "w2", "w3", "w4"], proof, kind: "deduction" });
const request = { level: "B1", day: { theme: "L’eau" }, kind: "talk" as const, words: { min: 60, max: 90 }, dayWords: [], avoid: [], cast: "", places: ["home"], questions: 5, least: 4 };

/** Answers every step; `solve` may refuse a question. */
function writer(options: { scripts?: string[]; refuse?: string[] } = {}) {
  const calls: string[] = [], scripts = options.scripts ?? [JSON.stringify(script)], refused = new Set(options.refuse ?? []);
  let asked = 0;
  const call: ScriptCall = async (prompt, phase) => {
    calls.push(phase);
    if (phase === "script") return scripts[Math.min(calls.filter((name) => name === "script").length, scripts.length) - 1];
    if (phase === "ear") return JSON.stringify({ lines: script.turns.map((_, n) => ({ n, emotion: n === 7 ? "concerned" : "calm", intent: "narrate" })), fixes: [] });
    if (phase === "questions") return JSON.stringify({ mission: "Écoutez Gilles et l’employée, puis dites ce qui va compliquer sa journée.", questions: (asked++ ? [["Que propose Gilles à la fin ?", "Il va lui envoyer un message", "je lui écris"]] : TOPICS).map(question) });
    if (/SANS avoir/u.test(prompt)) return JSON.stringify({ questions: [] });
    const list = JSON.parse(/QUESTIONS[^:]*: (\[.*\])/u.exec(prompt)![1]) as { id: string; question: string; options: string[] }[];
    const right = new Set([...TOPICS.map(([, text]) => text), "Il va lui envoyer un message"]);
    return JSON.stringify({ texts: [{ n: 1, problem: "trop familier" }], questions: list.map((item) => ({ id: item.id, valid: refused.has(item.question) ? [0, 1] : [item.options.findIndex((option) => right.has(option))], problem: "" })) });
  };
  return { call, calls };
}

test("one script, one reading by ear, then the questions; a weak question alone is written again", async () => {
  const plain = writer(), written = await writeListening(request, plain.call, "seed");
  assert.deepEqual(plain.calls, ["script", "ear", "questions", "solving", "solving"]);
  assert.equal(written.questions.length, 5);
  assert.deepEqual(written.questions.map(({ turn }) => turn), [3, 4, 5, 6, 7], "in the order of the scene");
  assert.equal(new Set(written.questions.map(({ correct }) => correct)).size, 4, "the right place moves");
  const weak = writer({ refuse: ["Que fait la femme de Gilles ?"] }), again = await writeListening(request, weak.call, "seed");
  assert.equal(weak.calls.filter((phase) => phase === "script").length, 1, "the script is never asked again for a question");
  assert.ok(again.questions.some(({ question: ask }) => ask === "Que propose Gilles à la fin ?"));
});

test("the script is asked for twice at most", async () => {
  const short = JSON.stringify({ ...script, turns: script.turns.slice(0, 2) });
  const once = writer({ scripts: [short, JSON.stringify(script)] });
  await writeListening(request, once.call, "s");
  assert.equal(once.calls.filter((phase) => phase === "script").length, 2);
  const never = writer({ scripts: [short] });
  await assert.rejects(writeListening(request, never.call, "s"), /n’a pas pu être écrit/u);
  assert.deepEqual(never.calls, ["script", "script"]);
});

test("a reading by ear mends a line, never teaches it to speak", () => {
  const change = (better: string) => applyFixes(script, [{ n: 7, better }]).turns[7].text;
  assert.equal(change("Ah mince. Bougez pas, j’écris à ma femme."), "Ah mince. Bougez pas, j’écris à ma femme.");
  assert.equal(change("Je vous remercie ; je vais immédiatement prévenir mon épouse afin de lui éviter cet achat."), LINES[7][1]);
  assert.equal(change("Gilles : Ah mince."), LINES[7][1]);
  assert.equal(applyFixes(script, [0, 1, 2, 3].map((n) => ({ n, better: "Oui, bonjour, je vous écoute." }))).turns[3].text, LINES[3][1], "three at most");
});

test("names for ids and silent people are put right here", () => {
  const tidy = tidyScript({ ...script, speakers: [...script.speakers, { ...script.speakers[0], id: "c", name: "Paul" }], turns: script.turns.map((turn) => ({ ...turn, who: turn.who === "b" ? "Gilles" : turn.who })) });
  assert.deepEqual(tidy.speakers.map(({ id }) => id), ["a", "b"]);
  assert.deepEqual(scriptFaults(tidy, request.words), []);
});

test("Astra by default; Luna when chosen, when the learner's limit is reached or their share would be touched", () => {
  const now = Date.parse("2026-12-24T20:00:00Z"), uses = (count: number, at = "2026-12-23T10:00:00Z") => Array.from({ length: count }, () => at);
  assert.deepEqual(pickWriter("speaking", RECOMMENDED, [], 58, now), { writer: "astra", reason: "chosen" });
  assert.equal(pickWriter("listening", RECOMMENDED, [], null, now).writer, "astra", "unknown limits stop nothing");
  assert.deepEqual(["listening", "speaking"].map((area) => pickWriter(area as "listening", { ...RECOMMENDED, speaking: "luna" }, [], 90, now).writer), ["astra", "luna"], "each has its own choice");
  assert.equal(pickWriter("speaking", RECOMMENDED, uses(15), 90, now).reason, "cap");
  assert.equal(pickWriter("speaking", { ...RECOMMENDED, cap: 40 }, uses(15), 90, now).writer, "astra", "the learner may raise it");
  assert.equal(pickWriter("speaking", RECOMMENDED, uses(15, "2026-12-10T10:00:00Z"), 90, now).writer, "astra", "an older week is over");
  assert.equal(pickWriter("speaking", RECOMMENDED, [], 19, now).reason, "allowance");
  assert.equal(pickWriter("speaking", { ...RECOMMENDED, keep: 0 }, [], 1, now).writer, "astra");
  assert.equal(isRecommended({ ...RECOMMENDED }), true);
  assert.equal(isRecommended({ ...RECOMMENDED, cap: 20 }), false);
  assert.deepEqual(readLimits({ rateLimits: { primary: { usedPercent: 33 }, secondary: { usedPercent: 43 } } }), { fiveHoursLeft: 67, weekLeft: 57 });
  assert.equal(readLimits({}), null);
});

test("only the script has the stronger model, at low", () => {
  assert.equal(codexModelFor("spoken-script"), "gpt-6.3-astra");
  assert.equal(codexReasoningFor("spoken-script"), "low");
  for (const task of ["atelier-writing", "atelier-check", "general"] as const) assert.doesNotMatch(codexModelFor(task), /astra/u);
});

test("news, dictations and other providers keep the old way", () => {
  const activity = (more: object) => ({ id: "x", skill: "listening", minutes: 50, cefrLevel: "B1", title: "Écouter", brief: {}, ...more }) as unknown as Activity;
  assert.equal(writesSpokenScript(activity({ listeningPresentation: "dialogue" }), "codex-cli"), true);
  assert.equal(writesSpokenScript(activity({ listeningPresentation: "argument" }), "codex-cli"), true);
  assert.equal(writesSpokenScript(activity({ listeningPresentation: "news" }), "codex-cli"), false);
  assert.equal(writesSpokenScript(activity({ listeningPresentation: "explainer", brief: undefined }), "codex-cli"), false, "a real source is checked");
  assert.equal(writesSpokenScript(activity({ listeningType: "dictation" }), "codex-cli"), false);
  assert.equal(writesSpokenScript(activity({}), "gemini"), false);
  assert.equal(scriptKind(activity({ listeningType: "chronology" })), "story");
  assert.equal(scriptKind(activity({ listeningPresentation: "argument", listeningType: "comparison" })), "voice");
  assert.ok(listeningSize(activity({})).words.min > listeningSize(activity({ minutes: 20 })).words.min);
});

test("what is written is an activity the app can play and correct", async () => {
  const written = await writeListening(request, writer().call, "seed"), activity = { id: "x", skill: "listening", minutes: 20, cefrLevel: "B1", title: "Écouter", listeningType: "chronology" } as unknown as Activity;
  const exercise = validateActivityExercise(listeningExercise({ ...written, order: [{ text: "Il appelle.", proof: LINES[1][1] }, { text: "Il apprend la règle.", proof: LINES[6][1] }, { text: "Il écrit à sa femme.", proof: "je lui écris tout de suite" }] }, activity), "listening");
  assert.equal(exercise.format, "listening");
  if (exercise.format !== "listening") return;
  assert.equal(exercise.questions.at(-1)?.task?.kind, "chronology");
  assert.equal(exercise.questions[0].evidence, "Non, pardon, en litres.", "the proof stays short");
  assert.equal(exercise.turns[7].emotion, "concerned");
});

test("the brief stays short: long lists of rules made the scripts worse", () => {
  assert.ok(SPOKEN_BRIEF.length < 2200, `${SPOKEN_BRIEF.length}`);
  assert.ok(scriptPrompt(request).length < 4500);
  assert.match(scriptPrompt({ ...request, dayWords: ["réduire"] }), /seulement s’ils viennent tout seuls/u);
});
