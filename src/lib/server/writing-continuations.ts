// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { WritingActivityContext } from "@/lib/writing/activity-context";
import {
  analyzeFrenchForm,
  getFrenchInflections,
} from "@/lib/french-morphology";
import { WRITING_PHRASES } from "@/lib/writing/suggestion-phrases";
import {
  writingContext,
  writingTopics,
  type ContextWord,
} from "@/lib/writing/suggestion-context";
import type { PersonalWritingVocabulary } from "@/lib/writing/personal-vocabulary";
import {
  suggestionKey,
  type LexicalSuggestion,
  type WritingSuggestion,
} from "@/lib/writing/suggestions";

const verbPhrases = [
  "transmettre un message",
  "résoudre un problème",
  "développer ses compétences",
  "améliorer la qualité de vie",
  "protéger l’environnement",
  "préserver la biodiversité",
  "prendre une décision",
  "faire des progrès",
  "soutenir une association",
  "réduire les déchets",
  "expliquer son point de vue",
  "organiser une réunion",
  "proposer une solution",
  "découvrir une nouvelle culture",
  "acquérir de nouvelles connaissances",
];
const bare = (text: string) =>
  text.replace(/^(?:le |la |les |un |une |des |l['’])/i, "");

/** Continue the current construction using attested verb forms and explicit collocations.
 * No completed sentence is diagnosed, rewritten or automatically corrected.
 */
export async function personalWritingContinuations(
  before: string,
  after: string,
  personal: PersonalWritingVocabulary[],
  words: LexicalSuggestion[],
  contextWords: ContextWord[],
  activity?: WritingActivityContext,
) {
  const context = writingContext(before, contextWords, activity);
  const { prefix } = context;
  // Inflected continuations need a clear local frame, not a guess about the whole sentence.
  const optionalInfinitive =
    /(?:besoin|envie|l'habitude|intention) de$|(?:^|\s)pour$/.test(
      context.clause,
    );
  const mode =
    context.infinitive || optionalInfinitive
      ? "infinitive"
      : context.subjunctive && context.person
        ? "subjunctive"
        : context.person && !context.participle
          ? context.conditional
            ? "conditional"
            : "indicative"
          : null;
  if (
    !mode ||
    context.nominal ||
    ((mode === "indicative" || mode === "conditional") && prefix.length < 2)
  )
    return [];
  const observed = new Set(
    words.flatMap((word) =>
      word.analyses.map((a) => suggestionKey(a.lemma || "")),
    ),
  );
  const personalWords = new Map<string, PersonalWritingVocabulary>();
  const phrases: Array<{ text: string; source?: PersonalWritingVocabulary }> =
    [];
  for (const entry of personal) {
    const key = suggestionKey(bare(entry.text));
    if (!/\s/.test(key)) personalWords.set(key, entry);
    else if (entry.partOfSpeech === "locution")
      phrases.push({ text: entry.text, source: entry });
  }
  for (const text of verbPhrases) phrases.push({ text });
  for (const text of activity?.focusItems || [])
    if (/\s/.test(text)) phrases.push({ text });
  // A known collocation can teach reuse of a saved headword even on a plain manual card.
  for (const text of [...verbPhrases, ...WRITING_PHRASES.map((p) => p.text)]) {
    const tokens = suggestionKey(text).match(/[\p{L}-]+/gu) || [];
    const source = tokens
      .map((token) => personalWords.get(token))
      .find(Boolean);
    if (source) phrases.push({ text, source });
  }
  const unique = new Map<
    string,
    { text: string; source?: PersonalWritingVocabulary }
  >();
  for (const phrase of phrases) {
    const key = suggestionKey(phrase.text);
    if (
      !unique.has(key) ||
      (phrase.source && !unique.get(key)?.source) ||
      phrase.source?.favorite
    )
      unique.set(key, phrase);
  }
  const ranked = [...unique.values()]
    .map((item) => {
      const head = item.text.match(/^[\p{L}\p{M}-]+/u)?.[0] || "";
      const key = suggestionKey(head);
      const matching =
        !prefix || key.startsWith(suggestionKey(prefix)) || observed.has(key);
      return {
        ...item,
        head,
        matching,
        priority:
          (matching ? 100 : 0) +
          (item.source ? 3 : 0) +
          (context.topics.some((topic) =>
            (item.source?.topics || writingTopics(item.text)).includes(topic),
          )
            ? 20
            : 0) +
          (item.source?.favorite ? 2 : 0) +
          (item.source?.learning ? 1 : 0) +
          (item.source?.register === "formal"
            ? context.formal
              ? 12
              : context.everyday
                ? -20
                : 0
            : item.source?.register === "everyday"
              ? context.everyday
                ? 12
                : context.formal
                  ? -20
                  : 0
              : 0),
      };
    })
    .filter((item) => item.matching && item.head && item.text.length <= 180)
    .sort(
      (a, b) => b.priority - a.priority || a.text.localeCompare(b.text, "fr"),
    )
    .slice(0, 24);
  const result: WritingSuggestion[] = [];
  for (const item of ranked) {
    const analysis = (await analyzeFrenchForm(item.head)).find(
      (a) => a.partOfSpeech === "verbe" && a.features.includes("infinitif"),
    );
    if (!analysis) continue; // Do not invent a conjugation or transform an ambiguous finite verb.
    const forms =
      mode === "infinitive"
        ? [{ form: item.head, features: ["infinitif"] }]
        : (await getFrenchInflections(analysis.lemma, "verbe")).filter(
            (form) =>
              form.features.includes(
                mode === "subjunctive"
                  ? "subjonctif"
                  : mode === "conditional"
                    ? "conditionnel"
                    : "indicatif",
              ) &&
              form.features.includes(
                mode === "subjunctive" || mode === "conditional"
                  ? "présent"
                  : context.tense,
              ) &&
              form.features.includes(context.person!) &&
              (!context.number || form.features.includes(context.number)),
          );
    for (const form of forms.slice(0, 2)) {
      const text = form.form + item.text.slice(item.head.length);
      if (prefix && !suggestionKey(text).startsWith(suggestionKey(prefix)))
        continue;
      // Do not offer a repeated personal phrase with no actual completion.
      if (suggestionKey(text) === suggestionKey(prefix)) continue;
      const completed = before.slice(0, before.length - prefix.length);
      const elision = completed.match(/(?:^|\s)(je|Je|JE|ne)\s+$/u);
      let insertion = text,
        deleteBefore = prefix.length;
      if (elision && /^[aeiouyàâäéèêëîïôöùûüœæ]/iu.test(text)) {
        insertion = `${/^[A-Z]/.test(elision[1]) ? "J" : elision[1] === "ne" ? "n" : "j"}’${text}`;
        deleteBefore += elision[0].trimStart().length;
      }
      const explanation =
        mode === "subjunctive"
          ? "Subjonctif présent après ce déclencheur, accord avec le sujet."
          : mode === "infinitive"
            ? optionalInfinitive
              ? "Cette expression peut se poursuivre avec un infinitif."
              : "Cette construction appelle un infinitif."
            : mode === "conditional"
              ? "Conditionnel présent, accord avec le sujet."
              : `${context.tense === "imparfait" ? "Imparfait" : context.tense === "futur" ? "Futur simple" : "Présent"} de l’indicatif, accord avec le sujet.`;
      result.push({
        text:
          prefix && prefix === prefix.toLocaleUpperCase("fr")
            ? insertion.toLocaleUpperCase("fr")
            : /^\p{Lu}/u.test(prefix)
              ? insertion[0].toLocaleUpperCase("fr") + insertion.slice(1)
              : insertion,
        deleteBefore,
        deleteAfter: after.match(/^[\p{L}\p{M}-]+/u)?.[0].length || 0,
        kind: item.source ? "saved" : "phrase",
        hint: explanation,
        category: "construction",
        family: analysis.lemma,
        score: 125 + (item.priority - 100),
      });
    }
  }
  return result;
}
