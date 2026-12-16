// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { COMMON_WRITING_WORDS } from "./writing/suggestion-phrases";
import { nearFoldedPrefix } from "./writing/typo-match";
import { findWord } from "./hover-sentence";
type LefffAnalysis = { type: string; lemma: string; mode: string };
type LefffApi = {
  getLefffMlex: () => Record<string, LefffAnalysis[]>;
  infos: (word: string) => LefffAnalysis[] | undefined;
  expandMode: (mode: string) => Record<string, boolean>;
};
type LefffPackage = { load: () => Promise<LefffApi> };

export type InflectionPartOfSpeech =
  | "nom"
  | "verbe"
  | "adjectif"
  | "adverbe"
  | "préposition";
export type WordInflection = {
  form: string;
  partOfSpeech: InflectionPartOfSpeech;
  features: string[];
  source: "LEFFF";
};
export type WordFamilyRelation = {
  form: string;
  relationType:
    | "nominalisation"
    | "adjectif_derive"
    | "adverbe_derive"
    | "forme_feminine"
    | "forme_masculine"
    | "related";
  partOfSpeech:
    | "nom"
    | "verbe"
    | "adjectif"
    | "adverbe"
    | "locution"
    | "préposition"
    | null;
  note: string;
};
type CanonicalPronoun =
  "je" | "tu" | "il/elle/on" | "nous" | "vous" | "ils/elles";
type CoreConjugation = {
  tense: string;
  forms: { pronoun: CanonicalPronoun; form: string }[];
};
export type ConjugationReference = {
  mood:
    | "indicatif"
    | "conditionnel"
    | "subjonctif"
    | "impératif"
    | "formes"
    | "constructions";
  tense: string;
  label: string;
  kind: "simple" | "composé" | "non_personnel" | "impératif" | "périphrase";
  source: "LEFFF" | "construction" | "IA";
  forms: { pronoun: string; form: string }[];
  note?: string;
};

type AuxiliaryChoice = {
  auxiliary: "avoir" | "être" | null;
  reflexive: boolean;
  variable: boolean;
  basis:
    | "pronominal"
    | "lexical profile"
    | "grammar description"
    | "generated paradigm"
    | "unknown";
};

