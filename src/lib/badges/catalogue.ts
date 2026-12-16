// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/*
 * The badge catalogue (8 Dec 2026, private/docs/plans/badge-catalogue.md): 76 badges in six families, each
 * with five tiers (Bronze, Argent, Or, Platine, Légende) drawn by the app from one picture in
 * public/badges. `metric` names the count that earns it, worked out in lib/server/badges.ts from
 * the day the game began; nothing before that counts.
 */
export type BadgeSteps = [number, number, number, number, number];
export type BadgeMetric =
  | "streak"
  | "ringWeeks"
  | "fullMonths"
  | "comebacks"
  | "shieldlessMonths"
  | "earlyDays"
  | "lateDays"
  | "weekends"
  | "wordsAdded"
  | "cardsOpened"
  | "wordOfDay"
  | "revisionSessions"
  | "bestRun"
  | "clearDays"
  | "revisionWeeks"
  | "elephant"
  | "activities"
  | "planDays"
  | "planWeeks"
  | "perfectActivities"
  | "defis"
  | "threeStars"
  | "bestCombo"
  | "themeWeeks"
  | `month:${number}`
  | "exams"
  | "level"
  | "records"
  | "scenes"
  | "pressure"
  | "rescues"
  | "speaking"
  | "texts"
  | "rewrites"
  | "articles"
  | "tutor"
  | "lab"
  | "grammarPoints"
  | "skillLevels"
  | `theme:${string}`;

export type BadgeDef = { id: string; name: string; by: string; unit: string; steps: BadgeSteps; metric: BadgeMetric };
export type BadgeFamilyDef = { id: string; name: string; badges: BadgeDef[] };

const b = (id: string, name: string, by: string, unit: string, steps: BadgeSteps, metric: BadgeMetric): BadgeDef => ({ id, name, by, unit, steps, metric });

/** The six weekly themes of the Défi du jour, in turn; each has its own badge. */
export const DEFI_THEMES = [
  { id: "travail", name: "Le travail" },
  { id: "voyages", name: "Les voyages" },
  { id: "logement", name: "Le logement" },
  { id: "sante", name: "La santé" },
  { id: "loisirs", name: "Les loisirs" },
  { id: "administration", name: "L’administration" },
  { id: "courses", name: "Les courses" },
] as const;

const MONTH_FILES = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const MONTH_NAMES = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

