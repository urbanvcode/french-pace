/** Fixed sample content for /design/shelf-buttons. No job runs, no sound plays, nothing is saved. */
export const directions = [
  { id: "teinte", label: "A · Teinté" },
  { id: "givre", label: "B · Givré" },
  { id: "lentille", label: "C · Lentille" },
] as const;
export type DirectionId = (typeof directions)[number]["id"];

export const directionNotes: Record<DirectionId, string> = {
  teinte: "Un verre épais et coloré : la lumière se rassemble en bas, un reflet vif en haut.",
  givre: "Un verre pâle posé sur une pièce colorée, qu’on devine floue au travers.",
  lentille: "Une goutte de verre clair, comme une lentille, avec la forme colorée à l’intérieur.",
};
export const plainNote =
  "Le même dessin à l’encre de la page, comme l’anneau et les barres. Un seul jeu, quelle que soit la direction choisie.";

/** The logo's four sets. French is the app's; the others show how the colours follow the language. */
export const flags = [
  { id: "french", label: "Français" },
  { id: "spanish", label: "Espagnol" },
  { id: "german", label: "Allemand" },
  { id: "english", label: "Anglais" },
] as const;
export type FlagId = (typeof flags)[number]["id"];

export const scenes = [
  { id: "etats", label: "États" },
  { id: "famille", label: "Toutes les animations" },
  { id: "lecture", label: "Sur une page" },
  { id: "ouvert", label: "Menu ouvert" },
  { id: "mouvements", label: "Mouvements" },
] as const;
export type SceneId = (typeof scenes)[number]["id"];

export const names = { bell: "Notifications", mail: "Messages", user: "Profil" } as const;

export const states = [
  { id: "rest", label: "Repos" },
  { id: "hover", label: "Survol" },
  { id: "focus", label: "Clavier" },
  { id: "pressed", label: "Pressé" },
  { id: "unread", label: "Non lu" },
  { id: "open", label: "Ouvert" },
] as const;

export const sampleJob = { title: "Le télétravail en France", line: "1 en cours ou en attente", count: 1 };
export const sampleSound = "Bien que le télétravail séduise…";
export const samplePage = {
  skill: "Écoute · Niveau B2",
  title: "Le télétravail en France",
  paragraphs: [
    "Depuis quelques années, le télétravail s’est installé dans de nombreuses entreprises françaises. Ce qui passait autrefois pour un avantage réservé à quelques cadres concerne désormais des salariés de tous les secteurs.",
    "Bien que le télétravail séduise de nombreux salariés, certains regrettent le contact avec leurs collègues. Les syndicats rappellent qu’il faut encadrer cette pratique pour éviter que la frontière entre vie professionnelle et vie privée ne disparaisse.",
    "Les employeurs, eux, y voient une occasion de réduire leurs dépenses de bureaux, à condition que les équipes continuent de se réunir régulièrement.",
  ],
};
