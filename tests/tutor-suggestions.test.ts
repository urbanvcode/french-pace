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
    assert.match(prompt, /\{"parts":\[\.\.\.\],"next":\{\.\.\.\}\}/);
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
