// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { EasyNewsDailyDigest } from "./easy-news-digest";

export type NewsTimedWord = { text: string; start: number; end: number };
export type NewsBroadcastSource = {
  title: string;
  source: string;
  category: string;
  sourceUrl: string;
  imageUrl: string | null;
};

/** Read the timestamps already returned with paid audio; never request another take. */
export function newsAlignmentWords(
  alignment:
    | {
        characters: string[];
        characterStartTimesSeconds: number[];
        characterEndTimesSeconds: number[];
      }
    | undefined,
  duration: number,
  offset = 0,
): NewsTimedWord[] {
  if (!alignment) return [];
  const {
    characters,
    characterStartTimesSeconds: starts,
    characterEndTimesSeconds: ends,
  } = alignment;
  if (
    !characters.length ||
    characters.length !== starts.length ||
    starts.length !== ends.length ||
    characters.some((character) => character.length !== 1) ||
    starts.some(
      (start, i) =>
        !Number.isFinite(start) ||
        !Number.isFinite(ends[i]) ||
        start < 0 ||
        ends[i] < start ||
        ends[i] > duration + 0.12 ||
        (i > 0 && start < starts[i - 1]),
    )
  )
    return [];
  const text = characters
    .join("")
    .replace(/\[[^\]]*\]/gu, (tag) => " ".repeat(tag.length));
  return [...text.matchAll(/\S+/gu)].map((match) => ({
    text: match[0],
    start: offset + starts[match.index],
    end: offset + Math.min(duration, ends[match.index + match[0].length - 1]),
  }));
}

/** Older recordings and the app player use the same weighted timing fallback. */
export function newsEstimatedWords(
  text: string,
  start: number,
  end: number,
): NewsTimedWord[] {
  const tokens =
    text.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*[^\p{L}\p{N}\s]*/gu) || [];
  const weights = tokens.map(
    (word) =>
      Math.max(2, word.length) +
      (/[.!?…]$/u.test(word) ? 4 : /[,;:]$/u.test(word) ? 2 : 0),
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  let cursor = start;
  return tokens.map((word, i) => {
    const next = cursor + (Math.max(0, end - start) * weights[i]) / total;
    const item = { text: word, start: cursor, end: next };
    cursor = next;
    return item;
  });
}

export function newsSubtitle(
  words: NewsTimedWord[],
  time: number,
  wordIndex?: number,
  boundaries: number[] = [],
) {
  if (!words.length)
    return { words: [] as NewsTimedWord[], active: -1, first: 0 };
  let active = wordIndex ?? words.findLastIndex((word) => word.start <= time);
  active = Math.min(words.length - 1, Math.max(0, active));
  let first = 0;
  for (let i = 0; i < words.length; i++) {
    const sentence = i - first >= 3 && /[.!?…]$/u.test(words[i].text);
    if (i - first >= 10 || sentence || boundaries.includes(i + 1)) {
      if (active <= i)
        return {
          words: words.slice(first, i + 1),
          active: active - first,
          first,
        };
      first = i + 1;
    }
  }
  return { words: words.slice(first), active: active - first, first };
}

const key = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

/** Recover the authored paragraphs of a legacy recording after its bulletin was rewritten. */
export function newsRecordedDigest(
  script: string,
  digest: EasyNewsDailyDigest,
): EasyNewsDailyDigest {
  const paragraphs = script
    .trim()
    .split(/\n\s*\n/u)
    .map((part) => part.trim())
    .filter(Boolean);
  if (paragraphs.length < 5 || paragraphs.length > 9) return digest;
  if (
    [
      digest.headline,
      digest.subtitle,
      digest.introduction,
      ...digest.sections.map((section) => section.summary),
      digest.closing,
    ].join("\n\n") === script.trim()
  )
    return digest;
  const terms = (text: string) =>
    new Set(
      (text.match(/[\p{L}\p{N}’'-]+/gu) || [])
        .map(key)
        .filter((word) => word.length >= 5),
    );
  const used = new Set<number>();
  const sections = paragraphs.slice(3, -1).map((summary, index) => {
    const words = terms(summary);
    const scores = digest.sections
      .filter((section) => !used.has(section.sourceIndex))
      .map((section) => {
        const candidate = terms(section.summary);
        const shared = [...words].filter((word) => candidate.has(word)).length;
        return {
          section,
          shared,
          score: shared / Math.max(1, Math.min(words.size, candidate.size)),
        };
      })
      .sort((a, b) => b.score - a.score);
    const best = scores[0];
    // Require substantial, unambiguous subject overlap; unrelated edits get no image.
    const exact = digest.sections.find(
      (section) =>
        !used.has(section.sourceIndex) && key(section.summary) === key(summary),
    );
    const match =
      exact ||
      (best &&
      best.shared >= 5 &&
      best.score >= 0.35 &&
      best.score - (scores[1]?.score || 0) >= 0.15
        ? best.section
        : undefined);
    if (match) used.add(match.sourceIndex);
    return {
      sourceIndex: match?.sourceIndex ?? 1000 + index,
      headline: match?.headline,
      summary,
    };
  });
  return {
    headline: paragraphs[0],
    subtitle: paragraphs[1],
    introduction: paragraphs[2],
    sections,
    closing: paragraphs.at(-1)!,
  };
}

export function newsWordRange(text: string, words: NewsTimedWord[]) {
  let transcript = "";
  const ranges = words.map((word, index) => {
    const start = transcript.length;
    transcript += key(word.text);
    return { index, start, end: transcript.length };
  });
  const expected = key(text),
    position = transcript.indexOf(expected);
  if (
    !expected ||
    position < 0 ||
    transcript.lastIndexOf(expected) !== position
  )
    return undefined;
  const first = ranges.find((range) => range.end > position)?.index;
  const last = ranges.find(
    (range) => range.end >= position + expected.length,
  )?.index;
  return first !== undefined && last !== undefined
    ? { first, last }
    : undefined;
}

/** Only associate a visual with an unchanged passage actually present in this recording. */
export function newsBroadcastChapters(
  digest: EasyNewsDailyDigest,
  sources: NewsBroadcastSource[],
  words: NewsTimedWord[],
) {
  return digest.sections.flatMap((section) => {
    const source = sources[section.sourceIndex - 1];
    const range = newsWordRange(section.summary, words);
    if (!source || !range) return [];
    const { first, last } = range;
    return [
      {
        ...source,
        title: section.headline || source.title,
        sourceIndex: section.sourceIndex,
        start: words[first].start,
        end: words[last].end,
        first,
        last,
      },
    ];
  });
}
