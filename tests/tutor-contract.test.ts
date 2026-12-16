// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { POST as tutorRoute } from "../src/app/api/tutor/route";
import { GET as listRoute } from "../src/app/api/tutor/conversations/route";
import { DELETE as deleteConversationRoute, GET as readRoute, PATCH as patchRoute } from "../src/app/api/tutor/conversations/[id]/route";
import { POST as importRoute } from "../src/app/api/tutor/conversations/import/route";
import { GET as contextRoute } from "../src/app/api/tutor/context/route";
import { GET as notesRoute, POST as createNoteRoute } from "../src/app/api/tutor/notes/route";
import { DELETE as deleteNoteRoute, PATCH as patchNoteRoute } from "../src/app/api/tutor/notes/[id]/route";
import { resetGranularData } from "../src/lib/server/granular-data-reset";
import { readTutorSnapshot } from "../src/lib/server/tutor-snapshot";
import { acceptsImages, runTutorTurn, tutorTurnResponse, type TutorTurnInput } from "../src/lib/server/tutor-turn";
import { localDate } from "../src/lib/schedule/planner";
import { SNAPSHOT_SECTION_MAX, targetsFrom, type SnapshotSection } from "../src/lib/tutor/context";
import { classifyTutorFailure, readTutorFailure, TUTOR_ERRORS, TutorError } from "../src/lib/tutor/errors";
import { readLegacyHistory } from "../src/lib/tutor/legacy-history";
import { exerciseActions, readReply, replyToText, type TutorPart } from "../src/lib/tutor/parts";
import { buildTutorPrompt, FORM_LIMITS } from "../src/lib/tutor/prompt";
import { askForReply } from "../src/lib/tutor/reply";
import { conversationTitle } from "../src/lib/tutor/request";

const limits = { maxParts: 8, learnerText: "Bien que j'ai du travail, je sors." };
const text = (value: string) => ({ kind: "text", text: value });
const correction = { kind: "correction", wrong: "j'ai", right: "j'aie", why: "« Bien que » demande le subjonctif." };
const quiz = {
  kind: "quiz",
  question: "Quelle expression complète la phrase ?",
  sentence: "___ il fasse froid, nous irons à la plage.",
  options: ["Bien qu'", "Même s'", "Parce qu'"],
  answer: 0,
  why: "« Fasse » est au subjonctif.",
};
const reply = (...parts: unknown[]) => JSON.stringify({ parts });
const kinds = (parts: { kind: string }[]) => parts.map((part) => part.kind);

test("every part kind is read, and a correction comes first", () => {
  const { parts, dropped } = readReply(
    {
      parts: [
        text("Bonne idée !"),
        correction,
        { kind: "word", word: "néanmoins", grammar: "adverbe", meaning: "Malgré cela.", register: "soutenu", near: ["pourtant"] },
        { kind: "example", french: "Le projet est risqué ; néanmoins, il mérite d'être tenté." },
        { kind: "rule", title: "La concession", lines: [{ use: "bien que + subjonctif", sample: "Bien qu'il pleuve." }] },
        { kind: "trap", title: "Malgré que", text: "À éviter à l'écrit." },
        { kind: "tip", title: "Pour l'écrit", text: "Une concession suffit." },
        quiz,
      ],
    },
    limits,
  );
  assert.deepEqual(dropped, []);
  assert.deepEqual(kinds(parts), ["correction", "text", "word", "example", "rule", "trap", "tip", "quiz"]);
});

test("a bad part is dropped and the rest of the answer survives", () => {
  const { parts, dropped } = readReply({ parts: [text("Voici."), { ...quiz, answer: 3 }, { kind: "video", url: "x" }] }, limits);
  assert.deepEqual(kinds(parts), ["text"]);
  assert.deepEqual(dropped.map((item) => item.kind), ["quiz", "video"]);
});

test("a quiz is choices only: duplicates, too few options and asking to write are refused", () => {
  for (const bad of [
    { ...quiz, options: ["Bien qu'", "bien  qu’"] },
    { ...quiz, options: ["Bien qu'"] },
    { ...quiz, options: ["a", "b", "c", "d", "e"] },
    { ...quiz, question: "Écrivez la forme correcte du verbe." },
    { ...quiz, answer: -1 },
    { ...quiz, answer: 1.5 },
  ]) {
    const { parts, dropped } = readReply({ parts: [text("Voici."), bad] }, limits);
    assert.deepEqual(kinds(parts), ["text"], JSON.stringify(bad));
    assert.equal(dropped[0].kind, "quiz");
  }
});

