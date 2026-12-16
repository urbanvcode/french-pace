// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { POST as LESSON_POST } from "../src/app/api/lessons/[id]/audio/route";
import { POST as ACTIVITY_POST } from "../src/app/api/scheduled-activities/audio/versions/route";
import { db } from "../src/lib/db";
import { requireExercise } from "../src/lib/schedule/read-exercise";
import { activityAudioExercise, speakingAudioOptions } from "../src/lib/activity-audio-exercise";
import { appVoiceEngine } from "../src/lib/audio/app-voice-provider";
import { AUDIO_PROVIDER_IDS, PAID_AUDIO_PROVIDER_IDS } from "../src/lib/audio/config";
import { elevenLabsProvider } from "../src/lib/audio/elevenlabs-provider";
import { audioProvider } from "../src/lib/audio/registry";
import {
  PREMIUM_CONFIRMATION_MESSAGE,
  PremiumConfirmationRequired,
  VOICE_DEFAULT_KEY,
  chosenLinesCredits,
  creditsWord,
  isPaidProvider,
  premiumRetryRequest,
  premiumSpend,
  readVoiceDefault,
  requireChosenLinesConfirmation,
  requirePremiumConfirmation,
  saveVoiceDefault,
} from "../src/lib/audio/premium-flow";
import { labProfiles } from "../src/lib/audio-lab";
import {
  activityAudioScenario,
  listActivityAudio,
  quoteActivityAudio,
} from "../src/lib/server/activity-audio-versions";
import { decodeElevenAudio } from "../src/lib/server/elevenlabs-lab";
import {
  listLessonAudio,
  quoteLessonAudio,
  type LessonForAudio,
} from "../src/lib/server/lesson-audio-versions";
import { tcfSpeakingExercise } from "./fixtures/speaking-activity";
import { pcmFor } from "./helpers/audio-golden-render";
import { listeningWav } from "./helpers/audio-golden-wav";
import { fakeVoice, resumeChoice, resumeExercise } from "./helpers/audio-resume";

const SERVICE_NAME = /eleven|voice director|\bv4\b/i;
const quiet = async () => JSON.stringify({ cues: [] });

// A fetch that records every request: none may leave this process while nothing is confirmed.
const realFetch = globalThis.fetch;
let outgoing: string[] = [];
before(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    outgoing.push(String(input));
    throw new Error("No request may leave this test.");
  }) as typeof fetch;
  (globalThis as unknown as { audioLabState: { capabilities?: unknown } }).audioLabState ??= {};
  (globalThis as unknown as { audioLabState: { capabilities?: unknown } }).audioLabState.capabilities = {
    at: Date.now() + 3_600_000,
    value: labProfiles.map((profile) => ({ id: profile.id, available: true, reason: "Test" })),
  };
});
const realRender = appVoiceEngine.render;
before(() => {
  // The free voice renders on this machine; here it is a stand-in, so no engine runs.
  appVoiceEngine.render = (async (text: string) =>
    listeningWav(pcmFor(text, 24000))) as unknown as typeof appVoiceEngine.render;
});
after(() => {
  globalThis.fetch = realFetch;
  appVoiceEngine.render = realRender;
});

// ---------- The words ----------

test("credits are counted in French, with the singular", () => {
  assert.equal(creditsWord(1), "1 crédit");
  assert.equal(creditsWord(0), "0 crédits");
  assert.match(creditsWord(4200), /^4\s200 crédits$/u);
});

test("the cost is told in plain words: what it uses, what is left, and that it is not refunded", () => {
  const spend = premiumSpend({ credits: 4200, remaining: 10000, subject: "cette leçon" });
  assert.ok("request" in spend);
  const { title, message, confirmLabel, cancelLabel } = spend.request;
  assert.match(message, /environ 4\s200 crédits de votre compte pour cette leçon/u);
  assert.match(message, /Il vous en restera environ 5\s800\./u);
  assert.match(message, /ne sont pas remboursés/);
  assert.equal(confirmLabel, "Utiliser les crédits");
  assert.equal(cancelLabel, "Pas maintenant");
  for (const text of [title, message, confirmLabel, cancelLabel])
    assert.doesNotMatch(text, SERVICE_NAME);
  // Without a balance, nothing is promised about what is left.
  const unknown = premiumSpend({ credits: 1 });
  assert.ok("request" in unknown);
  assert.match(unknown.request.message, /environ 1 crédit de votre compte pour cette version\./);
  assert.doesNotMatch(unknown.request.message, /restera/);
});

