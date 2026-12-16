// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { runTutorTurn, type TutorTurnInput } from "../src/lib/server/tutor-turn";
import { readConversation, recentTurns } from "../src/lib/server/tutor-store";
import type { TutorPart } from "../src/lib/tutor/parts";
import { buildTutorPrompt } from "../src/lib/tutor/prompt";
import { asksTheLearner, fallbackNext, NEXT_LIMITS, nextFor, readNext, splitNext, stepMessage } from "../src/lib/tutor/suggestions";
import type { SnapshotSection } from "../src/lib/tutor/context";

const text = (value: string): TutorPart => ({ kind: "text", text: value });
const rule: TutorPart = { kind: "rule", title: "Bien que", lines: [{ use: "bien que + subjonctif", sample: "Bien qu’il pleuve." }] };
const asking = [text("Vous voulez travailler le subjonctif ou l’indicatif ?")];
const plan: SnapshotSection = {
  key: "plan",
  label: "Plan du jour",
  detail: "Rappel",
  text: "Reste à faire",
  starter: { id: "plan", skill: "grammar", group: "Dans votre plan", text: "Aidez-moi à préparer : le subjonctif" },
};

test("the model's steps are read, tidied and capped at three", () => {
  const next = readNext(
    {
      next: {
        steps: [
          { kind: "reply", text: "**Donnez-moi** un exemple.", intent: "example" },
          { kind: "reply", text: "Testez-moi.", intent: "quiz" },
          { kind: "reply", text: "Plus simple, s’il vous plaît.", intent: "simpler" },
          { kind: "reply", text: "Une quatrième.", intent: "deeper" },
        ],
      },
    },
    [rule],
  );
  assert.ok(next);
  assert.equal(next.steps.length, NEXT_LIMITS.steps);
  assert.deepEqual(next.steps[0], { kind: "reply", text: "« Donnez-moi » un exemple.", intent: "example" });
  assert.equal(next.source, "model");
});

test("an unknown intent becomes « other », and a step too long or empty is dropped", () => {
  const next = readNext(
    {
      next: {
        steps: [
          { kind: "reply", text: "Encore.", intent: "dance" },
          { kind: "reply", text: "x".repeat(NEXT_LIMITS.text + 1), intent: "quiz" },
          { kind: "reply", text: "   ", intent: "quiz" },
          { kind: "elsewhere", text: "Rien" },
        ],
      },
    },
    [rule],
  );
  assert.deepEqual(next?.steps, [{ kind: "reply", text: "Encore.", intent: "other" }]);
});

test("a step repeating the learner, another step, or a button already in the reply is dropped", () => {
  const parts: TutorPart[] = [rule, { kind: "actions", items: [{ type: "save-note", label: "Garder en note", text: "Bien que" }] }];
  const next = readNext(
    {
      next: {
        steps: [
          { kind: "reply", text: "Expliquez bien que.", intent: "explain" },
          { kind: "reply", text: "Testez-moi.", intent: "quiz" },
          { kind: "reply", text: "testez-moi.", intent: "quiz" },
          { kind: "action", action: { type: "save-note", label: "Garder en note", text: "Bien que" } },
        ],
      },
    },
    parts,
    { learnerText: "Expliquez bien que." },
  );
  assert.deepEqual(next?.steps, [{ kind: "reply", text: "Testez-moi.", intent: "quiz" }]);
});

test("an action step keeps to the four types and to links the server offered", () => {
  const value = {
    next: {
      steps: [
        { kind: "action", action: { type: "open-lesson", label: "Ouvrir", ref: "plan-1" } },
        { kind: "action", action: { type: "open-lesson", label: "Ailleurs", ref: "evil" } },
        { kind: "action", action: { type: "delete-everything", label: "Tout effacer" } },
        { kind: "action", action: { type: "add-to-plan", label: "Ajouter à mon plan", title: "Bien que", skill: "grammar" } },
      ],
    },
  };
  const next = readNext(value, [rule], { targets: { "plan-1": "/study/abc" } });
  assert.deepEqual(
    next?.steps.map((step) => (step.kind === "action" ? [step.action.type, "href" in step.action ? step.action.href : null] : null)),
    [
      ["open-lesson", "/study/abc"],
      ["add-to-plan", null],
    ],
  );
});

