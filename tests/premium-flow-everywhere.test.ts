// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { POST as LAB_POST } from "../src/app/api/audio-lab/route";
import { POST as NEWS_POST } from "../src/app/api/easy-news/audio/route";
import { POST as IDENTITY_POST } from "../src/app/api/easy-news/identity/route";
import { db } from "../src/lib/db";
import { easyNewsDailyDigestSpeechText } from "../src/lib/easy-news-digest";
import { PREMIUM_CONFIRMATION_MESSAGE } from "../src/lib/audio/premium-flow";
import {
  getNewsIdentity,
  listNewsAudio,
  newsVersionToConfirm,
  quoteNewsAudio,
  quoteNewsIdentity,
  waitForNewsAudioJobs,
} from "../src/lib/server/news-audio";
import { createLabRun, deleteLabRun, waitForLabRuns } from "../src/lib/server/audio-lab";
import { labProfiles } from "../src/lib/audio-lab";
import { fakeVoice } from "./helpers/audio-resume";

// Chunk 8.5, second pass: every paid voice asks first, news and the audio lab included.

const dateKey = "2997-11-05";
const digest = {
  headline: "Les projets de la ville",
  subtitle: "Un journal en français facile.",
  introduction: "La ville prépare de nouveaux espaces pour les habitants.",
  sections: [
    { sourceIndex: 1, summary: "Les équipes travaillent ensemble pour améliorer les déplacements du quotidien." },
  ],
  closing: "À demain pour une nouvelle édition.",
};
const sourceScript = easyNewsDailyDigestSpeechText(digest);
const settings = { voiceId: "femaleFr", stability: 1 as const, delivery: "measured" as const, maxCredits: 50000 };

const realFetch = globalThis.fetch;
let outgoing: string[] = [];
before(async () => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    outgoing.push(String(input));
    throw new Error("No request may leave this test.");
  }) as typeof fetch;
  await db.newsDailyDigest.create({
    data: { dateKey, sourceHash: "test-premium-everywhere", contentText: JSON.stringify(digest) },
  });
});
after(async () => {
  globalThis.fetch = realFetch;
  await db.newsDailyDigest.deleteMany({ where: { dateKey } });
});

const asJson = async (response: Response) => ({ ok: response.ok, body: await response.json() });
const json = (url: string, body: object) =>
  new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

test("news: generate without the confirmed amount sends nothing and starts nothing", async () => {
  const fake = fakeVoice();
  const quote = await quoteNewsAudio({ dateKey, sourceScript, script: sourceScript, settings }, fake.client);
  assert.ok(quote.estimatedCredits > 0);
  const post = (body: object) =>
    NEWS_POST(json("http://localhost/api/easy-news/audio", { action: "generate", dateKey, id: quote.id, ...body }));
  outgoing = [];
  for (const confirmedCredits of [undefined, 0, quote.estimatedCredits - 1, quote.estimatedCredits + 1, String(quote.estimatedCredits)]) {
    const refused = await asJson(await post({ confirmedCredits }));
    assert.equal(refused.ok, false, `${String(confirmedCredits)} is not the confirmed amount`);
    assert.equal(refused.body.error, PREMIUM_CONFIRMATION_MESSAGE);
  }
  assert.equal((await listNewsAudio(dateKey)).some((row) => row.id === quote.id), false, "still only a quote");
  assert.deepEqual(outgoing, []);
  assert.equal(fake.sent.length, 0);
  // The stored estimate is what it is confirmed against.
  assert.deepEqual(await newsVersionToConfirm(dateKey, quote.id), {
    provider: "elevenlabs",
    estimatedCredits: quote.estimatedCredits,
  });
  const agreed = await asJson(await post({ confirmedCredits: quote.estimatedCredits }));
  assert.equal(agreed.ok, true);
  await waitForNewsAudioJobs();
  assert.equal((await listNewsAudio(dateKey)).some((row) => row.id === quote.id), true, "confirmed: it started");
  assert.deepEqual(outgoing, [], "no key in this process: still nothing sent");
});

