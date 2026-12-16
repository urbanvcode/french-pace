// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Analysis } from "./schemas";
export const sampleTitle =
  "La ville de demain : moins de voitures, plus de liens ?";
export const sampleText =
  "Depuis septembre, une petite ville québécoise expérimente la gratuité des autobus le samedi. La municipalité souhaite réduire la circulation, mais elle veut surtout permettre aux habitants des quartiers éloignés de rejoindre le centre-ville. Selon un premier bilan, la fréquentation a augmenté de 30 %, sans que l’on sache encore combien de voyageurs ont réellement abandonné leur voiture. Toutefois, certains commerçants affirment que leurs clients viennent désormais plus souvent. En revanche, plusieurs usagers regrettent que les autobus ne passent que toutes les heures. La mairie envisage donc d’augmenter leur fréquence, à condition que le budget le permette. Pour la chercheuse Léa Martin, la gratuité ne suffit pas : un service fiable est indispensable pour changer durablement les habitudes.";
const originals = sampleText.match(/[^.!?]+[.!?]+/g)!.map((s) => s.trim());
export const sampleAnalysis: Analysis = {
  cefrLevel: "B1",
  sentences: originals.map((frenchText, i) => ({
    frenchText,
    englishText: [
      "Since September, a small Quebec town has been trying out free buses on Saturdays.",
      "The town wants to reduce traffic, but above all it wants to enable residents of outlying neighbourhoods to reach the town centre.",
      "According to an initial assessment, ridership has increased by 30%, although it is not yet known how many passengers have actually given up their cars.",
      "However, some shopkeepers say their customers now come more often.",
      "On the other hand, several passengers regret that buses only run once an hour.",
      "The town hall is therefore considering increasing their frequency, provided the budget allows it.",
      "For researcher Léa Martin, making travel free is not enough: a reliable service is essential to change habits in the long term.",
    ][i],
    startTimeMs: null,
    endTimeMs: null,
  })),
  vocabularies: [
    {
      french: "la gratuité",
      english: "free access; the absence of a charge",
      partOfSpeech: "nom féminin",
      cefrLevel: "B1",
      contextSentence: originals[0],
      notes:
        "Gratuit describes something free of charge; la gratuité names that principle.",
    },
    {
      french: "la fréquentation",
      english: "ridership; attendance",
      partOfSpeech: "nom féminin",
      cefrLevel: "B2",
      contextSentence: originals[2],
      notes:
        "Here, the number of passengers using the service—not how often a bus runs.",
    },
    {
      french: "désormais",
      english: "now; from now on",
      partOfSpeech: "adverbe",
      cefrLevel: "B1",
      contextSentence: originals[3],
      notes: "Marks a change from a previous situation.",
    },
    {
      french: "à condition que",
      english: "provided that",
      partOfSpeech: "locution conjonctive",
      cefrLevel: "B2",
      contextSentence: originals[5],
      notes:
        "Followed by the subjunctive: à condition que le budget le permette.",
    },
    {
      french: "fiable",
      english: "reliable; dependable",
      partOfSpeech: "adjectif",
      cefrLevel: "B1",
      contextSentence: originals[6],
      notes:
        "The same written form for masculine and feminine: un service fiable, une information fiable.",
    },
    {
      french: "sans que",
      english: "without; although ... not",
      partOfSpeech: "locution conjonctive",
      cefrLevel: "B2",
      contextSentence: originals[2],
      notes:
        "Requires the subjunctive: sans que l’on sache. L’on is a formal variant of on.",
    },
  ],
  connectors: [
    {
      connector: "Toutefois",
      category: "concession",
      explanation:
        "Introduces encouraging testimony despite uncertainty about the overall impact.",
      register: "courant",
    },
    {
      connector: "En revanche",
      category: "opposition",
      explanation:
        "Contrasts positive shopkeeper reports with passengers’ dissatisfaction.",
      register: "courant",
    },
    {
      connector: "donc",
      category: "consequence",
      explanation: "Links complaints about frequency to the proposed response.",
      register: "courant",
    },
    {
      connector: "à condition que",
      category: "condition",
      explanation:
        "Makes the increase dependent on sufficient funding; followed by the subjunctive.",
      register: "courant",
    },
  ],
  quizQuestions: [
    {
      questionFrench: "Quel est l’objectif prioritaire de la municipalité ?",
      questionEnglish: "",
      optionA: "Augmenter le prix du stationnement.",
      optionB: "Faciliter l’accès au centre-ville pour les habitants éloignés.",
      optionC: "Supprimer toutes les voitures le samedi.",
      optionD: "Offrir des trajets gratuits tous les jours.",
      correctOption: "B",
      targetSkill: "main_idea",
      cefrLevel: "B1",
      explanation: "The word « surtout » explicitly marks the priority.",
      evidence:
        "elle veut surtout permettre aux habitants des quartiers éloignés de rejoindre le centre-ville",
      distractorNotes: {
        A: "Parking charges are never mentioned.",
        B: "",
        C: "Reduction of traffic is not a total ban.",
        D: "The experiment is limited to Saturdays.",
      },
    },
    {
      questionFrench: "Que prouve la hausse de 30 % ?",
      questionEnglish: "",
      optionA: "La circulation automobile a baissé de 30 %.",
      optionB: "Tous les nouveaux voyageurs conduisaient auparavant.",
      optionC: "Les autobus passent 30 % plus souvent.",
      optionD: "Le nombre de personnes utilisant les autobus a augmenté.",
      correctOption: "D",
      targetSkill: "detail",
      cefrLevel: "B1",
      explanation:
        "« Fréquentation » refers to usage, not service frequency or the number of cars.",
      evidence: "la fréquentation a augmenté de 30 %",
      distractorNotes: {
        A: "The source gives no measured reduction in car traffic.",
        B: "It explicitly says previous travel choices are unknown.",
        C: "A lexical trap: fréquentation and fréquence are different.",
        D: "",
      },
    },
    {
      questionFrench:
        "Pourquoi les résultats doivent-ils être interprétés avec prudence ?",
      questionEnglish: "",
      optionA: "L’origine des nouveaux voyageurs reste inconnue.",
      optionB: "La ville n’a compté aucun voyageur.",
      optionC: "Tous les commerçants sont opposés à l’expérience.",
      optionD: "La chercheuse refuse de donner son avis.",
      correctOption: "A",
      targetSkill: "inference",
      cefrLevel: "B2",
      explanation:
        "More bus passengers do not by themselves demonstrate that motorists changed their habits.",
      evidence:
        "sans que l’on sache encore combien de voyageurs ont réellement abandonné leur voiture",
      distractorNotes: {
        A: "",
        B: "There is a preliminary assessment with a numerical increase.",
        C: "Some shopkeepers report positive effects.",
        D: "Her position is explicitly stated in the last sentence.",
      },
    },
    {
      questionFrench: "L’augmentation de la fréquence des autobus est…",
      questionEnglish: "",
      optionA: "déjà mise en place.",
      optionB: "impossible selon la chercheuse.",
      optionC: "envisagée sous réserve de financement.",
      optionD: "exigée uniquement par les commerçants.",
      correctOption: "C",
      targetSkill: "detail",
      cefrLevel: "B2",
      explanation:
        "« Envisage » expresses a proposal and « à condition que » introduces the financial condition.",
      evidence: "à condition que le budget le permette",
      distractorNotes: {
        A: "A planned measure is not an implemented measure.",
        B: "The researcher does not call it impossible.",
        C: "",
        D: "Passengers, not only shopkeepers, raise the frequency issue.",
      },
    },
    {
      questionFrench: "Quelle position Léa Martin défend-elle ?",
      questionEnglish: "",
      optionA: "La gratuité entraîne nécessairement un changement durable.",
      optionB:
        "La qualité du service compte autant que son prix pour changer les habitudes.",
      optionC: "Il faut abandonner immédiatement les transports collectifs.",
      optionD: "Seuls les quartiers centraux devraient bénéficier des autobus.",
      correctOption: "B",
      targetSkill: "tone_opinion",
      cefrLevel: "B2",
      explanation:
        "She rejects the idea that free fares alone are sufficient and stresses reliability.",
      evidence:
        "la gratuité ne suffit pas : un service fiable est indispensable",
      distractorNotes: {
        A: "« Ne suffit pas » directly contradicts this absolute claim.",
        B: "",
        C: "She advocates a reliable service, not abandoning it.",
        D: "She makes no claim that access should be limited by neighbourhood.",
      },
    },
  ],
};
