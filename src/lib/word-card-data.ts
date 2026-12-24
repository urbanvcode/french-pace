// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { WordDetails } from "@/lib/vocabulary";

/** A saved word, as every tile, table and card takes it. */
export type CollectionWord = {
  id: string;
  french: string;
  english: string;
  definitionFrench: string | null;
  grammarFrench: string | null;
  partOfSpeech: string | null;
  cefrLevel: string;
  notes: string | null;
  contextSentence: string | null;
  learned: boolean;
  saved?: boolean;
  status?: string | null;
  difficulty?: string | null;
  favorite?: boolean | null;
  repetitions: number;
  createdAt?: string;
  details: WordDetails | null;
  /** A tile's light details only (`tileWordDetails`): the card reads the rest when it opens. */
  detailsPending?: boolean;
  /** The forms the tile highlights in its sentence while the details wait. */
  highlightForms?: string[];
};

type ConjugationMood =
  | "indicatif"
  | "conditionnel"
  | "subjonctif"
  | "impératif"
  | "formes"
  | "constructions";
type ConjugationReference = NonNullable<
  WordDetails["conjugationReference"]
>[number];
const conjugationPersons = [
  { pronoun: "je", person: "1re personne", number: "singulier" },
  { pronoun: "tu", person: "2e personne", number: "singulier" },
  { pronoun: "il/elle/on", person: "3e personne", number: "singulier" },
  { pronoun: "nous", person: "1re personne", number: "pluriel" },
  { pronoun: "vous", person: "2e personne", number: "pluriel" },
  { pronoun: "ils/elles", person: "3e personne", number: "pluriel" },
] as const;

/** The tenses a card can show: its full reference, or what its lexicon forms add up to. */
export function buildVisibleConjugations(
  details: WordDetails | null,
): ConjugationReference[] {
  if (details?.conjugationReference?.length)
    return details.conjugationReference;
  if (!details) return [];
  const forms = details.inflections || [];
  const result: ConjugationReference[] = [];
  const moodLabels: Record<string, string> = {
    indicatif: "Indicatif",
    conditionnel: "Conditionnel",
    subjonctif: "Subjonctif",
    impératif: "Impératif",
  };
  const tenseLabels: Record<string, string> = {
    présent: "présent",
    imparfait: "imparfait",
    futur: "futur simple",
    "passé simple": "passé simple · littéraire",
    passé: "passé",
  };
  const finiteGroups = new Map<
    string,
    { mood: string; tense: string; forms: { pronoun: string; form: string }[] }
  >();
  for (const entry of forms) {
    const mood = entry.features.find((feature) => feature in moodLabels);
    const tense = entry.features.find((feature) => feature in tenseLabels);
    const person = entry.features.find((feature) =>
      ["1re personne", "2e personne", "3e personne"].includes(feature),
    );
    const number = entry.features.find((feature) =>
      ["singulier", "pluriel"].includes(feature),
    );
    if (!mood || !tense || !person || !number) continue;
    const pronoun = conjugationPersons.find(
      (candidate) => candidate.person === person && candidate.number === number,
    )?.pronoun;
    if (!pronoun) continue;
    const groupKey = `${mood}:${tense}`;
    const group = finiteGroups.get(groupKey) || { mood, tense, forms: [] };
    if (
      !group.forms.some(
        (form) =>
          form.pronoun === pronoun &&
          form.form.toLocaleLowerCase("fr") ===
            entry.form.toLocaleLowerCase("fr"),
      )
    ) {
      group.forms.push({ pronoun, form: entry.form });
    }
    finiteGroups.set(groupKey, group);
  }
  const tenseOrder = ["présent", "imparfait", "passé simple", "futur", "passé"];
  for (const { mood, tense, forms: paradigmForms } of [
    ...finiteGroups.values(),
  ].sort((a, b) => tenseOrder.indexOf(a.tense) - tenseOrder.indexOf(b.tense))) {
    const label =
      mood === "impératif"
        ? `Impératif ${tenseLabels[tense]}`
        : mood === "indicatif" && tense !== "passé"
          ? tenseLabels[tense].charAt(0).toLocaleUpperCase("fr") +
            tenseLabels[tense].slice(1)
          : mood === "indicatif" && tense === "passé simple"
            ? "Passé simple · littéraire"
            : mood === "subjonctif" && tense === "imparfait"
              ? "Subjonctif imparfait · littéraire"
              : `${moodLabels[mood]} ${tenseLabels[tense]}`;
    result.push({
      mood: mood as ConjugationMood,
      tense,
      label,
      kind: mood === "impératif" ? "impératif" : "simple",
      source: "LEFFF",
      forms: paradigmForms,
      ...(paradigmForms.length < (mood === "impératif" ? 3 : 6)
        ? {
            note: `Le lexique ne fournit que ${paradigmForms.length} forme${paradigmForms.length > 1 ? "s" : ""} pour ce paradigme; les autres restent inconnues.`,
          }
        : {}),
    });
  }
  const passéComposé = details.conjugations?.find(
    (table) => table.tense === "passé composé",
  );
  if (passéComposé)
    result.push({
      mood: "indicatif",
      tense: "passé composé",
      label: "Passé composé",
      kind: "composé",
      source: "IA",
      forms: passéComposé.forms,
      note: "Le participe passé s’accorde selon le sujet et la construction du verbe.",
    });
  const nonPersonal = [
    ...forms
      .filter((entry) => entry.features.includes("infinitif"))
      .map((entry) => ({ pronoun: "Infinitif", form: entry.form })),
    ...forms
      .filter(
        (entry) =>
          entry.features.includes("participe") &&
          entry.features.includes("présent"),
      )
      .flatMap((entry) => [
        { pronoun: "Participe présent", form: entry.form },
        { pronoun: "Gérondif", form: `en ${entry.form}` },
      ]),
    ...forms
      .filter(
        (entry) =>
          entry.features.includes("participe") &&
          entry.features.includes("passé"),
      )
      .map((entry) => ({
        pronoun: `Participe passé · ${entry.features.filter((feature) => ["masculin", "féminin", "singulier", "pluriel"].includes(feature)).join(" ")}`,
        form: entry.form,
      })),
  ];
  if (nonPersonal.length)
    result.push({
      mood: "formes",
      tense: "formes non personnelles",
      label: "Formes non personnelles",
      kind: "non_personnel",
      source: "LEFFF",
      forms: nonPersonal,
    });
  return result;
}

