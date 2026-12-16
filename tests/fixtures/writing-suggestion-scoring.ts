// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { computeWritingSuggestions } from "../../src/lib/server/writing-suggestion-pipeline";
import { personalVocabularyEntries } from "../../src/lib/writing/personal-vocabulary";
import type { AccuracyCase } from "./writing-suggestion-accuracy";

const norm = (s: string) => s.normalize("NFC").toLocaleLowerCase("fr").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
/** An entry matches a suggestion that equals it or starts with it followed by a space. Accent-sensitive. */
export const matches = (text: string, entry: string) => {
  const a = norm(text), b = norm(entry);
  return a === b || a.startsWith(b + " ");
};
const types = { word: true, expression: true, construction: true };
export type CaseResult = {
  id: string; kind: number; before: string; shown: string[];
  first: boolean; top5: boolean; wrong: string[]; nothing: boolean; pass: boolean; ms: number;
};
export async function runCase(item: AccuracyCase): Promise<CaseResult> {
  const saved = personalVocabularyEntries(
    (item.saved || []).map((french, i) => ({ id: `s${i}`, french, partOfSpeech: /\s/.test(french) ? "locution" : null, detailsJson: null, favorite: false, status: "learning" })),
  );
  const t = performance.now();
  const result = await computeWritingSuggestions({ before: item.before, after: "", learned: {}, types }, saved);
  const ms = performance.now() - t;
  const shown = result.map((r) => r.text);
  const good = (s: string) => item.ok.some((e) => matches(s, e));
  const fine = (s: string) => good(s) || (item.also || []).some((e) => matches(s, e));
  const wrong = shown.filter((s) => (item.bad || []).some((e) => matches(s, e)) && !fine(s) || (item.strict && !fine(s)) || (item.none && !fine(s)));
  const first = item.none ? shown.every(fine) : shown.length > 0 && good(shown[0]);
  const top5 = item.none ? shown.every(fine) : shown.some(good);
  const nothing = item.none ? false : !shown.some(good);
  return { id: item.id, kind: item.kind, before: item.before, shown, first, top5, wrong: [...new Set(wrong)], nothing, pass: first && wrong.length === 0, ms };
}
export type Summary = Record<string, { n: number; first: number; top5: number; wrongCases: number; nothing: number; pass: number }>;
export function summarize(results: CaseResult[]): Summary {
  const out: Summary = {};
  for (const r of [...results, ...results.map((x) => ({ ...x, kind: 0 }))]) {
    const k = r.kind === 0 ? "all" : `kind${r.kind}`;
    const s = (out[k] ??= { n: 0, first: 0, top5: 0, wrongCases: 0, nothing: 0, pass: 0 });
    s.n++; s.first += +r.first; s.top5 += +r.top5; s.wrongCases += +(r.wrong.length > 0); s.nothing += +r.nothing; s.pass += +r.pass;
  }
  return out;
}