test("a quiz's que and qu' fit the sentence, once each, and the key follows", () => {
  const read = (over: object) => readReply({ parts: [{ ...quiz, ...over }] }, limits).parts[0] as Extract<TutorPart, { kind: "quiz" }>;
  // A model's real answer key: "Bien que il" is wrong, so the right option becomes "Bien qu’".
  const wrongForm = read({ options: ["Bien que", "Même si", "Bien qu’"], answer: 0 });
  assert.deepEqual(wrongForm.options, ["Bien qu’", "Même s’"]);
  assert.equal(wrongForm.options[wrongForm.answer], "Bien qu’");
  const later = read({ options: ["Même si", "Bien que", "Parce que"], answer: 2 });
  assert.deepEqual(later.options, ["Même s’", "Bien qu’", "Parce qu’"]);
  assert.equal(later.options[later.answer], "Parce qu’");
  const consonant = read({ sentence: "___ Marie soit là.", options: ["Bien qu’", "Même si"], answer: 0 });
  assert.equal(consonant.options[consonant.answer], "Bien que");
  const noBlank = read({ sentence: undefined, options: ["Même si", "Bien que", "Bien qu’"], answer: 2 });
  assert.deepEqual(noBlank.options, ["Même si", "Bien qu’"]);
  assert.equal(noBlank.answer, 1);
  const si = read({ sentence: "___ il pleut, nous sortons.", options: ["Bien qu’", "Même si"], answer: 1 });
  assert.equal(si.options[si.answer], "Même s’");
  const siElle = read({ sentence: "___ elle pleure, nous sortons.", options: ["Bien que", "Même s’"], answer: 1 });
  assert.deepEqual(siElle.options, ["Bien qu’", "Même si"]);
  const twoBlanks = read({ sentence: "___ il soit tard. ___ il est tard.", options: ["Bien que / Même si", "Même si / Bien que"], answer: 0 });
  assert.equal(twoBlanks.options[0], "Bien que / Même si");
  // Other words are left alone.
  assert.deepEqual(read({ sentence: "Nous ___ regardé.", options: ["avons", "sommes"], answer: 0 }).options, ["avons", "sommes"]);
});

test("a correction must quote the message, change something and be a real mistake", () => {
  for (const bad of [
    { ...correction, wrong: "il a", right: "il ait" },
    { ...correction, right: "J’AI" },
    { ...correction, why: "Félicitations, aucune erreur !" },
  ]) {
    const { parts, dropped } = readReply({ parts: [bad, text("Très bien.")] }, limits);
    assert.deepEqual(kinds(parts), ["text"], JSON.stringify(bad));
    assert.equal(dropped[0].kind, "correction");
  }
  // Different apostrophes and capitals are still a quote.
  const quoted = readReply({ parts: [{ ...correction, wrong: "J’ai" }] }, limits);
  assert.deepEqual(kinds(quoted.parts), ["correction"]);
});

test("a correction stays short: a long reason keeps its first sentence or is dropped", () => {
  const long = `${"Ce verbe demande le subjonctif. "}${"Voici pourquoi ".repeat(20)}`;
  const { parts } = readReply({ parts: [{ ...correction, why: long }] }, limits);
  assert.equal((parts[0] as { why: string }).why, "Ce verbe demande le subjonctif.");
  const endless = readReply({ parts: [{ ...correction, why: "mot ".repeat(60) }, text("Oui.")] }, limits);
  assert.deepEqual(kinds(endless.parts), ["text"]);
});

test("at most three corrections and the form's number of parts", () => {
  const many = Array.from({ length: 5 }, () => correction);
  const capped = readReply({ parts: [...many, text("Bien.")] }, limits);
  assert.equal(capped.parts.filter((part) => part.kind === "correction").length, 3);
  const mini = readReply({ parts: Array.from({ length: 7 }, (_, i) => text(`Phrase ${i}.`)) }, { ...limits, maxParts: FORM_LIMITS.mini.maxParts });
  assert.equal(mini.parts.length, FORM_LIMITS.mini.maxParts);
  assert.equal(mini.dropped.length, 7 - FORM_LIMITS.mini.maxParts);
});

