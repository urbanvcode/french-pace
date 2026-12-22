// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/*
 * The badge catalogue: 80 badges in five collections, each collection drawn in its own style (22 Dec 2026).
 * A badge has five stages, and each stage its own drawing: one thing that grows. `art` names its files:
 * public/badges/<art>-1.avif to -5.avif, and the same in public/badges/grand for the large view. A
 * `single` badge (the months, the themes) keeps one drawing, <art>.avif. `metric` names the count that
 * earns it, worked out in lib/server/game-progress.ts from the day the game began; nothing before that
 * counts. Ids never change: they hold what a learner has won.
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
  | "listening"
  | "reading"
  | "mistakesBeaten"
  | "freeSessions"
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

export type BadgeDef = { id: string; art: string; name: string; by: string; unit: string; steps: BadgeSteps; metric: BadgeMetric; single?: boolean };
export type BadgeFamilyDef = { id: string; name: string; badges: BadgeDef[] };

const b = (id: string, art: string, name: string, by: string, unit: string, steps: BadgeSteps, metric: BadgeMetric): BadgeDef => ({ id, art, name, by, unit, steps, metric });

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
      b("v-etincelle", "bougie", "La bougie", "Jours de série", "jours", [3, 5, 7, 10, 14], "streak"),
      b("v-lanterne", "lampe", "La lanterne", "Jours de série", "jours", [7, 10, 14, 21, 30], "streak"),
      b("v-reverbere", "chene", "Le chêne", "Jours de série", "jours", [30, 40, 50, 60, 75], "streak"),
      b("v-phare", "voilier", "Le voilier", "Jours de série", "jours", [50, 60, 75, 90, 100], "streak"),
      b("v-ville-lumiere", "tour", "La tour Eiffel", "Jours de série", "jours", [100, 125, 150, 175, 200], "streak"),
      b("v-soleil-levant", "soleil", "Le soleil levant", "Jours de série", "jours", [200, 225, 250, 300, 350], "streak"),
      b("v-rosace", "fenetre", "La rosace", "Jours de série", "jours", [365, 500, 730, 1000, 1095], "streak"),
      b("v-anneau-plein", "couronne", "La couronne", "Semaines à l’objectif atteint", "semaines", [1, 4, 12, 26, 52], "ringWeeks"),
      b("v-lune-pleine", "lune", "La pleine lune", "Quatre semaines pleines de suite", "fois", [1, 2, 3, 6, 12], "fullMonths"),
      b("v-de-retour", "phenix", "Le phénix", "Reprendre après une pause", "retours", [1, 3, 5, 10, 20], "comebacks"),
      b("v-sans-bouclier", "bouclier", "Le bouclier", "Mois sans bouclier utilisé", "mois", [1, 2, 3, 6, 12], "shieldlessMonths"),
      b("v-leve-tot", "tournesol", "Le tournesol", "Étudier avant 8 h", "matins", [5, 10, 25, 50, 100], "earlyDays"),
      b("v-oiseau-de-nuit", "chouette", "La chouette", "Étudier après 22 h", "soirs", [5, 10, 25, 50, 100], "lateDays"),
      b("v-week-end", "ballon", "La montgolfière", "Les deux jours du week-end", "week-ends", [1, 4, 10, 25, 52], "weekends"),
    ],
  },
  {
    id: "mots",
    name: "Mots et Révision",
    badges: [
      b("f-lavande", "lavande", "La lavande", "Mots ajoutés", "mots", [10, 25, 50, 75, 100], "wordsAdded"),
      b("f-collectionneur", "papillon", "Le papillon", "Mots ajoutés", "mots", [100, 150, 200, 300, 400], "wordsAdded"),
      b("f-bibliotheque", "livre", "Le livre en fleurs", "Mots ajoutés", "mots", [400, 500, 600, 800, 1000], "wordsAdded"),
      b("f-bouquiniste", "bouquiniste", "Le bouquiniste", "Mots ajoutés", "mots", [1000, 1250, 1500, 1750, 2000], "wordsAdded"),
      b("f-grande-bibliotheque", "rayons", "La bibliothèque", "Mots ajoutés", "mots", [2000, 2500, 3000, 4000, 5000], "wordsAdded"),
      b("f-curieux", "chat", "Le chat curieux", "Fiches de mots ouvertes", "fiches", [25, 50, 100, 250, 500], "cardsOpened"),
      b("f-erudit", "plume", "La plume", "Fiches de mots ouvertes", "fiches", [500, 1000, 2500, 5000, 10000], "cardsOpened"),
      b("f-mot-du-jour", "oiseau", "L’oiseau chanteur", "Mots du jour retenus au défi", "mots", [7, 15, 30, 60, 100], "wordOfDay"),
      b("f-jeu-de-cartes", "cartes", "Le jeu de cartes", "Séances de Révision", "séances", [10, 25, 50, 75, 100], "revisionSessions"),
      b("f-chateau-de-cartes", "chateau", "Le château", "Séances de Révision", "séances", [100, 250, 500, 750, 1000], "revisionSessions"),
      b("f-tour-de-cartes", "moulin", "Le moulin", "Séances de Révision", "séances", [1000, 2000, 3000, 4000, 5000], "revisionSessions"),
      b("f-sur-une-lancee", "cheval", "Le cheval", "Bonnes réponses d’affilée", "d’affilée", [20, 35, 50, 75, 100], "bestRun"),
      b("f-etoile-filante", "etoile", "L’étoile filante", "Bonnes réponses d’affilée", "d’affilée", [100, 150, 200, 300, 500], "bestRun"),
      b("f-table-rase", "cygne", "Le cygne", "Jours où tout est révisé", "jours", [1, 5, 15, 30, 60], "clearDays"),
      b("f-semaine-de-cartes", "coq", "Le coq", "Révision 7 jours de suite", "semaines", [1, 2, 4, 8, 16], "revisionWeeks"),
      b("f-elephant", "ecureuil", "L’écureuil", "Mots retrouvés après 60 jours", "mots", [1, 10, 25, 50, 100], "elephant"),
    ],
  },
  {
    id: "travail",
    name: "Travail et examens",
    badges: [
      b("g-ticket", "ticket", "Le ticket de métro", "Activités terminées", "activités", [10, 25, 50, 75, 100], "activities"),
      b("g-ligne-de-metro", "ligne", "Le métro aérien", "Activités terminées", "activités", [100, 150, 200, 250, 300], "activities"),
      b("g-train-de-nuit", "train", "Le train de nuit", "Activités terminées", "activités", [300, 400, 500, 750, 1000], "activities"),
      b("g-agenda", "agenda", "Le gratte-ciel", "Journées du plan terminées", "journées", [5, 15, 25, 50, 75], "planDays"),
      b("g-semaine-parfaite", "paquebot", "Le paquebot", "Semaines du plan terminées", "semaines", [1, 2, 4, 8, 12], "planWeeks"),
      b("g-premier-examen", "telepherique", "Le téléphérique", "Examens blancs passés", "examens", [1, 2, 3, 5, 10], "exams"),
      b("g-diplome", "avion", "L’avion", "Niveau estimé : A2, B1, B2, C1, C2", "niveau", [1, 2, 3, 4, 5], "level"),
      b("g-record", "bolide", "Le bolide", "Records battus à l’examen blanc", "records", [1, 2, 3, 5, 8], "records"),
      ...MONTH_FILES.map((file, i) => ({
        ...b(`g-${file}`, file, MONTH_NAMES[i], `Défis du jour en ${MONTH_NAMES[i].toLowerCase()}`, "jours", [7, 14, 21, 25, 28], `month:${i + 1}`),
        single: true,
      })),
      ...DEFI_THEMES.map((theme) => ({
        ...b(`k-${theme.id}`, theme.id, theme.name, `Semaines complètes sur ${theme.name.charAt(0).toLowerCase()}${theme.name.slice(1)}`, "semaines", [1, 2, 3, 5, 8], `theme:${theme.id}`),
        single: true,
      })),
    ],
  },
  {
    id: "defis",
    name: "Défis et réussites",
    badges: [
      b("g-premier-defi", "chevalier", "Le petit chevalier", "Défis du jour relevés", "défis", [1, 2, 3, 5, 7], "defis"),
      b("g-defi-releve", "capitaine", "La capitaine", "Défis du jour relevés", "défis", [7, 15, 30, 60, 100], "defis"),
      b("g-trois-etoiles", "pecheur", "Le pêcheur d’étoiles", "Défis à trois étoiles", "défis", [3, 10, 25, 50, 100], "threeStars"),
      b("g-combo", "magicien", "Le magicien", "Meilleur combo d’un défi", "d’affilée", [5, 8, 10, 13, 16], "bestCombo"),
      b("g-semaine-a-theme", "exploratrice", "L’exploratrice", "Semaines à thème complètes", "semaines", [1, 2, 4, 8, 12], "themeWeeks"),
      b("g-sans-faute", "archere", "L’archère", "Activités sans erreur", "activités", [1, 5, 15, 30, 60], "perfectActivities"),
      b("n-ecoute", "baleine", "La fille et la baleine", "Activités d’écoute terminées", "activités", [5, 15, 50, 100, 200], "listening"),
      b("n-lecture", "lecteur", "Le voyageur des livres", "Activités de lecture terminées", "activités", [5, 15, 50, 100, 200], "reading"),
      b("n-erreurs", "monstre", "Le monstre apprivoisé", "Erreurs vaincues dans Mes erreurs", "erreurs", [3, 10, 25, 50, 100], "mistakesBeaten"),
      b("n-libre", "berger", "Le berger des nuages", "Séances de français libre", "séances", [3, 10, 25, 50, 100], "freeSessions"),
    ],
  },
  {
    id: "oral",
    name: "Oral et écriture",
    badges: [
      b("k-premiere-scene", "comedien", "Le comédien", "Scènes jouées jusqu’au bout", "scènes", [1, 2, 3, 4, 5], "scenes"),
      b("k-scene", "jongleur", "Le jongleur", "Scènes jouées jusqu’au bout", "scènes", [5, 10, 25, 50, 100], "scenes"),
      b("k-sang-froid", "force", "La force", "Interruptions et objections tenues", "moments", [5, 15, 40, 80, 150], "pressure"),
      b("k-bouee", "passeur", "Le passeur", "Demandes de précision tenues", "moments", [5, 15, 40, 80, 150], "rescues"),
      b("k-a-voix-haute", "heraut", "Le héraut", "Activités d’oral", "activités", [5, 15, 50, 100, 200], "speaking"),
      b("k-premiere-lettre", "scribe", "La scribe", "Textes rendus", "textes", [1, 2, 3, 4, 5], "texts"),
      b("k-boite-aux-lettres", "messager", "Le messager", "Textes rendus", "textes", [5, 10, 25, 50, 100], "texts"),
      b("k-version-2", "sculpteur", "La sculptrice", "Textes réécrits après correction", "textes", [1, 5, 10, 25, 50], "rewrites"),
      b("k-kiosque", "ermite", "L’ermite", "Articles lus", "articles", [5, 10, 25, 50, 100], "articles"),
      b("k-au-cafe", "amis", "Les deux amis", "Conversations avec le tuteur", "conversations", [3, 10, 25, 50, 100], "tutor"),
      b("k-labo", "alchimiste", "L’alchimiste", "Séances au labo de grammaire", "séances", [3, 10, 25, 50, 100], "lab"),
      b("k-puzzle", "architecte", "L’architecte", "Séries de grammaire réussies", "séries", [3, 10, 25, 50, 100], "grammarPoints"),
      b("k-montmartre", "pelerin", "La pèlerine", "Examens où un niveau est gagné", "niveaux", [1, 2, 4, 6, 10], "skillLevels"),
    ],
  },
];

export const ALL_BADGES = BADGE_FAMILIES.flatMap((family) => family.badges);

/** How many tiers a count has reached: 0 to 5. */
export const tierFor = (steps: BadgeSteps, value: number) => steps.filter((step) => value >= step).length as 0 | 1 | 2 | 3 | 4 | 5;

/** A stage's drawing; `large` for the big view. */
export const badgePicture = (badge: BadgeDef, stage: number, large = false) =>
  `/badges/${large ? "grand/" : ""}${badge.art}${badge.single ? "" : `-${Math.min(5, Math.max(1, stage))}`}.avif`;
