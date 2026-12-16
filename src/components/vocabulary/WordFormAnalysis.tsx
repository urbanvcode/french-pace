// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0

import { formatQuotedNodes } from "@/components/ui/QuotedText";
export type WordForm = {
  form: string;
  canonical: string;
  partOfSpeech: string;
  label: string;
  kind: "inflection" | "dérivation";
};

const persons: Record<string, string> = {
  "1re personne du singulier": "je",
  "2e personne du singulier": "tu",
  "3e personne du singulier": "il / elle / on",
  "1re personne du pluriel": "nous",
  "2e personne du pluriel": "vous",
  "3e personne du pluriel": "ils / elles",
};

/** "indicatif présent · 1re personne du pluriel" → "Indicatif présent · avec « nous »" */
export function formLabelWithPronouns(value: string) {
  const label = value.replace(
    /(?:1re|2e|3e) personne du (?:singulier|pluriel)/g,
    (person) => `avec « ${persons[person]} »`,
  );
  return label.charAt(0).toLocaleUpperCase("fr") + label.slice(1);
}

export default function WordFormAnalysis({ analysis }: { analysis: WordForm }) {
  const isVerb =
    analysis.kind === "inflection" && analysis.partOfSpeech === "verbe";
  const label = formLabelWithPronouns(analysis.label);
  return formatQuotedNodes((
    <div
      className="word-popover-form-analysis"
      aria-label="Analyse de la forme cliquée"
    >
      <span lang="fr">{analysis.form}</span>
      <b>
        {isVerb
          ? "Forme du verbe"
          : analysis.kind === "inflection"
            ? "Forme du mot"
            : "Mot de la même famille"}
      </b>
      <small>
        {isVerb ? "Infinitif" : "Mot de base"} :{" "}
        <strong lang="fr">{analysis.canonical}</strong>
      </small>
      <small>{label}</small>
    </div>
  ));
}