export const BADGE_FAMILIES: BadgeFamilyDef[] = [
  {
    id: "regularite",
    name: "Régularité",
    badges: [
      b("v-etincelle", "Première étincelle", "Jours de série", "jours", [3, 5, 7, 10, 14], "streak"),
      b("v-lanterne", "Lanterne", "Jours de série", "jours", [7, 10, 14, 21, 30], "streak"),
      b("v-reverbere", "Réverbère", "Jours de série", "jours", [30, 40, 50, 60, 75], "streak"),
      b("v-phare", "Phare", "Jours de série", "jours", [50, 60, 75, 90, 100], "streak"),
      b("v-ville-lumiere", "Ville lumière", "Jours de série", "jours", [100, 125, 150, 175, 200], "streak"),
      b("v-soleil-levant", "Soleil levant", "Jours de série", "jours", [200, 225, 250, 300, 350], "streak"),
      b("v-rosace", "Rosace", "Jours de série", "jours", [365, 500, 730, 1000, 1095], "streak"),
      b("v-anneau-plein", "Anneau plein", "Semaines à l’objectif atteint", "semaines", [1, 4, 12, 26, 52], "ringWeeks"),
      b("v-lune-pleine", "Lune pleine", "Quatre semaines pleines de suite", "fois", [1, 2, 3, 6, 12], "fullMonths"),
      b("v-de-retour", "De retour", "Reprendre après une pause", "retours", [1, 3, 5, 10, 20], "comebacks"),
      b("v-sans-bouclier", "Sans bouclier", "Mois sans bouclier utilisé", "mois", [1, 2, 3, 6, 12], "shieldlessMonths"),
      b("v-leve-tot", "Lève-tôt", "Étudier avant 8 h", "matins", [5, 10, 25, 50, 100], "earlyDays"),
      b("v-oiseau-de-nuit", "Oiseau de nuit", "Étudier après 22 h", "soirs", [5, 10, 25, 50, 100], "lateDays"),
      b("v-week-end", "Week-end", "Les deux jours du week-end", "week-ends", [1, 4, 10, 25, 52], "weekends"),
    ],
  },
  {
    id: "mots",
    name: "Mots et Révision",
    badges: [
      b("f-lavande", "Brin de lavande", "Mots ajoutés", "mots", [10, 25, 50, 75, 100], "wordsAdded"),
      b("f-collectionneur", "Collectionneur", "Mots ajoutés", "mots", [100, 150, 200, 300, 400], "wordsAdded"),
      b("f-bibliotheque", "Bibliothèque", "Mots ajoutés", "mots", [400, 500, 600, 800, 1000], "wordsAdded"),
      b("f-bouquiniste", "Bouquiniste", "Mots ajoutés", "mots", [1000, 1250, 1500, 1750, 2000], "wordsAdded"),
      b("f-grande-bibliotheque", "Grande bibliothèque", "Mots ajoutés", "mots", [2000, 2500, 3000, 4000, 5000], "wordsAdded"),
      b("f-curieux", "Curieux", "Fiches de mots ouvertes", "fiches", [25, 50, 100, 250, 500], "cardsOpened"),
      b("f-erudit", "Érudit", "Fiches de mots ouvertes", "fiches", [500, 1000, 2500, 5000, 10000], "cardsOpened"),
      b("f-mot-du-jour", "Mot du jour", "Mots du jour retenus au défi", "mots", [7, 15, 30, 60, 100], "wordOfDay"),
      b("f-jeu-de-cartes", "Jeu de cartes", "Séances de Révision", "séances", [10, 25, 50, 75, 100], "revisionSessions"),
      b("f-chateau-de-cartes", "Château de cartes", "Séances de Révision", "séances", [100, 250, 500, 750, 1000], "revisionSessions"),
      b("f-tour-de-cartes", "Tour de cartes", "Séances de Révision", "séances", [1000, 2000, 3000, 4000, 5000], "revisionSessions"),
      b("f-sur-une-lancee", "Sur une lancée", "Bonnes réponses d’affilée", "d’affilée", [20, 35, 50, 75, 100], "bestRun"),
      b("f-etoile-filante", "Étoile filante", "Bonnes réponses d’affilée", "d’affilée", [100, 150, 200, 300, 500], "bestRun"),
      b("f-table-rase", "Table rase", "Jours où tout est révisé", "jours", [1, 5, 15, 30, 60], "clearDays"),
      b("f-semaine-de-cartes", "Semaine de cartes", "Révision 7 jours de suite", "semaines", [1, 2, 4, 8, 16], "revisionWeeks"),
      b("f-elephant", "Mémoire d’éléphant", "Mots retrouvés après 60 jours", "mots", [1, 10, 25, 50, 100], "elephant"),
    ],
  },
  {
    id: "activites",
    name: "Activités, défis, examens",
    badges: [
      b("g-ticket", "Ticket de métro", "Activités terminées", "activités", [10, 25, 50, 75, 100], "activities"),
      b("g-ligne-de-metro", "Ligne de métro", "Activités terminées", "activités", [100, 150, 200, 250, 300], "activities"),
      b("g-train-de-nuit", "Train de nuit", "Activités terminées", "activités", [300, 400, 500, 750, 1000], "activities"),
      b("g-agenda", "Agenda", "Journées du plan terminées", "journées", [5, 15, 25, 50, 75], "planDays"),
      b("g-semaine-parfaite", "Semaine parfaite", "Semaines du plan terminées", "semaines", [1, 2, 4, 8, 12], "planWeeks"),
      b("g-sans-faute", "Sans faute", "Activités sans erreur", "activités", [1, 5, 15, 30, 60], "perfectActivities"),
      b("g-premier-defi", "Premier défi", "Défis du jour relevés", "défis", [1, 2, 3, 5, 7], "defis"),
      b("g-defi-releve", "Défi relevé", "Défis du jour relevés", "défis", [7, 15, 30, 60, 100], "defis"),
      b("g-trois-etoiles", "Trois étoiles", "Défis à trois étoiles", "défis", [3, 10, 25, 50, 100], "threeStars"),
      b("g-combo", "Feu d’artifice", "Meilleur combo d’un défi", "d’affilée", [5, 8, 10, 13, 16], "bestCombo"),
      b("g-semaine-a-theme", "Semaine à thème", "Semaines à thème complètes", "semaines", [1, 2, 4, 8, 12], "themeWeeks"),
      b("g-premier-examen", "Premier examen blanc", "Examens blancs passés", "examens", [1, 2, 3, 5, 10], "exams"),
      b("g-diplome", "Diplômé", "Niveau estimé : A2, B1, B2, C1, C2", "niveau", [1, 2, 3, 4, 5], "level"),
      b("g-record", "Record personnel", "Records battus à l’examen blanc", "records", [1, 2, 3, 5, 8], "records"),
    ],
  },
  {
    id: "mois",
    name: "Les douze mois",
    badges: MONTH_FILES.map((file, i) =>
      b(`g-${file}`, MONTH_NAMES[i], `Défis du jour en ${MONTH_NAMES[i].toLowerCase()}`, "jours", [7, 14, 21, 25, 28], `month:${i + 1}`),
    ),
  },
  {
    id: "premieres",
    name: "Premières fois, oral, écriture",
    badges: [
      b("k-premiere-scene", "Première scène", "Scènes jouées jusqu’au bout", "scènes", [1, 2, 3, 4, 5], "scenes"),
      b("k-scene", "En scène", "Scènes jouées jusqu’au bout", "scènes", [5, 10, 25, 50, 100], "scenes"),
      b("k-sang-froid", "Sang-froid", "Interruptions et objections tenues", "moments", [5, 15, 40, 80, 150], "pressure"),
      b("k-bouee", "Bouée", "Demandes de précision tenues", "moments", [5, 15, 40, 80, 150], "rescues"),
      b("k-a-voix-haute", "À voix haute", "Activités d’oral", "activités", [5, 15, 50, 100, 200], "speaking"),
      b("k-premiere-lettre", "Première lettre", "Textes rendus", "textes", [1, 2, 3, 4, 5], "texts"),
      b("k-boite-aux-lettres", "Boîte aux lettres", "Textes rendus", "textes", [5, 10, 25, 50, 100], "texts"),
      b("k-version-2", "Version 2", "Textes réécrits après correction", "textes", [1, 5, 10, 25, 50], "rewrites"),
      b("k-kiosque", "Kiosque", "Articles lus", "articles", [5, 10, 25, 50, 100], "articles"),
      b("k-au-cafe", "Au café", "Conversations avec le tuteur", "conversations", [3, 10, 25, 50, 100], "tutor"),
      b("k-labo", "Labo", "Séances au labo de grammaire", "séances", [3, 10, 25, 50, 100], "lab"),
      b("k-puzzle", "Pièce du puzzle", "Séries de grammaire réussies", "séries", [3, 10, 25, 50, 100], "grammarPoints"),
      b("k-montmartre", "Montmartre", "Examens où un niveau est gagné", "niveaux", [1, 2, 4, 6, 10], "skillLevels"),
    ],
  },
  {
    id: "themes",
    name: "Semaines à thème",
    badges: DEFI_THEMES.map((theme) =>
      b(`k-${theme.id}`, theme.name, `Semaines complètes sur ${theme.name.charAt(0).toLowerCase()}${theme.name.slice(1)}`, "semaines", [1, 2, 3, 5, 8], `theme:${theme.id}`),
    ),
  },
];

export const ALL_BADGES = BADGE_FAMILIES.flatMap((family) => family.badges);

/** How many tiers a count has reached: 0 to 5. */
export const tierFor = (steps: BadgeSteps, value: number) => steps.filter((step) => value >= step).length as 0 | 1 | 2 | 3 | 4 | 5;
