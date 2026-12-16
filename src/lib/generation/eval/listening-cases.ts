// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ActivityBrief } from "@/lib/schedule/engine";
import type { Activity } from "@/lib/schedule/planner";

/** The listening document eval: every presentation, planned and custom, A2 to C1. */
export type ListeningEvalCase = {
  id: string;
  activity: Activity;
  /** Starts from another case's document, as a new version of a planned listening. */
  continues?: string;
  /** A second version that must differ from another case's document. */
  newVersionOf?: string;
};

const plannedBrief = (theme: string, topic: string, words: string[]): ActivityBrief => ({
  version: "brief-v1",
  threadId: `eval-${theme}`,
  dayRole: "input",
  theme,
  mission: {
    topic,
    input: "un document sonore",
    situation: `Vous préparez une décision liée à ce sujet : ${topic}.`,
    task: "Comprendre le document et répondre aux questions.",
    deliverable: "Choisir les bonnes réponses.",
    criteria: ["Comprendre les faits et les raisons"],
  } as unknown as ActivityBrief["mission"],
  targets: { words },
  operation: "discover",
  sourceActivityIds: [],
  successEvidence: "L’apprenant repère les faits et les raisons à partir du document.",
});

const base = (id: string, level: string, title: string, objective: string): Activity => ({
  id,
  skill: "listening",
  title,
  objective,
  cefrLevel: level,
  minutes: 20,
  listeningQuestionMode: "mcq",
});

const busActivity: Activity = {
  ...base("p1", "B1", "Le réseau de bus change", "Comprendre une discussion entre voisins sur un changement de bus et repérer leur décision."),
  listeningPresentation: "dialogue",
  listeningType: "details",
  guidance: "Document : une conversation entre voisins.",
  focusItems: ["correspondance", "abonnement", "horaires"],
  brief: plannedBrief("Se déplacer en ville", "le nouveau réseau de bus du quartier", ["correspondance", "abonnement", "horaires"]),
};

const neighbourActivity: Activity = {
  ...base("c1", "A2", "Écoute personnalisée", "Comprendre une conversation simple."),
  customTopic: "Inviter un voisin à dîner",
  listeningPresentation: "dialogue",
  listeningType: "details",
};

export const listeningEvalCases: ListeningEvalCase[] = [
  { id: "custom-dialogue-A2", activity: neighbourActivity },
  {
    id: "custom-dialogue-C1",
    activity: {
      ...base("c2", "C1", "Écoute personnalisée", "Comprendre un échange nuancé et les intentions de chacun."),
      customTopic: "Deux associés hésitent à vendre leur librairie",
      listeningPresentation: "dialogue",
      listeningType: "inference",
    },
  },
  {
    id: "custom-announcement-A2",
    activity: {
      ...base("c3", "A2", "Écoute personnalisée", "Comprendre une annonce et les consignes données."),
      customTopic: "Un changement de quai à la gare",
      listeningPresentation: "dialogue",
      listeningType: "announcement",
    },
  },
  { id: "planned-dialogue-B1", activity: busActivity },
  {
    id: "planned-dialogue-C1",
    activity: {
      ...base("p2", "C1", "Réduire les déchets au bureau", "Suivre une réunion où trois collègues défendent des options différentes."),
      listeningPresentation: "dialogue",
      listeningType: "comparison",
      listeningObjectives: ["comparison", "inference"],
      guidance: "Document : une réunion entre collègues.",
      focusItems: ["gaspillage", "prestataire", "réticence"],
      brief: plannedBrief("Le travail", "un plan pour réduire les déchets au bureau", ["gaspillage", "prestataire", "réticence"]),
    },
  },
  {
    id: "planned-chronology-B2",
    activity: {
      ...base("p3", "B2", "Le chantier de la bibliothèque", "Reconstruire les étapes d’un chantier à partir d’une discussion."),
      listeningPresentation: "dialogue",
      listeningType: "chronology",
      guidance: "Document : une conversation entre deux responsables.",
      focusItems: ["retard", "devis"],
      brief: plannedBrief("La vie locale", "le chantier de la bibliothèque municipale", ["retard", "devis"]),
    },
  },
  { id: "planned-continuation-B1", continues: "planned-dialogue-B1", activity: busActivity },
  { id: "custom-new-version-A2", newVersionOf: "custom-dialogue-A2", activity: neighbourActivity },
  {
    id: "planned-argument-B2",
    activity: {
      ...base("p4", "B2", "Faut-il fermer le centre-ville aux voitures ?", "Comprendre un point de vue, ses raisons et sa réponse à une objection."),
      listeningPresentation: "argument",
      listeningType: "inference",
      guidance: "Document : un point de vue à la radio locale.",
      focusItems: ["piéton", "commerçant"],
      brief: plannedBrief("La vie locale", "fermer le centre-ville aux voitures", ["piéton", "commerçant"]),
    },
  },
  {
    id: "planned-explainer-B1",
    activity: {
      ...base("p5", "B1", "Comment marche le tri du quartier", "Comprendre une explication sur le tri et ses étapes."),
      listeningPresentation: "explainer",
      listeningType: "details",
      guidance: "Document : une explication à la radio locale.",
      focusItems: ["compost", "collecte"],
      brief: plannedBrief("La vie locale", "le tri des déchets dans le quartier", ["compost", "collecte"]),
    },
  },
  {
    id: "planned-news-B1",
    activity: {
      ...base("p6", "B1", "Un bulletin d’actualité", "Comprendre un bulletin d’actualité et distinguer le fait confirmé de ce qui reste incertain."),
      listeningPresentation: "news",
      listeningReferenceDate: "2026-11-04",
      listeningType: "details",
      guidance: "Document : un bulletin d’actualité.",
      brief: plannedBrief("L’actualité", "un fait d’actualité récent", []),
    },
  },
  {
    id: "custom-explainer-B2",
    activity: {
      ...base("c4", "B2", "Écoute personnalisée", "Comprendre une explication sur un sujet réel."),
      customTopic: "Le fonctionnement des marées",
      listeningPresentation: "explainer",
      listeningType: "details",
    },
  },
  {
    id: "custom-argument-C1",
    activity: {
      ...base("c5", "C1", "Écoute personnalisée", "Comprendre un avis argumenté sur un sujet réel."),
      customTopic: "Le télétravail",
      listeningPresentation: "argument",
      listeningType: "inference",
    },
  },
];

