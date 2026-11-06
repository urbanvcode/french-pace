import test, { after, mock } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import dnsPromises from "node:dns/promises";
import path from "node:path";
import { db } from "../src/lib/db";
import { POST } from "../src/app/api/ingest/route";
import { compileGenerationRecipe, readGenerationResult } from "../src/lib/generation/engine";
import { LINK_SOURCE_RECIPE, createLinkSourceRecipe, linkSourceInputSchema } from "../src/lib/generation/recipes/link-source";
import { engineFor } from "../src/lib/generation/flags";
import { changeGenerationJob, enqueueGenerationJob } from "../src/lib/generation/runner/jobs";
import { createGenerationWorker } from "../src/lib/generation/runner/worker";
import { FETCH_FAILED_MESSAGE } from "../src/lib/http";
import { audioDir } from "../src/lib/ingestion/audio-uploader";
import { closeSourceWorker, resolveSourceInJob } from "../src/lib/ingestion/source-job";
import {
  MAX_LESSON_CHARS,
  fitToLessonLimit,
  mergeCaptionSegments,
  resolveSource,
  sourceKinds,
  sourceResolvers,
  type SourceSegment,
} from "../src/lib/ingestion/sources";
import { chooseCaptionFile, parseCaptionEvents, pickCaptionTrack, stripCaptionNoise, useYtDlpRunner, type YtDlpRunner } from "../src/lib/ingestion/youtube";

// Chunk 7.1: source resolvers. Recorded-shape fixtures only; the test bootstrap blocks real network.