test("a balance that is too small blocks the question and says what to do", () => {
  const spend = premiumSpend({ credits: 4200, remaining: 1000 });
  assert.ok("blocked" in spend);
  assert.match(spend.blocked, /1\s000 crédits/u);
  assert.match(spend.blocked, /Ajoutez du crédit, ou choisissez une voix gratuite/);
  // Exactly enough is enough.
  assert.ok("request" in premiumSpend({ credits: 4200, remaining: 4200 }));
});

test("the retry says what would be paid, and says plainly when a block may be paid twice", () => {
  const base = { received: 2, total: 5, estimatedCredits: 5000 };
  const may = premiumRetryRequest({ ...base, payAgain: "may-be-paid" });
  assert.match(may.title, /payant peut-être deux fois/);
  assert.match(may.message, /Le bloc 3 sur 5 a été envoyé/);
  assert.match(may.message, /peut-être déjà été facturé/);
  assert.match(may.message, /payer ce bloc deux fois \(environ 1\s000 crédits\)/u);
  const failed = premiumRetryRequest({ ...base, payAgain: "failed-check" });
  assert.match(failed.title, /payant ce bloc à nouveau/);
  assert.match(failed.message, /n’a pas passé la vérification/);
  assert.match(failed.message, /facturera à nouveau/);
  const safe = premiumRetryRequest({ ...base, payAgain: null });
  assert.equal(safe.title, "Reprendre la voix premium ?");
  assert.match(safe.message, /Les 2 premiers blocs sur 5 sont conservés et ne seront pas payés une seconde fois/);
  assert.match(safe.message, /environ 3\s000 crédits à utiliser/u);
  assert.doesNotMatch(safe.message, /deux fois/);
  const nothing = premiumRetryRequest({ received: 0, total: 5, payAgain: null, estimatedCredits: 5000 });
  assert.match(nothing.message, /Rien n’a encore été enregistré/);
  for (const request of [may, failed, safe, nothing])
    for (const text of Object.values(request)) assert.doesNotMatch(text, SERVICE_NAME);
});

test("no learner message of the paid voice names the service", () => {
  assert.doesNotMatch(elevenLabsProvider().blockStage(0, 3), SERVICE_NAME);
  assert.equal(elevenLabsProvider().blockStage(1, 3), "Voix premium · dialogue 2/3");
  const turns = [{ speakerId: "a", text: "Bonjour, comment allez-vous aujourd’hui ?" }];
  const scenario = { turns } as unknown as Parameters<typeof decodeElevenAudio>[0];
  const config = { voices: { a: "voice-a" } };
  // A reply too short to be sound, and one whose dialogue marks don't fit the text.
  assert.throws(
    () => decodeElevenAudio(scenario, config, { audioBase64: "", voiceSegments: [] } as never),
    (error: Error) => !SERVICE_NAME.test(error.message) && /voix premium/.test(error.message),
  );
  assert.throws(
    () =>
      decodeElevenAudio(scenario, config, {
        audioBase64: Buffer.alloc(48000).toString("base64"),
        voiceSegments: [],
      } as never),
    (error: Error) => !SERVICE_NAME.test(error.message) && /voix premium/.test(error.message),
  );
});

// ---------- The rule ----------

test("the engines that spend are the ones the registry says spend", () => {
  for (const id of AUDIO_PROVIDER_IDS)
    assert.equal(
      isPaidProvider(id),
      audioProvider(id).paid,
      `${id}: PAID_AUDIO_PROVIDER_IDS and the registry disagree`,
    );
  assert.deepEqual([...PAID_AUDIO_PROVIDER_IDS], ["elevenlabs"]);
});