const nodeLefff = require("node-lefff") as LefffPackage;
const modeLabels: Record<string, string> = {
  indicatif: "indicatif",
  conditionnel: "conditionnel",
  impératif: "impératif",
  subjonctif: "subjonctif",
  participe: "participe",
  infinitif: "infinitif",
  présent: "présent",
  futur: "futur",
  imparfait: "imparfait",
  passéSimple: "passé simple",
  passé: "passé",
  premièrePersonne: "1re personne",
  deuxièmePersonne: "2e personne",
  troisièmePersonne: "3e personne",
  masculin: "masculin",
  féminin: "féminin",
  singulier: "singulier",
  pluriel: "pluriel",
};
const partOfSpeechMap: Record<string, InflectionPartOfSpeech> = {
  v: "verbe",
  nc: "nom",
  np: "nom",
  adj: "adjectif",
  adv: "adverbe",
  prep: "préposition",
};
const articlePrefix = /^(?:le |la |les |un |une |des |l')/;

function key(value: string) {
  return value
    .normalize("NFC")
    .toLocaleLowerCase("fr")
    .replace(/[’‘]/g, "'")
    .trim()
    .replace(/\s+/g, " ");
}

function bareHeadword(value: string) {
  return key(value).replace(articlePrefix, "");
}

function uniqueInflections(entries: WordInflection[]) {
  return Array.from(
    new Map(entries.map((entry) => [key(entry.form), entry])).values(),
  );
}

function featuresFor(api: LefffApi, mode: string) {
  const expanded = api.expandMode(mode);
  return Object.entries(expanded)
    .filter(([, enabled]) => enabled)
    .map(([feature]) => modeLabels[feature] || feature);
}

const lexicalRuntime = globalThis as typeof globalThis & {
  frenchprepLefff?: Promise<LefffApi>;
};
let inflectionsPromise: Promise<Map<string, WordInflection[]>> | undefined;

function loadLefff() {
  lexicalRuntime.frenchprepLefff ??= nodeLefff.load();
  return lexicalRuntime.frenchprepLefff;
}
/** Load the local lexicon while the application is idle, before the first hover. */
export async function warmFrenchLexicon() {
  await loadLefff();
}

async function inflectionsByLemma() {
  inflectionsPromise ??= (async () => {
    const api = await loadLefff();
    const index = new Map<string, WordInflection[]>();
    for (const [form, analyses] of Object.entries(api.getLefffMlex())) {
      for (const analysis of analyses) {
        const partOfSpeech = partOfSpeechMap[analysis.type];
        if (!partOfSpeech) continue;
        const lemmaKey = bareHeadword(analysis.lemma);
        const entry: WordInflection = {
          form,
          partOfSpeech,
          features: featuresFor(api, analysis.mode),
          source: "LEFFF",
        };
        const entries = index.get(lemmaKey) || [];
        entries.push(entry);
        index.set(lemmaKey, entries);
      }
    }
    for (const entries of index.values()) {
      entries.sort((a, b) => a.form.localeCompare(b.form, "fr"));
    }
    return index;
  })();
  return inflectionsPromise;
}

/** Return the full inflected-form inventory known for a canonical headword. */
export async function getFrenchInflections(
  french: string,
  partOfSpeech?: string | null,
): Promise<WordInflection[]> {
  if (
    !partOfSpeech ||
    !Object.values(partOfSpeechMap).includes(
      partOfSpeech as InflectionPartOfSpeech,
    )
  )
    return [];
  const lemma =
    partOfSpeech === "verbe"
      ? key(french).replace(/^(?:se\s+|s['’](?:en|y)?\s*)/i, "")
      : french;
  const entries = (await inflectionsByLemma()).get(bareHeadword(lemma)) || [];
  return entries
    .filter((entry) => !partOfSpeech || entry.partOfSpeech === partOfSpeech)
    .slice(0, 300);
}

/** Add source-backed forms to a generated or imported word card. */
export async function addFrenchInflections<
  T extends {
    french: string;
    partOfSpeech?: string | null;
    inflections?: WordInflection[];
    conjugations?: CoreConjugation[];
    gender?: string;
    plural?: string;
    wordFamily?: string[];
    wordFamilyRelations?: WordFamilyRelation[];
    conjugationReference?: ConjugationReference[];
    grammarFrench?: string;
  },
>(
  word: T,
): Promise<
  T & {
    inflections: WordInflection[];
    conjugationReference?: ConjugationReference[];
  }
> {
  const inflections = await getFrenchInflections(
    word.french,
    word.partOfSpeech,
  );
  const conjugations =
    word.partOfSpeech === "verbe" && inflections.length
      ? replaceVerifiedSimpleTenses(word.conjugations || [], inflections)
      : word.conjugations;
  const verifiedForms = new Set(inflections.map((entry) => key(entry.form)));
  const wordFamily = word.wordFamily?.filter(
    (form) => !verifiedForms.has(key(form)),
  );
  const wordFamilyRelations = word.wordFamilyRelations?.filter(
    (relation) => !verifiedForms.has(key(relation.form)),
  );
  const nounDetails =
    word.partOfSpeech === "nom"
      ? verifiedNounDetails(inflections, word.gender)
      : {};
  const conjugationReference =
    word.partOfSpeech === "verbe"
      ? await buildConjugationReference(
          word.french,
          inflections,
          conjugations || [],
          word.grammarFrench,
        )
      : undefined;
  return {
    ...word,
    inflections: inflections.length ? inflections : word.inflections || [],
    ...(wordFamily ? { wordFamily } : {}),
    ...(wordFamilyRelations ? { wordFamilyRelations } : {}),
    ...nounDetails,
    ...(conjugations ? { conjugations } : {}),
    ...(conjugationReference ? { conjugationReference } : {}),
  };
}

const paradigmPersons = [
  { pronoun: "je", person: "1re personne", number: "singulier" },
  { pronoun: "tu", person: "2e personne", number: "singulier" },
  { pronoun: "il/elle/on", person: "3e personne", number: "singulier" },
  { pronoun: "nous", person: "1re personne", number: "pluriel" },
  { pronoun: "vous", person: "2e personne", number: "pluriel" },
  { pronoun: "ils/elles", person: "3e personne", number: "pluriel" },
] as const;
type FiniteMood = "indicatif" | "conditionnel" | "subjonctif" | "impératif";

const fixedÊtreVerbs = new Set([
  "aller",
  "arriver",
  "advenir",
  "décéder",
  "devenir",
  "intervenir",
  "mourir",
  "naître",
  "partir",
  "parvenir",
  "repartir",
  "rester",
  "revenir",
  "survenir",
  "tomber",
  "venir",
]);
const variableAuxiliaryVerbs = new Set([
  "descendre",
  "demeurer",
  "entrer",
  "monter",
  "passer",
  "rentrer",
  "retourner",
  "sortir",
]);

function chooseCompoundAuxiliary(
  french: string,
  grammarFrench: string,
  generatedPasséComposé?: CoreConjugation,
): AuxiliaryChoice {
  const normalized = key(french);
  const reflexive = /^(?:se\s|s['’])/i.test(normalized);
  if (reflexive) {
    return {
      auxiliary: "être",
      reflexive: true,
      variable: false,
      basis: "pronominal",
    };
  }

  const lemma = normalized.replace(/^(?:se\s|s['’])/i, "");
  if (fixedÊtreVerbs.has(lemma)) {
    return {
      auxiliary: "être",
      reflexive: false,
      variable: false,
      basis: "lexical profile",
    };
  }

  if (variableAuxiliaryVerbs.has(lemma)) {
    const grammar = key(grammarFrench);
    const hasTransitive = /\btransitif\b/.test(grammar);
    const hasIntransitive = /\bintransitif\b/.test(grammar);
    if (hasTransitive !== hasIntransitive) {
      return {
        auxiliary: hasTransitive ? "avoir" : "être",
        reflexive: false,
        variable: true,
        basis: "grammar description",
      };
    }
    const generatedAuxiliary = inferAuxiliary(generatedPasséComposé);
    return {
      auxiliary: generatedAuxiliary,
      reflexive: false,
      variable: true,
      basis: generatedAuxiliary ? "generated paradigm" : "unknown",
    };
  }

  // Avoir is the regular default. Generated examples are not authoritative for
  // auxiliary choice; the lexical profile above handles common être-only verbs.
  return {
    auxiliary: "avoir",
    reflexive: false,
    variable: false,
    basis: "lexical profile",
  };
}

function compoundAgreementNote(
  auxiliary: "avoir" | "être",
  reflexive: boolean,
  variable: boolean,
) {
  if (reflexive) {
    return "Le tableau affiche le participe au masculin singulier. Avec un verbe pronominal, l’accord dépend de la fonction du pronom et du complément.";
  }
  const agreement =
    auxiliary === "être"
      ? "Avec être, le participe s’accorde généralement avec le sujet."
      : "Avec avoir, il s’accorde avec le complément d’objet direct placé avant le verbe.";
  return `${agreement}${variable ? " L’auxiliaire peut changer selon le sens et la construction; vérifiez le contexte." : " Le tableau affiche le participe au masculin singulier."}`;
}

/** One lexicon-backed paradigm (for example « Plus-que-parfait ») of a verb,
 * or null when the lexicon cannot supply every person. Lessons display these
 * tables instead of generated forms. */
export async function verifiedParadigm(verb: string, label: string) {
  const inflections = await getFrenchInflections(verb, "verbe");
  if (!inflections.length) return null;
  const wanted = key(label);
  const table = (await buildConjugationReference(verb, inflections, [])).find(
    (entry) => key(entry.label) === wanted,
  );
  if (!table || table.note?.startsWith("Le lexique")) return null;
  // One form per person: spelling variants (paie/paye) and stray lexicon
  // entries (« st » for sont) keep the fullest form.
  const forms: { pronoun: string; form: string }[] = [];
  for (const entry of table.forms) {
    const index = forms.findIndex((f) => f.pronoun === entry.pronoun);
    if (index < 0) forms.push(entry);
    else if (entry.form.length > forms[index].form.length) forms[index] = entry;
  }
  return forms.length === (table.mood === "impératif" ? 3 : 6)
    ? { ...table, forms }
    : null;
}

async function buildConjugationReference(
  french: string,
  inflections: WordInflection[],
  generated: CoreConjugation[],
  grammarFrench = "",
): Promise<ConjugationReference[]> {
  const result: ConjugationReference[] = [];
  const moodLabels: Record<FiniteMood, string> = {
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
    {
      mood: FiniteMood;
      tense: string;
      forms: { pronoun: string; form: string }[];
    }
  >();
  for (const entry of inflections) {
    // One analysis can cover several moods, tenses and persons (finissent:
    // indicatif and subjonctif présent; finis: je and tu), so every listed
    // combination receives the form.
    const moods = entry.features.filter(
      (feature) => feature in moodLabels,
    ) as FiniteMood[];
    const tenses = entry.features.filter((feature) => feature in tenseLabels);
    const pronouns = paradigmPersons
      .filter(
        (candidate) =>
          entry.features.includes(candidate.person) &&
          entry.features.includes(candidate.number),
      )
      .map((candidate) => candidate.pronoun);
    if (!pronouns.length) continue;
    for (const mood of moods)
      for (const tense of tenses) {
        const groupKey = `${mood}:${tense}`;
        const group = finiteGroups.get(groupKey) || { mood, tense, forms: [] };
        for (const pronoun of pronouns)
          if (
            !group.forms.some(
              (form) =>
                form.pronoun === pronoun && key(form.form) === key(entry.form),
            )
          )
            group.forms.push({ pronoun, form: entry.form });
        finiteGroups.set(groupKey, group);
      }
  }
  const tenseOrder = ["présent", "imparfait", "passé simple", "futur", "passé"];
  for (const { mood, tense, forms } of [...finiteGroups.values()].sort(
    (a, b) => tenseOrder.indexOf(a.tense) - tenseOrder.indexOf(b.tense),
  )) {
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
    const expectedCount = mood === "impératif" ? 3 : 6;
    result.push({
      mood,
      tense,
      label,
      kind: mood === "impératif" ? "impératif" : "simple",
      source: "LEFFF",
      forms: forms.sort(
        (a, b) =>
          paradigmPersons.findIndex((person) => person.pronoun === a.pronoun) -
          paradigmPersons.findIndex((person) => person.pronoun === b.pronoun),
      ),
      ...(forms.length < expectedCount
        ? {
            note: `Le lexique ne fournit que ${forms.length} forme${forms.length > 1 ? "s" : ""} pour ce paradigme; les autres restent inconnues.`,
          }
        : {}),
    });
  }

  const generatedPasséComposé = generated.find(
    (entry) => entry.tense === "passé composé",
  );

  const infinitives = uniqueInflections(
    inflections.filter((entry) => entry.features.includes("infinitif")),
  );
  const presentParticiples = uniqueInflections(
    inflections.filter(
      (entry) =>
        entry.features.includes("participe") &&
        entry.features.includes("présent"),
    ),
  );
  const pastParticiples = inflections.filter(
    (entry) =>
      entry.features.includes("participe") && entry.features.includes("passé"),
  );
  const nonPersonal = [
    ...infinitives.map((entry) => ({ pronoun: "Infinitif", form: entry.form })),
    ...presentParticiples.flatMap((entry) => [
      { pronoun: "Participe présent", form: entry.form },
      { pronoun: "Gérondif", form: `en ${entry.form}` },
    ]),
    ...pastParticiples.map((entry) => ({
      pronoun: `Participe passé · ${entry.features.filter((feature) => ["masculin", "féminin", "singulier", "pluriel"].includes(feature)).join(" ")}`,
      form: entry.form,
    })),
  ];
  if (nonPersonal.length) {
    result.push({
      mood: "formes",
      tense: "formes non personnelles",
      label: "Formes non personnelles",
      kind: "non_personnel",
      source: "LEFFF",
      forms: nonPersonal,
    });
  }

  {
    // Masculine singular, else masculine without number (pris, mis), else an
    // invariable participle (été, pu).
    const participle =
      pastParticiples.find(
        (entry) =>
          entry.features.includes("masculin") &&
          entry.features.includes("singulier"),
      ) ||
      pastParticiples.find(
        (entry) =>
          entry.features.includes("masculin") &&
          !entry.features.includes("pluriel"),
      ) ||
      pastParticiples.find(
        (entry) =>
          !entry.features.includes("féminin") &&
          !entry.features.includes("pluriel"),
      );
    const auxiliaryChoice = chooseCompoundAuxiliary(
      french,
      grammarFrench,
      generatedPasséComposé,
    );
    const { auxiliary, reflexive, variable } = auxiliaryChoice;
    if (auxiliary && participle) {
      const auxiliaryForms = await getFrenchInflections(auxiliary, "verbe");
      const presentPersons = paradigmPersons.map(
        ({ pronoun, person, number }) => {
          const entry = auxiliaryForms.find(
            (candidate) =>
              candidate.features.includes("indicatif") &&
              candidate.features.includes("présent") &&
              candidate.features.includes(person) &&
              candidate.features.includes(number),
          );
          if (!entry) return null;
          const clitic = reflexive
            ? reflexiveClitic(pronoun, french, entry.form)
            : "";
          const cliticPrefix = clitic
            ? `${clitic}${/[’']$/.test(clitic) ? "" : " "}`
            : "";
          return {
            pronoun,
            form: `${cliticPrefix}${entry.form} ${participle.form}`,
          };
        },
      );
      if (presentPersons.every(Boolean)) {
        const source =
          variable && auxiliaryChoice.basis === "generated paradigm"
            ? "IA"
            : "construction";
        result.push({
          mood: "indicatif",
          tense: "passé composé",
          label: "Passé composé",
          kind: "composé",
          source,
          forms: presentPersons as { pronoun: string; form: string }[],
          note: `${compoundAgreementNote(auxiliary, reflexive, variable)} Auxiliaire retenu selon ${auxiliaryChoice.basis === "generated paradigm" ? "la forme composée générée" : auxiliaryChoice.basis === "grammar description" ? "la description grammaticale" : auxiliaryChoice.basis === "pronominal" ? "la forme pronominale" : "le profil lexical"}.`,
        });
      }
      const compoundSpecs = [
        { tense: "imparfait", mood: "indicatif", label: "Plus-que-parfait" },
        { tense: "futur", mood: "indicatif", label: "Futur antérieur" },
        { tense: "présent", mood: "conditionnel", label: "Conditionnel passé" },
        {
          tense: "imparfait",
          mood: "conditionnel",
          auxiliaryMood: "subjonctif",
          label: "Conditionnel passé · 2e forme",
        },
        { tense: "présent", mood: "subjonctif", label: "Subjonctif passé" },
        {
          tense: "passé simple",
          mood: "indicatif",
          label: "Passé antérieur · littéraire",
        },
        {
          tense: "imparfait",
          mood: "subjonctif",
          label: "Subjonctif plus-que-parfait · littéraire",
        },
        ...(!reflexive
          ? [
              {
                tense: "présent",
                mood: "impératif",
                label: "Impératif passé",
              } as const,
            ]
          : []),
      ] as const;
      for (const spec of compoundSpecs) {
        const persons =
          spec.mood === "impératif"
            ? [
                { pronoun: "tu", person: "2e personne", number: "singulier" },
                { pronoun: "nous", person: "1re personne", number: "pluriel" },
                { pronoun: "vous", person: "2e personne", number: "pluriel" },
              ]
            : paradigmPersons;
        const forms = persons.map(({ pronoun, person, number }) => {
          const entry = auxiliaryForms.find(
            (candidate) =>
              candidate.features.includes(
                "auxiliaryMood" in spec ? spec.auxiliaryMood : spec.mood,
              ) &&
              candidate.features.includes(spec.tense) &&
              candidate.features.includes(person) &&
              candidate.features.includes(number),
          );
          if (!entry) return null;
          const clitic = reflexive
            ? reflexiveClitic(pronoun, french, entry.form)
            : "";
          const cliticPrefix = clitic
            ? `${clitic}${/[’']$/.test(clitic) ? "" : " "}`
            : "";
          return {
            pronoun,
            form: `${cliticPrefix}${entry.form} ${participle.form}`,
          };
        });
        if (forms.every(Boolean)) {
          result.push({
            mood: spec.mood,
            tense: spec.label.toLocaleLowerCase("fr"),
            label: spec.label,
            kind: "composé",
            source: "construction",
            forms: forms as { pronoun: string; form: string }[],
            note: `${compoundAgreementNote(auxiliary, reflexive, variable)} Auxiliaire retenu selon ${auxiliaryChoice.basis === "generated paradigm" ? "la forme composée générée" : auxiliaryChoice.basis === "grammar description" ? "la description grammaticale" : auxiliaryChoice.basis === "pronominal" ? "la forme pronominale" : "le profil lexical"}.${spec.label === "Conditionnel passé · 2e forme" ? " Cette forme littéraire reprend le plus-que-parfait du subjonctif." : ""}`,
          });
        }
      }
      const auxiliaryInfinitive = auxiliaryForms.find((entry) =>
        entry.features.includes("infinitif"),
      );
      const auxiliaryParticiple = auxiliaryForms.find(
        (entry) =>
          entry.features.includes("participe") &&
          entry.features.includes("présent"),
      );
      if (auxiliaryInfinitive && auxiliaryParticiple) {
        const nonPersonalEntry = result.find(
          (entry) => entry.kind === "non_personnel",
        );
        if (nonPersonalEntry) {
          const reflexiveInfinitive = reflexive
            ? `s'être ${participle.form}`
            : `${auxiliaryInfinitive.form} ${participle.form}`;
          const reflexiveGerund = reflexive
            ? `en s'étant ${participle.form}`
            : `en ${auxiliaryParticiple.form} ${participle.form}`;
          nonPersonalEntry.forms.push(
            { pronoun: "Infinitif passé", form: reflexiveInfinitive },
            { pronoun: "Gérondif passé", form: reflexiveGerund },
          );
        }
      }
    }

    const infinitive =
      inflections.find((entry) => entry.features.includes("infinitif"))?.form ||
      french;
    const targetForms = paradigmPersons.map(({ pronoun }) =>
      constructionInfinitive(french, infinitive, pronoun),
    );
    const periphrases = [
      {
        auxiliary: "être",
        tense: "présent",
        label: "Présent continu · être en train de",
        prefix: "en train de",
      },
      {
        auxiliary: "être",
        tense: "imparfait",
        label: "Imparfait progressif · être en train de",
        prefix: "en train de",
      },
      {
        auxiliary: "aller",
        tense: "présent",
        label: "Futur proche",
        prefix: "",
      },
      {
        auxiliary: "aller",
        tense: "imparfait",
        label: "Futur proche dans le passé",
        prefix: "",
      },
      {
        auxiliary: "venir",
        tense: "présent",
        label: "Passé récent",
        prefix: "de",
      },
      {
        auxiliary: "venir",
        tense: "imparfait",
        label: "Passé récent dans le passé",
        prefix: "de",
      },
    ];
    const auxiliaryInflections = new Map<string, WordInflection[]>();
    for (const auxiliary of new Set(
      periphrases.map((entry) => entry.auxiliary),
    )) {
      auxiliaryInflections.set(
        auxiliary,
        await getFrenchInflections(auxiliary, "verbe"),
      );
    }
    for (const construction of periphrases) {
      const auxForms = auxiliaryInflections.get(construction.auxiliary) || [];
      const forms = paradigmPersons.map(
        ({ pronoun, person, number }, index) => {
          const auxiliaryForm = auxForms.find(
            (entry) =>
              entry.features.includes("indicatif") &&
              entry.features.includes(construction.tense) &&
              entry.features.includes(person) &&
              entry.features.includes(number),
          );
          if (!auxiliaryForm) return null;
          const target = targetForms[index];
          const cliticInfinitive = target.clitic
            ? `${target.clitic}${/[’']$/.test(target.clitic) ? "" : " "}${target.infinitive}`
            : target.infinitive;
          const words = [
            auxiliaryForm.form,
            construction.prefix,
            cliticInfinitive,
          ].filter(Boolean);
          return { pronoun, form: words.join(" ") };
        },
      );
      if (forms.every(Boolean)) {
        result.push({
          mood: "constructions",
          tense: construction.label.toLocaleLowerCase("fr"),
          label: construction.label,
          kind: "périphrase",
          source: "construction",
          forms: forms as { pronoun: string; form: string }[],
          note: "Tournure verbale fréquente, distincte d’un temps simple ou composé du verbe.",
        });
      }
    }
  }
  return result;
}

function constructionInfinitive(
  french: string,
  infinitive: string,
  pronoun: string,
) {
  const phrase = key(french);
  const reflexive = phrase.match(/^se\s+(.+)$/i);
  const elidedReflexive = phrase.match(/^s['’](en|y)?\s*(.+)$/i);
  if (!reflexive && !elidedReflexive) return { clitic: "", infinitive };

  const particle = elidedReflexive?.[1] || "";
  const root = (reflexive?.[1] || elidedReflexive?.[2] || infinitive).trim();
  const elide =
    Boolean(elidedReflexive) || /^[aeiouyàâäéèêëîïôöùûü]/i.test(root);
  const pronouns = elide
    ? {
        je: "m’",
        tu: "t’",
        "il/elle/on": "s’",
        nous: "nous",
        vous: "vous",
        "ils/elles": "s’",
      }
    : {
        je: "me",
        tu: "te",
        "il/elle/on": "se",
        nous: "nous",
        vous: "vous",
        "ils/elles": "se",
      };
  const clitic = pronouns[pronoun as keyof typeof pronouns] || "se";
  return {
    clitic: particle
      ? `${clitic}${/[’']$/.test(clitic) ? "" : " "}${particle}`
      : clitic,
    infinitive: root,
  };
}

function reflexiveClitic(
  pronoun: string,
  french: string,
  auxiliaryForm: string,
) {
  const usesElision =
    /^s['’]/i.test(french) || /^[aeiouyhàâäéèêëîïôöùûü]/i.test(auxiliaryForm);
  const forms: Record<string, string> = usesElision
    ? {
        je: "m’",
        tu: "t’",
        "il/elle/on": "s’",
        nous: "nous",
        vous: "vous",
        "ils/elles": "s’",
      }
    : {
        je: "me",
        tu: "te",
        "il/elle/on": "se",
        nous: "nous",
        vous: "vous",
        "ils/elles": "se",
      };
  return forms[pronoun] || "se";
}

function inferAuxiliary(
  passéComposé?: CoreConjugation,
): "avoir" | "être" | null {
  if (!passéComposé) return null;
  const avoirForms = new Set(["ai", "as", "a", "avons", "avez", "ont"]);
  const etreForms = new Set(["suis", "es", "est", "sommes", "êtes", "sont"]);
  const detected = passéComposé.forms.flatMap(
    ({ form }): ("avoir" | "être")[] => {
      const bareForm = key(form).replace(
        /^(?:je\s+|j['’]|tu\s+|il\s+|elle\s+|on\s+|nous\s+|vous\s+|ils\s+|elles\s+)/,
        "",
      );
      const tokens = bareForm.split(/\s+/);
      if (tokens.some((token) => avoirForms.has(token))) return ["avoir"];
      if (tokens.some((token) => etreForms.has(token))) return ["être"];
      return [];
    },
  );
  return detected.length === 6 && new Set(detected).size === 1
    ? detected[0]
    : null;
}

function verifiedNounDetails(
  inflections: WordInflection[],
  currentGender?: string,
) {
  const singularGenders = new Set(
    inflections
      .filter((entry) => entry.features.includes("singulier"))
      .flatMap((entry) =>
        entry.features.filter((feature) =>
          ["masculin", "féminin"].includes(feature),
        ),
      ),
  );
  const gender =
    singularGenders.size > 1
      ? "masculin et féminin"
      : singularGenders.has("masculin")
        ? "masculin"
        : singularGenders.has("féminin")
          ? "féminin"
          : currentGender;
  const preferredGender =
    gender === "masculin et féminin"
      ? currentGender === "féminin"
        ? "féminin"
        : "masculin"
      : gender;
  const plural = inflections.find(
    (entry) =>
      entry.features.includes("pluriel") &&
      (!preferredGender || entry.features.includes(preferredGender)),
  );
  return {
    ...(gender ? { gender } : {}),
    ...(plural ? { plural: plural.form } : {}),
  };
}

function replaceVerifiedSimpleTenses(
  generated: CoreConjugation[],
  inflections: WordInflection[],
) {
  const tables = [
    { tense: "présent", features: ["indicatif", "présent"] },
    { tense: "imparfait", features: ["indicatif", "imparfait"] },
    { tense: "futur simple", features: ["indicatif", "futur"] },
    { tense: "conditionnel présent", features: ["conditionnel", "présent"] },
    { tense: "subjonctif présent", features: ["subjonctif", "présent"] },
  ];
  return generated.map((table) => {
    const target = tables.find((item) => item.tense === table.tense);
    if (!target) return table;
    const forms: CoreConjugation["forms"] = [];
    const persons: [CanonicalPronoun, string, string][] = [
      ["je", "1re personne", "singulier"],
      ["tu", "2e personne", "singulier"],
      ["il/elle/on", "3e personne", "singulier"],
      ["nous", "1re personne", "pluriel"],
      ["vous", "2e personne", "pluriel"],
      ["ils/elles", "3e personne", "pluriel"],
    ];
    for (const [pronoun, person, number] of persons) {
      const generatedForm = table.forms.find(
        (item) => item.pronoun === pronoun,
      );
      const verified = inflections.find(
        (entry) =>
          target.features.every((feature) =>
            entry.features.includes(feature),
          ) &&
          entry.features.includes(person) &&
          entry.features.includes(number),
      );
      const form = verified?.form || generatedForm?.form;
      if (!form) return table;
      forms.push({ pronoun, form });
    }
    return forms.length === 6 ? { ...table, forms } : table;
  });
}

/** Analyze an exact surface form, retaining homographs and their grammatical tags. */
export async function analyzeFrenchForm(form: string) {
  const api = await loadLefff();
  const normalized = key(form);
  // Learners type "soeur" and "coeur" for "sœur" and "cœur": the dictionary lists the ligature spelling both ways.
  const analyses =
    api.infos(normalized) ||
    api.infos(normalized.replace(/œ/g, "oe").replace(/æ/g, "ae")) ||
    [];
  return analyses.flatMap((analysis) => {
    const partOfSpeech = partOfSpeechMap[analysis.type];
    return partOfSpeech
      ? [
          {
            lemma: analysis.lemma,
            partOfSpeech,
            features: featuresFor(api, analysis.mode),
            source: "LEFFF" as const,
          },
        ]
      : [];
  });
}

/** Describe a clicked surface form, using its immediate context to separate a gerund from a participle. */
export function frenchFormLabel(
  features: string[],
  context = "",
  surfaceForm = "",
) {
  const featureSet = new Set(features);
  let label = "forme attestée";
  if (featureSet.has("infinitif")) label = "infinitif";
  else if (featureSet.has("participe") && featureSet.has("présent")) {
    const escaped = surfaceForm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const gerundInSentence =
      !!escaped &&
      new RegExp(
        `(?:^|[^\\p{L}])en\\s+(?:(?:ne|me|te|se|nous|vous|le|la|les|lui|leur|y|en)\\s+|[nmlts]['’])*${escaped}(?![\\p{L}])`,
        "iu",
      ).test(context);
    label =
      /(?:^|\s)en\s*$/i.test(context) || gerundInSentence
        ? "gérondif présent"
        : "participe présent";
  } else if (featureSet.has("participe") && featureSet.has("passé"))
    label = "participe passé";
  else if (featureSet.has("impératif")) label = "impératif présent";
  else {
    const tenseLabels: Record<string, string> = {
      présent: "présent",
      imparfait: "imparfait",
      futur: "futur simple",
      "passé simple": "passé simple",
      passé: "passé",
    };
    const tense = features.find((feature) => tenseLabels[feature]);
    const mood = ["indicatif", "conditionnel", "subjonctif"].find((feature) =>
      featureSet.has(feature),
    );
    if (mood && tense) label = `${mood} ${tenseLabels[tense]}`;
  }
  const finite = features.some((feature) =>
    ["indicatif", "subjonctif", "conditionnel", "impératif"].includes(feature),
  );
  // The subject is the pronoun right before the form (clitics and « ne » between), not the
  // first pronoun of the sentence: « je suis content que les jeunes se fassent entendre ».
  const at = surfaceForm ? findWord(context, surfaceForm) : -1;
  const contextualPronoun = !finite
    ? undefined
    : (at >= 0
        ? context
            .slice(0, at)
            .replace(/\bj['’]/giu, "je ")
            .match(
              /(?:^|[^\p{L}])(je|tu|il|elle|on|nous|vous|ils|elles)(?:\s+(?:ne|me|te|se|le|la|les|lui|leur|y|en|nous|vous)|\s*[nmtsl]['’])*\s*$/iu,
            )?.[1]
        : context
            .replace(/\bj['’]/giu, "je ")
            .match(
              /(?:^|\b)(?:que\s+|qu['’])?(je|tu|il|elle|on|nous|vous|ils|elles)\b/iu,
            )?.[1]
      )?.toLocaleLowerCase("fr");
  // No pronoun before a form found in its sentence: its subject is a noun, so 3rd person.
  const nounSubject =
    finite && at >= 0 && !contextualPronoun && features.includes("3e personne");
  const pronounPerson: Record<string, string> = {
    je: "1re personne",
    nous: "1re personne",
    tu: "2e personne",
    vous: "2e personne",
    il: "3e personne",
    elle: "3e personne",
    on: "3e personne",
    ils: "3e personne",
    elles: "3e personne",
  };
  const contextualPerson = contextualPronoun
    ? pronounPerson[contextualPronoun]
    : undefined;
  const person =
    contextualPerson ||
    (nounSubject ? "3e personne" : undefined) ||
    features.find((feature) =>
      ["1re personne", "2e personne", "3e personne"].includes(feature),
    );
  const contextualNumber = contextualPronoun
    ? ["nous", "vous", "ils", "elles"].includes(contextualPronoun)
      ? "pluriel"
      : "singulier"
    : undefined;
  const number =
    contextualNumber ||
    features.find((feature) => ["singulier", "pluriel"].includes(feature));
  const personLabel = person
    ? ` · ${person}${number ? ` du ${number}` : ""}`
    : "";
  const agreement = features.filter((feature) =>
    ["masculin", "féminin", "singulier", "pluriel"].includes(feature),
  );
  return `${label}${personLabel || (agreement.length ? ` · ${agreement.join(" ")}` : "")}`;
}

// Build a sorted prefix index once, while retaining LEFFF's existing shared load.
let writingIndex: Promise<Array<{ key: string; form: string }>> | undefined;
const foldWord = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr")
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae");
async function loadWritingIndex() {
  const api = await loadLefff();
  writingIndex ??= Promise.resolve(
    Object.keys(api.getLefffMlex())
      .filter((form) => /^[\p{L}\p{M}-]+$/u.test(form) && form.length < 45)
      .map((form) => ({ key: foldWord(form), form }))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)),
  );
  return { api, index: await writingIndex };
}
function lowerBound(index: Array<{ key: string }>, query: string) {
  let low = 0,
    high = index.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (index[middle].key < query) low = middle + 1;
    else high = middle;
  }
  return low;
}
/** A word is common when it, or the headword it inflects, is in the core vocabulary. */
function isCommonForm(api: LefffApi, form: string, key: string) {
  if (COMMON_WRITING_WORDS.has(key)) return true;
  return (api.infos(form) || []).some((analysis) =>
    COMMON_WRITING_WORDS.has(foldWord(analysis.lemma)),
  );
}
/** Word classes outside the inflection tables that the writer may still want completed. */
const writingExtraTypes: Record<string, string> = {
  det: "déterminant",
  pro: "pronom",
  coo: "conjonction",
  csu: "conjonction",
  prel: "pronom",
  pri: "pronom",
  pres: "interjection",
};
function describeCandidates(
  api: LefffApi,
  candidates: Array<{ key: string; form: string }>,
  limit: number,
) {
  // Cheap order first (listed word, then short), then the headword check on the front of that order only.
  const front = candidates
    .map((candidate) => ({
      ...candidate,
      common: COMMON_WRITING_WORDS.has(candidate.key),
    }))
    .sort(
      (a, b) =>
        Number(b.common) - Number(a.common) ||
        a.form.length - b.form.length ||
        (a.form < b.form ? -1 : a.form > b.form ? 1 : 0),
    )
    .slice(0, 3000);
  for (const candidate of front)
    if (!candidate.common) candidate.common = isCommonForm(api, candidate.form, candidate.key);
  const byRank = (
    a: { common: boolean; form: string },
    b: { common: boolean; form: string },
  ) =>
    Number(b.common) - Number(a.common) ||
    a.form.length - b.form.length ||
    (a.form < b.form ? -1 : a.form > b.form ? 1 : 0);
  front.sort(byRank);
  // Rare forms only matter when no common word fits, so a few are enough.
  const common = front.filter((candidate) => candidate.common);
  const ranked = [
    ...common.slice(0, limit),
    ...front.filter((candidate) => !candidate.common).slice(0, common.length >= 40 ? 100 : 400),
  ];
  const matches = [];
  for (const { form } of ranked) {
    const analyses = (api.infos(form) || []).filter(
      (analysis) =>
        analysis.type !== "np" &&
        (partOfSpeechMap[analysis.type] || writingExtraTypes[analysis.type]),
    );
    if (analyses.length)
      matches.push({
        form,
        analyses: analyses.map((analysis) => ({
          part: partOfSpeechMap[analysis.type] || writingExtraTypes[analysis.type],
          lemma: analysis.lemma,
          features: featuresFor(api, analysis.mode),
        })),
      });
  }
  return matches;
}
export async function frenchWritingCandidates(prefix: string) {
  const query = foldWord(prefix);
  if (query.length < 2) return [];
  const { api, index } = await loadWritingIndex();
  const candidates: Array<{ key: string; form: string }> = [];
  for (
    let i = lowerBound(index, query);
    i < index.length && index[i].key.startsWith(query);
    i++
  )
    candidates.push(index[i]);
  return describeCandidates(api, candidates, query.length < 3 ? 900 : 1800);
}
/** Words one slip away from the typed start: used when the typed letters match nothing common. */
export async function frenchTypoCandidates(prefix: string) {
  const query = foldWord(prefix);
  if (query.length < 4) return [];
  const { api, index } = await loadWritingIndex();
  const start = lowerBound(index, query.slice(0, 2));
  const candidates: Array<{ key: string; form: string }> = [];
  for (let i = start; i < index.length && index[i].key.startsWith(query.slice(0, 2)); i++)
    if (index[i].key.length >= query.length - 1 && nearFoldedPrefix(query, index[i].key))
      candidates.push(index[i]);
  return describeCandidates(api, candidates, 200);
}
