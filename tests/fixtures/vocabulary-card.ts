// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { wordDetailsSchema } from "../../src/lib/vocabulary";
export function card(french = "optimisation", category = "nom") {
  return wordDetailsSchema.parse({
    french,
    english: "optimization",
    definitionFrench: "Action de rendre une solution plus efficace.",
    grammarFrench: "Utilisez ce terme dans un contexte de travail.",
    partOfSpeech: category,
    cefrLevel: "B2",
    pronunciation: "ɔptimizasjɔ̃",
    pronunciationSimple: "op-tee-mee-za-syon",
    gender: category === "nom" ? "féminin" : "sans objet",
    plural: category === "nom" ? "optimisations" : "",
    register: "courant",
    notes: "Usage professionnel courant.",
    examples: [
      {
        french: "Cette optimisation réduit les coûts.",
        english: "This optimization reduces costs.",
      },
      {
        french: "Nous proposons une optimisation utile.",
        english: "We suggest a useful optimization.",
      },
    ],
    collocations: ["optimisation des coûts"],
    wordFamily: [],
    wordFamilyRelations: [],
    familyNote:
      "Aucun dérivé supplémentaire à préparer dans cette fiche de test.",
    synonyms: [
      {
        form: "amélioration",
        partOfSpeech: "nom",
        english: "improvement",
        distinction: "Amélioration est plus général.",
      },
    ],
    antonyms: [],
    antonymsNote: "Il n’existe pas d’opposé lexical exact dans ce sens.",
    commonMistake: "Ne confondez pas efficacité et vitesse.",
    tags: ["travail"],
    conjugations:
      category === "verbe"
        ? [
            "présent",
            "passé composé",
            "imparfait",
            "futur simple",
            "conditionnel présent",
            "subjonctif présent",
          ].map((tense) => ({
            tense,
            forms: ["je", "tu", "il/elle/on", "nous", "vous", "ils/elles"].map(
              (pronoun) => ({ pronoun, form: "optimise" }),
            ),
          }))
        : [],
    exercise: {
      question: "Quel mot décrit une amélioration de l’efficacité ?",
      options: ["optimisation", "dégradation", "pause", "arrêt"],
      correctIndex: 0,
      explanation: "Une optimisation améliore l’efficacité.",
    },
  });
}
