// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/* Sample data for the Ma série sample (8 Dec 2026). Nothing here is read from or saved to the learner's data. */

export const TODAY = "2026-12-08";
export const PROTECT_BACK_DAYS = 7;
export const FREE_MAX = 5;

/** A day's state on the Ma série calendar. */
export type CalState = "done" | "shield" | "booked" | "rest" | "missed" | "today" | "later";

/** From Monday 23 Nov to Sunday 3 Jan: six weeks. */
export const CAL_START = "2026-11-23";
export const CAL_DAYS = 42;

export const START_STATES: Record<string, CalState> = {
  "2026-11-23": "done",
  "2026-11-24": "done",
  "2026-11-25": "done",
  "2026-11-26": "done",
  "2026-11-27": "missed",
  "2026-11-28": "done",
  "2026-11-29": "rest",
  "2026-11-30": "done",
  "2026-12-01": "done",
  "2026-12-02": "done",
  "2026-12-03": "shield",
  "2026-12-04": "done",
  "2026-12-05": "done",
  "2026-12-06": "rest",
  "2026-12-07": "missed",
  "2026-12-08": "today",
  "2026-12-19": "booked",
  "2026-12-20": "booked",
};

export const WEEKS_PAST: { label: string; minutes: number }[] = [
  { label: "12 oct.", minutes: 260 },
  { label: "19 oct.", minutes: 310 },
  { label: "26 oct.", minutes: 150 },
  { label: "2 nov.", minutes: 300 },
  { label: "9 nov.", minutes: 335 },
  { label: "16 nov.", minutes: 90 },
  { label: "23 nov.", minutes: 280 },
  { label: "30 nov.", minutes: 305 },
];
export const WEEK_TARGET = 300;
export const WEEK_NOW = { plan: 85, free: 20, defi: 6 };

/* Défi du jour */
export type Choice = { text: string; right?: boolean };
export type Question = { prompt: string; detail?: string; choices: Choice[]; say?: string };
export type Round = { id: string; title: string; kind: string; icon: "warm" | "grammar" | "listen" | "read" | "boss"; questions: Question[]; text?: string };

export const THEME = { name: "Le travail", week: "Semaine du 7 décembre" };

export const ROUNDS: Round[] = [
  {
    id: "warm",
    title: "Échauffement",
    kind: "Mot du jour et mots à revoir",
    icon: "warm",
    questions: [
      { prompt: "« un entretien d’embauche »", detail: "Mot du jour", choices: [{ text: "a job interview", right: true }, { text: "a pay rise" }, { text: "a work contract" }] },
      { prompt: "« la réunion »", detail: "À revoir", choices: [{ text: "the break" }, { text: "the meeting", right: true }, { text: "the office" }] },
      { prompt: "Je dois … mon CV avant vendredi.", detail: "Complétez", choices: [{ text: "envoyer", right: true }, { text: "embaucher" }, { text: "démissionner" }] },
    ],
  },
  {
    id: "grammar",
    title: "Grammaire éclair",
    kind: "Votre point le plus faible : le subjonctif après « il faut que »",
    icon: "grammar",
    questions: [
      { prompt: "Il faut que vous … à l’heure.", choices: [{ text: "êtes" }, { text: "soyez", right: true }, { text: "serez" }] },
      { prompt: "Il faut qu’elle … son badge.", choices: [{ text: "prenne", right: true }, { text: "prend" }, { text: "prendra" }] },
    ],
  },
  {
    id: "listen",
    title: "Micro-écoute",
    kind: "Un message vocal de 12 secondes, nouveau chaque jour",
    icon: "listen",
    questions: [
      {
        prompt: "Pourquoi Mme Lambert appelle-t-elle ?",
        say: "Bonjour, ici Claire Lambert, des ressources humaines. Votre entretien de jeudi est déplacé à vendredi, à dix heures. Merci de me rappeler.",
        choices: [{ text: "Pour annuler l’entretien" }, { text: "Pour changer le jour de l’entretien", right: true }, { text: "Pour proposer un poste" }],
      },
      { prompt: "À quelle heure est le nouvel entretien ?", choices: [{ text: "9 h" }, { text: "10 h", right: true }, { text: "12 h" }] },
    ],
  },
  {
    id: "read",
    title: "Micro-lecture",
    kind: "Un petit texte de 4 lignes, nouveau chaque jour",
    icon: "read",
    text: "Note de service — À partir du lundi 14 décembre, la cafétéria fermera à 14 h. Les salariés qui finissent après 14 h pourront utiliser les distributeurs du 2e étage. Merci de votre compréhension.",
    questions: [
      { prompt: "Qu’est-ce qui change le 14 décembre ?", choices: [{ text: "L’heure de fermeture de la cafétéria", right: true }, { text: "Le prix des repas" }, { text: "L’étage de la cafétéria" }] },
      { prompt: "Ce texte s’adresse…", choices: [{ text: "aux clients" }, { text: "aux salariés", right: true }, { text: "aux livreurs" }] },
    ],
  },
  {
    id: "boss",
    title: "Question d’examen",
    kind: "Format TCF · compréhension écrite, niveau B2",
    icon: "boss",
    text: "« Le télétravail, longtemps vu comme un privilège, devient une attente. Les entreprises qui le refusent peinent désormais à recruter. »",
    questions: [
      { prompt: "Selon l’auteur, le télétravail…", choices: [{ text: "reste réservé à quelques salariés" }, { text: "est devenu un critère pour les candidats", right: true }, { text: "nuit au recrutement" }, { text: "va disparaître" }] },
    ],
  },
];

