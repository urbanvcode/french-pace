import type { WritingActivityContext } from "./activity-context";
import { GRAMMAR_FORMULAS } from "./paragraph-suggestions";
import {
  CONTEXT_CONTINUATIONS,
  contextualWordFit,
  contextHint,
  writingContext,
  writingTopics,
  type ContextWord,
} from "./suggestion-context";
import {
  personalLexicalCandidate,
  type PersonalWritingVocabulary,
} from "./personal-vocabulary";
import {
  COMMON_WRITING_WORDS,
  WRITING_PHRASES,
  type WritingPhrase,
} from "./suggestion-phrases";
export type WritingSuggestion = {
  text: string;
  deleteBefore: number;
  deleteAfter: number;
  kind: "word" | "phrase" | "saved";
  hint?: string;
  score: number;
  category?: "word" | "expression" | "construction";
  family?: string;
};
export type LexicalSuggestion = {
  form: string;
  approximate?: boolean;
  analyses: Array<{ part: string; features: string[]; lemma?: string }>;
};
export function suggestionKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ");
}
export function currentWritingPrefix(before: string) {
  return before.match(/[\p{L}\p{M}-]+$/u)?.[0] || "";
}
export function nearWritingPrefix(typed: string, candidate: string) {
  const a = suggestionKey(typed),
    full = suggestionKey(candidate);
  if (a.length < 4 || a.slice(0, 2) !== full.slice(0, 2)) return false;
  function near(b: string) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (i === a.length && i === b.length) return true;
    if (a.length === b.length)
      return (
        a.slice(i + 1) === b.slice(i + 1) ||
        (a[i] === b[i + 1] &&
          a[i + 1] === b[i] &&
          a.slice(i + 2) === b.slice(i + 2))
      );
    return a.length > b.length
      ? a.slice(i + 1) === b.slice(i)
      : a.slice(i) === b.slice(i + 1);
  }
  return [a.length - 1, a.length, a.length + 1].some(
    (length) => length <= full.length && near(full.slice(0, length)),
  );
}
export function rankWritingSuggestions(
  before: string,
  after: string,
  words: LexicalSuggestion[],
  saved: Array<string | PersonalWritingVocabulary> = [],
  learned: Record<string, number> = {},
  contextWords: ContextWord[] = [],
  limit = 5,
  activity?: WritingActivityContext,
) {
  const prefix = currentWritingPrefix(before),
    prefixKey = suggestionKey(prefix);
  const tail = after.match(/^[\p{L}\p{M}-]+/u)?.[0] || "";
  const entries: WritingSuggestion[] = [];
  const context = writingContext(before, contextWords, activity);
  const { formal, everyday } = context;
  const personal = saved.map((item) =>
    typeof item === "string"
      ? ({ text: item } as PersonalWritingVocabulary)
      : item,
  );
  const personalByForm = new Map<string, PersonalWritingVocabulary>();
  for (const item of personal) {
    personalByForm.set(suggestionKey(item.text), item);
    personalByForm.set(
      suggestionKey(
        item.text.replace(/^(?:le |la |les |un |une |des |l['’])/i, ""),
      ),
      item,
    );
  }
  function topicBonus(text: string, topics = writingTopics(text)) {
    return context.topics.some((topic) => topics.includes(topic)) ? 18 : 0;
  }
  function registerBonus(register?: "formal" | "everyday") {
    return register === "formal"
      ? formal
        ? 16
        : everyday
          ? -25
          : 0
      : register === "everyday"
        ? everyday
          ? 16
          : formal
            ? -25
            : 0
        : 0;
  }
  const sentence = before.split(/[.!?;:\n]/u).pop() || "";
  const boundaries = [
    0,
    ...Array.from(sentence.matchAll(/\s+/g), (m) => m.index! + m[0].length),
  ];
  function addPhrase(
    phrase: WritingPhrase,
    kind: "phrase" | "saved",
    personalEntry?: PersonalWritingVocabulary,
  ) {
    const phraseText = phrase.text.normalize("NFC").replace(/\s+/g, " ");
    const target = suggestionKey(phraseText);
    for (const offset of boundaries) {
      const suffix = sentence.slice(offset).replace(/^\s+/, "");
      const normalized = suggestionKey(suffix);
      if (normalized.length < 2 || !target.startsWith(normalized)) continue;
      const completedLength = suffix.lastIndexOf(" ") + 1;
      const completedKey = suggestionKey(suffix.slice(0, completedLength));
      const remainder = phraseText.slice(completedKey.length);
      if (!remainder || remainder === prefix) continue;
      const firstKey = suggestionKey(
        remainder.match(/[\p{L}\p{M}-]+/u)?.[0] || "",
      );
      const functionalHead =
        /^(?:mais|car|donc|cependant|pourtant|parce|puisque|afin|en|de|par|pour|sans|avec|je|tu|il|elle|nous|vous|ils|elles|cela|on|un|une|les|des|tout|non|autrement|notamment|bien|meme)$/u.test(
          firstKey,
        );
      const firstWord = words.find(
        (word) => suggestionKey(word.form) === firstKey,
      );
      const constrained =
        context.infinitive ||
        context.participle ||
        context.nominal ||
        context.gender ||
        context.nominalNumber;
      const phraseFit = constrained
        ? functionalHead
          ? -50
          : firstWord
            ? Math.max(-50, Math.min(30, contextualWordFit(firstWord, context)))
            : -40
        : 0;
      const discourse =
        /[,;:]\s*[\p{L}\p{M}-]*$/u.test(before) &&
        /^(?:autrement dit|en effet|en revanche|au contraire|par consequent|de plus|d'ailleurs|pourtant|cependant|tout d'abord|par ailleurs|par exemple|au premier abord)$/.test(
          target,
        );
      const register = registerBonus(
        personalEntry?.register || phrase.register,
      );
      entries.push({
        text: remainder,
        deleteBefore: suffix.length - completedLength,
        deleteAfter: tail.length,
        kind,
        hint: phrase.hint,
        category: phrase.category,
        score:
          85 +
          Math.min(normalized.length, 40) +
          (normalized.length > prefixKey.length + 1 ? 20 : 0) +
          register +
          phraseFit +
          (discourse ? 15 : 0) +
          (kind === "saved" ? 3 : 0) +
          topicBonus(phraseText, personalEntry?.topics) +
          (personalEntry?.favorite ? 2 : 0),
      });
      break;
    }
  }
  WRITING_PHRASES.forEach((phrase) => addPhrase(phrase, "phrase"));
  GRAMMAR_FORMULAS.forEach((phrase) => addPhrase(phrase, "phrase"));
  const dictionaryForms = new Set(
    words.map((word) => suggestionKey(word.form)),
  );
  const lexicalWords = [...words];
  for (const item of personal) {
    const bare = item.text.replace(
      /^(?:le |la |les |un |une |des |l['’])/i,
      "",
    );
    if (!/\s/.test(bare)) {
      if (!dictionaryForms.has(suggestionKey(bare))) {
        lexicalWords.push({ ...personalLexicalCandidate(item), form: bare });
        dictionaryForms.add(suggestionKey(bare));
      }
    } else {
      addPhrase({ text: item.text }, "saved", item);
      if (bare !== item.text) addPhrase({ text: bare }, "saved", item);
    }
  }
  for (const frame of CONTEXT_CONTINUATIONS)
    if (frame.match.test(context.clause)) {
      for (const text of frame.choices)
        if (!prefix || suggestionKey(text).startsWith(prefixKey))
          entries.push({
            text,
            deleteBefore: prefix.length,
            deleteAfter: tail.length,
            kind: "phrase",
            hint: frame.hint,
            score: 102 + topicBonus(text),
          });
    }
  if (prefixKey.length >= 2)
    for (const word of lexicalWords) {
      const key = suggestionKey(word.form);
      if (
        (!key.startsWith(prefixKey) && !word.approximate) ||
        (key === prefixKey && word.form === prefix)
      )
        continue;
      const fit = contextualWordFit(word, context);
      const personalEntry =
        personalByForm.get(key) ||
        word.analyses
          .map((analysis) =>
            personalByForm.get(suggestionKey(analysis.lemma || "")),
          )
          .find(Boolean);
      entries.push({
        text: word.form,
        deleteBefore: prefix.length,
        deleteAfter: tail.length,
        kind: personalEntry ? "saved" : "word",
        category:
          (context.person || context.participle) &&
          word.analyses.some(
            (analysis) =>
              analysis.part === "verbe" &&
              !analysis.features.includes("infinitif") &&
              contextualWordFit({ ...word, analyses: [analysis] }, context) ===
                fit,
          )
            ? "construction"
            : "word",
        family: word.analyses[0]?.lemma || key,
        score:
          40 +
          (COMMON_WRITING_WORDS.has(key) ||
          word.analyses.some((analysis) =>
            COMMON_WRITING_WORDS.has(suggestionKey(analysis.lemma || "")),
          )
            ? 25
            : 0) +
          (personalEntry ? 4 : 0) +
          (personalEntry?.favorite ? 2 : 0) +
          (personalEntry?.learning ? 1 : 0) +
          topicBonus(word.form, personalEntry?.topics) +
          registerBonus(personalEntry?.register) +
          fit -
          Math.min(word.form.length - prefix.length, 20) -
          (word.approximate ? 15 : 0),
        hint: word.approximate
          ? "Orthographe proche : insérez uniquement si ce mot convient."
          : fit > 15
            ? contextHint(context)
            : undefined,
      });
    }
  const unique = new Map<string, WritingSuggestion>();
  for (const entry of entries) {
    // Keep matching case at sentence starts or all-caps inputs.
    if (prefix && prefix === prefix.toLocaleUpperCase("fr"))
      entry.text = entry.text.toLocaleUpperCase("fr");
    else if (/^\p{Lu}/u.test(prefix))
      entry.text = entry.text[0].toLocaleUpperCase("fr") + entry.text.slice(1);
    if (
      !entry.deleteAfter &&
      before.slice(before.length - entry.deleteBefore) === entry.text
    )
      continue;
    entry.score += Math.max(
      -15,
      Math.min(
        15,
        Object.hasOwn(learned, suggestionKey(entry.text))
          ? learned[suggestionKey(entry.text)]
          : 0,
      ),
    );
    const key = suggestionKey(entry.text);
    if (!unique.has(key) || unique.get(key)!.score < entry.score)
      unique.set(key, entry);
  }
  const candidates = [...unique.values()];
  const hasPhrases = candidates.some(
    (item) =>
      item.kind === "phrase" || (item.kind === "saved" && /\s/.test(item.text)),
  );
  return candidates
    .filter((item) => !hasPhrases || item.kind !== "word" || item.score >= 60)
    .sort((a, b) => b.score - a.score || a.text.localeCompare(b.text, "fr"))
    .slice(0, limit);
}