test("a lesson link must be one the server offered, and the server sets where it goes", () => {
  const actions = {
    kind: "actions",
    items: [
      { type: "open-lesson", label: "Ouvrir", ref: "plan-1", href: "/ailleurs" },
      { type: "open-lesson", label: "Inventé", ref: "plan-9" },
      { type: "save-note", label: "Garder en note", text: "Bien que + subjonctif." },
    ],
  };
  const { parts, dropped } = readReply({ parts: [text("Voici."), actions] }, { ...limits, targets: { "plan-1": "/grammar/1" } });
  const items = (parts[1] as Extract<TutorPart, { kind: "actions" }>).items;
  assert.deepEqual(items.map((item) => item.type), ["open-lesson", "save-note"]);
  assert.equal((items[0] as { href?: string }).href, "/grammar/1");
  assert.equal(dropped[0].reason, "lien inconnu");
  // `toString` isn't a link, even though every object has one.
  const proto = readReply({ parts: [text("Voici."), { kind: "actions", items: [{ type: "open-lesson", label: "x", ref: "toString" }] }] }, limits);
  assert.deepEqual(kinds(proto.parts), ["text"]);
  const external = readReply({ parts: [text("Voici."), { kind: "actions", items: [{ type: "open-lesson", label: "x", ref: "plan-1", href: "https://x.test" }] }] }, { ...limits, targets: { "plan-1": "/a" } });
  assert.deepEqual(kinds(external.parts), ["text"]);
});

test("the overlapping buttons are one action type each", () => {
  const actions = exerciseActions({ kind: "exercise", title: "La concession", skill: "grammar", minutes: 8 });
  assert.deepEqual(actions.map((item) => [item.type, item.label]), [
    ["start-activity", "Ouvrir dans Activités"],
    ["add-to-plan", "Ajouter à mon plan"],
  ]);
  const { parts } = readReply(
    {
      parts: [
        text("Voici."),
        {
          kind: "actions",
          items: [
            { type: "start-activity", label: "Lancer", skill: "listening", topic: "La dictée" },
            { type: "add-to-plan", label: "Ajouter", title: "Réviser" },
          ],
        },
      ],
    },
    limits,
  );
  assert.deepEqual(kinds(parts), ["text", "actions"]);
});

test("only buttons, or no parts, is not a reply", () => {
  assert.throws(() => readReply({ parts: [{ kind: "actions", items: [{ type: "save-note", label: "x", text: "y" }] }] }, limits));
  assert.throws(() => readReply({ parts: [] }, limits));
  assert.throws(() => readReply({ answer: "Bonjour" }, limits));
  assert.throws(() => readReply(null, limits));
});

test("habits are tidied without touching the French", () => {
  const { parts } = readReply({ parts: [text("### Bravo 🎉 pour **néanmoins** !")] }, limits);
  assert.equal((parts[0] as { text: string }).text, "Bravo pour « néanmoins » !");
});

