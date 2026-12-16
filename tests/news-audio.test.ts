// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { dataPath } from "../src/lib/runtime-paths";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { db } from "../src/lib/db";
import {
  newsScenario,
  newsScriptSegments,
  type NewsAudioSettings,
} from "../src/lib/news-audio";
import { easyNewsDailyDigestSpeechText } from "../src/lib/easy-news-digest";
import {
  directNewsScript,
  directedNewsScenario,
  listNewsAudio,
  newsAudioBytes,
  quoteNewsAudio,
  startNewsAudio,
  waitForNewsAudioJobs,
} from "../src/lib/server/news-audio";
import { elevenTimers } from "../src/lib/server/elevenlabs-errors";

const dateKey = "2997-11-01";
const digest = {
  headline: "Les projets de la ville",
  subtitle: "Un journal en français facile.",
  introduction: "La ville prépare de nouveaux espaces pour les habitants.",
  sections: [
    {
      sourceIndex: 1,
      summary:
        "Les équipes travaillent ensemble pour améliorer les déplacements du quotidien.",
    },
  ],
  closing: "À demain pour une nouvelle édition.",
};
const sourceScript = easyNewsDailyDigestSpeechText(digest);
const settings: NewsAudioSettings = {
  voiceId: "reporterFr",
  stability: 1,
  delivery: "measured",
  maxCredits: 5000,
};
before(() =>
  db.newsDailyDigest.create({
    data: {
      dateKey,
      sourceHash: "test-news-source",
      contentText: JSON.stringify(digest),
    },
  }),
);
after(() => db.newsDailyDigest.deleteMany({ where: { dateKey } }));
function fakeClient(
  options: {
    rate?: number;
    noRate?: boolean;
    remaining?: number;
    status?: number;
    /** Paid request numbers `at` to `at + times - 1` fail with `status`; the rest succeed. */
    flaky?: { at: number; times: number; status: number };
    badTiming?: boolean;
    aligned?: boolean;
  } = {},
) {
  let paid = 0;
  const payloads: Record<string, unknown>[] = [];
  const client = new ElevenLabsClient({
    apiKey: "sk_fake_test_news",
    maxRetries: 0,
    fetch: async (input, init) => {
      const url = String(input);
      if (url.includes("/text-to-dialogue")) {
        paid++;
        const body = JSON.parse(String(init?.body));
        payloads.push(body);
        const failing =
          options.status ??
          (options.flaky &&
          paid >= options.flaky.at &&
          paid < options.flaky.at + options.flaky.times
            ? options.flaky.status
            : undefined);
        if (failing)
          return new Response(
            JSON.stringify({
              detail: { message: "private upstream error sk_fake_test_news" },
            }),
            {
              status: failing,
              headers: { "Content-Type": "application/json" },
            },
          );
        const rows = body.inputs as { voice_id: string; text: string }[];
        const spoken = rows.map((row) => row.text).join(" ");
        return Response.json(
          {
            audio_base64: Buffer.alloc(48000 * rows.length).toString("base64"),
            ...(options.aligned
              ? {
                  normalized_alignment: {
                    characters: spoken.split(""),
                    character_start_times_seconds: spoken
                      .split("")
                      .map((_, i) => (i * rows.length) / spoken.length),
                    character_end_times_seconds: spoken
                      .split("")
                      .map((_, i) => ((i + 1) * rows.length) / spoken.length),
                  },
                }
              : {}),
            voice_segments: rows.map((row, index) => ({
              voice_id: row.voice_id,
              start_time_seconds: index,
              end_time_seconds: index + 0.8,
              character_start_index: 0,
              character_end_index: 1,
              dialogue_input_index: options.badTiming ? 99 : index,
            })),
          },
          {
            headers: {
              "request-id": "news-test-request",
              "character-cost": "40",
            },
          },
        );
      }
      if (url.includes("/subscription"))
        return Response.json({
          character_limit: options.remaining ?? 50000,
          character_count: 0,
          tier: "starter",
          max_credit_limit_extension: 0,
          can_extend_character_limit: false,
          allowed_to_extend_character_limit: false,
          voice_slots_used: 1,
          professional_voice_slots_used: 0,
          professional_voice_slots_used_in_workspace: 0,
          voice_limit: 10,
          voice_add_edit_counter: 0,
          professional_voice_limit: 0,
          can_extend_voice_limit: false,
          can_use_instant_voice_cloning: false,
          can_use_professional_voice_cloning: false,
          current_overage: { amount: "0", currency: "usd" },
          status: "active",
          open_invoices: [],
          has_open_invoices: false,
        });
      if (url.includes("/models"))
        return Response.json([
          {
            model_id: "eleven_v4",
            name: "Eleven v4",
            can_do_text_to_speech: true,
            languages: [{ language_id: "fr", name: "French" }],
            ...(options.noRate
              ? {}
              : {
                  model_rates: {
                    character_cost_multiplier: options.rate ?? 1,
                    cost_discount_multiplier: 1,
                  },
                }),
          },
        ]);
      if (url.includes("/v2/voices"))
        return Response.json({
          voices: [
            {
              voice_id: "reporterFr",
              name: "Journaliste",
              labels: { gender: "female", language: "fr", accent: "parisian" },
            },
          ],
          has_more: false,
          total_count: 1,
        });
      return new Response("{}", { status: 404 });
    },
  });
  return {
    client,
    payloads,
    get paid() {
      return paid;
    },
  };
}