test("a link the model writes itself never survives: the server sets it", () => {
  const next = readNext(
    { next: { steps: [{ kind: "action", action: { type: "open-lesson", label: "Ouvrir", ref: "plan-1", href: "//evil.example" } }] } },
    [rule],
    { targets: { "plan-1": "/study/abc" } },
  );
  const step = next?.steps[0];
  assert.ok(step?.kind === "action" && step.action.type === "open-lesson");
  assert.equal(step.action.href, "/study/abc");
});

test("choices only when the reply ends on a question, never for a quiz, two to four of them", () => {
  const choices = ["Le subjonctif", "L’indicatif", "le subjonctif", "Les deux", "Aucun", "Un cinquième"];
  assert.deepEqual(readNext({ next: { choices } }, asking)?.choices, ["Le subjonctif", "L’indicatif", "Les deux", "Aucun"]);
  assert.equal(readNext({ next: { choices } }, [text("Voici la règle.")]), null);
  const quiz: TutorPart = { kind: "quiz", question: "Quel mot ?", options: ["a", "b"], answer: 0, why: "Parce que." };
  assert.equal(readNext({ next: { choices } }, [...asking, quiz]), null);
  // One lone answer isn't a choice.
  assert.equal(readNext({ next: { choices: ["Oui"] } }, asking), null);
  assert.equal(asksTheLearner([text("Vous préférez « bien que » ?")]), true);
  assert.equal(asksTheLearner([text("Voilà.")]), false);
});

test("nothing usable from the model: the fallback gives two or three steps from the reply, then the plan", () => {
  for (const value of [null, {}, { next: "rien" }, { next: { steps: [] } }]) {
    const next = nextFor(value, [rule], [plan]);
    assert.equal(next.source, "fallback");
    assert.ok(next.steps.length >= NEXT_LIMITS.minSteps && next.steps.length <= NEXT_LIMITS.steps);
    assert.deepEqual(next.choices, []);
  }
  const next = fallbackNext([rule], [plan]);
  assert.deepEqual(
    next.steps.map((step) => step.kind === "reply" && step.intent),
    ["quiz", "example", "plan"],
  );
  // With no plan, the general ones fill in.
  assert.equal(fallbackNext([text("Bonjour")]).steps.length, NEXT_LIMITS.steps);
});

test("one step from the model is topped up, keeping it first and its choices", () => {
  const next = nextFor(
    { next: { steps: [{ kind: "reply", text: "Encore un exemple.", intent: "example" }], choices: ["Oui", "Non"] } },
    asking,
  );
  assert.equal(next.source, "model");
  assert.equal(next.steps[0].kind === "reply" && next.steps[0].text, "Encore un exemple.");
  assert.ok(next.steps.length >= 2);
  assert.deepEqual(next.choices, ["Oui", "Non"]);
});

test("a step sends the learner's own words; an action is never turned into a message", () => {
  assert.equal(stepMessage({ kind: "reply", text: "Testez-moi.", intent: "quiz" }), "Testez-moi.");
  assert.equal(
    stepMessage({ kind: "action", action: { type: "add-to-plan", label: "Ajouter à mon plan", title: "Bien que" } }),
    null,
  );
});

test("the next steps are kept apart from the reply's parts", () => {
  const next = fallbackNext([rule]);
  const { parts, next: found } = splitNext([rule, next]);
  assert.deepEqual(parts, [rule]);
  assert.equal(found, next);
});

test("the prompt asks for the next steps in the same object, in both forms", () => {
  for (const form of ["full", "mini"] as const) {
    const prompt = buildTutorPrompt({ form, level: "B1", frenchOnly: true, history: [], message: "Bonjour" });
    assert.ok(prompt.includes('{"parts":[...],"next":{"steps":[...],"choices":[...]}}'));
    assert.match(prompt, /"steps" : 2 ou 3/);
    assert.match(prompt, /"choices"/);
  }
});

const input = (over: Partial<TutorTurnInput> = {}): TutorTurnInput =>
  ({
    provider: "codex-cli",
    form: "full",
    level: "B2",
    frenchOnly: true,
    turnId: crypto.randomUUID(),
    text: "Bonjour",
    exclude: ["plan", "mistakes", "words", "writing"],
    ...over,
  }) as TutorTurnInput;

beforeEach(async () => {
  await db.tutorMessage.deleteMany();
  await db.tutorConversation.deleteMany();
});

