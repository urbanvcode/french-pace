// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export const writingSuggestionBenchmark = [
  {
    name: "subjonctif avec un sujet nominal dans un message de quartier",
    before: "Certains habitants craignent que l’activité so",
    expected: ["soit"],
  },
  {
    name: "collocation dans une proposition de quartier",
    before: "Il faudrait limiter les nuisances son",
    expected: ["sonores"],
  },
  {
    name: "subjonctif après élision",
    before: "Il faut qu’il so",
    expected: ["soit"],
  },
  {
    name: "subjonctif après une obligation",
    before: "Il faut que nous so",
    expected: ["soyons"],
  },
  {
    name: "sujet malgré négation et pronom complément",
    before: "Je ne leur parl",
    expected: ["parle"],
  },
  {
    name: "infinitif après un verbe modal",
    before: "Nous voulons réu",
    expected: ["réussir"],
  },
  {
    name: "réussir à + infinitif",
    before: "Nous avons réussi à comp",
    expected: ["comprendre"],
  },
  {
    name: "participe après un auxiliaire et un adverbe",
    before: "J’ai déjà trava",
    expected: ["travaillé"],
  },
  {
    name: "accord féminin au-delà de deux mots",
    before: "une très grande mais",
    expected: ["maison"],
  },
  {
    name: "accord pluriel au-delà d’un adjectif",
    before: "des petites mais",
    expected: ["maisons"],
  },
  {
    name: "thème environnement",
    before: "La pollution menace l’environnement. Il faut réduire la po",
    expected: ["pollution", "pollution de l’air"],
  },
  {
    name: "formule formelle",
    before: "Madame, je vous re",
    expected: [
      "remercie de votre attention",
      "remercie pour votre réponse",
      "remercie de votre compréhension",
    ],
  },
  {
    name: "expression après une préposition",
    before: "J’ai appris à commu",
    expected: ["communiquer"],
  },
] as const;