test("news scripts split without losing words; the director preserves all facts and rejects dramatic or unanchored cues", async () => {
  const long = Array.from(
    { length: 45 },
    (_, i) =>
      `Le projet numéro ${i + 1} avance dans plusieurs quartiers. Les habitants discutent de ses objectifs.`,
  ).join("\n\n");
  const parts = newsScriptSegments(long);
  assert.equal(parts.join(" ").replace(/\s+/g, " "), long.replace(/\s+/g, " "));
  assert.ok(parts.every((text) => text.length <= 1400));
  const direction = await directNewsScript(
    { script: sourceScript, settings, provider: "openai" },
    async (_provider, prompt) => {
      assert.match(prompt, /journal radio/);
      assert.match(
        prompt,
        /aucun fait/i.test(prompt) ? /aucun fait/i : /faits/,
      );
      return JSON.stringify({
        cues: [
          {
            turn: 0,
            triggerTurn: -1,
            sceneReason: "Le journaliste annonce les titres du bulletin.",
            before: "Les projets de la ville",
            tag: "emphasizes",
            reason: "Présenter sobrement le sujet principal du bulletin.",
          },
        ],
      });
    },
  );
  const directed = directedNewsScenario(
    sourceScript,
    settings,
    "female",
    direction,
  );
  assert.deepEqual(
    directed.turns.map((turn) => turn.text),
    newsScenario(sourceScript, settings, "female").turns.map(
      (turn) => turn.text,
    ),
  );
  assert.throws(
    () =>
      directedNewsScenario(sourceScript, settings, "female", {
        cues: [{ ...direction.cues[0], before: "Un fait inventé" }],
      }),
    /n’existe pas/,
  );
  await assert.rejects(() =>
    directNewsScript(
      { script: sourceScript, settings, provider: "openai" },
      async () =>
        JSON.stringify({ cues: [{ ...direction.cues[0], tag: "laughs" }] }),
    ),
  );
});