test("a turn saves its next steps with the reply in one model call, and returns them", async () => {
  let calls = 0;
  const reply = await runTutorTurn(input(), async () => {
    calls++;
    return JSON.stringify({
      parts: [{ kind: "text", text: "Bonjour ! On commence par quoi ?" }],
      next: {
        steps: [
          { kind: "reply", text: "Testez-moi.", intent: "quiz" },
          { kind: "reply", text: "Un exemple.", intent: "example" },
        ],
        choices: ["La grammaire", "Le vocabulaire"],
      },
    });
  });
  assert.equal(calls, 1);
  assert.equal(reply.tutor.next?.source, "model");
  assert.deepEqual(reply.tutor.next?.choices, ["La grammaire", "Le vocabulaire"]);
  // The parts stay what they were: the steps never enter the text the next prompt reads.
  assert.deepEqual(reply.tutor.parts, [{ kind: "text", text: "Bonjour ! On commence par quoi ?" }]);
  const saved = await db.tutorMessage.findFirstOrThrow({ where: { role: "tutor" } });
  assert.doesNotMatch(saved.text, /Testez-moi|La grammaire/);
  const reread = await readConversation(reply.conversationId);
  assert.deepEqual(reread?.messages.at(-1)?.next, reply.tutor.next);
  const history = await recentTurns(reply.conversationId, 8);
  assert.doesNotMatch(JSON.stringify(history), /Testez-moi|La grammaire/);
});

test("a turn whose model sends no next steps still gets them, from the fallback, with no second call", async () => {
  let calls = 0;
  const reply = await runTutorTurn(input(), async () => (calls++, JSON.stringify({ parts: [rule] })));
  assert.equal(calls, 1);
  assert.equal(reply.tutor.next?.source, "fallback");
  assert.ok((reply.tutor.next?.steps.length ?? 0) >= 2);
});

/* The new reply pieces (11 Nov): word order, matching pairs, conjugation, role-play, and the depth. */
import { readReply, replyToText } from "../src/lib/tutor/parts";
import { replyLimits } from "../src/lib/tutor/prompt";
import { shuffled } from "../src/lib/tutor/shuffle";
import { splitForm, stemOf } from "../src/lib/tutor/conjugation";
import { readTitle } from "../src/lib/tutor/request";

const limits = { maxParts: 8, learnerText: "Bonjour" };

test("word order, matching, conjugation and a scene are read; broken ones are dropped, not the reply", () => {
  const { parts, dropped } = readReply(
    {
      parts: [
        { kind: "text", text: "On s'entraîne." },
        { kind: "order", prompt: "Dans l'ordre.", words: ["Je", "ne", "sais", "pas"] },
        { kind: "order", prompt: "Rien à faire.", words: ["la", "la", "la"] },
        { kind: "match", prompt: "Associez.", pairs: [["je", "vais"], ["tu", "vas"], ["il", "va"]] },
        { kind: "match", prompt: "Deux fois le même.", pairs: [["je", "vais"], ["je", "vas"], ["il", "va"]] },
        { kind: "conjugation", verb: "aller", tenses: [{ tense: "présent", forms: ["je vais", "tu vas", "il va", "nous allons", "vous allez", "ils vont"] }] },
        { kind: "conjugation", verb: "être", tenses: [{ tense: "présent", forms: ["je suis", "tu es"] }] },
        { kind: "scene", title: "À la gare", character: "Le guichetier", line: "Bonjour, où allez-vous ?" },
      ],
    },
    limits,
  );
  assert.deepEqual(parts.map((part) => part.kind), ["text", "order", "match", "conjugation", "scene"]);
  assert.deepEqual(dropped.map((item) => item.kind), ["order", "match", "conjugation"]);
  const plain = replyToText(parts);
  assert.match(plain, /Conjugaison de aller/);
  assert.match(plain, /Le guichetier : Bonjour/);
});

test("a scene offers the learner's lines as choices even without a question mark", () => {
  const scene: TutorPart = { kind: "scene", title: "À la gare", character: "Le guichetier", line: "Bonjour." };
  const next = readNext({ next: { choices: ["Un billet pour Lyon.", "Bonjour monsieur."] } }, [scene]);
  assert.deepEqual(next?.choices, ["Un billet pour Lyon.", "Bonjour monsieur."]);
});