/** Used only if the real news lookup fails in the throwaway database, and marked in the report. */
export const evalNewsSourceFixture = {
  source: { title: "Une piscine rouvre après deux ans de travaux", url: "https://example.org/piscine", publishedAt: "2026-11-02T08:00:00.000Z" },
  sources: [{ title: "Une piscine rouvre après deux ans de travaux", url: "https://example.org/piscine", publishedAt: "2026-11-02T08:00:00.000Z" }],
  text: "La piscine municipale de Saint-Roch a rouvert lundi 2 novembre après deux ans de travaux. La mairie indique que le chantier a coûté quatre millions d’euros, soit un million de plus que prévu. Le bassin extérieur reste fermé : sa réouverture est annoncée pour le printemps, mais l’adjoint aux sports précise que la date dépend encore des derniers contrôles. Les clubs de natation retrouvent leurs créneaux du soir dès cette semaine. Une association d’usagers regrette la hausse du tarif d’entrée, qui passe de quatre à cinq euros.",
};

const mixed = (id: string, level: string, title: string, objective: string): Activity => ({
  ...base(id, level, title, objective),
  listeningQuestionMode: "mixed",
});

/** The question stage's own cases, for tuning: one for each format and rule the old prompt had. */
export const listeningQuestionCases: { id: string; activity: Activity }[] = [
  {
    id: "q-chronology-B2",
    activity: {
      ...mixed("q1", "B2", "Le chantier de la bibliothèque", "Reconstruire les étapes d’un chantier à partir d’une discussion."),
      listeningPresentation: "dialogue",
      listeningType: "chronology",
      guidance: "Document : une conversation entre deux responsables.",
      brief: plannedBrief("La vie locale", "le chantier de la bibliothèque municipale", ["retard", "devis"]),
    },
  },
  {
    id: "q-classify-B1",
    activity: {
      ...mixed("q2", "B1", "Le règlement de la salle de sport", "Distinguer les obligations et les recommandations données par une responsable."),
      customTopic: "Une responsable explique le règlement de la salle de sport à un nouvel adhérent",
      listeningPresentation: "dialogue",
      listeningType: "announcement",
    },
  },
  {
    id: "q-summary-B2",
    activity: {
      ...mixed("q3", "B2", "La réunion des parents d’élèves", "Comprendre une réunion et ce qui y est décidé."),
      deliverable: "Choisir le résumé fidèle de la réunion.",
      listeningPresentation: "dialogue",
      listeningType: "details",
      guidance: "Document : une réunion de parents d’élèves.",
      brief: plannedBrief("La vie locale", "la cantine de l’école", ["cantine", "tarif"]),
    },
  },
  {
    id: "q-dictation-B1",
    activity: {
      ...mixed("q4", "B1", "Un message du garagiste", "Repérer les informations d’un message et reconnaître une phrase exacte."),
      customTopic: "Un garagiste appelle une cliente au sujet de sa voiture",
      listeningPresentation: "dialogue",
      listeningType: "details",
      listeningObjectives: ["details", "dictation"],
    },
  },
  {
    id: "q-objectives-C1",
    activity: {
      ...mixed("q5", "C1", "Deux candidats pour un poste", "Comparer deux candidatures et comprendre ce que chacun pense vraiment."),
      customTopic: "Deux recruteurs comparent deux candidats",
      listeningPresentation: "dialogue",
      listeningType: "comparison",
      listeningObjectives: ["comparison", "inference"],
    },
  },
  {
    id: "q-news-B1",
    activity: {
      ...mixed("q6", "B1", "Un bulletin d’actualité", "Comprendre un bulletin et distinguer le fait confirmé de ce qui reste incertain."),
      listeningPresentation: "news",
      listeningReferenceDate: "2026-11-04",
      listeningType: "details",
      guidance: "Document : un bulletin d’actualité.",
      brief: plannedBrief("L’actualité", "un fait d’actualité récent", []),
    },
  },
  {
    id: "q-explainer-B2",
    activity: {
      ...mixed("q7", "B2", "Écoute personnalisée", "Comprendre une explication sur un sujet réel."),
      customTopic: "Le fonctionnement des marées",
      listeningPresentation: "explainer",
      listeningType: "details",
    },
  },
  {
    id: "q-argument-C1",
    activity: {
      ...mixed("q8", "C1", "Écoute personnalisée", "Comprendre un avis argumenté sur un sujet réel."),
      customTopic: "Le télétravail",
      listeningPresentation: "argument",
      listeningType: "inference",
    },
  },
  {
    id: "q-mcq-A2",
    activity: {
      ...base("q9", "A2", "Écoute personnalisée", "Comprendre une conversation simple et l’ordre des étapes."),
      customTopic: "Préparer un pique-nique",
      listeningPresentation: "dialogue",
      listeningType: "chronology",
    },
  },
];