test("news quotation is read-only and exact; duplicate starts pay once and save a reusable recording", async () => {
  const fake = fakeClient({ aligned: true });
  const quote = await quoteNewsAudio(
    { dateKey, sourceScript, script: sourceScript, settings },
    fake.client,
  );
  assert.equal(fake.paid, 0);
  assert.ok(
    quote.estimatedCredits > [...sourceScript].length,
    "Delivery cues are included in the credit count",
  );
  assert.equal(quote.estimatedCredits, quote.characters);
  assert.equal(quote.remaining, 50000);
  assert.equal(quote.canGenerate, true);
  assert.equal(quote.voiceGender, "female");
  assert.ok(!("inputs" in quote) && !("scenario" in quote));
  await Promise.all([
    startNewsAudio(dateKey, quote.id, fake.client),
    startNewsAudio(dateKey, quote.id, fake.client),
  ]);
  await waitForNewsAudioJobs();
  const saved = (await listNewsAudio(dateKey)).find(
    (row) => row.id === quote.id,
  )!;
  assert.equal(saved.status, "ready", saved.error);
  assert.equal(saved.voiceGender, "female");
  assert.equal(saved.audio?.words?.[0].text, "Les");
  assert.ok(
    saved.audio!.words!.every(
      (word) => word.start >= 0 && word.end <= saved.audio!.duration,
    ),
  );
  assert.equal(fake.paid, 1);
  assert.equal(saved.chargedCredits, 40);
  const metadata = dataPath("audio", "news", dateKey, `${quote.id}.json`);
  const legacy = JSON.parse(await readFile(metadata, "utf8"));
  delete legacy.audio.words;
  delete legacy.broadcast;
  await writeFile(metadata, JSON.stringify(legacy));
  const recovered = (await listNewsAudio(dateKey)).find(
    (item) => item.id === quote.id,
  )!;
  assert.deepEqual(recovered.audio?.words, saved.audio?.words);
  assert.equal(recovered.broadcast?.digest.headline, digest.headline);
  const backup = JSON.parse(
    await readFile(
      dataPath("audio", "news", dateKey, `${quote.id}.timeline-original.json`),
      "utf8",
    ),
  );
  assert.equal(backup.audio.words, undefined);
  assert.equal(
    fake.paid,
    1,
    "Recovery must never make another ElevenLabs call",
  );
  assert.equal(
    (fake.payloads[0].settings as { stability: number }).stability,
    1,
  );
  const bytes = await newsAudioBytes(dateKey, quote.id);
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(
    saved
      .audio!.segments.map((part) => part.text)
      .join(" ")
      .replace(/\s+/g, " "),
    sourceScript.replace(/\s+/g, " "),
  );
  await startNewsAudio(dateKey, quote.id, fake.client);
  assert.equal(fake.paid, 1);
});

test("news generation respects caps, fresh balances, source changes and unavailable model pricing", async () => {
  const fake = fakeClient();
  const limited = await quoteNewsAudio(
    {
      dateKey,
      sourceScript,
      script: sourceScript,
      settings: { ...settings, maxCredits: 1 },
    },
    fake.client,
  );
  assert.equal(limited.canGenerate, false);
  await assert.rejects(
    () => startNewsAudio(dateKey, limited.id, fake.client),
    /plafond/,
  );
  assert.equal(fake.paid, 0);
  const options = { remaining: 50000, rate: 1 };
  const changing = fakeClient(options);
  const quote = await quoteNewsAudio(
    { dateKey, sourceScript, script: sourceScript, settings },
    changing.client,
  );
  options.remaining = 1;
  await startNewsAudio(dateKey, quote.id, changing.client);
  await waitForNewsAudioJobs();
  assert.equal(changing.paid, 0);
  assert.equal(
    (await listNewsAudio(dateKey)).find((row) => row.id === quote.id)?.status,
    "failed",
  );
  options.remaining = 50000;
  const higher = await quoteNewsAudio(
    { dateKey, sourceScript, script: sourceScript, settings },
    changing.client,
  );
  options.rate = 2;
  await startNewsAudio(dateKey, higher.id, changing.client);
  await waitForNewsAudioJobs();
  assert.equal(changing.paid, 0);
  await assert.rejects(
    () =>
      quoteNewsAudio(
        { dateKey, sourceScript, script: sourceScript, settings },
        fakeClient({ noRate: true }).client,
      ),
    /tarif/,
  );
  await assert.rejects(
    () =>
      quoteNewsAudio(
        {
          dateKey,
          sourceScript: sourceScript + " modifié",
          script: sourceScript,
          settings,
        },
        fake.client,
      ),
    /résumé a changé/,
  );
});

test("failed paid news requests never retry and do not erase earlier audio", async () => {
  const fake = fakeClient({ status: 429 });
  const quote = await quoteNewsAudio(
    { dateKey, sourceScript, script: sourceScript, settings },
    fake.client,
  );
  await startNewsAudio(dateKey, quote.id, fake.client);
  await waitForNewsAudioJobs();
  const rows = await listNewsAudio(dateKey),
    failed = rows.find((row) => row.id === quote.id)!;
  assert.equal(failed.status, "failed");
  assert.doesNotMatch(failed.error!, /sk_fake|private upstream/);
  await startNewsAudio(dateKey, quote.id, fake.client);
  assert.equal(fake.paid, 1);
  assert.ok(rows.some((row) => row.status === "ready"));
});

