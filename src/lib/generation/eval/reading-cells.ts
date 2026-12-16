// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The fixed cells of the reading recipe's live eval (`--reading`). Written before any run.
 * `tuning` may be run and looked at while the recipe changes. `held` is the gate: it runs
 * once on frozen code, and a change after reading its results makes it tuning data.
 */
export type ReadingCell = {
  id: string;
  mode: "custom" | "planned" | "new-version";
  level: "A2" | "B1" | "B2" | "C1";
  passages: 1 | 2;
  topic: string;
  /** Planned cells: the words the mission targets. */
  words?: string[];
  /** New versions: the cell this one continues. Its learner missed the first two questions. */
  follows?: string;
};

export const readingTuningCells: ReadingCell[] = [
  { id: "t-custom-b1-2", mode: "custom", level: "B1", passages: 2, topic: "Le télétravail dans une petite entreprise" },
  { id: "t-custom-a2-1", mode: "custom", level: "A2", passages: 1, topic: "Un nouveau voisin dans l’immeuble" },
  { id: "t-custom-c1-2", mode: "custom", level: "C1", passages: 2, topic: "Faut-il limiter la publicité dans l’espace public ?" },
  { id: "t-planned-b1-2", mode: "planned", level: "B1", passages: 2, topic: "Une association de quartier qui cherche des bénévoles", words: ["bénévole", "s’engager"] },
  { id: "t-next-b1-2", mode: "new-version", level: "B1", passages: 2, topic: "Le télétravail dans une petite entreprise", follows: "t-custom-b1-2" },
  { id: "t-custom-b2-1", mode: "custom", level: "B2", passages: 1, topic: "Le retour des trains de nuit" },
];

export const readingHeldCells: ReadingCell[] = [
  { id: "h-custom-a2-1a", mode: "custom", level: "A2", passages: 1, topic: "Inscrire son enfant à la cantine" },
  { id: "h-custom-a2-2", mode: "custom", level: "A2", passages: 2, topic: "Choisir un cours de danse" },
  { id: "h-custom-a2-1b", mode: "custom", level: "A2", passages: 1, topic: "Une panne d’ascenseur dans la résidence" },
  { id: "h-custom-b1-2a", mode: "custom", level: "B1", passages: 2, topic: "Partager un logement entre étudiants" },
  { id: "h-custom-b1-1", mode: "custom", level: "B1", passages: 1, topic: "Une boulangerie qui remplace le plastique" },
  { id: "h-custom-b1-2b", mode: "custom", level: "B1", passages: 2, topic: "Réparer son vélo plutôt qu’en acheter un autre" },
  { id: "h-custom-b2-2a", mode: "custom", level: "B2", passages: 2, topic: "La semaine de quatre jours dans une PME" },
  { id: "h-custom-b2-1", mode: "custom", level: "B2", passages: 1, topic: "Les jardins partagés en ville" },
  { id: "h-custom-c1-2", mode: "custom", level: "C1", passages: 2, topic: "Le droit à la déconnexion" },
  { id: "h-custom-c1-1", mode: "custom", level: "C1", passages: 1, topic: "Ce que la traduction automatique change au métier de traducteur" },
  { id: "h-planned-a2-1", mode: "planned", level: "A2", passages: 1, topic: "Prendre rendez-vous chez le médecin", words: ["ordonnance", "rendez-vous"] },
  { id: "h-planned-b1-2", mode: "planned", level: "B1", passages: 2, topic: "Un marché local qui change d’horaires", words: ["commerçant", "horaire"] },
  { id: "h-planned-b2-2", mode: "planned", level: "B2", passages: 2, topic: "Rénover un logement ancien", words: ["isolation", "subvention"] },
  { id: "h-planned-c1-1", mode: "planned", level: "C1", passages: 1, topic: "La confiance dans les avis en ligne", words: ["fiable", "biais"] },
  { id: "h-next-b1-1", mode: "new-version", level: "B1", passages: 2, topic: "Partager un logement entre étudiants", follows: "h-custom-b1-2a" },
  { id: "h-next-b1-2", mode: "new-version", level: "B1", passages: 2, topic: "Partager un logement entre étudiants", follows: "h-next-b1-1" },
  { id: "h-next-b1-3", mode: "new-version", level: "B1", passages: 2, topic: "Partager un logement entre étudiants", follows: "h-next-b1-2" },
  { id: "h-next-b2-1", mode: "new-version", level: "B2", passages: 2, topic: "La semaine de quatre jours dans une PME", follows: "h-custom-b2-2a" },
  { id: "h-next-b2-2", mode: "new-version", level: "B2", passages: 2, topic: "La semaine de quatre jours dans une PME", follows: "h-next-b2-1" },
  { id: "h-next-a2-1", mode: "new-version", level: "A2", passages: 1, topic: "Une panne d’ascenseur dans la résidence", follows: "h-custom-a2-1b" },
];

/** Chunk 6.5b: one small run on new topics, for its document checks. */
export const readingFreshCells: ReadingCell[] = [
  { id: "f-custom-a2-1", mode: "custom", level: "A2", passages: 1, topic: "Adopter un chat au refuge" },
  { id: "f-custom-b1-2", mode: "custom", level: "B1", passages: 2, topic: "Louer sa place de parking à un voisin" },
  { id: "f-planned-c1-1", mode: "planned", level: "C1", passages: 1, topic: "Les horaires décalés dans les bibliothèques", words: ["fréquentation", "décalé"] },
];

/** The saved activity a cell stands for, shaped as the app saves it. */
export function readingActivity(cell: ReadingCell) {
  const base = {
    id: `eval-${cell.id}`,
    skill: "reading",
    title: `Lecture : ${cell.topic}`,
    minutes: 20,
    cefrLevel: cell.level,
    readingPassageCount: cell.passages,
    requestedFormat: "reading",
  };
  if (cell.mode !== "planned") return { ...base, customTopic: cell.topic };
  return {
    ...base,
    objective: `Comprendre un document sur ce thème : ${cell.topic}, et distinguer faits, opinions et conséquences.`,
    focusItems: cell.words ?? [],
    brief: {
      version: "brief-v1",
      threadId: `eval-${cell.id}`,
      dayRole: "input",
      theme: cell.topic,
      targets: { words: cell.words ?? [] },
      operation: "discover",
      sourceActivityIds: [],
      successEvidence: "L’apprenant réussit la tâche à partir du contenu fourni.",
    },
  };
}
