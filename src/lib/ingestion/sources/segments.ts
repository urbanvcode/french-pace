// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { SourceSegment } from "./types";

/** The longest lesson text the app stores, in characters. */
export const MAX_LESSON_CHARS = 60000;

type Piece = { text: string; start: number; end: number };

const TERMINATOR = /[.!?…]["»”’)\]]*$/u;
/** Abbreviations and initials, where a full stop does not end a sentence. */
const ABBREVIATION =
  /(?:^|[\s(«"“])(?:M|MM|Mme|Mmes|Mlle|Mlles|Dr|Pr|Me|St|Ste|cf|env|vol|av|apr|éd|n°|\p{Lu})\.$/u;
// A sentence usually starts with a capital, an opening quote or a digit.
const SENTENCE_BREAK = /(?<=[.!?…]["»”’)\]]*)\s+(?=[\p{Lu}«"“¿¡\d])/u;

const squash = (text: string) => text.replace(/\s+/gu, " ").trim();
const endsSentence = (text: string) => TERMINATOR.test(text) && !ABBREVIATION.test(text);

/** Text cut after each sentence end that is followed by a capital, a quote or a digit; an abbreviation doesn't end one. */
export function splitAtSentenceEnds(text: string): string[] {
  const joined: string[] = [];
  for (const part of text.split(SENTENCE_BREAK)) {
    if (joined.length && !endsSentence(joined[joined.length - 1])) joined[joined.length - 1] += ` ${part}`;
    else joined.push(part);
  }
  return joined;
}

/**
 * Caption cues are fragments, often a few words long and with no punctuation. A lesson needs
 * sentences, so this joins fragments until a sentence ends, or until the sentence is long, or
 * there's a pause. It never drops text: a cue that holds several sentences is split with its
 * time shared by length, and one with no punctuation at all is cut at a word near `maxChars`.
 */
export function mergeCaptionSegments(
  segments: readonly SourceSegment[],
  { minChars = 24, maxChars = 240, maxGapMs = 2500, maxDurationMs = 20000 } = {},
): SourceSegment[] {
  const pieces: Piece[] = [];
  const push = (text: string, start: number, end: number) => {
    // Cut a long run at a word, sharing the time by length.
    let rest = text;
    const total = text.length;
    let at = 0;
    while (rest.length > maxChars) {
      let cut = rest.lastIndexOf(" ", maxChars);
      if (cut < maxChars / 2) cut = rest.indexOf(" ", maxChars);
      if (cut <= 0) break;
      const part = rest.slice(0, cut);
      const from = start + Math.round(((end - start) * at) / total);
      at += cut + 1;
      pieces.push({ text: part, start: from, end: start + Math.round(((end - start) * at) / total) });
      rest = rest.slice(cut + 1);
    }
    pieces.push({ text: rest, start: start + Math.round(((end - start) * at) / total), end });
  };
  for (const segment of segments) {
    const text = squash(segment.text);
    if (!text) continue;
    const start = segment.startTimeMs;
    const end = Math.max(segment.endTimeMs, start);
    // Split inside the cue, then glue back where the "sentence" was only an abbreviation.
    const joined = splitAtSentenceEnds(text);
    const length = joined.reduce((sum, part) => sum + part.length, 0) || 1;
    let done = 0;
    for (const part of joined) {
      const from = start + Math.round(((end - start) * done) / length);
      done += part.length;
      push(part, from, start + Math.round(((end - start) * done) / length));
    }
  }

  const merged: SourceSegment[] = [];
  let current: Piece | undefined;
  for (const piece of pieces) {
    if (current) {
      const gap = piece.start - current.end;
      const sentenceDone = endsSentence(current.text) && current.text.length >= minChars;
      const tooLong =
        current.text.length + 1 + piece.text.length > maxChars || piece.end - current.start > maxDurationMs;
      const pause = gap > maxGapMs && current.text.length >= minChars;
      if (sentenceDone || tooLong || pause) {
        merged.push({ text: current.text, startTimeMs: current.start, endTimeMs: current.end });
        current = undefined;
      }
    }
    if (current) {
      current.text += ` ${piece.text}`;
      current.end = Math.max(current.end, piece.end);
    } else current = { ...piece };
  }
  if (current) merged.push({ text: current.text, startTimeMs: current.start, endTimeMs: current.end });

  // Times run forward without overlap, and every sentence lasts at least a moment, so
  // none is lost to a rolling-caption overlap.
  let previousEnd = 0;
  for (const sentence of merged) {
    sentence.startTimeMs = Math.max(sentence.startTimeMs, previousEnd);
    sentence.endTimeMs = Math.max(sentence.endTimeMs, sentence.startTimeMs + 1);
    previousEnd = sentence.endTimeMs;
  }
  for (let i = 0; i < merged.length - 1; i++)
    if (merged[i].endTimeMs > merged[i + 1].startTimeMs)
      merged[i].endTimeMs = Math.max(merged[i + 1].startTimeMs, merged[i].startTimeMs + 1);
  return merged;
}

/**
 * Timed text longer than the lesson limit is cut after the last sentence that fits, with a
 * warning, instead of failing the import. Text without sentences keeps the old error.
 */
export function fitToLessonLimit(
  text: string,
  segments: SourceSegment[],
  limit = MAX_LESSON_CHARS,
): { text: string; segments: SourceSegment[]; warning?: string } {
  if (text.length <= limit) return { text, segments };
  if (!segments.length) throw new Error("Use a shorter lesson (up to 60,000 characters).");
  const kept: SourceSegment[] = [];
  let size = 0;
  for (const segment of segments) {
    const next = size + (kept.length ? 1 : 0) + segment.text.length;
    if (next > limit) break;
    kept.push(segment);
    size = next;
  }
  if (!kept.length) throw new Error("Use a shorter lesson (up to 60,000 characters).");
  return {
    text: kept.map((segment) => segment.text).join(" "),
    segments: kept,
    warning: `The transcript was very long, so the lesson keeps its first ${kept.length} of ${segments.length} sentences.`,
  };
}
