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
