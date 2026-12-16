// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { annotationRange, type LabSentence } from "./schema";

/** Formula notation may mark a stem with a dash that is not part of the example. */
export function studioSourceFragment(
  sentence: LabSentence,
  text: string,
  occurrence: number,
) {
  if (annotationRange(sentence, { text, occurrence, conceptId: "source" }))
    return text;
  if (
    occurrence !== 0 ||
    !/^[-‑–]?\p{L}+[-‑–]?$/u.test(text) ||
    !/^[-‑–]|[-‑–]$/u.test(text)
  )
    return text;
  const fragment = text.replace(/^[-‑–]|[-‑–]$/gu, "");
  const start = sentence.text.indexOf(fragment);
  if (start < 0 || sentence.text.indexOf(fragment, start + 1) >= 0) return text;
  return fragment;
}

const AUXILIARY_WORDS = new Set(
  "ai as a avons avez ont avais avait avions aviez avaient aurai auras aura aurons aurez auront aurais aurait aurions auriez auraient suis es est sommes êtes sont étais était étions étiez étaient serai seras sera serons serez seront serais serait serions seriez seraient"
    .split(" ")
    .map((word) => word.toLocaleLowerCase("fr")),
);
const PAST_PARTICIPLE_WORD =
  /^(?:[\p{L}\p{M}]+(?:é|i|u|is|it|ert|aint|oint|int|ort|us|û)|fait|dit|pris|mis|écrit|lu|vu|bu|pu|su|eu|été|né|mort|clos|acquis|inclus|absous)(?:e?s?)?$/iu;

