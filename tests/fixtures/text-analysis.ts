// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  lexicalTokens,
  type SourceSentence,
  type SentenceResult,
} from "../../src/lib/text-analysis";
export function analysisSentence(source: SourceSentence): SentenceResult {
  return {
    curated: false,
    id: source.id,
    translation: "I read a book.",
    meaning: {
      fr: "La personne parle de sa lecture.",
      en: "The person describes reading.",
    },
    words: lexicalTokens(source.text).map((token) => ({
      ...token,
      lemma: token.text === "lis" ? "lire" : token.text.toLocaleLowerCase("fr"),
      meaning: { fr: `Sens de ${token.text}`, en: `Meaning of ${token.text}` },
      role: {
        fr: "Mot utilisé dans cette phrase.",
        en: "A word used in this sentence.",
      },
      pronunciationSimple:
        token.text === "lis" ? "lee" : token.text.toLowerCase(),
      partOfSpeech: token.text === "lis" ? "verbe" : "mot",
    })),
    features: [
      {
        category: "grammar",
        title: { fr: "Le présent", en: "Present tense" },
        explanation: {
          fr: "Le présent décrit cette action.",
          en: "The present describes this action.",
        },
        anchors: [lexicalTokens(source.text)[0]],
        formula: "sujet + verbe + complément",
        example: { fr: "Je lis un livre.", en: "I read a book." },
      },
    ],
    structure: [
      {
        label: { fr: "Proposition", en: "Clause" },
        anchors: [{ start: 0, end: source.text.length, text: source.text }],
      },
    ],
    nuances: [],
  };
}