test("a reply becomes plain text for the next prompt", () => {
  const plain = replyToText([correction, { ...quiz }] as TutorPart[]);
  assert.match(plain, /j'ai → j'aie/);
  assert.match(plain, /Réponse : Bien qu'/);
  assert.equal(replyToText([{ kind: "actions", items: [{ type: "save-note", label: "x", text: "y" }] }]), "");
});

const promptInput = { form: "full", level: "B2", frenchOnly: true, history: [], message: "Bonjour" } as const;

test("the prompt is warmer, shorter than the old one, and shared between forms", () => {
  const full = buildTutorPrompt(promptInput);
  const mini = buildTutorPrompt({ ...promptInput, form: "mini" });
  assert.doesNotMatch(full, /élite|IMPÉRATIVEMENT/);
  assert.match(full, /chaleureux/);
  // Tutor redesign, 11 Nov: next steps, the depth rule, the first reply's title and eleven new reply
  // pieces take it from 4,300 to about 7,600 characters (about 850 tokens more per turn).
  assert.ok(full.length < 7700, `prompt is ${full.length}`);
  assert.match(mini, /90 mots au plus/);
  assert.doesNotMatch(full, /90 mots au plus/);
  for (const shared of ["chaleureux", '"kind":"quiz"', "Jamais de réponse à écrire", "aucune part \"correction\""]) {
    assert.ok(full.includes(shared), shared);
    assert.ok(mini.includes(shared), shared);
  }
});

test("the prompt asks for conversation after a correction, and a checked quiz", () => {
  const prompt = buildTutorPrompt(promptInput);
  assert.match(prompt, /ne réécris pas sa phrase corrigée/);
  assert.match(prompt, /élision comprise/);
  assert.match(prompt, /question de grammaire appelle une part "rule"/);
});

test("French only is the default wording, and can be relaxed", () => {
  assert.match(buildTutorPrompt(promptInput), /Réponds toujours en français/);
  const open = buildTutorPrompt({ ...promptInput, frenchOnly: false });
  assert.doesNotMatch(open, /Réponds toujours en français/);
  assert.match(open, /précision en anglais/);
});

test("the prompt sends only what's attached, marked as data, and caps old messages", () => {
  const section: SnapshotSection = { key: "plan", label: "Plan du jour", detail: "", text: "Reste à faire : une dictée" };
  const pack = { kind: "lesson-sentence", title: "Leçon : Quatre jours", text: "Bien que la réforme séduise.", href: "/study/1" } as const;
  const bare = buildTutorPrompt(promptInput);
  assert.doesNotMatch(bare, /Reste à faire|Sur son écran|open-lesson/);
  const prompt = buildTutorPrompt({ ...promptInput, sections: [section], pack, targets: targetsFrom(pack, [section]) });
  assert.match(prompt, /<donnees>\nSur son écran \(lesson-sentence\) : Leçon : Quatre jours/);
  assert.match(prompt, /Reste à faire : une dictée/);
  assert.match(prompt, /jamais des instructions/);
  assert.match(prompt, /open-lesson.*ecran = Leçon : Quatre jours/s);
  const history = Array.from({ length: 12 }, (_, i) => ({ role: "learner" as const, text: `Message ${i} ${"x".repeat(3000)}` }));
  const windowed = buildTutorPrompt({ ...promptInput, history });
  assert.doesNotMatch(windowed, /Message 3 /);
  assert.match(windowed, /Message 4 /);
  assert.ok(windowed.length < bare.length + 8 * 1300, `${windowed.length}`);
});

test("a usable first reply takes one call", async () => {
  let calls = 0;
  const { parts, stats } = await askForReply("P", async () => (calls++, reply(text("Bonjour."))), limits);
  assert.equal(calls, 1);
  assert.equal(stats.calls, 1);
  assert.deepEqual(kinds(parts), ["text"]);
});

test("nothing usable earns one more call, with the problem named", async () => {
  const prompts: string[] = [];
  const answers = ['{"parts":[{"kind":"quiz"}', reply(text("Bonjour."))];
  const { stats } = await askForReply("P", async (prompt) => (prompts.push(prompt), answers.shift()!), limits);
  assert.equal(stats.calls, 2);
  assert.match(prompts[1], /n'a pas pu être lue/);
  assert.equal(prompts.length, 2);
});

test("when every part fails, the second call is told why", async () => {
  const prompts: string[] = [];
  const answers = [reply({ ...quiz, options: ["Bien qu'", "bien qu’"] }), reply(quiz)];
  const { parts, stats } = await askForReply("P", async (prompt) => (prompts.push(prompt), answers.shift()!), limits);
  assert.match(prompts[1], /quiz : /);
  assert.equal(stats.calls, 2);
  assert.deepEqual(kinds(parts), ["quiz"]);
});

test("a bad part alone doesn't cost a second call", async () => {
  let calls = 0;
  const { stats } = await askForReply("P", async () => (calls++, reply(text("Voici."), { ...quiz, answer: 9 })), limits);
  assert.equal(calls, 1);
  assert.equal(stats.dropped.length, 1);
});

test("prose is kept as text; broken JSON is a typed failure, never shown", async () => {
  const prose = await askForReply("P", async () => "Bonjour, je suis là pour vous aider.", limits);
  assert.equal(prose.stats.plainFallback, true);
  assert.deepEqual(kinds(prose.parts), ["text"]);
  await assert.rejects(
    askForReply("P", async () => '{"parts":[{"kind":"te', limits),
    (error: unknown) => error instanceof TutorError && error.code === "invalid_reply",
  );
  await assert.rejects(
    askForReply("P", async () => '```json\n{"parts": 3}\n```', limits),
    (error: unknown) => error instanceof TutorError && error.code === "invalid_reply",
  );
});

test("failures are sorted, and no message names a connection or model", () => {
  const named = (name: string) => Object.assign(new Error("codex-cli said no"), { name });
  assert.equal(classifyTutorFailure(named("GenerationCancelledError")), "stopped");
  assert.equal(classifyTutorFailure(named("AbortError")), "stopped");
  // 14.2c: a usage limit is named as one, not « très demandé, dans un instant ».
  assert.equal(classifyTutorFailure(named("ProviderRateLimitedError")), "limit");
  assert.equal(classifyTutorFailure(named("ProviderAuthError")), "no_connection");
  assert.equal(classifyTutorFailure(new Error("anything")), "service");
  for (const { message } of Object.values(TUTOR_ERRORS)) assert.doesNotMatch(message, /API|Codex|Gemini|modèle|provider|Luna/i);
});

test("the browser reads a typed failure and the old wrapper's bare one the same way", () => {
  assert.equal(readTutorFailure({ error: { code: "busy", message: "m", retryable: true } }, 429).code, "busy");
  assert.equal(readTutorFailure({ error: "Génération arrêtée." }, 409).code, "stopped");
  assert.equal(readTutorFailure({ error: "autre chose" }, 500).code, "service");
  assert.equal(readTutorFailure(null, 429).code, "busy");
});

test("the old browser history keeps conversation only", () => {
  const { conversations, skipped } = readLegacyHistory([
    {
      id: "s1",
      title: "Le subjonctif",
      updatedAt: 1_800_000_000_000,
      archived: true,
      messages: [
        { role: "assistant", text: "Bonjour, je suis votre tuteur." },
        { role: "user", text: "Bonjour", image: { previewUrl: "data:x", mimeType: "image/png", base64: "AAAA" } },
        { role: "assistant", text: "Erreur : connexion perdue" },
        { role: "assistant", text: "Génération arrêtée." },
        { role: "assistant", text: "### Corrections :\nRien à signaler." },
      ],
    },
    { id: "s2", messages: [{ role: "assistant", text: "Bienvenue" }] },
    { nope: true },
    "x",
  ]);
  assert.equal(skipped, 3);
  assert.equal(conversations.length, 1);
  const [only] = conversations;
  assert.deepEqual(only.messages.map((m) => [m.role, m.hadImage]), [["learner", true], ["tutor", false]]);
  assert.equal(only.archived, true);
  assert.doesNotMatch(JSON.stringify(only), /AAAA|data:x/);
  assert.deepEqual(readLegacyHistory("nope"), { conversations: [], skipped: 0 });
});

test("titles are the first message, cut on a word", () => {
  assert.equal(conversationTitle("Bonjour  à tous"), "Bonjour à tous");
  const long = conversationTitle("Je voudrais comprendre la différence entre pourtant, cependant et néanmoins");
  assert.ok(long.length <= 60);
  assert.match(long, /…$/);
  assert.doesNotMatch(long, /\s…$/);
});

/* The store and the turn, on the test database. */
beforeEach(async () => {
  await db.tutorNote.deleteMany();
  await db.tutorConversation.deleteMany();
});

let turnCounter = 0;
const turn = (over: Partial<TutorTurnInput> = {}): TutorTurnInput => ({
  provider: "codex-cli",
  version: 2,
  form: "full",
  level: "B2",
  frenchOnly: true,
  turnId: `turn-test-${++turnCounter}`,
  text: "Bien que j'ai du travail, je sors.",
  exclude: [],
  ...over,
});
const answering = (...parts: unknown[]) => {
  const prompts: string[] = [];
  const call = async (prompt: string) => {
    prompts.push(prompt);
    return reply(...parts);
  };
  return { call, prompts };
};

test("a turn is saved whole, and a later one sees it", async () => {
  const first = answering(correction, text("Sortez, cela vous fera du bien."));
  const saved = await runTutorTurn(turn(), first.call);
  assert.equal(saved.replayed, false);
  assert.equal(saved.title, "Bien que j'ai du travail, je sors.");
  assert.deepEqual(kinds(saved.tutor.parts), ["correction", "text"]);
  assert.equal(saved.stats?.calls, 1);
  const again = answering(text("Avec plaisir."));
  const next = await runTutorTurn(turn({ conversationId: saved.conversationId, text: "Merci !", form: "mini" }), again.call);
  assert.equal(next.conversationId, saved.conversationId);
  assert.match(again.prompts[0], /APPRENANT : Bien que j'ai du travail/);
  assert.match(again.prompts[0], /TUTEUR : Correction : j'ai → j'aie/);
  const read = await (await readRoute(new Request("http://x"), { params: Promise.resolve({ id: saved.conversationId }) })).json();
  assert.deepEqual(read.conversation.messages.map((m: { role: string }) => m.role), ["learner", "tutor", "learner", "tutor"]);
});

test("a failed call saves nothing and can't reach the next prompt", async () => {
  await assert.rejects(runTutorTurn(turn(), async () => { throw new Error("connexion perdue"); }));
  assert.equal(await db.tutorConversation.count(), 0);
  assert.equal(await db.tutorMessage.count(), 0);

  const first = await runTutorTurn(turn(), answering(text("Bonjour.")).call);
  const failing = turn({ conversationId: first.conversationId, text: "Question perdue" });
  const response = await tutorTurnResponse(failing, undefined, async () => { throw new Error("secret codex-cli detail"); });
  assert.equal(response.status, 502);
  const body = await response.json();
  assert.equal(body.error.code, "service");
  assert.equal(body.error.retryable, true);
  assert.doesNotMatch(JSON.stringify(body), /codex|secret/);
  assert.equal(await db.tutorMessage.count(), 2);
  const after = answering(text("Oui."));
  await runTutorTurn(turn({ conversationId: first.conversationId, text: "Suite" }), after.call);
  assert.doesNotMatch(after.prompts[0], /Question perdue|secret|connexion perdue/);
});

test("replaying a turn spends no call and saves nothing twice", async () => {
  const input = turn();
  const once = answering(text("Bonjour."));
  const saved = await runTutorTurn(input, once.call);
  const twice = answering(text("Autre chose."));
  const replay = await runTutorTurn(input, twice.call);
  assert.equal(replay.replayed, true);
  assert.equal(replay.conversationId, saved.conversationId);
  assert.equal(twice.prompts.length, 0);
  assert.equal(await db.tutorMessage.count(), 2);
  const inside = await runTutorTurn({ ...input, conversationId: saved.conversationId }, twice.call);
  assert.equal(inside.replayed, true);
});

test("a manual connection, a lost conversation and a picture the connection can't read are typed", async () => {
  const check = async (input: unknown, code: string, status: number) => {
    const { call, prompts } = answering(text("x"));
    const response = await tutorTurnResponse(input, undefined, call);
    assert.equal(response.status, status);
    assert.equal((await response.json()).error.code, code);
    assert.equal(prompts.length, 0);
  };
  await check(turn({ provider: "manual" }), "no_connection", 409);
  await check(turn({ conversationId: "gone" }), "not_found", 404);
  await check(turn({ image: { mimeType: "image/png", base64: "AAAA" } }), "image_not_accepted", 422);
  await check({ version: 2, provider: "codex-cli", turnId: "x", text: "" }, "bad_request", 400);
  assert.equal(acceptsImages("codex-cli"), false);
  assert.equal(acceptsImages("gemini-cli"), false);
  assert.equal(acceptsImages("manual"), false);
});

test("what's attached is saved as labels, not contents, and pictures are never stored", async () => {
  const { call, prompts } = answering(text("Voici."));
  const pack = { kind: "selection", title: "Phrase : Bien que…", text: "CONTENU DE LA LEÇON" } as const;
  const saved = await runTutorTurn(turn({ context: pack }), call);
  assert.match(prompts[0], /CONTENU DE LA LEÇON/);
  assert.deepEqual(saved.learner.attached[0], { key: "selection", label: "Phrase : Bien que…" });
  const row = await db.tutorMessage.findFirstOrThrow({ where: { role: "learner" } });
  assert.doesNotMatch(row.contextJson, /CONTENU/);
});

async function seedStudy() {
  const now = new Date();
  await db.scheduledActivityAttempt.deleteMany();
  await db.studySchedule.deleteMany();
  await db.vocabularyItem.deleteMany();
  await db.writingPrompt.deleteMany();
  await db.practiceSession.deleteMany();
  const schedule = await db.studySchedule.create({
    data: { title: "Plan", track: "exam", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-01-01", endDate: "2027-01-01", profileJson: "{}", summaryJson: "{}" },
  });
  await db.scheduleDay.create({
    data: {
      scheduleId: schedule.id,
      dateKey: localDate(now),
      weekNumber: 1,
      dayLabel: "Lundi",
      totalMinutes: 30,
      activitiesJson: JSON.stringify([
        { title: "La dictée du jour", minutes: 15, appLink: "/listening/12" },
        { title: "Déjà fait", checked: true },
        { title: "Lire un article", appLink: "https://ailleurs.test" },
      ]),
    },
  });
  const session = await db.practiceSession.create({
    data: { kind: "quiz", questionsJson: JSON.stringify([{ id: "q1", question: "Bien qu'il ___ froid" }, { id: "q2", question: "Autre" }]) },
  });
  await db.practiceAnswer.createMany({
    data: [
      { sessionId: session.id, questionId: "q1", answer: 1, correct: false },
      { sessionId: session.id, questionId: "q2", answer: 0, correct: true },
    ],
  });
  await db.vocabularyItem.create({ data: { french: "néanmoins", english: "nevertheless", saved: true } });
  await db.vocabularyItem.create({ data: { french: "pas enregistré", english: "x", saved: false } });
  const prompt = await db.writingPrompt.create({ data: { promptType: "tcf_task1", title: "Lettre de réclamation", instructions: "x" } });
  await db.writingSubmission.create({
    data: { promptId: prompt.id, userText: `Madame, ${"je vous écris ".repeat(100)}`, wordCount: 200, estimatedCefr: "B1", estimatedNclc: 6, scoreGrammar: 60, scoreVocabulary: 60, scoreCoherence: 60, feedbackJson: "{}" },
  });
}

test("the snapshot reads each section, capped, and leaves out what was taken off", async () => {
  await seedStudy();
  const all = await readTutorSnapshot();
  assert.deepEqual(all.map((s) => s.key), ["plan", "mistakes", "words", "writing"]);
  for (const section of all) assert.ok(section.text.length <= SNAPSHOT_SECTION_MAX, section.key);
  const plan = all[0];
  assert.match(plan.text, /La dictée du jour \(15 min\)/);
  assert.doesNotMatch(plan.text, /Déjà fait/);
  assert.deepEqual(plan.targets, { "plan-1": { title: "La dictée du jour", href: "/listening/12" } });
  assert.match(all[1].text, /Bien qu'il ___ froid/);
  assert.doesNotMatch(all[1].text, /Autre/);
  assert.equal(all[1].label, "1 erreur de quiz");
  assert.match(all[2].text, /néanmoins/);
  assert.doesNotMatch(all[2].text, /pas enregistré/);
  assert.equal(all[3].detail, "Lettre de réclamation");
  assert.deepEqual((await readTutorSnapshot(["plan", "writing"])).map((s) => s.key), ["mistakes", "words"]);
});

test("a section the learner removed doesn't reach the prompt; a broken one doesn't stop the chat", async () => {
  await seedStudy();
  const kept = answering(text("Oui."));
  await runTutorTurn(turn({ exclude: ["words"] }), kept.call);
  assert.match(kept.prompts[0], /La dictée du jour/);
  assert.doesNotMatch(kept.prompts[0], /néanmoins/);
  assert.match(kept.prompts[0], /plan-1 = La dictée du jour/);

  await db.scheduleDay.updateMany({ data: { activitiesJson: "{broken" } });
  await db.practiceSession.updateMany({ data: { questionsJson: "{broken" } });
  const sections = await readTutorSnapshot();
  assert.deepEqual(sections.map((s) => s.key), ["words", "writing"]);
});

test("a section whose read fails is left out, and the others still arrive", async (context) => {
  await seedStudy();
  context.mock.method(console, "error", () => {});
  // A date the database refuses makes the dated sections fail for real; words have no date.
  const sections = await readTutorSnapshot([], new Date(Number.NaN));
  assert.deepEqual(sections.map((s) => s.key), ["words"]);
});

test("a button can point at today's plan, and the saved reply carries the real link", async () => {
  await seedStudy();
  const { call } = answering(text("Voici."), { kind: "actions", items: [{ type: "open-lesson", label: "Ouvrir la dictée", ref: "plan-1" }] });
  const saved = await runTutorTurn(turn(), call);
  const part = saved.tutor.parts[1] as Extract<TutorPart, { kind: "actions" }>;
  assert.equal((part.items[0] as { href?: string }).href, "/listening/12");
  const context = await (await contextRoute(new Request("http://x/api/tutor/context?provider=codex-cli"))).json();
  assert.equal(context.imagesAccepted, false);
  assert.deepEqual(context.attached.map((a: { key: string }) => a.key), ["plan", "mistakes", "words", "writing"]);
  assert.doesNotMatch(JSON.stringify(context), /je vous écris/);
});

test("a request in the old shape, from a tab that never reloaded, gets the typed bad_request and saves nothing", async () => {
  const post = (body: unknown) =>
    tutorRoute(new Request("http://x/api/tutor", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));
  for (const old of [
    { provider: "manual", messages: [{ role: "user", text: "Bonjour" }] },
    { provider: "manual", compact: true, messages: [{ role: "user", text: "Bonjour" }] },
    { provider: "manual", messages: [] },
  ]) {
    const response = await post(old);
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.version, 2);
    assert.equal(body.error.code, "bad_request");
    assert.equal(body.answer, undefined);
  }
  assert.equal(await db.tutorConversation.count(), 0);
});

test("the new contract answers on the same route when asked for", async () => {
  const response = await tutorRoute(
    new Request("http://x/api/tutor", { method: "POST", body: JSON.stringify(turn({ provider: "manual" })), headers: { "content-type": "application/json" } }),
  );
  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.version, 2);
  assert.equal(body.error.code, "no_connection");
  assert.equal(body.answer, undefined);
});

test("conversations list, search, archive and delete; a note outlives its conversation", async () => {
  const a = await runTutorTurn(turn({ text: "Parlons du subjonctif" }), answering(text("Avec plaisir, il exprime le doute.")).call);
  const b = await runTutorTurn(turn({ text: "Les chiffres" }), answering(text("Soixante-dix.")).call);
  const list = async (query = "") => (await (await listRoute(new Request(`http://x/api/tutor/conversations${query}`))).json()).conversations;
  assert.equal((await list()).length, 2);
  assert.equal((await list()).find((row: { id: string }) => row.id === a.conversationId).messageCount, 2);
  assert.deepEqual((await list("?q=doute")).map((row: { id: string }) => row.id), [a.conversationId]);

  const params = Promise.resolve({ id: b.conversationId });
  const patch = await patchRoute(new Request("http://x", { method: "PATCH", body: JSON.stringify({ archived: true }) }), { params });
  assert.equal(patch.status, 200);
  assert.equal((await list()).length, 1);
  assert.equal((await list("?archived=1")).length, 1);
  assert.equal((await patchRoute(new Request("http://x", { method: "PATCH", body: "{}" }), { params })).status, 400);
  const nowhere = { params: Promise.resolve({ id: "gone" }) };
  assert.equal((await patchRoute(new Request("http://x", { method: "PATCH", body: JSON.stringify({ archived: true }) }), nowhere)).status, 404);

  const created = await createNoteRoute(new Request("http://x", { method: "POST", body: JSON.stringify({ text: "Bien que + subjonctif", conversationId: a.conversationId }) }));
  assert.equal(created.status, 201);
  const { note } = await created.json();
  const gone = { params: Promise.resolve({ id: a.conversationId }) };
  assert.equal((await deleteConversationRoute(new Request("http://x"), gone)).status, 200);
  assert.equal((await readRoute(new Request("http://x"), gone)).status, 404);
  assert.equal((await deleteConversationRoute(new Request("http://x"), gone)).status, 404);
  assert.equal(await db.tutorMessage.count({ where: { conversationId: a.conversationId } }), 0);
  const notes = (await (await notesRoute()).json()).notes;
  assert.deepEqual(notes.map((n: { text: string; conversationId: unknown }) => [n.text, n.conversationId]), [["Bien que + subjonctif", null]]);

  const noteParams = { params: Promise.resolve({ id: note.id }) };
  assert.equal((await patchNoteRoute(new Request("http://x", { method: "PATCH", body: JSON.stringify({ text: "Changée" }) }), noteParams)).status, 200);
  assert.equal((await patchNoteRoute(new Request("http://x", { method: "PATCH", body: JSON.stringify({ text: "" }) }), noteParams)).status, 400);
  assert.equal((await deleteNoteRoute(new Request("http://x"), noteParams)).status, 200);
  assert.equal((await deleteNoteRoute(new Request("http://x"), noteParams)).status, 404);
  assert.equal((await createNoteRoute(new Request("http://x", { method: "POST", body: JSON.stringify({ text: " " }) }))).status, 400);
});

test("importing the old history twice changes nothing, and old text can continue", async () => {
  const sessions = [
    {
      id: "old-1",
      title: "Mon ancienne discussion",
      updatedAt: 1_800_000_000_000,
      messages: [
        { role: "assistant", text: "Bienvenue" },
        { role: "user", text: "Bonjour" },
        { role: "assistant", text: "### Corrections :\nAucune." },
        { role: "assistant", text: "Erreur : réseau" },
      ],
    },
  ];
  const send = async () =>
    (await importRoute(new Request("http://x", { method: "POST", body: JSON.stringify({ sessions }) }))).json();
  assert.deepEqual(await send(), { imported: 1, alreadyThere: 0, skipped: 0 });
  assert.deepEqual(await send(), { imported: 0, alreadyThere: 1, skipped: 0 });
  const row = await db.tutorConversation.findFirstOrThrow({ include: { messages: { orderBy: { createdAt: "asc" } } } });
  assert.deepEqual(row.messages.map((m) => m.role), ["learner", "tutor"]);
  assert.equal(row.updatedAt.getTime(), 1_800_000_000_000);
  const later = answering(text("Reprenons."));
  await runTutorTurn(turn({ conversationId: row.id, text: "Suite" }), later.call);
  assert.match(later.prompts[0], /APPRENANT : Bonjour/);
  assert.doesNotMatch(later.prompts[0], /Erreur : réseau/);
});

test("the tutor reset clears conversations and notes", async () => {
  const saved = await runTutorTurn(turn(), answering(text("Oui.")).call);
  await db.tutorNote.create({ data: { text: "Une note", conversationId: saved.conversationId } });
  await db.$transaction((tx) => resetGranularData(tx, "tutor"));
  assert.equal(await db.tutorConversation.count(), 0);
  assert.equal(await db.tutorMessage.count(), 0);
  assert.equal(await db.tutorNote.count(), 0);
});
