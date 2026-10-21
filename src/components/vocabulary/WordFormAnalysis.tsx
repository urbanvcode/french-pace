
import { formatQuotedNodes } from "@/components/ui/QuotedText";
export type WordForm = {
  form: string;
  canonical: string;
  partOfSpeech: string;
  label: string;
  kind: "inflection" | "dérivation";
};

export default function WordFormAnalysis({ analysis }: { analysis: WordForm }) {
  const isVerb =
    analysis.kind === "inflection" && analysis.partOfSpeech === "verbe";
  const persons: Record<string, string> = {
    "1re personne du singulier": "je",
    "2e personne du singulier": "tu",
    "3e personne du singulier": "il / elle / on",
    "1re personne du pluriel": "nous",
    "2e personne du pluriel": "vous",
    "3e personne du pluriel": "ils / elles",
  };
  const label = analysis.label.replace(
    /(?:1re|2e|3e) personne du (?:singulier|pluriel)/g,
    (person) => `avec « ${persons[person]} »`,
  );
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
      <small>{label.charAt(0).toLocaleUpperCase("fr") + label.slice(1)}</small>
    </div>
  ));
}
