// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { generate, type Provider } from "@/lib/ai/client";
import { parseGeneratedJson } from "@/lib/ai/parse-generated-json";
import { mergeCaptionSegments, splitAtSentenceEnds, type SourceSegment } from "./sources";

/**
 * Automatic captions of a video often carry no punctuation at all, so the caption rows can only be
 * cut by length and end in the middle of sentences. This gives such text its punctuation and
 * capitals with one model call (two or three for a very long video), and nothing else:
 *
 * - **Whether it runs is decided by code** (`needsPunctuation`): punctuated captions, RFI and
 *   articles never cost a call.
 * - **The words can't change.** The reply is accepted only when its letters and digits, in order,
 *   are exactly the source's (`foldLetters`): punctuation, capitals, spaces and apostrophes may
 *   change, a word may not. A window that fails the check keeps its original rows.
 * - **Timing is carried over, not asked for.** Each new sentence takes its start and end from where
 *   its letters sit in the original rows' time (`timeAtLetter`), so times stay in order.
 * - **A failure is never the lesson's.** A call that throws or returns something unusable leaves
 *   that window as it was; only a stop (the learner's) is passed on.
 */

/** Sentence ends per 100 words below which captions count as unpunctuated. Punctuated ones have 4 to 6. */
export const PUNCTUATION_RATE = 1.5;
/** Fewer words than this and the sample says too little to decide. */
const MIN_WORDS = 60;
/** One call's share of text, in characters, cut between rows. */
export const PUNCTUATION_WINDOW_CHARS = 8000;