/** Held back: not run while the prompts and checks were being tuned. Only the gate reads them. */
/**
 * Chunk 6.5b: new cases, written before any run and in the planner's own wording for
 * `brief.mission.input`, each with what its mission says about voices. Nothing was tuned on these.
 */
const missionBrief = (topic: string, words: string[], input: string): ActivityBrief => {
  const brief = plannedBrief(topic, topic, words);
  return { ...brief, mission: { ...brief.mission, input } } as ActivityBrief;
};
const fromMission = (id: string, level: string, title: string, guidance: string, presentation: Activity["listeningPresentation"], type: Activity["listeningType"], topic: string, input: string, words: string[]): { id: string; activity: Activity } => ({
  id,
  activity: { ...mixed(id, level, title, "Comprendre et repérer à l’oral"), minutes: 50, listeningPresentation: presentation, listeningType: type, guidance, focusItems: words, brief: missionBrief(topic, words, input) },
});
export const listeningFreshCases: { id: string; activity: Activity }[] = [
  fromMission("f-exchange-announce-B1", "B1", "Comprendre un échange sur la fermeture de la cantine", "Écoutez l’échange entre deux parents pour repérer les dates, les raisons et les solutions proposées.", "dialogue", "announcement", "La cantine ferme pour travaux", "un échange entre deux parents qui s’organisent pendant la fermeture de la cantine", ["fermeture", "travaux", "solution"]),
  fromMission("f-exchange-details-B2", "B2", "Repérer les conditions d’un prêt de matériel", "Écoutez l’échange entre une salariée et le responsable du matériel.", "dialogue", "details", "Emprunter du matériel au travail", "un échange entre une salariée et le responsable du matériel au sujet d’un prêt d’ordinateur", ["emprunter", "garantie"]),
  fromMission("f-present-B1", "B1", "Écouter le message du syndic sur l’ascenseur", "Écoutez la présentation orale du message du syndic. Choisissez les dates, les consignes et les contacts.", "dialogue", "details", "Une panne d’ascenseur", "une personne qui présente à voix haute le message du syndic qui annonce la réparation de l’ascenseur", ["syndic", "réparation"]),
  fromMission("f-present-B2", "B2", "Écouter l’annonce d’une médiathèque", "Document : une personne présente à voix haute l’annonce d’une médiathèque qui change ses horaires.", "dialogue", "announcement", "Une médiathèque change ses horaires", "une personne qui présente à voix haute l’annonce d’une médiathèque qui change ses horaires", ["horaires", "abonnement"]),
  fromMission("f-argument-B1", "B1", "Comprendre un avis sur les vélos en ville", "Écoutez la prise de position d’une habitante sur les pistes cyclables.", "argument", "comparison", "Les pistes cyclables", "une prise de position à une voix sur le thème « Les pistes cyclables »", ["piste", "sécurité"]),
  fromMission("f-explainer-B2", "B2", "Comprendre le tri des biodéchets", "Écoutez l’explication sur le tri des biodéchets dans un immeuble.", "explainer", "details", "Le tri des biodéchets", "une explication à une voix sur le thème « Le tri des biodéchets »", ["composteur", "déchets"]),
  fromMission("f-recit-B1", "B1", "Écouter le récit d’un voyage annulé", "Écoutez le récit d’une personne dont le voyage a été annulé.", "dialogue", "chronology", "Un voyage annulé", "le récit d’une personne dont le voyage a été annulé au dernier moment", ["annuler", "remboursement"]),
  {
    id: "f-announcement-A2",
    activity: { ...mixed("f-announcement-A2", "A2", "Annonces et consignes", "Comprendre un document sonore et repérer les informations utiles."), customTopic: "Un changement de voie à la gare", listeningPresentation: "dialogue", listeningType: "announcement", guidance: "Pratiquez « Un changement de voie à la gare » au niveau A2." },
  },
];