test("the shuffle is stable for the same words and never the right order", () => {
  for (const words of [["a", "b"], ["Je", "ne", "sais", "pas"], ["un", "deux", "trois", "quatre", "cinq", "six"]]) {
    const first = shuffled(words, (word) => word);
    assert.deepEqual(shuffled(words, (word) => word), first);
    assert.notDeepEqual(first, words.map((_, index) => index));
    assert.deepEqual([...first].sort((a, b) => a - b), words.map((_, index) => index));
  }
});

test("Rapide, Normal and Détaillé set the reply's room; normal is the form's own", () => {
  assert.deepEqual(replyLimits("full"), { maxParts: 8, words: 220 });
  assert.deepEqual(replyLimits("full", "fast"), { maxParts: 3, words: 80 });
  assert.deepEqual(replyLimits("full", "detailed"), { maxParts: 12, words: 450 });
  assert.ok(replyLimits("mini", "detailed").maxParts < replyLimits("full", "detailed").maxParts);
  const fast = buildTutorPrompt({ form: "full", depth: "fast", level: "B1", frenchOnly: true, history: [], message: "Bonjour" });
  const detailed = buildTutorPrompt({ form: "full", depth: "detailed", level: "B1", frenchOnly: true, history: [], message: "Bonjour" });
  assert.match(fast, /Mode rapide/);
  assert.match(detailed, /Mode détaillé/);
  assert.match(detailed, /450 mots/);
});

test("a detailed turn may keep more parts than a normal one", async () => {
  const many = Array.from({ length: 11 }, (_, index) => ({ kind: "text", text: `Partie ${index + 1}.` }));
  const call = async () => JSON.stringify({ parts: many });
  const normal = await runTutorTurn(input(), call);
  const detailed = await runTutorTurn(input({ depth: "detailed" }), call);
  assert.equal(normal.tutor.parts.length, 8);
  assert.equal(detailed.tutor.parts.length, 11);
});

test("in a scene, lines written as steps become choices, and a step repeating a choice goes", () => {
  const scene: TutorPart = { kind: "scene", title: "Au restaurant", character: "Le serveur", line: "Bonsoir !" };
  const lines = ["Une table pour deux.", "Avez-vous de la place ?", "Je voudrais réserver."];
  const moved = nextFor({ next: { steps: lines.map((text) => ({ kind: "reply", text, intent: "other" })) } }, [scene]);
  assert.deepEqual(moved.choices, lines);
  assert.ok(moved.steps.every((step) => step.kind !== "reply" || !lines.includes(step.text)));
  const both = nextFor(
    { next: { steps: lines.map((text) => ({ kind: "reply", text, intent: "other" })), choices: lines } },
    [scene],
  );
  assert.deepEqual(both.choices, lines);
  assert.ok(both.steps.every((step) => step.kind !== "reply" || !lines.includes(step.text)));
  assert.ok(both.steps.length >= 2);
});

test("a conjugated form shows its pronoun, its auxiliary, and in colour what changes", () => {
  assert.equal(stemOf("arriver"), "arriv");
  assert.equal(stemOf("se lever"), "lev");
  assert.equal(stemOf("finir"), "fin");
  assert.deepEqual(splitForm("je suis arrivé(e)", "arriv"), { pronoun: "je", helper: "suis", stem: "arriv", ending: "é(e)", irregular: false });
  assert.deepEqual(splitForm("nous allons", stemOf("aller")), { pronoun: "nous", helper: "", stem: "all", ending: "ons", irregular: false });
  assert.deepEqual(splitForm("je vais", stemOf("aller")), { pronoun: "je", helper: "", stem: "", ending: "vais", irregular: true });
  assert.deepEqual(splitForm("j’irai", stemOf("aller")), { pronoun: "j’", helper: "", stem: "", ending: "irai", irregular: true });
  assert.deepEqual(splitForm("que tu finisses", "fin"), { pronoun: "que tu", helper: "", stem: "fin", ending: "isses", irregular: false });
  assert.equal(splitForm("il/elle se lève", "lev").helper, "se");
});

