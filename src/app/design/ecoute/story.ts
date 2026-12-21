// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0

/** The sample's one recording, by sentence. Each part of the two exercises points at what proves it. */
export const STORY = [
  "Nora devait commencer son nouveau travail en janvier, dans une agence de voyages.",
  "La semaine dernière, l’agence l’a appelée : une collègue partait plus tôt que prévu, et on lui proposait de venir dès novembre.",
  "Elle a accepté, mais seulement le matin, parce qu’elle voulait d’abord terminer sa formation.",
  "Son frère croyait qu’elle avait refusé, par peur de ne pas être à la hauteur.",
  "En réalité, elle n’avait encore rien signé : elle attendait que l’agence confirme les horaires.",
];
export const DICTATED = [2, 4];

/**
 * One moment of the story told four ways: two facts, two versions of each, every pairing. Each half
 * is in two of the four choices, so no choice stands out and crossing out leads nowhere.
 */
export type Moment = {
  ask: string;
  facts: [Fact, Fact];
  /** The four pairings, in the order shown: which version of each fact. */
  order: [0 | 1, 0 | 1][];
  proof: number;
};
/** Two versions of one fact, the faithful one first. */
type Fact = { about: string; versions: [string, string]; why: string };

export const MOMENTS: Moment[] = [
  {
    ask: "D’abord, que s’est-il passé ?",
    facts: [
      { about: "Qui a eu l’idée", versions: ["L’agence a demandé à avancer la date,", "Nora a demandé à avancer la date,"], why: "« On lui proposait » : l’idée vient de l’agence." },
      { about: "Pourquoi", versions: ["car une place se libérait avant l’heure.", "car la saison s’annonçait très chargée."], why: "Une collègue partait plus tôt que prévu. La saison n’est jamais évoquée." },
    ],
    order: [[1, 0], [0, 1], [1, 1], [0, 0]],
    proof: 1,
  },
  {
    ask: "Qu’a répondu Nora ?",
    facts: [
      { about: "Sa réponse", versions: ["Elle a dit oui pour une partie de la journée,", "Elle a dit oui pour une partie de la semaine,"], why: "« Seulement le matin » limite la journée, pas la semaine." },
      { about: "Sa raison", versions: ["afin de garder du temps pour ses cours.", "afin de garder du temps pour son emploi actuel."], why: "Elle voulait terminer sa formation. On ne parle pas d’un emploi actuel." },
    ],
    order: [[0, 1], [0, 0], [1, 1], [1, 0]],
    proof: 2,
  },
  {
    ask: "Et son frère, que pensait-il ?",
    facts: [
      { about: "Ce qu’il croyait", versions: ["Pour lui, elle avait dit non,", "Pour lui, elle hésitait encore,"], why: "« Il croyait qu’elle avait refusé » : dans son idée, la décision était prise." },
      { about: "Son explication", versions: ["parce qu’elle manquait de confiance en elle.", "parce qu’elle manquait de temps pour elle."], why: "« Peur de ne pas être à la hauteur » : c’est la confiance qui manque, pas le temps." },
    ],
    order: [[1, 1], [0, 1], [1, 0], [0, 0]],
    proof: 3,
  },
  {
    ask: "Où en est-on à la fin ?",
    facts: [
      { about: "L’accord", versions: ["Rien ne l’engage pour l’instant,", "Elle est engagée pour de bon,"], why: "« Elle n’avait encore rien signé » : l’accord n’est pas définitif." },
      { about: "Ce qui manque", versions: ["et c’est à l’agence de préciser ses heures.", "et c’est à elle de préciser ses heures."], why: "Elle attend que l’agence confirme les horaires, pas l’inverse." },
    ],
    order: [[1, 0], [0, 0], [0, 1], [1, 1]],
    proof: 4,
  },
];

export const VERDICTS = ["Fidèle", "Déformé", "Jamais dit"] as const;
/** Someone else's retelling. How many sentences are wrong is never said. */
export const RETOLD: { text: string; verdict: 0 | 1 | 2; why: string; proof?: number }[] = [
  { text: "À l’origine, Nora devait débuter en début d’année.", verdict: 0, why: "En janvier : c’est la même idée, avec d’autres mots.", proof: 0 },
  { text: "Elle a insisté pour qu’on la prenne plus tôt.", verdict: 1, why: "C’est l’agence qui le lui a proposé.", proof: 1 },
  { text: "Elle a posé une condition : garder ses après-midi.", verdict: 0, why: "« Seulement le matin » revient à garder ses après-midi.", proof: 2 },
  { text: "Elle sera moins payée jusqu’à la fin de sa formation.", verdict: 2, why: "C’est logique si elle travaille moins, mais personne ne parle d’argent." },
  { text: "Son frère s’est trompé sur sa réponse.", verdict: 0, why: "Il croyait à un refus, alors qu’elle avait accepté.", proof: 3 },
  { text: "Il ne lui reste plus qu’à attendre le jour de la rentrée.", verdict: 1, why: "Il manque encore les horaires confirmés et la signature.", proof: 4 },
];