export const listeningHeldBackCases: { id: string; activity: Activity }[] = [
  {
    id: "h-news-B2",
    activity: {
      ...mixed("h1", "B2", "Le bulletin du matin", "Comprendre un bulletin d’actualité, ses causes et ses conséquences."),
      listeningPresentation: "news",
      listeningReferenceDate: "2026-11-05",
      listeningType: "inference",
      guidance: "Document : un bulletin d’actualité.",
      brief: plannedBrief("L’actualité", "un fait d’actualité récent", []),
    },
  },
  {
    id: "h-news-C1",
    activity: {
      ...mixed("h2", "C1", "Une dépêche à décrypter", "Suivre une actualité et distinguer les faits établis des hypothèses."),
      listeningPresentation: "news",
      listeningReferenceDate: "2026-11-03",
      listeningType: "chronology",
      guidance: "Document : un bulletin d’actualité.",
      brief: plannedBrief("L’actualité", "un fait d’actualité récent", []),
    },
  },
  {
    id: "h-explainer-B1",
    activity: {
      ...mixed("h3", "B1", "Écoute personnalisée", "Comprendre comment fonctionne quelque chose du quotidien."),
      customTopic: "Le recyclage du verre",
      listeningPresentation: "explainer",
      listeningType: "chronology",
    },
  },
  {
    id: "h-explainer-C1",
    activity: {
      ...mixed("h4", "C1", "Écoute personnalisée", "Comprendre un mécanisme et ses conséquences."),
      customTopic: "La formation des orages",
      listeningPresentation: "explainer",
      listeningType: "inference",
    },
  },
  {
    id: "h-argument-B2",
    activity: {
      ...mixed("h5", "B2", "Écoute personnalisée", "Comprendre un avis, ses raisons et sa réponse à une objection."),
      customTopic: "La semaine de quatre jours",
      listeningPresentation: "argument",
      listeningType: "comparison",
    },
  },
  {
    id: "h-chronology-A2",
    activity: {
      ...mixed("h6", "A2", "Un déménagement", "Remettre dans l’ordre les étapes d’un déménagement raconté par deux amis."),
      customTopic: "Deux amis organisent un déménagement",
      listeningPresentation: "dialogue",
      listeningType: "chronology",
    },
  },
  {
    id: "h-classify-B2",
    activity: {
      ...mixed("h7", "B2", "La résidence étudiante", "Distinguer les obligations et les conseils donnés à l’arrivée dans une résidence."),
      customTopic: "Un gardien accueille une étudiante dans sa résidence",
      listeningPresentation: "dialogue",
      listeningType: "announcement",
    },
  },
  {
    id: "h-summary-C1",
    activity: {
      ...mixed("h8", "C1", "Le conseil de quartier", "Suivre un débat local et ses compromis."),
      deliverable: "Une synthèse fidèle à reconnaître parmi plusieurs.",
      listeningPresentation: "dialogue",
      listeningType: "inference",
      guidance: "Document : un conseil de quartier.",
      brief: plannedBrief("La vie locale", "l’avenir du marché couvert", ["compromis", "subvention"]),
    },
  },
  {
    id: "h-dictation-B2",
    activity: {
      ...mixed("h9", "B2", "Une annonce à la gare", "Comprendre une annonce et reconnaître une phrase exacte."),
      customTopic: "Une perturbation annoncée à la gare, et deux voyageurs qui réagissent",
      listeningPresentation: "dialogue",
      listeningType: "announcement",
      listeningObjectives: ["announcement", "dictation"],
    },
  },
  {
    id: "h-mcq-C1",
    activity: {
      ...base("h10", "C1", "Écoute personnalisée", "Comprendre un désaccord feutré et ce qui n’est pas dit."),
      customTopic: "Une éditrice et son auteur ne sont pas d’accord sur une fin de roman",
      listeningPresentation: "dialogue",
      listeningType: "inference",
    },
  },
];