const fixture = (name: string) => readFileSync(path.join(import.meta.dirname, "fixtures", "sources", name), "utf8");
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(label: string, check: () => Promise<unknown> | unknown, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const seg = (text: string, startTimeMs: number, endTimeMs: number): SourceSegment => ({ text, startTimeMs, endTimeMs });
const words = (list: SourceSegment[]) => list.map((s) => s.text).join(" ").split(/\s+/u).filter(Boolean);

const RFI_URL = "https://francaisfacile.rfi.fr/fr/podcasts/journal-en-fran%C3%A7ais-facile/20261104-le-journal";
const ARTICLE_URL = "https://www.franceinfo.fr/societe/un-nouveau-parc-ouvre-a-nantes.html";
const YOUTUBE_URL = "https://www.youtube.com/watch?v=abcdefghijk";

/** Serves the fixture pages instead of the network. */
function mockFetch(pages: Record<string, string>) {
  const original = globalThis.fetch;
  const seen: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    seen.push(url);
    if (!(url in pages)) throw new Error(`Unexpected fetch ${url}`);
    return new Response(pages[url], { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }) as typeof fetch;
  return { seen, restore: () => (globalThis.fetch = original) };
}
const withPages = async <T,>(pages: Record<string, string>, run: () => Promise<T>) => {
  const fake = mockFetch(pages);
  try {
    return await run();
  } finally {
    fake.restore();
  }
};
const pages = () => ({ [RFI_URL]: fixture("rfi-article.html"), [ARTICLE_URL]: fixture("article-page.html") });

/** A recorded yt-dlp: answers by the arguments it is given, like the real program does. */
function fakeYtDlp(
  options: {
    meta?: Record<string, unknown>;
    captions?: string | null;
    audio?: "ok" | "fail";
    log?: string[];
    delayMs?: number;
    /** The captions are written, then yt-dlp fails on a later track, as YouTube's 429 does. */
    captionsFailAfterWriting?: boolean;
  } = {},
) {
  const calls: { kind: "meta" | "captions" | "audio"; start: number; end: number; signal?: AbortSignal; args: string[] }[] = [];
  /** Where it saved audio, so a test checks those files and not the shared folder, which other
   * test files in the same run write to as well. */
  const audioFiles: string[] = [];
  const runner: YtDlpRunner = async (args, { signal }) => {
    const kind = args.includes("--dump-single-json") ? "meta" : args.includes("--write-subs") ? "captions" : "audio";
    const call = { kind, start: Date.now(), end: 0, signal, args } as (typeof calls)[number];
    calls.push(call);
    const out = args[args.indexOf("-o") + 1];
    try {
      if (options.delayMs) await sleep(options.delayMs);
      if (kind === "meta") return { stdout: JSON.stringify(options.meta ?? JSON.parse(fixture("youtube-meta.json"))) };
      if (kind === "captions") {
        const lang = args[args.indexOf("--sub-langs") + 1].split(",")[0];
        if (options.captions !== null) await writeFile(`${out}.${lang}.json3`, options.captions ?? fixture("youtube-captions-auto.json3"));
        if (options.captionsFailAfterWriting)
          throw Object.assign(new Error("429"), { stderr: "ERROR: Unable to download video subtitles for 'fr-ar': HTTP Error 429: Too Many Requests" });
        return { stdout: "" };
      }
      if (options.audio === "fail") throw Object.assign(new Error("ffmpeg failed"), { stderr: "ERROR: ffmpeg not found" });
      const saved = out.replace("%(ext)s", "mp3");
      await writeFile(saved, Buffer.from("ID3audio"));
      audioFiles.push(saved);
      return { stdout: "" };
    } finally {
      call.end = Date.now();
    }
  };
  return { runner, calls, audioFiles };
}

// ---------- sentences from captions ----------

test("caption fragments without punctuation join into sentences, with the first start and last end", () => {
  const out = mergeCaptionSegments(parseCaptionEvents(JSON.parse(fixture("youtube-captions-auto.json3")).events));
  assert.deepEqual(
    out.map((s) => s.text),
    [
      "bonjour à tous aujourd'hui on part visiter Marseille avec mon ami Paul.",
      "Il habite près du Vieux-Port depuis dix ans et il connaît très bien la ville.",
      "Alors, M. Dupont nous attend déjà.",
    ],
  );
  assert.equal(out[0].startTimeMs, 0);
  assert.ok(out[0].endTimeMs > 6200 && out[0].endTimeMs <= out[1].startTimeMs);
  assert.equal(out[2].startTimeMs, 20000);
  assert.equal(out[2].endTimeMs, 22500);
});

test("an abbreviation or an initial doesn't end a sentence, but a plain word with a full stop does", () => {
  const out = mergeCaptionSegments([
    seg("Je vois M. Dupont et Mme Martin. Ils partent à", 0, 4000),
    seg("six heures avec J. Durand. Il a. Elle aussi.", 4000, 8000),
  ]);
  const texts = out.map((s) => s.text);
  assert.ok(texts.some((t) => t.includes("M. Dupont et Mme Martin")));
  assert.ok(texts.every((t) => !/\bM\.$/u.test(t) && !/\bMme\.$/u.test(t) && !/\bJ\.$/u.test(t)));
  // "Il a." is a real sentence end; it must not be glued to what follows only because "a" is short.
  assert.ok(texts.some((t) => /Il a\./u.test(t)) && texts.some((t) => t.startsWith("Elle aussi") || t.includes(" Elle aussi")));
  assert.equal(words(out).join(" "), "Je vois M. Dupont et Mme Martin. Ils partent à six heures avec J. Durand. Il a. Elle aussi.");
});

test("a cue holding several sentences is split and its time is shared by length", () => {
  const out = mergeCaptionSegments(
    parseCaptionEvents(JSON.parse(fixture("youtube-captions-punctuated.json3")).events),
    { minChars: 5 },
  );
  assert.deepEqual(
    out.map((s) => s.text),
    [
      "Bonjour à tous.",
      "Aujourd'hui, nous visitons le Vieux-Port.",
      "Il fait beau !",
      "Voulez-vous venir avec nous ?",
      "On part à dix heures.",
    ],
  );
  assert.equal(out[0].startTimeMs, 0);
  assert.ok(out[1].startTimeMs >= out[0].endTimeMs);
  assert.equal(out[4].endTimeMs, 9000);
});

test("a long run with no punctuation is cut at words and no text is lost", () => {
  const run = Array.from({ length: 160 }, (_, i) => `mot${i}`).join(" ");
  const out = mergeCaptionSegments([seg(run, 1000, 61000)]);
  assert.ok(out.length >= 4);
  for (const s of out) assert.ok(s.text.length <= 240, `${s.text.length} characters`);
  assert.equal(words(out).join(" "), run);
  assert.equal(out[0].startTimeMs, 1000);
  assert.equal(out.at(-1)!.endTimeMs, 61000);
});

test("times always run forward, overlapping rolling captions keep their text, nothing is empty", () => {
  const out = mergeCaptionSegments([
    seg("la première partie", 0, 3000),
    seg("la deuxième partie qui commence", 1500, 4000),
    seg("trop tôt.", 1000, 1000),
    seg("Une autre phrase arrive ensuite.", 9000, 12000),
  ]);
  assert.equal(words(out).join(" "), "la première partie la deuxième partie qui commence trop tôt. Une autre phrase arrive ensuite.");
  let previous = 0;
  for (const s of out) {
    assert.ok(s.text.length > 0);
    assert.ok(s.endTimeMs > s.startTimeMs, `${s.startTimeMs}-${s.endTimeMs}`);
    assert.ok(s.startTimeMs >= previous);
    previous = s.endTimeMs;
  }
});

test("a pause starts a new sentence, and a very long caption file merges instead of failing", () => {
  const paused = mergeCaptionSegments([seg("Une première idée assez longue ici", 0, 3000), seg("une suite qui vient après la pause", 8000, 11000)]);
  assert.equal(paused.length, 2);
  const cues = Array.from({ length: 20000 }, (_, i) => seg(i % 7 === 6 ? `fin ${i}.` : `mot${i}`, i * 500, i * 500 + 450));
  const started = Date.now();
  const out = mergeCaptionSegments(cues);
  assert.ok(Date.now() - started < 3000, "merging 20,000 cues is quick");
  assert.ok(out.length < 4000 && out.length > 1000, `${out.length} sentences`);
  assert.equal(words(out).length, 20000 + Math.floor(20000 / 7), "every cue's words are kept");
});

test("text over the lesson limit is cut after the last sentence that fits, with a warning; untimed text keeps its error", () => {
  const sentences = Array.from({ length: 3000 }, (_, i) => seg(`Voici la phrase numéro ${i} de ce long texte.`, i * 1000, i * 1000 + 900));
  const text = sentences.map((s) => s.text).join(" ");
  assert.ok(text.length > MAX_LESSON_CHARS);
  const fitted = fitToLessonLimit(text, sentences);
  assert.ok(fitted.text.length <= MAX_LESSON_CHARS);
  assert.equal(fitted.text, fitted.segments.map((s) => s.text).join(" "));
  assert.match(fitted.warning ?? "", /first \d+ of 3000 sentences/u);
  assert.equal(fitToLessonLimit("court", []).warning, undefined);
  assert.throws(() => fitToLessonLimit("x".repeat(MAX_LESSON_CHARS + 1), []), /Use a shorter lesson/u);
});

// ---------- resolvers ----------

test("every kind of source has a resolver", () => {
  assert.deepEqual(Object.keys(sourceResolvers).sort(), [...sourceKinds].sort());
});

test("text and upload sources: trimmed, titled, empty text refused except an upload that is transcribed later", async () => {
  const text = await resolveSource({ kind: "text", title: "", text: "  Bonjour tout le monde.  " });
  assert.equal(text.title, "French text");
  assert.equal(text.text, "Bonjour tout le monde.");
  assert.equal(text.sourceType, "text");
  assert.equal(text.audio, null);
  await assert.rejects(resolveSource({ kind: "text", title: "x", text: "   " }), /Paste a French text to continue\./u);
  const upload = await resolveSource({ kind: "upload", title: "Mon fichier", text: "", audioUrl: "/api/audio/a.mp3" });
  assert.equal(upload.audio, "/api/audio/a.mp3");
  assert.equal(upload.text, "");
  assert.equal(upload.sourceType, "upload");
  await assert.rejects(resolveSource({ kind: "text", title: "x", text: "a".repeat(MAX_LESSON_CHARS + 1) }), /Use a shorter lesson/u);
});

test("RFI: transcript paragraphs, trusted audio and the page link come from the page", async () => {
  const source = await withPages(pages(), () => resolveSource({ kind: "rfi", url: RFI_URL }));
  assert.equal(source.title, "Le journal en français facile");
  assert.equal(source.text, "Bonjour, voici le journal de seize heures.\n\nÀ Lyon, la mairie annonce un nouveau tramway.\n\nLes travaux commenceront au printemps prochain.");
  assert.equal(source.audio, "https://aod-fle.akamaized.net/rfi/francais/audio/jff/journal.mp3");
  assert.equal(source.sourceType, "rfi");
  assert.equal(source.sourceUrl, RFI_URL);
  assert.equal(source.timingSource, "none");
  assert.deepEqual(source.segments, []);
  await assert.rejects(resolveSource({ kind: "rfi", url: "https://example.com/x" }), /RFI/u);
});

test("article: the body paragraphs without navigation or footer, the page's own audio, a clean title", async (t) => {
  // The importer resolves the host before fetching; no real DNS in tests.
  t.mock.method(dnsPromises, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  const source = await withPages(pages(), () => resolveSource({ kind: "article", url: ARTICLE_URL }));
  assert.equal(source.title, "Un nouveau parc ouvre à Nantes");
  assert.equal(source.sourceType, "website");
  assert.equal(source.audio, "https://www.franceinfo.fr/audio/parc.mp3");
  assert.equal(source.text.split("\n\n").length, 4);
  assert.doesNotMatch(source.text, /Menu de navigation|Mentions légales/u);
  t.mock.method(dnsPromises, "lookup", async () => [{ address: "10.0.0.5", family: 4 }]);
  await assert.rejects(resolveSource({ kind: "article", url: ARTICLE_URL }), /ne peut pas être importée/u);
  await assert.rejects(resolveSource({ kind: "article", url: "http://www.franceinfo.fr/x" }), /HTTPS/u);
});

test("a connection that Node reports only as 'fetch failed' reads the way the route reads it", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  mock.method(console, "error", () => {});
  try {
    await assert.rejects(resolveSource({ kind: "rfi", url: RFI_URL }), (error: Error) => error.message === FETCH_FAILED_MESSAGE);
  } finally {
    globalThis.fetch = original;
    mock.restoreAll();
  }
});

test("YouTube: captions become sentences, audio and length are kept, the temporary files are gone", async () => {
  const fake = fakeYtDlp();
  useYtDlpRunner(fake.runner);
  try {
    const source = await resolveSource({ kind: "youtube", url: YOUTUBE_URL });
    assert.equal(source.title, "Une journée à Marseille");
    assert.equal(source.sourceType, "youtube");
    assert.equal(source.sourceUrl, YOUTUBE_URL);
    assert.equal(source.timingSource, "captions");
    assert.equal(source.durationSeconds, 212);
    assert.equal(source.segments.length, 3);
    assert.equal(source.text, source.segments.map((s) => s.text).join(" "));
    assert.match(source.audio ?? "", /^\/api\/audio\/[\w-]+\.mp3$/u);
    assert.ok(existsSync(path.join(audioDir, source.audio!.split("/").pop()!)));
    assert.deepEqual(source.warnings, []);
  } finally {
    useYtDlpRunner(null);
  }
});

test("YouTube: captions and audio download at the same time, and a failed audio is only a warning", async () => {
  const both = fakeYtDlp({ delayMs: 150 });
  useYtDlpRunner(both.runner);
  try {
    await resolveSource({ kind: "youtube", url: YOUTUBE_URL });
    const captions = both.calls.find((c) => c.kind === "captions")!;
    const audio = both.calls.find((c) => c.kind === "audio")!;
    assert.ok(audio.start < captions.end && captions.start < audio.end, "the two downloads overlap");
    // The metadata comes first: nothing is downloaded for a video that is refused.
    assert.equal(both.calls[0].kind, "meta");
  } finally {
    useYtDlpRunner(null);
  }
  const noAudio = fakeYtDlp({ audio: "fail" });
  useYtDlpRunner(noAudio.runner);
  try {
    const source = await resolveSource({ kind: "youtube", url: YOUTUBE_URL });
    assert.equal(source.audio, null);
    assert.equal(source.warnings.length, 1);
    assert.match(source.warnings[0], /Audio download was unavailable/u);
    assert.ok(source.segments.length > 0);
  } finally {
    useYtDlpRunner(null);
  }
});

test("YouTube: a video over 30 minutes, no captions and no audio, or a missing yt-dlp each say what to do, and leave no audio file", async () => {
  const long = fakeYtDlp({ meta: { title: "Long", duration: 4000 } });
  useYtDlpRunner(long.runner);
  try {
    await assert.rejects(resolveSource({ kind: "youtube", url: YOUTUBE_URL }), /dure plus de 30 minutes/u);
    assert.deepEqual(long.calls.map((c) => c.kind), ["meta"]);
  } finally {
    useYtDlpRunner(null);
  }
  const nothing = fakeYtDlp({ captions: null, audio: "fail" });
  useYtDlpRunner(nothing.runner);
  try {
    await assert.rejects(resolveSource({ kind: "youtube", url: YOUTUBE_URL }), /n’a ni sous-titres français ni audio que l’on puisse transcrire/u);
  } finally {
    useYtDlpRunner(null);
  }
  // Captions refused after the audio was already saved: that audio must not stay behind.
  const audioKept = fakeYtDlp();
  const refused: YtDlpRunner = async (args, options) => {
    if (args.includes("--write-subs")) throw Object.assign(new Error("blocked"), { stderr: "HTTP Error 429" });
    return audioKept.runner(args, options);
  };
  useYtDlpRunner(refused);
  try {
    await assert.rejects(resolveSource({ kind: "youtube", url: YOUTUBE_URL }), /Cette vidéo YouTube n’a pas pu être importée/u);
  } finally {
    useYtDlpRunner(null);
  }
  assert.equal(audioKept.audioFiles.length, 1, "the audio was saved before the captions were refused");
  assert.ok(!existsSync(audioKept.audioFiles[0]), "no orphan audio file");
  useYtDlpRunner(async () => {
    throw Object.assign(new Error("spawn yt-dlp ENOENT"), { code: "ENOENT" });
  });
  try {
    await assert.rejects(resolveSource({ kind: "youtube", url: YOUTUBE_URL }), /demande des outils qui ne sont pas installés/u);
  } finally {
    useYtDlpRunner(null);
  }
});

test("YouTube: captions longer than the lesson limit give a shorter lesson and a warning, not an error", async () => {
  const events = Array.from({ length: 3200 }, (_, i) => ({
    tStartMs: i * 500,
    dDurationMs: 480,
    segs: [{ utf8: i % 4 === 3 ? `la phrase ${i} se termine ici sans fin.` : `un fragment de phrase ${i} qui continue` }],
  }));
  const fake = fakeYtDlp({ captions: JSON.stringify({ events }), meta: { title: "Très long", duration: 1700 } });
  useYtDlpRunner(fake.runner);
  try {
    const source = await resolveSource({ kind: "youtube", url: YOUTUBE_URL });
    assert.ok(source.text.length <= MAX_LESSON_CHARS);
    assert.ok(source.segments.length > 100);
    assert.ok(source.warnings.some((w) => /very long/u.test(w)));
  } finally {
    useYtDlpRunner(null);
  }
});

// ---------- real YouTube findings (7.1 follow-up: the first real links) ----------

test("YouTube: sound cues and music notes in captions are not part of the lesson text", () => {
  assert.equal(stripCaptionNoise("[Musique] bonjour et bienvenue [Applaudissements] à tous ♪"), "bonjour et bienvenue à tous");
  assert.equal(stripCaptionNoise("[musique]"), "");
  assert.equal(stripCaptionNoise("la clé [sic] est là"), "la clé est là");
  const cues = parseCaptionEvents([
    { tStartMs: 0, dDurationMs: 2000, segs: [{ utf8: "[Musique]" }] },
    { tStartMs: 2000, dDurationMs: 2000, segs: [{ utf8: "[Musique] bonjour à tous" }] },
  ]);
  assert.deepEqual(cues.map((cue) => cue.text), ["bonjour à tous"]);
});

test("YouTube: the track to download is a person's French, else the French YouTube heard, never a translation", () => {
  const ask = (meta: Record<string, unknown>) => pickCaptionTrack(meta);
  // A person's captions beat the automatic ones, and regional French counts.
  assert.deepEqual(ask({ subtitles: { fr: [], en: [] }, automatic_captions: { "fr-orig": [], fr: [] }, language: "fr" }), ["fr"]);
  assert.deepEqual(ask({ subtitles: { "fr-CA": [] }, automatic_captions: { fr: [] }, language: "en" }), ["fr-CA"]);
  // Automatic captions of a French video: the original track, which exists next to the plain one.
  assert.deepEqual(ask({ subtitles: {}, automatic_captions: { fr: [], "fr-orig": [] }, language: "fr" }), ["fr-orig"]);
  // An odd track name is not French captions, and a translated one (fr-ar) is not asked for.
  assert.equal(ask({ subtitles: { "fr-VCpDhaG5uF0": [] }, automatic_captions: {}, language: "fr" }), null);
  assert.equal(ask({ subtitles: {}, automatic_captions: { "fr-ar": [] }, language: "fr" }), null);
  // Plain automatic `fr` is a machine translation on a video in another language, not on one in French or one that doesn't say.
  assert.equal(ask({ subtitles: {}, automatic_captions: { fr: [] }, language: "en" }), null);
  assert.deepEqual(ask({ subtitles: {}, automatic_captions: { fr: [] }, language: "fr-FR" }), ["fr"]);
  assert.deepEqual(ask({ subtitles: {}, automatic_captions: { fr: [] } }), ["fr"]);
  // Nothing at all: no French captions. Metadata that doesn't say: stay open to the two tracks.
  assert.equal(ask({ subtitles: {}, automatic_captions: {} }), null);
  assert.equal(ask({ title: "x" }), undefined);
  // The file read is the track asked for, then the next, then any.
  assert.equal(chooseCaptionFile(["captions.fr-orig.json3", "captions.fr.json3"], ["fr", "fr-orig"]), "captions.fr.json3");
  assert.equal(chooseCaptionFile(["captions.fr-orig.json3"], ["fr", "fr-orig"]), "captions.fr-orig.json3");
  assert.equal(chooseCaptionFile(["captions.fr-ar.json3"], ["fr"]), "captions.fr-ar.json3");
  assert.equal(chooseCaptionFile(["notes.txt"], ["fr"]), undefined);
});

test("YouTube: only the chosen caption track is asked for, and a late failure on another track keeps the captions that arrived", async () => {
  const meta = { title: "Une journée à Marseille", duration: 212, language: "fr", subtitles: { fr: [] }, automatic_captions: { fr: [], "fr-orig": [], "fr-ar": [], "fr-es": [] } };
  const fake = fakeYtDlp({ meta });
  useYtDlpRunner(fake.runner);
  try {
    await resolveSource({ kind: "youtube", url: YOUTUBE_URL });
    const captions = fake.calls.find((c) => c.kind === "captions")!;
    assert.equal(captions.args[captions.args.indexOf("--sub-langs") + 1], "fr");
  } finally {
    useYtDlpRunner(null);
  }
  const auto = fakeYtDlp({ meta: { ...meta, subtitles: {} } });
  useYtDlpRunner(auto.runner);
  try {
    const source = await resolveSource({ kind: "youtube", url: YOUTUBE_URL });
    const captions = auto.calls.find((c) => c.kind === "captions")!;
    assert.equal(captions.args[captions.args.indexOf("--sub-langs") + 1], "fr-orig");
    assert.equal(source.segments.length, 3);
  } finally {
    useYtDlpRunner(null);
  }
  const late = fakeYtDlp({ meta, captionsFailAfterWriting: true });
  useYtDlpRunner(late.runner);
  try {
    const source = await resolveSource({ kind: "youtube", url: YOUTUBE_URL });
    assert.equal(source.segments.length, 3, "the file that arrived is used");
  } finally {
    useYtDlpRunner(null);
  }
});

test("YouTube: a video with no French captions asks for none, and one whose only French is a translation counts as having none", async () => {
  for (const automatic of [{}, { fr: [] }] as Record<string, unknown[]>[]) {
    const none = fakeYtDlp({ captions: null, audio: "fail", meta: { title: "Satie", duration: 240, language: automatic.fr ? "en" : undefined, subtitles: {}, automatic_captions: automatic } });
    useYtDlpRunner(none.runner);
    try {
      await assert.rejects(resolveSource({ kind: "youtube", url: YOUTUBE_URL }), /n’a ni sous-titres français ni audio/u);
      assert.ok(!none.calls.some((c) => c.kind === "captions"), "no caption download was tried");
    } finally {
      useYtDlpRunner(null);
    }
  }
});

// ---------- the job ----------

test("the link-source job's input is strict, and its result is the resolved source", async () => {
  assert.equal(linkSourceInputSchema.safeParse({ kind: "text", title: "t", text: "x", extra: 1 }).success, false);
  assert.equal(linkSourceInputSchema.safeParse({ kind: "rfi", url: RFI_URL }).success, true);
  assert.equal(linkSourceInputSchema.safeParse({ kind: "ftp", url: "x" }).success, false);
  const direct = await resolveSource({ kind: "text", title: "Titre", text: "Bonjour.\n\nÀ demain." });
  const viaJob = await resolveSourceInJob({ kind: "text", title: "Titre", text: "Bonjour.\n\nÀ demain." });
  assert.deepEqual(viaJob, direct);
  const rows = await db.generationJob.findMany({ where: { recipe: LINK_SOURCE_RECIPE } });
  assert.ok(rows.length >= 1);
  assert.equal(rows.at(-1)!.provider, "none");
});

test("a source that can't be used fails the job with the same sentence, and the part is marked failed for Retry", async () => {
  await assert.rejects(resolveSourceInJob({ kind: "text", title: "x", text: "   " }), /Paste a French text to continue\./u);
  await assert.rejects(resolveSourceInJob({ kind: "rfi", url: "https://example.com/not-rfi" }), /Use an HTTPS RFI article or rfi\.my link\./u);
  const failed = await db.generationJob.findFirstOrThrow({ where: { recipe: LINK_SOURCE_RECIPE, status: "failed" }, orderBy: { createdAt: "desc" } });
  const part = await db.generationPart.findFirstOrThrow({ where: { jobId: failed.id, key: "source" } });
  assert.equal(part.status, "failed");
});

test("a job whose input isn't a valid source fails before any resolver runs", async (t) => {
  let called = false;
  const recipe = {
    ...createLinkSourceRecipe(async () => {
      called = true;
      throw new Error("must not run");
    }),
    name: `link-source-input-${Math.random().toString(36).slice(2)}`,
  };
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "none", input: { kind: "rfi", url: RFI_URL, extra: true } });
  const worker = createGenerationWorker({ recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]), leaseMs: 5_000, heartbeatMs: 80, pollMs: 20 });
  t.after(() => worker.close());
  await waitFor("failed", async () => (await db.generationJob.findUniqueOrThrow({ where: { id } })).status === "failed");
  assert.equal(called, false);
  assert.equal(await readGenerationResult(id), null);
});