test("rephrase, formula, outline, error hunt, registers, word family and dictation are read; broken ones dropped", () => {
  const { parts, dropped } = readReply(
    {
      parts: [
        { kind: "rephrase", french: "Comment conjuguer ce verbe ?" },
        { kind: "formula", title: "L'hypothèse", blocks: ["Si", "+ imparfait", ", + conditionnel"], example: ["Si", "j'avais le temps", ", je voyagerais."] },
        { kind: "formula", title: "Bancale", blocks: ["Si", "+ imparfait"], example: ["Si"] },
        { kind: "outline", title: "Lettre", steps: [{ label: "Appel", phrases: ["Madame, Monsieur,"] }, { label: "Objet", phrases: ["Je vous écris au sujet de…"] }] },
        { kind: "spot", sentence: "Nous avons regardé un film très intéressante.", wrong: "intéressante", options: ["intéressant", "intéressants"], answer: 0, why: "Film est masculin." },
        { kind: "spot", sentence: "Une phrase juste.", wrong: "absent", options: ["a", "b"], answer: 0, why: "…" },
        { kind: "spot", sentence: "Un film intéressante.", wrong: "intéressante", options: ["intéressante", "intéressant"], answer: 0, why: "…" },
        { kind: "register", familiar: "T'as vu ?", standard: "Tu as vu ?", formal: "Avez-vous vu ?" },
        { kind: "family", root: "vendre", members: [{ word: "la vente", grammar: "nom féminin" }, { word: "le vendeur", grammar: "nom masculin" }] },
        { kind: "dictation", sentence: "Nous partirons demain matin." },
      ],
    },
    { maxParts: 12, learnerText: "how to conjugate?" },
  );
  assert.deepEqual(parts.map((part) => part.kind), ["rephrase", "formula", "outline", "spot", "register", "family", "dictation"]);
  assert.deepEqual(dropped.map((item) => item.kind), ["formula", "spot", "spot"]);
  const plain = replyToText(parts);
  assert.match(plain, /En français : Comment conjuguer ce verbe/);
  assert.match(plain, /Si \+ \+ imparfait/);
});

test("the prompt asks for the French box for English and for « how do you say », in both language settings", () => {
  for (const frenchOnly of [true, false]) {
    const prompt = buildTutorPrompt({ form: "full", level: "B1", frenchOnly, history: [], message: "how do you say I miss you?" });
    assert.match(prompt, /« Comment dit-on… », « quel est le mot pour… » ou un message dans une autre langue appelle "rephrase"/);
  }
});

test("a new conversation takes the tutor's short French title, from the same call", async () => {
  assert.equal(readTitle({ title: "« le subjonctif après bien que »." }), "Le subjonctif après bien que");
  assert.equal(readTitle({ title: "**Ok**" }), null);
  assert.equal(readTitle({ title: "x".repeat(61) }), null);
  assert.equal(readTitle({}), null);
  let prompts: string[] = [];
  const reply = await runTutorTurn(input({ text: "start a conversation" }), async (prompt) => {
    prompts.push(prompt);
    return JSON.stringify({ parts: [{ kind: "text", text: "Bonjour !" }], title: "Premiers pas ensemble" });
  });
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /Premier message de la conversation/);
  assert.equal(reply.title, "Premiers pas ensemble");
  // Later turns ask for no title and never rename the conversation.
  prompts = [];
  const second = await runTutorTurn({ ...input({ text: "Et ensuite ?" }), conversationId: reply.conversationId }, async (prompt) => {
    prompts.push(prompt);
    return JSON.stringify({ parts: [{ kind: "text", text: "Ensuite…" }], title: "Autre chose" });
  });
  assert.doesNotMatch(prompts[0], /Premier message de la conversation/);
  assert.equal(second.title, "Premiers pas ensemble");
  // No title from the model: the first message, as before.
  const plain = await runTutorTurn(input({ text: "how do you say hello" }), async () => JSON.stringify({ parts: [{ kind: "text", text: "Bonjour." }] }));
  assert.equal(plain.title, "how do you say hello");
});

test("with no title from the tutor, a message in English is named by its French version", async () => {
  const reply = await runTutorTurn(input({ text: "give me conjugation for 4 verbs" }), async () =>
    JSON.stringify({ parts: [{ kind: "rephrase", french: "Donnez-moi la conjugaison de quatre verbes." }, { kind: "text", text: "Voici." }] }),
  );
  assert.equal(reply.title, "Donnez-moi la conjugaison de quatre verbes");
});