test("a paid version needs the exact amount that was shown; a free one needs nothing", () => {
  const paid = { provider: "elevenlabs", estimatedCredits: 4200 };
  assert.doesNotThrow(() => requirePremiumConfirmation(paid, 4200));
  for (const bad of [undefined, null, 0, 4199, 4201, "4200", true, NaN, Infinity, [4200], {}])
    assert.throws(
      () => requirePremiumConfirmation(paid, bad),
      PremiumConfirmationRequired,
      `${String(bad)} is not a confirmation`,
    );
  for (const provider of ["local-natural", "local-design", "standard"])
    assert.doesNotThrow(() => requirePremiumConfirmation({ provider, estimatedCredits: 0 }, undefined));
  // A version that isn't there is the next step's error, not a confirmation question.
  assert.doesNotThrow(() => requirePremiumConfirmation(undefined, undefined));
  assert.equal(new PremiumConfirmationRequired().message, PREMIUM_CONFIRMATION_MESSAGE);
});

test("chosen lines are confirmed at their characters, the amount the screen shows", () => {
  const lines = [{ text: "Bonjour" }, { text: "Merci beaucoup" }];
  assert.equal(chosenLinesCredits(lines), 21);
  assert.doesNotThrow(() => requireChosenLinesConfirmation(lines, 21));
  for (const bad of [undefined, 0, 20, 22, "21"])
    assert.throws(() => requireChosenLinesConfirmation(lines, bad), PremiumConfirmationRequired);
});

// ---------- Nothing spends without the confirmation: through the real routes ----------

const asJson = async (response: Response) => ({
  ok: response.ok,
  body: await response.json(),
});

test("a lesson: generate without the confirmation sends nothing and starts nothing", async () => {
  const sentences = Array.from({ length: 5 }, (_, index) => `Phrase ${index + 1}. ${"Nous reprenons ce passage. ".repeat(10)}`.trim());
  const row = await db.lesson.create({
    data: {
      title: "Leçon payante",
      sourceType: "text",
      rawText: sentences.join("\n\n"),
      analysisStatus: "ready",
      sentences: {
        create: sentences.map((frenchText, orderIndex) => ({ orderIndex, frenchText, englishText: "" })),
      },
    },
    include: { sentences: { orderBy: { orderIndex: "asc" } } },
  });
  try {
    const fake = fakeVoice();
    const lesson: LessonForAudio = row;
    const { version } = await quoteLessonAudio(
      lesson,
      { provider: "elevenlabs", voices: { narrator: "femaleFr" }, maxCredits: 20000 },
      { client: fake.client, generator: quiet },
    );
    assert.ok(version.estimatedCredits > 0);
    const post = (body: object) =>
      LESSON_POST(
        new Request(`http://localhost/api/lessons/${row.id}/audio`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "generate", id: version.id, ...body }),
        }),
        { params: Promise.resolve({ id: row.id }) },
      );
    outgoing = [];
    for (const confirmedCredits of [undefined, 0, version.estimatedCredits - 1, version.estimatedCredits + 1, String(version.estimatedCredits)]) {
      const refused = await asJson(await post({ confirmedCredits }));
      assert.equal(refused.ok, false, `${String(confirmedCredits)} is not the confirmed amount`);
      assert.equal(refused.body.error, PREMIUM_CONFIRMATION_MESSAGE);
    }
    const [stillQuoted] = await listLessonAudio(lesson);
    assert.equal(stillQuoted.status, "quoted", "refused: the version never started");
    assert.deepEqual(outgoing, [], "refused: nothing left the machine");
    assert.equal(fake.sent.length, 0);

    // With the exact amount it does start (this process has no key, so it stops before any request).
    const agreed = await asJson(await post({ confirmedCredits: version.estimatedCredits }));
    assert.equal(agreed.ok, true);
    const { waitForActivityAudioJobs } = await import("../src/lib/server/activity-audio-versions");
    await waitForActivityAudioJobs();
    const [started] = await listLessonAudio(lesson);
    assert.notEqual(started.status, "quoted", "confirmed: it started");
    assert.deepEqual(outgoing, [], "no key in this process: still nothing sent");
  } finally {
    await db.lesson.delete({ where: { id: row.id } });
  }
});

