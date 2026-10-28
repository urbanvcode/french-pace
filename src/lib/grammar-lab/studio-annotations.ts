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

/** Resolve only a unique literal span; never guess between repeated substrings. */
export function studioSourceSpan(
  sentence: LabSentence,
  span: { text: string; occurrence: number },
) {
  const text = studioSourceFragment(sentence, span.text, span.occurrence);
  const candidate = { text, occurrence: span.occurrence };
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
