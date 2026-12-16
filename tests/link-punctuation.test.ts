// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  PUNCTUATION_WINDOW_CHARS,
  foldLetters,
  needsPunctuation,
  punctuateSegments,
  punctuationPrompt,
  readPunctuation,
  restoreWords,
  windowsOf,
  type Asker,
} from "../src/lib/ingestion/punctuate";
import type { SourceSegment } from "../src/lib/ingestion/sources";

// Chunk 7.1 follow-up: unpunctuated automatic captions get sentences, and the words never change.

const NL = String.fromCharCode(10);
const FENCE = String.fromCharCode(96).repeat(3);
const seg = (text: string, startTimeMs: number, endTimeMs: number): SourceSegment => ({ text, startTimeMs, endTimeMs });

/** Rows as the caption merge leaves them for automatic captions with no punctuation: cut by length. */
const RAW = [
  seg("bonjour et bienvenue dans un nouvel épisode d' easy french aujourd'hui nous sommes dans le dixième arrondissement de paris un des quartiers jeunes et nous allons demander aux parisiens pourquoi est-ce", 0, 14000),
  seg("qu'ils ont décidé d'emménager à paris on y va est-ce que vous habitez à paris non et non est-ce que vous aimeriez habiter à paris oui ça l'est moins et pourquoi moi j'ai vécu quelques mois pour mes", 14000, 40000),
  seg("études et j'aime vraiment énormément l'offre culturelle et il y a tellement de choses qui se passent c'est surtout pour ça ok maintenant vous habitez où en suisse je reviens c'est moins rigolo", 40000, 58000),
];
// More words than the minimum, none of them ending a sentence.
const MANY = Array.from({ length: 4 }, (_, i) => seg(RAW[i % 3].text, i * 20000, (i + 1) * 20000));

const GOOD = {
  sentences: [
    "Bonjour et bienvenue dans un nouvel épisode d'Easy French.",
    "Aujourd'hui, nous sommes dans le dixième arrondissement de Paris, un des quartiers jeunes, et nous allons demander aux Parisiens pourquoi est-ce qu'ils ont décidé d'emménager à Paris.",
    "On y va.",
    "Est-ce que vous habitez à Paris ?",
    "Non.",
    "Et non, est-ce que vous aimeriez habiter à Paris ?",
    "Oui, ça l'est moins, et pourquoi ?",
    "Moi, j'ai vécu quelques mois pour mes études et j'aime vraiment énormément l'offre culturelle.",
    "Et il y a tellement de choses qui se passent, c'est surtout pour ça.",
    "Ok, maintenant vous habitez où ?",
    "En Suisse, je reviens.",
    "C'est moins rigolo.",
  ],
};

test("captions without punctuation are found by counting sentence ends, and short or punctuated ones are not", () => {
  assert.equal(needsPunctuation(MANY), true);
  assert.equal(needsPunctuation(RAW.slice(0, 1)), false, "too little text to decide");
  const punctuated = GOOD.sentences.map((text, i) => seg(text, i * 1000, i * 1000 + 900));
  assert.equal(needsPunctuation([...punctuated, ...punctuated, ...punctuated]), false);
  // A text with a few sentence ends in a long run is still unpunctuated: 1 in 200 words.
  const sparse = [seg(`${RAW[0].text} ${RAW[1].text} ${RAW[2].text} ${RAW[0].text} ${RAW[1].text}. ${RAW[2].text}`, 0, 1000)];
  assert.equal(needsPunctuation(sparse), true);
});

test("the word check ignores punctuation, capitals, spaces and apostrophes and nothing else", () => {
  assert.equal(foldLetters("Aujourd'hui, nous sommes à Paris !"), foldLetters("aujourd' hui nous sommes à paris"));
  assert.equal(foldLetters("d'Easy French."), foldLetters("d' easy french"));
  assert.notEqual(foldLetters("nous sommes"), foldLetters("nous étions"));
  assert.notEqual(foldLetters("il y a"), foldLetters("il y a a"));
  assert.notEqual(foldLetters("10 ans"), foldLetters("dix ans"));
  assert.notEqual(foldLetters("en 2020"), foldLetters("en 2021"), "a digit is part of the words");
});

test("a good reply becomes sentences whose times follow the original rows, in order, with no overlap", () => {
  const out = readPunctuation(RAW, JSON.stringify(GOOD))!;
  assert.equal(out.length, GOOD.sentences.length);
  assert.deepEqual(out.map((s) => s.text), GOOD.sentences);
  assert.equal(out[0].startTimeMs, 0);
  assert.ok(out[out.length - 1].endTimeMs <= 58000 && out[out.length - 1].endTimeMs > 55000);
  for (let i = 1; i < out.length; i++) {
    assert.ok(out[i].startTimeMs >= out[i - 1].startTimeMs, `row ${i} starts after row ${i - 1}`);
    assert.ok(out[i].endTimeMs >= out[i].startTimeMs);
    assert.ok(out[i].startTimeMs >= out[i - 1].endTimeMs - 1, `row ${i} doesn't overlap row ${i - 1}`);
  }
  // Each sentence lasts as long as its words do: together they cover the video.
  assert.ok(out.reduce((sum, s) => sum + (s.endTimeMs - s.startTimeMs), 0) >= 0.9 * 58000);
  // A sentence that sits in the second row's time starts inside it.
  const est = out.find((s) => s.text.startsWith("Est-ce que vous habitez"))!;
  assert.ok(est.startTimeMs >= 14000 && est.startTimeMs < 40000);
});