function wholeWordRanges(text: string, value: string) {
  const word = value.trim();
  if (!word) return [];
  const escaped = word
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/[’']/g, "[’']");
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{M}\\p{N}])${escaped}(?![\\p{L}\\p{M}\\p{N}])`,
    "giu",
  );
  return [...text.matchAll(pattern)].map((match) => ({
    start: match.index ?? 0,
    end: (match.index ?? 0) + match[0].length,
  }));
}

/** Resolve auxiliary annotations as words, using an annotated participle as context. */
export function studioSentenceRanges(sentence: LabSentence) {
  const rawRanges = sentence.annotations.map((annotation) =>
    annotationRange(sentence, annotation),
  );
  return sentence.annotations.flatMap((annotation, index) => {
    const raw = rawRanges[index];
    if (!raw) return [];
    const word = annotation.text.trim().toLocaleLowerCase("fr");
    const before = sentence.text[raw.start - 1] || "";
    const after = sentence.text[raw.end] || "";
    const alreadyAWord =
      !/[\p{L}\p{M}\p{N}]/u.test(before) &&
      !/[\p{L}\p{M}\p{N}]/u.test(after);
    if (!AUXILIARY_WORDS.has(word) || alreadyAWord)
      return [{ ...raw, annotationIndex: index }];

    const candidates = wholeWordRanges(sentence.text, annotation.text);
    const participles = sentence.annotations.flatMap((part, partIndex) => {
      if (partIndex === index) return [];
      const form = part.text
        .trim()
        .replace(/[.,;:!?]+$/u, "")
        .toLocaleLowerCase("fr");
      return PAST_PARTICIPLE_WORD.test(form)
        ? wholeWordRanges(sentence.text, part.text.replace(/[.,;:!?]+$/u, ""))
        : [];
    });
    const paired = candidates
      .flatMap((candidate) =>
        participles
          .filter((participle) => {
            const gap = sentence.text.slice(candidate.end, participle.start);
            return (
              participle.start >= candidate.end &&
              gap.length <= 40 &&
              !/[.!?;]/u.test(gap) &&
              gap.trim().split(/\s+/u).filter(Boolean).length <= 4
            );
          })
          .map((participle) => ({
            candidate,
            distance: participle.start - candidate.end,
          })),
      )
      .sort((a, b) => a.distance - b.distance);
    const corrected = paired[0]?.candidate;
    return corrected
      ? [{ ...corrected, conceptId: annotation.conceptId, annotationIndex: index }]
      : [{ ...raw, annotationIndex: index }];
  });
}

/** Resolve only a unique literal span; never guess between repeated substrings. */
export function studioSourceSpan(
  sentence: LabSentence,
  span: { text: string; occurrence: number; role?: string },
) {
  const text = studioSourceFragment(sentence, span.text, span.occurrence);
  const candidate = { text, occurrence: span.occurrence };
  if (/auxiliaire/iu.test(span.role || "")) {
    const core = text.trim();
    const leading = text.length - text.trimStart().length;
    const escapedCore = core
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/[’']/g, "[’']");
    const tokenPattern = new RegExp(
      `(?<![\\p{L}\\p{M}\\p{N}])${escapedCore}(?![\\p{L}\\p{M}\\p{N}])`,
      "giu",
    );
    const rawRange = annotationRange(sentence, {
      text,
      occurrence: span.occurrence,
      conceptId: "source",
    });
    const tokenStarts = core
      ? [...sentence.text.matchAll(tokenPattern)]
          .map((match) => (match.index ?? 0) - leading)
          .filter(
            (start) =>
              start >= 0 &&
              sentence.text
                .slice(start, start + text.length)
                .toLocaleLowerCase("fr") === text.toLocaleLowerCase("fr"),
          )
      : [];
    const start =
      tokenStarts.find((position) => position >= (rawRange?.start ?? 0)) ??
      tokenStarts.at(-1);
    if (start !== undefined) {
      let occurrence = 0;
      let cursor = sentence.text.indexOf(text);
      while (cursor >= 0 && cursor < start) {
        occurrence++;
        cursor = sentence.text.indexOf(text, cursor + 1);
      }
      return {
        text: sentence.text.slice(start, start + text.length),
        occurrence,
      };
    }
  }
  if (annotationRange(sentence, { ...candidate, conceptId: "source" }))
    return candidate;
  const start = sentence.text.indexOf(text);
  if (start >= 0 && sentence.text.indexOf(text, start + 1) < 0)
    return { text, occurrence: 0 };
  // Bind surface variants to the actual source, without inventing a span or
  // dropping accents. Conjunction labels often retain "que" before elision.
  const escape = (value: string) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[’']/g, "[’']");
  const patterns = [escape(text)];
  if (/que$/iu.test(text)) patterns.push(escape(text.slice(0, -1)) + "[’']");
  if (/si$/iu.test(text))
    patterns.push(escape(text.slice(0, -1)) + "[’'](?=ils?\\b)");
  const matches = new Map<number, string>();
  for (const pattern of patterns)
    for (const match of sentence.text.matchAll(
      new RegExp(`(?=(${pattern}))`, "giu"),
    ))
      matches.set(match.index, match[1]);
  if (matches.size === 1)
    return { text: [...matches.values()][0], occurrence: 0 };
  return candidate;
}

/** Coalesce redundant spans for one concept; never choose between different concepts. */
export function normalizeStudioAnnotations(sentence: LabSentence): LabSentence {
  const ranges = studioSentenceRanges(sentence);
  if (ranges.length === sentence.annotations.length) {
    sentence = {
      ...sentence,
      annotations: sentence.annotations.map((annotation, index) => {
        const range = ranges.find((item) => item.annotationIndex === index);
        if (!range) return annotation;
        const text = sentence.text.slice(range.start, range.end);
        let occurrence = 0;
        let cursor = sentence.text.indexOf(text);
        while (cursor >= 0 && cursor < range.start) {
          occurrence++;
          cursor = sentence.text.indexOf(text, cursor + 1);
        }
        return { ...annotation, text, occurrence };
      }),
    };
  }
  sentence = {
    ...sentence,
    annotations: sentence.annotations.map((a) => ({
      ...a,
      ...studioSourceSpan(sentence, a),
    })),
  };
  const resolved = sentence.annotations.map((a) =>
    annotationRange(sentence, a),
  );
  if (resolved.some((r) => !r)) return sentence;
  const merged: NonNullable<(typeof resolved)[number]>[] = [];
  for (const concept of new Set(sentence.annotations.map((a) => a.conceptId))) {
    const ranges = resolved
      .filter((r) => r!.conceptId === concept)
      .map((r) => ({ ...r! }))
      .sort((a, b) => a.start - b.start);
    const group: typeof merged = [];
    for (const range of ranges) {
      const previous = group.at(-1);
      if (previous && range.start < previous.end)
        previous.end = Math.max(previous.end, range.end);
      else group.push(range);
    }
    merged.push(...group);
  }
  const annotations = merged
    .sort((a, b) => a.start - b.start)
    .map((range) => {
      const text = sentence.text.slice(range.start, range.end);
      let occurrence = 0,
        cursor = sentence.text.indexOf(text);
      while (cursor >= 0 && cursor < range.start) {
        occurrence++;
        cursor = sentence.text.indexOf(text, cursor + 1);
      }
      return { text, conceptId: range.conceptId, occurrence };
    });
  if (annotations.some((a) => a.text.length > 300 || a.occurrence > 40))
    return sentence;
  return { ...sentence, annotations };
}
