// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { frenchEnding, frenchPersonPronoun } from "@/lib/french-ending";
import { normalizeWord } from "@/lib/vocabulary";

export type WordHoverData = {
  word: string;
  translation?: string;
  formLabel?: string;
  partOfSpeech?: string;
  contextLabel?: string;
  canonical?: string;
  surfaceForm?: string;
  formMeaning?: string;
  baseMeaning?: string;
  loading?: boolean;
};

/** "conditionnel présent · 3e personne du singulier" → ["Conditionnel présent", "il / elle / on"] */
function grammarPills(data: WordHoverData) {
  const pills: string[] = [];
  const capital = (value: string) =>
    value.charAt(0).toLocaleUpperCase("fr") + value.slice(1);
  const isVerb = data.partOfSpeech === "verbe";
  if (data.partOfSpeech && !isVerb) pills.push(capital(data.partOfSpeech));
  for (const part of (data.formLabel || "").split(" · ")) {
    const value = part.trim();
    if (!value || value === "forme attestée") continue;
    // Pronouns stay lowercase: « ils / elles », not « Ils / elles ».
    pills.push(frenchPersonPronoun(value) || capital(value));
  }
  if (isVerb && !pills.length) pills.push("Verbe");
  return [...new Set(pills)];
}

// Meaning first, then the form with its ending tied to the tense pill, then
// the dictionary word it comes from.
export default function WordHoverFocus({ data }: { data: WordHoverData }) {
  const base = data.canonical || data.word;
  const inflected =
    !!data.surfaceForm &&
    normalizeWord(data.surfaceForm) !== normalizeWord(base);
  const form = inflected ? data.surfaceForm! : base;
  const split = inflected ? frenchEnding(form, data.formLabel, base) : undefined;
  const meaning = data.formMeaning || data.translation;
  const pills = grammarPills(data);
  return (
    <div
      className="word-hover-focus"
      data-loading={data.loading ? "true" : undefined}
    >
      <strong className="word-hover-focus-form" lang="fr">
        {split ? (
          <>
            {split.stem}
            <span className="word-hover-focus-ending">{split.ending}</span>
          </>
        ) : (
          form
        )}
      </strong>
      {meaning ? (
        <span
          className="word-hover-focus-meaning"
          lang={data.formMeaning ? "en" : undefined}
          key={meaning}
        >
          {formatQuotedNodes(meaning)}
        </span>
      ) : data.loading ? (
        <span className="word-hover-focus-skeleton" role="status">
          <span className="visually-hidden-text">Recherche…</span>
          <i />
          <i />
        </span>
      ) : !pills.length ? (
        <span className="word-hover-focus-status">
          Cliquer pour le dictionnaire
        </span>
      ) : null}
      {pills.length > 0 && (
        <span className="word-hover-focus-pills">
          {pills.map((pill, index) => (
            <span
              key={pill}
              className="word-hover-focus-pill"
              data-tense={index === 0 && split ? "true" : undefined}
            >
              {pill}
            </span>
          ))}
        </span>
      )}
      {data.contextLabel && (
        <span className="word-hover-focus-note">
          {formatQuotedNodes(data.contextLabel)}
        </span>
      )}
      {inflected && (
        <span className="word-hover-focus-origin">
          <span lang="fr">{base}</span>
          {data.formMeaning && data.baseMeaning && (
            <span lang="en"> — {data.baseMeaning}</span>
          )}
        </span>
      )}
    </div>
  );
}