test("a word the model changed is put back as the source had it, and a reply that rewrote more than punctuation is refused", () => {
  const source = RAW.map((r) => r.text).join(" ");
  const reply = (sentences: unknown) => readPunctuation(RAW, JSON.stringify({ sentences }));
  const same = (out: { text: string }[] | null) => out && foldLetters(out.map((s) => s.text).join(" ")) === foldLetters(source);
  // « jeunes » made singular, « j'ai vécu » swapped, a sentence dropped and words made up: the words come out as the source's.
  const changed = [...GOOD.sentences];
  changed[1] = changed[1].replace("jeunes", "jeune");
  changed[7] = changed[7].replace("j'ai vécu", "j'ai habité");
  const fixed = reply(changed);
  assert.ok(same(fixed), "the source's words, in order");
  assert.match(fixed!.map((s) => s.text).join(" "), /quartiers jeunes/u);
  assert.match(fixed!.map((s) => s.text).join(" "), /j'ai vécu/u);
  assert.doesNotMatch(fixed!.map((s) => s.text).join(" "), /habité|jeune,/u);
  assert.ok(same(reply(GOOD.sentences.filter((_, i) => i !== 2))), "a short sentence dropped: its words are put back");
  assert.equal(reply(GOOD.sentences.slice(1)), null, "a whole opening sentence dropped is more than punctuation");
  const added = reply([...GOOD.sentences, "Merci beaucoup."]);
  assert.ok(same(added), "words made up are removed");
  assert.doesNotMatch(added!.map((s) => s.text).join(" "), /merci/iu);
  // The model's punctuation survives where the words agree.
  assert.ok(fixed!.some((s) => s.text === "Est-ce que vous habitez à Paris ?"));
  // Rewriting the text, not just punctuating it, is refused.
  assert.equal(reply(GOOD.sentences.map((s) => s.split(" ").reverse().join(" "))), null);
  assert.equal(reply(["Bonjour à tous, voici une tout autre histoire qui n'a rien à voir avec le texte."]), null);
  assert.equal(reply([]), null);
  assert.equal(reply([1, 2]), null);
  assert.equal(reply("Bonjour."), null);
  assert.equal(readPunctuation(RAW, "pas du JSON"), null);
  assert.equal(readPunctuation(RAW, JSON.stringify(GOOD).slice(0, 200)), null, "a reply cut off");
  assert.ok(readPunctuation(RAW, FENCE + "json" + NL + JSON.stringify(GOOD) + NL + FENCE), "a fenced reply is fine");
});

test("a whole passage in one element is cut at its own sentence ends, and text left without sentences counts as not done", () => {
  const one = readPunctuation(RAW, JSON.stringify({ sentences: [GOOD.sentences.join(" ")] }))!;
  assert.ok(one.length >= 8, "cut into sentences");
  assert.ok(one.every((s) => /[.!?…]$/u.test(s.text)));
  for (let i = 1; i < one.length; i++) assert.ok(one[i].startTimeMs >= one[i - 1].startTimeMs);
  // The words are right but nothing was punctuated: the rows stay as they were.
  assert.equal(readPunctuation(RAW, JSON.stringify({ sentences: [RAW.map((r) => r.text).join(" ")] })), null);
  assert.equal(readPunctuation(RAW, JSON.stringify({ sentences: RAW.map((r) => r.text) })), null);
});

test("restoring words: matching words keep the reply's form, others are the source's, and the order never changes", () => {
  const text = "le petit chat de ma voisine dort toute la journée dans la grande maison près de la rivière avec paul et sa soeur et ils jouent ensemble dans le jardin tous les matins avant de partir à l'école avec leurs amis du quartier";
  const out = restoreWords(text, ["Le petit chat de ma voisine dormait toute la journée dans la grande maison, près de la rivière.", "Avec Paul et sa soeur et ils jouent ensemble dans le jardin tous les matins avant de partir à l'école avec leurs amis du quartier."])!;
  assert.deepEqual(out, ["Le petit chat de ma voisine dort toute la journée dans la grande maison, près de la rivière.", "Avec Paul et sa soeur et ils jouent ensemble dans le jardin tous les matins avant de partir à l'école avec leurs amis du quartier."]);
  assert.equal(restoreWords("le chat dort", ["Quelque chose d'entièrement différent maintenant."]), null);
  assert.equal(restoreWords("", ["Bonjour."]), null);
});

test("the prompt carries the text and the rule about words, and a long text goes in windows between rows", () => {
  const prompt = punctuationPrompt("bonjour à tous");
  assert.match(prompt, /Ne changez, n’ajoutez, ne supprimez et ne déplacez aucun mot/u);
  assert.match(prompt, /\{"sentences"/u);
  assert.ok(prompt.endsWith("bonjour à tous"));
  const long = Array.from({ length: 150 }, (_, i) => seg(`${"mot ".repeat(50)}numéro${i}`, i * 1000, i * 1000 + 900));
  const windows = windowsOf(long);
  assert.ok(windows.length > 1);
  assert.equal(windows.flat().length, long.length, "no row lost or repeated");
  for (const window of windows) assert.ok(window.map((s) => s.text).join(" ").length <= PUNCTUATION_WINDOW_CHARS + 300);
  assert.equal(windowsOf(RAW).length, 1);
});

test("punctuating: one call for a normal video, the sentences replace the rows, the report says what happened", async () => {
  const prompts: string[] = [];
  const ask: Asker = async (prompt) => (prompts.push(prompt), JSON.stringify(GOOD));
  const out = await punctuateSegments(RAW, ask);
  assert.equal(prompts.length, 1);
  assert.deepEqual(out.report, { calls: 1, windows: 1, applied: 1, kept: 0, reasons: [] });
  assert.equal(foldLetters(out.segments.map((s) => s.text).join(" ")), foldLetters(RAW.map((s) => s.text).join(" ")));
  assert.ok(out.segments.length >= 6 && out.segments.length < GOOD.sentences.length, "one-word answers are joined to a neighbour, not left as rows");
  // Rows now end at sentence ends.
  assert.ok(out.segments.every((s) => /[.!?…]["»”’)\]]*$/u.test(s.text)));
  let end = 0;
  for (const s of out.segments) {
    assert.ok(s.startTimeMs >= end - 1 && s.endTimeMs >= s.startTimeMs);
    end = s.endTimeMs;
  }
});

test("a call that fails, throws or returns changed words leaves the rows as they were", async () => {
  for (const ask of [
    (async () => {
      throw new Error("network down");
    }) as Asker,
    (async () => "pas du JSON") as Asker,
    (async () => JSON.stringify({ sentences: GOOD.sentences.map((s) => s.split(" ").reverse().join(" ")) })) as Asker,
  ]) {
    const out = await punctuateSegments(RAW, ask);
    assert.deepEqual(out.segments, RAW);
    assert.deepEqual({ ...out.report, reasons: out.report.reasons.length }, { calls: 1, windows: 1, applied: 0, kept: 1, reasons: 1 });
  }
});

test("a stop is passed on, not hidden as a failed pass", async () => {
  const controller = new AbortController();
  const ask: Asker = async () => {
    controller.abort();
    throw new Error("stopped");
  };
  await assert.rejects(punctuateSegments(RAW, ask, controller.signal), /stopped/u);
});

test("windows: one that fails keeps its rows, and a sentence cut at a window's end is joined to the next", async () => {
  const long = Array.from({ length: 150 }, (_, i) => seg(`${"mot ".repeat(50)}numéro${i}`, i * 1000, i * 1000 + 900));
  const windows = windowsOf(long);
  assert.ok(windows.length >= 2);
  // Window answers: each as one sentence per row, the first window's last sentence left open.
  const answer = (window: SourceSegment[], open: boolean) => ({
    sentences: window.map((s, i) => `${s.text[0].toUpperCase()}${s.text.slice(1)}${open && i === window.length - 1 ? "" : "."}`),
  });
  const prompts: string[] = [];
  const ask: Asker = async (prompt) => {
    prompts.push(prompt);
    const index = windows.findIndex((w) => prompt.endsWith(w.map((s) => s.text).join(" ")));
    return JSON.stringify(answer(windows[index], index === 0));
  };
  const out = await punctuateSegments(long, ask);
  assert.equal(out.report.calls, windows.length);
  assert.equal(out.report.applied, windows.length);
  assert.equal(foldLetters(out.segments.map((s) => s.text).join(" ")), foldLetters(long.map((s) => s.text).join(" ")));
  // The open sentence at the end of window 1 and the first of window 2 became one row.
  const last = windows[0][windows[0].length - 1].text.slice(-9);
  const joined = out.segments.find((s) => s.text.includes(last))!;
  assert.ok(joined.text.length > windows[0][windows[0].length - 1].text.length + 20, "joined with the next window's first sentence");
  // A window that fails leaves only its own rows.
  const failing: Asker = async (prompt) => {
    if (prompt.endsWith(windows[0].map((s) => s.text).join(" "))) throw new Error("down");
    return ask(prompt);
  };
  const part = await punctuateSegments(long, failing);
  assert.equal(part.report.kept, 1);
  assert.equal(part.report.applied, windows.length - 1);
  assert.equal(foldLetters(part.segments.map((s) => s.text).join(" ")), foldLetters(long.map((s) => s.text).join(" ")));
});