test("long news scripts keep every passage across paid blocks and decoder failures never request another take", async () => {
  const fake = fakeClient();
  const longScript = Array.from(
    { length: 14 },
    (_, i) => `${sourceScript}\n\nÉdition numéro ${i + 1}.`,
  ).join("\n\n");
  const quote = await quoteNewsAudio(
    {
      dateKey,
      sourceScript,
      script: longScript,
      settings: { ...settings, maxCredits: 20000 },
    },
    fake.client,
  );
  await startNewsAudio(dateKey, quote.id, fake.client);
  await waitForNewsAudioJobs();
  const saved = (await listNewsAudio(dateKey)).find(
    (item) => item.id === quote.id,
  )!;
  assert.equal(saved.status, "ready", saved.error);
  assert.ok(fake.paid > 1);
  assert.equal(
    saved
      .audio!.segments.map((part) => part.text)
      .join(" ")
      .replace(/\s+/g, " "),
    longScript.replace(/\s+/g, " "),
  );
  const broken = fakeClient({ badTiming: true });
  const next = await quoteNewsAudio(
    { dateKey, sourceScript, script: sourceScript, settings },
    broken.client,
  );
  await startNewsAudio(dateKey, next.id, broken.client);
  await waitForNewsAudioJobs();
  const failed = (await listNewsAudio(dateKey)).find(
    (item) => item.id === next.id,
  )!;
  assert.equal(failed.status, "failed");
  assert.equal(failed.chargedCredits, 40);
  await startNewsAudio(dateKey, next.id, broken.client);
  assert.equal(broken.paid, 1);
  await db.newsDailyDigest.update({
    where: { dateKey },
    data: {
      contentText: JSON.stringify({
        ...digest,
        headline: "Un nouveau journal",
      }),
    },
  });
  const retained = (await listNewsAudio(dateKey)).find(
    (item) => item.id === quote.id,
  )!;
  assert.equal(retained.status, "ready");
  assert.equal(retained.matchesCurrentDigest, false);
  await db.newsDailyDigest.update({
    where: { dateKey },
    data: { contentText: JSON.stringify(digest) },
  });
});

test("a service failure in block 2 of a long news recording is retried quietly and block 1 is never requested again", async () => {
  const real = { ...elevenTimers },
    waited: number[] = [];
  elevenTimers.sleep = async (ms) => {
    waited.push(ms);
  };
  elevenTimers.jitter = () => 0;
  try {
    const longScript = Array.from(
      { length: 14 },
      (_, i) => `${sourceScript}\n\nÉdition numéro ${i + 1}.`,
    ).join("\n\n");
    const fake = fakeClient({ flaky: { at: 2, times: 2, status: 503 } });
    const quote = await quoteNewsAudio(
      {
        dateKey,
        sourceScript,
        script: longScript,
        settings: { ...settings, maxCredits: 20000 },
      },
      fake.client,
    );
    await startNewsAudio(dateKey, quote.id, fake.client);
    await waitForNewsAudioJobs();
    const saved = (await listNewsAudio(dateKey)).find(
      (item) => item.id === quote.id,
    )!;
    assert.equal(saved.status, "ready", saved.error);
    assert.deepEqual(waited, [1500, 4000]);
    const sent = fake.payloads.map((body) => JSON.stringify(body));
    const successes = sent.slice(0, 1).concat(sent.slice(3));
    assert.equal(
      new Set(successes).size,
      successes.length,
      "no block that succeeded was sent twice",
    );
    assert.equal(sent[1], sent[2], "only the failed block was repeated");
    assert.equal(sent[1], sent[3]);
    // A rate limit on the same recording says wait and is requested once.
    waited.length = 0;
    const limited = fakeClient({ status: 429 });
    const next = await quoteNewsAudio(
      { dateKey, sourceScript, script: sourceScript, settings },
      limited.client,
    );
    await startNewsAudio(dateKey, next.id, limited.client);
    await waitForNewsAudioJobs();
    const failed = (await listNewsAudio(dateKey)).find(
      (item) => item.id === next.id,
    )!;
    assert.equal(failed.status, "failed");
    assert.match(failed.error!, /Patientez/);
    assert.equal(limited.paid, 1);
    assert.deepEqual(waited, []);
  } finally {
    Object.assign(elevenTimers, real);
  }
});