const TERMINATOR = /[.!?…]+(?=["»”’)\]]*(?:\s|$))/gu;
const TAIL_TERMINATOR = /[.!?…]["»”’)\]]*$/u;

/** True when the text has so few sentence ends that rows cut by length would split sentences. */
export function needsPunctuation(segments: readonly SourceSegment[]) {
  const text = segments.map((s) => s.text).join(" ");
  const words = text.split(/\s+/u).filter(Boolean).length;
  if (words < MIN_WORDS) return false;
  const ends = (text.match(TERMINATOR) ?? []).length;
  return (ends / words) * 100 < PUNCTUATION_RATE;
}

/** Letters and digits only, lower case: what must not change. */
export function foldLetters(text: string) {
  return text.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

type Timed = { start: number; end: number; startMs: number; endMs: number };
/** Where each original row sits in the stream of letters, with its time. */
function letterMap(segments: readonly SourceSegment[]) {
  const map: Timed[] = [];
  let at = 0;
  for (const segment of segments) {
    const length = foldLetters(segment.text).length;
    if (!length) continue;
    map.push({ start: at, end: at + length, startMs: segment.startTimeMs, endMs: Math.max(segment.endTimeMs, segment.startTimeMs) });
    at += length;
  }
  return map;
}
/** The time at a position in the stream of letters. A start at a row's edge belongs to the next row. */
function timeAtLetter(map: readonly Timed[], offset: number, edge: "start" | "end") {
  const row = map.find((item) => (edge === "start" ? offset < item.end : offset <= item.end && offset > item.start)) ?? map[map.length - 1];
  const share = row.end === row.start ? 0 : Math.min(1, Math.max(0, (offset - row.start) / (row.end - row.start)));
  return Math.round(row.startMs + (row.endMs - row.startMs) * share);
}

/** Cuts rows into windows of about `chars` characters, between rows. */
export function windowsOf(segments: readonly SourceSegment[], chars = PUNCTUATION_WINDOW_CHARS) {
  const windows: SourceSegment[][] = [];
  let size = 0;
  for (const segment of segments) {
    if (!windows.length || (size + segment.text.length + 1 > chars && windows[windows.length - 1].length)) {
      windows.push([]);
      size = 0;
    }
    windows[windows.length - 1].push(segment);
    size += segment.text.length + 1;
  }
  return windows;
}

export function punctuationPrompt(text: string) {
  return [
    "Voici la transcription automatique d’une vidéo en français. Elle n’a presque pas de ponctuation ni de majuscules.",
    "Rendez le même texte, phrase par phrase.",
    "",
    "Règles :",
    "- Ajoutez seulement la ponctuation, les majuscules (début de phrase, noms propres) et les apostrophes ou traits d’union qui manquent.",
    "- Ne changez, n’ajoutez, ne supprimez et ne déplacez aucun mot, même s’il semble faux, répété ou mal reconnu. Ne corrigez rien : « demander au parisien » devient « demander au Parisien », jamais « aux Parisiens ». Gardez les hésitations et les répétitions.",
    "- Une phrase par élément de la liste, avec sa ponctuation finale. Une réplique courte (« Oui. », « Merci. ») est une phrase.",
    "- Le texte peut commencer ou finir au milieu d’une phrase : dans ce cas, ne mettez pas de majuscule au premier mot ni de point final à la dernière phrase.",
    "",
    'Répondez uniquement par un objet JSON : {"sentences": ["…", "…"]}',
    "",
    "Texte :",
    text,
  ].join("\n");
}

type Sentence = SourceSegment;

/** The share of the source's words the reply must keep for its punctuation to be worth using. */
export const MIN_WORDS_KEPT = 0.95;
const PIECES = /[\p{L}\p{N}]+|[^\p{L}\p{N}]+/gu;
const WORD = /^[\p{L}\p{N}]/u;

/**
 * The reply's sentences with the source's words: where a word agrees (letters only, any case) the
 * reply's own spelling, capitals and punctuation stay; a word the reply changed or dropped is put
 * back as the source had it, and a word the reply made up is removed. Null when the reply kept
 * fewer than `MIN_WORDS_KEPT` of the source's words (it rewrote more than punctuation).
 */
export function restoreWords(source: string, sentences: readonly string[]): string[] | null {
  const words = (text: string) => (text.normalize("NFC").match(PIECES) ?? []).filter((piece) => WORD.test(piece));
  const sourceWords = words(source);
  const pieces = sentences.map((sentence) => sentence.normalize("NFC").match(PIECES) ?? []);
  const modelWords: { sentence: number; piece: number; folded: string }[] = [];
  pieces.forEach((list, sentence) =>
    list.forEach((piece, index) => WORD.test(piece) && modelWords.push({ sentence, piece: index, folded: piece.toLowerCase() })),
  );
  const n = sourceWords.length;
  const m = modelWords.length;
  if (!n || !m || n * m > 16_000_000) return null;
  // Longest common run of words, kept as a table from the end so the walk below goes forward.
  const width = m + 1;
  const table = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      table[i * width + j] =
        sourceWords[i].toLowerCase() === modelWords[j].folded
          ? table[(i + 1) * width + j + 1] + 1
          : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  if (table[0] < n * MIN_WORDS_KEPT) return null;
  const dropped = new Set<number>();
  const after = new Map<number, string[]>();
  const before: string[] = [];
  let last = -1;
  const put = (word: string) => (last < 0 ? before.push(word) : after.set(last, [...(after.get(last) ?? []), word]));
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && sourceWords[i].toLowerCase() === modelWords[j].folded && table[i * width + j] === table[(i + 1) * width + j + 1] + 1) {
      last = j;
      i++;
      j++;
    } else if (j < m && (i >= n || table[i * width + j + 1] >= table[(i + 1) * width + j])) {
      dropped.add(j);
      last = j;
      j++;
    } else {
      put(sourceWords[i]);
      i++;
    }
  }
  const out = pieces.map(() => "");
  const flat = new Map<string, number>();
  modelWords.forEach((word, index) => flat.set(`${word.sentence}:${word.piece}`, index));
  pieces.forEach((list, sentence) => {
    let text = sentence === 0 ? before.map((word) => `${word} `).join("") : "";
    list.forEach((piece, index) => {
      const at = flat.get(`${sentence}:${index}`);
      if (at === undefined) text += piece;
      else {
        if (!dropped.has(at)) text += piece;
        const extra = after.get(at);
        if (extra) text += ` ${extra.join(" ")} `;
      }
    });
    out[sentence] = text.replace(/\s+/gu, " ").trim();
  });
  return out.filter((text) => foldLetters(text));
}

/** One window: the punctuated sentences with their times, or why the reply can't be trusted (for the report, not the learner). */
export function judgePunctuation(window: readonly SourceSegment[], reply: string): { sentences: Sentence[] } | { why: string } {
  let parsed: unknown;
  try {
    parsed = parseGeneratedJson(reply);
  } catch {
    return { why: `the reply is not JSON (${reply.length} characters, starting «${reply.slice(0, 60)}», ending «${reply.slice(-60)}»)` };
  }
  const list = (parsed as { sentences?: unknown } | null)?.sentences;
  if (!Array.isArray(list) || !list.length || list.some((item) => typeof item !== "string")) return { why: "the reply is not a list of sentences" };
  // A reply sometimes puts a whole passage in one element: it is cut at its own sentence ends.
  let sentences = (list as string[])
    .flatMap((item) => splitAtSentenceEnds(item.replace(/\s+/gu, " ").trim()))
    .filter((item) => foldLetters(item));
  if (!sentences.length) return { why: "the reply holds no words" };
  const map = letterMap(window);
  if (!map.length) return { why: "the window holds no words" };
  const total = map[map.length - 1].end;
  const sourceText = window.map((s) => s.text).join(" ");
  if (foldLetters(sentences.join(" ")) !== foldLetters(sourceText)) {
    // The model "corrected" a word (« au parisien » became « aux Parisiens »), merged two or left one out.
    // Its punctuation is kept where the words agree and the source's own words are put back where they don't.
    const restored = restoreWords(sourceText, sentences);
    if (!restored || foldLetters(restored.join(" ")) !== foldLetters(sourceText)) return { why: "the reply rewrote more than punctuation" };
    sentences = restored;
  }
  const out: Sentence[] = [];
  let at = 0;
  for (const text of sentences) {
    const length = foldLetters(text).length;
    out.push({ text, startTimeMs: timeAtLetter(map, at, "start"), endTimeMs: timeAtLetter(map, Math.min(total, at + length), "end") });
    at += length;
  }
  // A reply that kept the words but gave the text no sentences has done nothing: the rows stay as they were.
  return needsPunctuation(out) ? { why: "the reply gave the text no sentences" } : { sentences: out };
}

/** The punctuated sentences of one window, or null when the reply can't be trusted. */
export function readPunctuation(window: readonly SourceSegment[], reply: string): Sentence[] | null {
  const judged = judgePunctuation(window, reply);
  return "sentences" in judged ? judged.sentences : null;
}

export type Asker = (prompt: string, signal?: AbortSignal) => Promise<string>;
export type PunctuationReport = {
  /** Model calls made. */
  calls: number;
  windows: number;
  /** Windows whose reply passed the word check. */
  applied: number;
  /** Windows left as they were: the call failed or the words didn't match. */
  kept: number;
  /** Why each kept window was kept, in plain words, for the gate's report. */
  reasons: string[];
};

/** The rows with punctuation where it could be added. Never throws except for a stop. */
export async function punctuateSegments(
  segments: readonly SourceSegment[],
  ask: Asker,
  signal?: AbortSignal,
): Promise<{ segments: SourceSegment[]; report: PunctuationReport }> {
  const windows = windowsOf(segments);
  const reasons: string[] = [];
  const results = await Promise.all(
    windows.map(async (window) => {
      try {
        const judged = judgePunctuation(window, await ask(punctuationPrompt(window.map((s) => s.text).join(" ")), signal));
        if ("sentences" in judged) return judged.sentences;
        reasons.push(judged.why);
        return null;
      } catch (error) {
        // A stop is the learner's choice; anything else about one call leaves its rows as they were.
        if (signal?.aborted) throw error;
        reasons.push(`the call failed: ${error instanceof Error ? error.message.slice(0, 120) : "unknown"}`);
        return null;
      }
    }),
  );
  const report: PunctuationReport = { calls: windows.length, windows: windows.length, applied: results.filter(Boolean).length, kept: results.filter((r) => !r).length, reasons };
  if (!report.applied) return { segments: [...segments], report };
  // A sentence that runs past the end of one window ends in the next: join them.
  const pieces: SourceSegment[] = [];
  let tailOpen = false;
  results.forEach((result, i) => {
    if (!result) {
      pieces.push(...windows[i]);
      tailOpen = false;
      return;
    }
    const sentences = result.map((s) => ({ ...s }));
    if (tailOpen && pieces.length) {
      const last = pieces[pieces.length - 1];
      const first = sentences.shift()!;
      pieces[pieces.length - 1] = { text: `${last.text} ${first.text}`, startTimeMs: last.startTimeMs, endTimeMs: Math.max(last.endTimeMs, first.endTimeMs) };
    }
    pieces.push(...sentences);
    tailOpen = !!pieces.length && !TAIL_TERMINATOR.test(pieces[pieces.length - 1].text);
  });
  return { segments: mergeCaptionSegments(pieces), report };
}

/** The real model call: one connection, no retry loop of its own, stopped by the signal. */
export const askModel = (provider: string): Asker => (prompt, signal) =>
  generate(provider as Provider, prompt, { feature: "link-punctuation", task: "translation", signal, timeoutMs: 150_000 });