async function listeningAttempt() {
  const schedule = await db.studySchedule.create({
    data: { title: "Premium", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-11-01", endDate: "2026-12-01", profileJson: "{}", summaryJson: "{}" },
  });
  return db.scheduledActivityAttempt.create({
    data: {
      requestId: randomUUID(),
      scheduleId: schedule.id,
      activityId: "a1",
      activityJson: JSON.stringify({ id: "a1", skill: "listening", title: "Activité", minutes: 10, cefrLevel: "B1" }),
      format: "listening",
      generatedJson: JSON.stringify(resumeExercise),
      responseJson: "{}",
      feedbackJson: "",
      status: "in_progress",
      provider: "openai",
    },
  });
}
const activityPost = (body: object) =>
  ACTIVITY_POST(
    new Request("http://localhost/api/scheduled-activities/audio/versions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

test("an activity: generate without the confirmation sends nothing and starts nothing", async () => {
  const attempt = await listeningAttempt();
  const exercise = requireExercise(attempt);
  assert.equal(exercise.format, "listening");
  if (exercise.format !== "listening") return;
  const fake = fakeVoice();
  const { version } = await quoteActivityAudio(attempt.id, exercise, resumeChoice, fake.client, "openai", quiet);
  outgoing = [];
  for (const confirmedCredits of [undefined, 0, version.estimatedCredits - 1, version.estimatedCredits + 1]) {
    const refused = await asJson(
      await activityPost({ action: "generate", attemptId: attempt.id, id: version.id, confirmedCredits }),
    );
    assert.equal(refused.ok, false);
    assert.equal(refused.body.error, PREMIUM_CONFIRMATION_MESSAGE);
  }
  // Even a yes to paying a block again is not a confirmation of the cost.
  const again = await asJson(
    await activityPost({ action: "generate", attemptId: attempt.id, id: version.id, payAgain: true }),
  );
  assert.equal(again.body.error, PREMIUM_CONFIRMATION_MESSAGE);
  const [stillQuoted] = await listActivityAudio(attempt.id, exercise);
  assert.equal(stillQuoted.status, "quoted");
  assert.deepEqual(outgoing, []);
  assert.equal(fake.sent.length, 0);
  const agreed = await asJson(
    await activityPost({ action: "generate", attemptId: attempt.id, id: version.id, confirmedCredits: version.estimatedCredits }),
  );
  assert.equal(agreed.ok, true);
  const { waitForActivityAudioJobs } = await import("../src/lib/server/activity-audio-versions");
  await waitForActivityAudioJobs();
  const [started] = await listActivityAudio(attempt.id, exercise);
  assert.notEqual(started.status, "quoted");
});

test("an activity's free voice needs no confirmation", async () => {
  const attempt = await listeningAttempt();
  const exercise = requireExercise(attempt);
  if (exercise.format !== "listening") return assert.fail("listening");
  const { version } = await quoteActivityAudio(
    attempt.id,
    exercise,
    { provider: "standard", voices: {}, maxCredits: 20000 },
    undefined,
    "openai",
    quiet,
  );
  const response = await asJson(
    await activityPost({ action: "generate", attemptId: attempt.id, id: version.id }),
  );
  assert.equal(response.ok, true);
  const { waitForActivityAudioJobs } = await import("../src/lib/server/activity-audio-versions");
  await waitForActivityAudioJobs();
});

test("recording a chosen line is a paid request too, and needs its own confirmation", async () => {
  const attempt = await db.scheduledActivityAttempt.create({
    data: {
      requestId: randomUUID(),
      scheduleId: (
        await db.studySchedule.create({
          data: { title: "Oral", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-11-01", endDate: "2026-12-01", profileJson: "{}", summaryJson: "{}" },
        })
      ).id,
      activityId: "speaking-task2",
      activityJson: JSON.stringify({ id: "speaking-task2", skill: "speaking", title: "Oral", minutes: 10, cefrLevel: "B1" }),
      format: "speaking",
      generatedJson: JSON.stringify(tcfSpeakingExercise),
      responseJson: "{}",
      feedbackJson: "",
      status: "in_progress",
      provider: "openai",
    },
  });
  const exercise = requireExercise(attempt);
  assert.equal(exercise.format, "speaking");
  if (exercise.format !== "speaking") return;
  const text = exercise.turns[0].options.find((option) => option.fits)!.french;
  const body = {
    action: "record-lines",
    attemptId: attempt.id,
    audioId: "a".repeat(64),
    lines: [{ speakerId: "you", text }],
  };
  outgoing = [];
  for (const confirmedCredits of [undefined, 0, text.length - 1, text.length + 1]) {
    const refused = await asJson(await activityPost({ ...body, confirmedCredits }));
    assert.equal(refused.body.error, PREMIUM_CONFIRMATION_MESSAGE, String(confirmedCredits));
  }
  // The right amount passes the question and reaches the next step, which has no such recording.
  const passed = await asJson(await activityPost({ ...body, confirmedCredits: text.length }));
  assert.notEqual(passed.body.error, PREMIUM_CONFIRMATION_MESSAGE);
  assert.deepEqual(outgoing, []);
});

// ---------- Speaking options (the user's rule, 2026-11-06) ----------

test("a premium speaking version is made before the learner chooses, so it voices every option, traps included", () => {
  const options = speakingAudioOptions(tcfSpeakingExercise);
  const all = new Set(
    tcfSpeakingExercise.turns.flatMap((turn) => turn.options.map((option) => option.french.trim())),
  );
  const traps = tcfSpeakingExercise.turns.flatMap((turn) =>
    turn.options.filter((option) => option.fits === false).map((option) => option.french.trim()),
  );
  assert.ok(traps.length > 0, "the fixture has traps");
  assert.deepEqual(new Set(options.map((option) => option.text)), all);
  for (const trap of traps) assert.ok(options.some((option) => option.text === trap), trap);
  // They are voiced by the learner's voice, after the conversation, in the same recording.
  const scenario = activityAudioScenario(tcfSpeakingExercise);
  const tail = scenario.turns.slice(-options.length);
  assert.deepEqual(
    tail.map(({ speakerId, text }) => ({ speakerId, text })),
    options.map(({ speakerId, text }) => ({ speakerId, text })),
  );
  assert.equal(activityAudioExercise(tcfSpeakingExercise).turns.length, scenario.turns.length);
});

// ---------- The default, set in Réglages ----------

function withStorage(run: (store: Map<string, string>) => void) {
  const store = new Map<string, string>();
  const keep = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const keepWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { dispatchEvent: () => true },
  });
  (globalThis as unknown as { CustomEvent: unknown }).CustomEvent ??= class {
    constructor(readonly type: string, readonly init?: object) {}
  };
  try {
    run(store);
  } finally {
    if (keep) Object.defineProperty(globalThis, "localStorage", keep);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
    if (keepWindow) Object.defineProperty(globalThis, "window", keepWindow);
    else delete (globalThis as { window?: unknown }).window;
  }
}

test("the default voice is the free one until Réglages says otherwise", () => {
  withStorage((store) => {
    assert.equal(readVoiceDefault(), "free");
    saveVoiceDefault("premium");
    assert.equal(store.get(VOICE_DEFAULT_KEY), "premium");
    assert.equal(readVoiceDefault(), "premium");
    saveVoiceDefault("free");
    assert.equal(readVoiceDefault(), "free");
    // Anything that isn't exactly "premium" is the free voice.
    store.set(VOICE_DEFAULT_KEY, "elevenlabs");
    assert.equal(readVoiceDefault(), "free");
  });
  // Storage that throws leaves the free voice.
  const keep = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("blocked");
    },
  });
  try {
    assert.equal(readVoiceDefault(), "free");
  } finally {
    if (keep) Object.defineProperty(globalThis, "localStorage", keep);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});
