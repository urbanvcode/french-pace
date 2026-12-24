// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { WritingActivityContext } from "./activity-context";
import { GRAMMAR_FORMULAS } from "./paragraph-suggestions";
import {
  CONTEXT_CONTINUATIONS,
  contextualWordFit,
  contextualWordMatch,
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
  PRIORITY_WRITING_WORDS,
  WRITING_PHRASES,
  type WritingPhrase,
} from "./suggestion-phrases";
import { exactKey, foldKey } from "./typo-match";
export type WritingSuggestion = {
  common?: boolean;
  text: string;
  deleteBefore: number;
  deleteAfter: number;
  kind: "word" | "phrase" | "saved";
  hint?: string;
  score: number;
  category?: "word" | "expression" | "construction";
  family?: string;
  /** Nom, verbe, adjectif… as it reads where it is being written. */
  part?: string;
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
export { nearWritingPrefix } from "./typo-match";
/** Small words that are already complete: nothing should be added to them. */
const FUNCTION_WORDS = new Set(
  "il elle on je tu nous vous ils elles le les un une de en et ne ni ce se me te y que qui dont mais car donc si par pour sans avec dans chez vers mon ma mes ton ta tes son sa ses leur leurs notre votre nos vos ces cet cette bien mal peu trop tant pas non oui au aux".split(
    " ",
  ),
);
/** Function words that may still stand where a conjugated verb is expected. */
const CLITIC_WORDS = new Set(
  "ne pas plus jamais me te se nous vous y en le la les lui leur bien trop".split(" "),
);
export function isCommonCandidate(word: LexicalSuggestion) {
  const key = foldKey(word.form);
  return (
    COMMON_WRITING_WORDS.has(key) ||
    word.analyses.some((analysis) =>
      COMMON_WRITING_WORDS.has(foldKey(analysis.lemma || "")),
    )
  );
}
const sharesLemma = (a: LexicalSuggestion, b: LexicalSuggestion) =>
  a.analyses.some((x) =>
    b.analyses.some((y) => x.lemma && x.lemma === y.lemma && x.part === y.part),
  );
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
  // What is already typed: a complete word that fits needs no completion, only same-word forms.
  const typedLower = prefix.toLocaleLowerCase("fr");
  const typedWord = prefix.length >= 2 ? words.find((word) => word.form.toLocaleLowerCase("fr") === typedLower) : undefined;
  const constrainedContext =
    context.infinitive ||
    context.infinitiveSoft ||
    context.participle ||
    !!context.person ||
    !!context.nominal ||
    !!context.gender ||
    !!context.nominalNumber ||
    !!context.nounAgreementBefore;
  const openingTyped = /[,;:]\s*$/.test(
    before.slice(0, before.length - prefix.length),
  );
  const typedIsFunctionWord = FUNCTION_WORDS.has(prefixKey) && typedLower === prefixKey;
  const typedFits = typedIsFunctionWord
    ? !constrainedContext || (CLITIC_WORDS.has(prefixKey) && !context.nominal)
    : !!typedWord &&
      isCommonCandidate(typedWord) &&
      (!constrainedContext || contextualWordFit(typedWord, context) >= 20);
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
      // A phrase that starts at the word being typed needs a real stub, not "de" or "pa".
      // Exception: a whole two-letter opening word at a clause start ("au" after a comma
      // opens "au contraire"); the opening-word and clause-start checks below still apply.
      const clauseStart =
        offset === 0 || /[,;:]\s*$/.test(sentence.slice(0, offset));
      if (
        completedLength === 0 &&
        prefixKey.length < 3 &&
        !(
          prefixKey.length === 2 &&
          clauseStart &&
          target.split(" ")[0] === prefixKey
        )
      )
        continue;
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
      // A phrase begun at the typed word must open with a word that fits the local grammar;
      // one that began earlier already used the words that set the frame.
      const startsHere = completedLength === 0;
      const constrained = startsHere && constrainedContext;
      if (startsHere && typedFits && firstKey !== foldKey(prefix)) continue;
      // "pour" or "en" typed in full opens a phrase only at the start of a clause: "pour conclure, …".
      if (
        startsHere &&
        typedIsFunctionWord &&
        offset > 0 &&
        !/[,;:]\s*$/.test(sentence.slice(0, offset))
      )
        continue;
      const phraseFit = constrained
        ? functionalHead && !CLITIC_WORDS.has(firstKey)
          ? -50
          : firstWord
            ? Math.max(-50, Math.min(30, contextualWordFit(firstWord, context)))
            : -40
        : 0;
      if (constrained && phraseFit < 20) continue;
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
          (completedLength > 0 ? 12 : 0) +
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
      const match = contextualWordMatch(word, context);
      const fit = match.fit;
      // The reading that fits decides commonness: "faute" after "il" is a verb of a rare lemma.
      const common =
        constrainedContext && match.readings.length
          ? match.readings.some(
              (reading) =>
                COMMON_WRITING_WORDS.has(foldKey(reading.lemma || "")) ||
                (reading.part !== "verbe" && COMMON_WRITING_WORDS.has(key)),
            )
          : isCommonCandidate(word);
      // Typing "pris" after "j'ai" is finished: offer nothing more. Elsewhere a typed word
      // takes only its own other forms or common longer words.
      if (typedFits && typedWord && word !== typedWord) {
        if (constrainedContext) continue;
        if (!sharesLemma(word, typedWord) && !common) continue;
      }
      // A two-letter opener after a comma ("au") may still become a common longer word.
      if (
        typedIsFunctionWord &&
        typedFits &&
        word.form !== prefix &&
        !(
          openingTyped &&
          prefixKey.length === 2 &&
          common &&
          key !== prefixKey &&
          word.analyses.every((analysis) => analysis.part !== "verbe")
        )
      )
        continue;
      if (word.approximate && !common && prefix.length < 7) continue;
      // A word that cannot follow what is written is dropped, not merely ranked low.
      if (constrainedContext && fit < 0) continue;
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
        part: (match.readings[0] || word.analyses[0])?.part || personalEntry?.partOfSpeech,
        family: (() => {
          const reading = match.readings[0] || word.analyses[0];
          const lemma = reading?.lemma || key;
          // Agreeing forms of a participle or adjective are different answers: "désolé" and "désolée".
          return reading &&
            (reading.part === "adjectif" || reading.features.includes("participe"))
            ? `${lemma}|${reading.features.filter((f) => ["masculin", "féminin", "singulier", "pluriel"].includes(f)).join("")}`
            : lemma;
        })(),
        common,
        score:
          40 +
          (common ? 30 : 0) +
          (PRIORITY_WRITING_WORDS.has(key) ||
          word.analyses.some((analysis) =>
            PRIORITY_WRITING_WORDS.has(suggestionKey(analysis.lemma || "")),
          )
            ? 6
            : 0) +
          (key === prefixKey && word.form !== prefix ? 15 : 0) +
          (personalEntry ? 4 : 0) +
          (personalEntry?.favorite ? 2 : 0) +
          (personalEntry?.learning ? 1 : 0) +
          topicBonus(word.form, personalEntry?.topics) +
          registerBonus(personalEntry?.register) +
          fit -
          Math.min((word.form.length - prefix.length) / 2, 10) -
          (word.approximate ? 15 : 0),
        hint: word.approximate
          ? "Orthographe proche : insérez uniquement si ce mot convient."
          : fit > 15
            ? contextHint(context)
            : undefined,
      });
    }
  // Rare dictionary forms only fill the list when no common word fits.
  const hasCommonWord = entries.some((entry) => entry.kind === "word" && entry.common);
  const unique = new Map<string, WritingSuggestion>();
  for (const entry of entries) {
    if (hasCommonWord && entry.kind === "word" && !entry.common) continue;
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
    const key = exactKey(entry.text);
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