test("stopping the job stops the work: the resolver's signal aborts and the job ends stopped", async (t) => {
  let seen: AbortSignal | undefined;
  const recipe = {
    ...createLinkSourceRecipe(async (_input, context) => {
      const signal = context?.signal;
      seen = signal;
      await new Promise((_resolve, reject) => signal?.addEventListener("abort", () => reject(signal.reason)));
      throw new Error("unreachable");
    }),
    name: `link-source-stop-${Math.random().toString(36).slice(2)}`,
  };
  const id = await enqueueGenerationJob({ owner: "test", recipe: recipe.name, provider: "none", input: { kind: "text", title: "t", text: "x" } });
  const worker = createGenerationWorker({ recipes: new Map([[recipe.name, compileGenerationRecipe(recipe)]]), leaseMs: 5_000, heartbeatMs: 80, pollMs: 20 });
  t.after(() => worker.close());
  await waitFor("the resolver to start", () => seen);
  await changeGenerationJob("stop", id);
  await waitFor("the signal", () => seen!.aborted);
  await waitFor("stopped", async () => (await db.generationJob.findUniqueOrThrow({ where: { id } })).status === "stopped");
});

// ---------- the route ----------

const ingest = (body: unknown) =>
  POST(new Request("http://localhost/api/ingest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
const lessonOf = async (id: string) =>
  db.lesson.findUniqueOrThrow({ where: { id }, include: { sentences: { orderBy: { orderIndex: "asc" } } } });
/** A lesson without what differs between two runs. */
const shape = (lesson: Awaited<ReturnType<typeof lessonOf>>) => ({
  ...Object.fromEntries(
    Object.entries(lesson).filter(([key]) => !["id", "createdAt", "updatedAt", "sentences"].includes(key) && !(lesson[key as keyof typeof lesson] instanceof Date)),
  ),
  sentences: lesson.sentences.map(({ id: _id, lessonId: _lessonId, ...rest }) => rest),
});
const withEngine = async <T,>(value: "legacy" | "v2", run: () => Promise<T>) => {
  const before = process.env.FRENCHPREP_ENGINE_LINK_LESSON;
  process.env.FRENCHPREP_ENGINE_LINK_LESSON = value;
  try {
    return await run();
  } finally {
    if (before === undefined) delete process.env.FRENCHPREP_ENGINE_LINK_LESSON;
    else process.env.FRENCHPREP_ENGINE_LINK_LESSON = before;
  }
};
const jobCount = () => db.generationJob.count({ where: { recipe: LINK_SOURCE_RECIPE } });

test("the link-lesson recipe stays on the old path by default", () => {
  assert.equal(engineFor("link-lesson", {}), "legacy");
});

test("pasted text and RFI make the same lesson on the old path and in a job; only the job path creates a job row", async (t) => {
  t.mock.method(dnsPromises, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  const body = (extra: object) => ({ level: "B2", skill: "listening", exam: "tef", ...extra });
  const cases = [
    body({ type: "rfi", url: RFI_URL }),
    body({ type: "website", url: ARTICLE_URL, skill: "reading", exam: "tcf" }),
  ];
  for (const request of cases) {
    const legacyBefore = await jobCount();
    const old = await withPages(pages(), () => withEngine("legacy", () => ingest(request)));
    const oldBody = await old.json();
    assert.equal(old.status, 200, JSON.stringify(oldBody));
    assert.equal(await jobCount(), legacyBefore, "the old path creates no job");
    const next = await withPages(pages(), () => withEngine("v2", () => ingest(request)));
    const nextBody = await next.json();
    assert.equal(next.status, 200, JSON.stringify(nextBody));
    assert.equal(await jobCount(), legacyBefore + 1, "the new path fetches in one job");
    assert.deepEqual(shape(await lessonOf(nextBody.id)), shape(await lessonOf(oldBody.id)));
  }
  // Text is never fetched, so it never needs a job.
  const before = await jobCount();
  const text = await withEngine("v2", () => ingest({ type: "text", title: "Mon texte", rawText: "Un.\n\nDeux.", level: "A2", skill: "reading" }));
  assert.equal(text.status, 200);
  assert.equal(await jobCount(), before);
  assert.deepEqual((await lessonOf((await text.json()).id)).sentences.map((s) => s.frenchText), ["Un.", "Deux."]);
});

test("a YouTube link becomes timed sentences in a job on the new path and inline on the old, with the same lesson", async () => {
  const fake = fakeYtDlp();
  useYtDlpRunner(fake.runner);
  try {
    const request = { type: "youtube", url: YOUTUBE_URL, level: "B1", skill: "listening" };
    const before = await jobCount();
    const old = await withEngine("legacy", () => ingest(request));
    const oldBody = await old.json();
    assert.equal(old.status, 200, JSON.stringify(oldBody));
    assert.equal(await jobCount(), before);
    const next = await withEngine("v2", () => ingest(request));
    const nextBody = await next.json();
    assert.equal(next.status, 200, JSON.stringify(nextBody));
    assert.equal(await jobCount(), before + 1);
    const lesson = await lessonOf(nextBody.id);
    assert.equal(lesson.sentences.length, 3);
    assert.equal(lesson.timingSource, "captions");
    assert.equal(lesson.sentences[0].startTimeMs, 0);
    assert.equal(lesson.rawText, lesson.sentences.map((s) => s.frenchText).join(" "));
    const old2 = await lessonOf(oldBody.id);
    const strip = (l: typeof lesson) => ({ ...shape(l), audioUrl: undefined });
    assert.deepEqual(strip(lesson), strip(old2));
  } finally {
    useYtDlpRunner(null);
  }
});

test("errors reach the learner in the same words from both paths", async () => {
  const cases = [
    [{ type: "text", title: "x", rawText: "  " }, "Paste a French text to continue."],
    [{ type: "rfi", url: "https://example.com/x" }, "Use an HTTPS RFI article or rfi.my link."],
    [{ type: "youtube", url: "https://example.com/x" }, "Enter a valid YouTube video link."],
    [{ type: "youtube", url: "http://www.youtube.com/watch?v=abcdefghijk" }, "Use an HTTPS YouTube link."],
  ] as const;
  for (const engine of ["legacy", "v2"] as const)
    for (const [request, message] of cases) {
      const response = await withEngine(engine, () => ingest(request));
      const body = await response.json();
      assert.equal(response.status, 400);
      assert.equal(body.error, message, engine);
    }
});

after(async () => {
  await closeSourceWorker();
  await db.$disconnect();
});