export const DEFI_STREAK = 4;
/** Stars for each day of December so far: 0 = not played, -1 = missed. */
export const DEFI_MONTH: Record<string, number> = {
  "2026-12-01": 2,
  "2026-12-02": 3,
  "2026-12-03": -1,
  "2026-12-04": 1,
  "2026-12-05": 3,
  "2026-12-06": 2,
  "2026-12-07": 3,
};
export const THEMES = ["Le travail", "Le logement", "Les voyages", "La santé", "Les loisirs", "L’administration"];

/* Badges */
export type BadgeLevel = 0 | 1 | 2 | 3;
export type SampleBadge = { id: string; name: string; what: string; steps: [number, number, number]; value: number; unit: string };
export type BadgeFamily = { id: string; name: string; icon: string; lead: boolean; badges: SampleBadge[] };

export const FAMILIES: BadgeFamily[] = [
  {
    id: "activites",
    name: "Activités",
    icon: "activity",
    lead: true,
    badges: [
      { id: "act-done", name: "Au programme", what: "Activités du Planifier terminées", steps: [25, 100, 300], value: 64, unit: "activités" },
      { id: "act-days", name: "Journée complète", what: "Journées du plan faites en entier", steps: [5, 25, 75], value: 11, unit: "jours" },
      { id: "act-week", name: "Semaine parfaite", what: "Semaines du programme sans jour manqué", steps: [1, 4, 12], value: 0, unit: "semaines" },
      { id: "act-perfect", name: "Sans faute", what: "Activités réussies à 100 %", steps: [5, 25, 100], value: 7, unit: "activités" },
    ],
  },
  {
    id: "revision",
    name: "Révision",
    icon: "revision",
    lead: true,
    badges: [
      { id: "rev-sessions", name: "Habitué des cartes", what: "Séances de révision", steps: [500, 2000, 6000], value: 128, unit: "séances" },
      { id: "rev-run", name: "Sur une lancée", what: "Bonnes réponses d’affilée dans une séance", steps: [20, 50, 100], value: 104, unit: "d’affilée" },
      { id: "rev-clear", name: "Rien en attente", what: "Jours où tous les mots dus ont été revus", steps: [1, 10, 50], value: 3, unit: "jours" },
      { id: "rev-week", name: "Sept jours de cartes", what: "Révision sept jours de suite", steps: [1, 4, 12], value: 1, unit: "fois" },
    ],
  },
  {
    id: "mots",
    name: "Mots",
    icon: "words",
    lead: true,
    badges: [
      { id: "w-added", name: "Collectionneur", what: "Mots ajoutés à votre collection", steps: [100, 500, 1500], value: 107, unit: "mots" },
      { id: "w-looked", name: "Curieux", what: "Fiches de mots ouvertes", steps: [100, 1000, 5000], value: 1240, unit: "fiches" },
      { id: "w-day", name: "Mot du jour", what: "Mots du jour réutilisés dans un défi ou une activité", steps: [7, 30, 100], value: 5, unit: "mots" },
    ],
  },
  {
    id: "regularite",
    name: "Régularité",
    icon: "streak",
    lead: true,
    badges: [
      { id: "r-streak", name: "Flamme", what: "Jours de série", steps: [7, 30, 100], value: 34, unit: "jours" },
      { id: "r-ring", name: "Anneau plein", what: "Semaines où l’objectif est atteint", steps: [1, 4, 12], value: 3, unit: "semaines" },
      { id: "r-back", name: "De retour", what: "Reprendre après une pause de 3 jours ou plus", steps: [1, 3, 5], value: 5, unit: "retours" },
      { id: "r-noshield", name: "Sans bouclier", what: "Mois entiers sans utiliser de bouclier", steps: [1, 3, 6], value: 0, unit: "mois" },
    ],
  },
  {
    id: "defi",
    name: "Défi du jour",
    icon: "defi",
    lead: true,
    badges: [
      { id: "d-done", name: "Défi relevé", what: "Défis terminés", steps: [7, 30, 100], value: 6, unit: "défis" },
      { id: "d-stars", name: "Trois étoiles", what: "Défis à trois étoiles", steps: [3, 15, 50], value: 3, unit: "défis" },
      { id: "d-combo", name: "Combo", what: "Meilleure série de bonnes réponses dans un défi", steps: [10, 20, 30], value: 8, unit: "d’affilée" },
      { id: "d-theme", name: "Semaine à thème", what: "Semaines à thème faites en entier", steps: [1, 4, 12], value: 0, unit: "semaines" },
    ],
  },
  {
    id: "oral",
    name: "Expression orale",
    icon: "speak",
    lead: false,
    badges: [
      { id: "o-done", name: "À voix haute", what: "Activités d’expression orale faites", steps: [10, 50, 150], value: 18, unit: "activités" },
      { id: "o-scene", name: "En scène", what: "Scènes jouées jusqu’au bout", steps: [5, 25, 75], value: 4, unit: "scènes" },
      { id: "o-pressure", name: "Sang-froid", what: "Interruptions et objections bien gérées", steps: [10, 50, 150], value: 12, unit: "moments" },
      { id: "o-rescue", name: "Phrase de secours", what: "Phrases de secours utilisées", steps: [5, 25, 75], value: 6, unit: "phrases" },
    ],
  },
  {
    id: "grammaire",
    name: "Grammaire",
    icon: "grammar",
    lead: false,
    badges: [
      { id: "g-lab", name: "Au labo", what: "Séances du labo de grammaire", steps: [5, 25, 75], value: 0, unit: "séances" },
      { id: "g-up", name: "En progrès", what: "Points de grammaire passés au vert", steps: [3, 10, 30], value: 1, unit: "points" },
    ],
  },
  {
    id: "ecriture",
    name: "Écriture",
    icon: "write",
    lead: false,
    badges: [
      { id: "e-sub", name: "Plume", what: "Textes rendus", steps: [5, 25, 75], value: 2, unit: "textes" },
      { id: "e-better", name: "Version 2", what: "Brouillons améliorés après correction", steps: [3, 15, 40], value: 0, unit: "textes" },
    ],
  },
  {
    id: "autres",
    name: "Examens, actualités, compétences, tuteur",
    icon: "exam",
    lead: false,
    badges: [
      { id: "x-mock", name: "Examen blanc", what: "Examens blancs terminés", steps: [1, 5, 15], value: 0, unit: "examens" },
      { id: "x-news", name: "Lecteur", what: "Articles d’actualité lus", steps: [10, 50, 150], value: 0, unit: "articles" },
      { id: "x-skill", name: "Niveau supérieur", what: "Niveaux gagnés dans une compétence", steps: [1, 4, 10], value: 0, unit: "niveaux" },
      { id: "x-tutor", name: "Conversation", what: "Conversations avec le tuteur", steps: [5, 25, 75], value: 1, unit: "conversations" },
    ],
  },
];

export const badgeLevel = (b: SampleBadge): BadgeLevel => (b.value >= b.steps[2] ? 3 : b.value >= b.steps[1] ? 2 : b.value >= b.steps[0] ? 1 : 0);
export const LEVEL_NAMES = ["Pas encore", "Bronze", "Argent", "Or"];