test("news signature: generate without the confirmed amount starts nothing", async () => {
  const fake = fakeVoice();
  const pack = await quoteNewsIdentity({ dateKey, sourceScript, voiceId: "femaleFr" }, fake.client);
  assert.equal(pack.status, "quoted");
  const post = (body: object) =>
    IDENTITY_POST(
      json("http://localhost/api/easy-news/identity", { action: "generate", dateKey, voiceId: "femaleFr", id: pack.id, ...body }),
    );
  outgoing = [];
  for (const confirmedCredits of [undefined, 0, pack.estimatedCredits - 1, pack.estimatedCredits + 1]) {
    const refused = await asJson(await post({ confirmedCredits }));
    assert.equal(refused.ok, false);
    assert.equal(refused.body.error, PREMIUM_CONFIRMATION_MESSAGE);
  }
  assert.equal((await getNewsIdentity("femaleFr"))?.status, "quoted");
  assert.deepEqual(outgoing, []);
  assert.equal(fake.sent.length, 0);
  const agreed = await asJson(await post({ confirmedCredits: pack.estimatedCredits }));
  assert.equal(agreed.ok, true);
  await waitForNewsAudioJobs();
  assert.notEqual((await getNewsIdentity("femaleFr"))?.status, "quoted", "confirmed: it started");
});

test("audio lab: a paid trial through the route is refused before it is priced, without a number", async () => {
  const body = { action: "generate", profileId: "elevenlabs-v4", scenarioId: "forgotten-bag", order: "dialogue" };
  const config = { modelId: "eleven_v4", voices: { lea: "femaleFr", marc: "maleFr" }, stability: 0.5, maxCredits: 2000 };
  outgoing = [];
  for (const confirmedCredits of [undefined, "900", null]) {
    const refused = await asJson(
      await LAB_POST(json("http://localhost/api/audio-lab", { ...body, elevenlabs: config, confirmedCredits })),
    );
    assert.equal(refused.ok, false);
    assert.equal(refused.body.error, PREMIUM_CONFIRMATION_MESSAGE, String(confirmedCredits));
  }
  // A number gets past the first question and is then priced, which needs a key this process lacks.
  const priced = await asJson(
    await LAB_POST(json("http://localhost/api/audio-lab", { ...body, elevenlabs: config, confirmedCredits: 900 })),
  );
  assert.notEqual(priced.body.error, PREMIUM_CONFIRMATION_MESSAGE);
  assert.deepEqual(outgoing, []);
});

test("audio lab: a new paid trial of an earlier one is refused without a number too", async () => {
  const fake = fakeVoice();
  const run = await createLabRun(
    {
      profileId: "elevenlabs-v4",
      scenarioId: "forgotten-bag",
      order: "dialogue",
      elevenlabs: { modelId: "eleven_v4", voices: { lea: "femaleFr", marc: "maleFr" }, stability: 0.5, maxCredits: 2000 },
    },
    {
      elevenClient: async () => fake.client,
      availability: labProfiles.map((profile) => ({ id: profile.id, available: true, reason: "Test" })),
    },
  );
  await waitForLabRuns();
  try {
    const paidBefore = fake.sent.length;
    outgoing = [];
    for (const confirmedCredits of [undefined, "900"]) {
      const refused = await asJson(
        await LAB_POST(json("http://localhost/api/audio-lab", { action: "regenerate", id: run.id, confirmedCredits })),
      );
      assert.equal(refused.ok, false);
      assert.equal(refused.body.error, PREMIUM_CONFIRMATION_MESSAGE, String(confirmedCredits));
    }
    assert.equal(fake.sent.length, paidBefore, "refused: nothing more was sent");
    assert.deepEqual(outgoing, []);
  } finally {
    await deleteLabRun(run.id);
  }
});