export interface SentenceError {
  original: string;
  corrected: string;
  type:
    | "conjugaison"
    | "grammaire"
    | "orthographe"
    | "accord"
    | "preposition"
    | "vocabulaire"
    | "syntaxe"
    | "registre";
  explanation: string;
  rule?: string;
  example?: string;
}

export interface SentenceEvalState {
  score: number;
  cefrEstimated?: string;
  valid: boolean;
  verdict: string;
  wordUsageStatus: "parfait" | "acceptable" | "incorrect";
  wordUsageFeedback: string;
  summaryFeedback: string;
  breakdown?: {
    grammarScore: number;
    vocabularyScore: number;
    naturalnessScore: number;
  };
  errors: SentenceError[];
  correctedSentence: string;
  nativeAlternative: string;
  nativeAlternativeWhy?: string;
  grammarRuleTip?: string;
}

export function getErrorTypeMeta(type: string) {
  switch (type.toLowerCase()) {
    case "conjugaison":
      return { label: "Conjugaison", colorClass: "purple" };
    case "orthographe":
      return { label: "Orthographe & Accents", colorClass: "coral" };
    case "accord":
      return { label: "Accord", colorClass: "amber" };
    case "preposition":
      return { label: "Préposition", colorClass: "blue" };
    case "grammaire":
      return { label: "Grammaire", colorClass: "amber" };
    case "vocabulaire":
      return { label: "Vocabulaire", colorClass: "teal" };
    case "syntaxe":
      return { label: "Syntaxe & Ordre", colorClass: "indigo" };
    case "registre":
      return { label: "Registre", colorClass: "emerald" };
    default:
      return { label: type, colorClass: "gray" };
  }
}

