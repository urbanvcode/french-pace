import type { SkillId } from "@/lib/skill-appearance";

/** One set of data for all three home directions, so they differ in layout and nothing else. */
export type HomeDirection = "cap" | "journal" | "mosaique";

export const directions: Array<{
  id: HomeDirection;
  title: string;
  idea: string;
}> = [
  {
    id: "cap",
    title: "Le cap",
    idea: "Une seule chose mène : la prochaine étape du jour, grande, dans la couleur de sa compétence. Le reste attend dessous.",
  },
  {
    id: "journal",
    title: "Le journal",
    idea: "Une colonne calme, comme un journal du matin : le mot du jour ouvre la page, puis le programme, puis à lire.",
  },
  {
    id: "mosaique",
    title: "La mosaïque",
    idea: "Tout d’un coup d’œil, sans défiler : des tuiles de tailles différentes, dont une seule sombre, celle de la révision.",
  },
];

export type PlanItem = {
  id: string;
  skill: SkillId;
  title: string;
  meta: string;
  minutes: number;
  checked: boolean;
};

export const home = {
  date: "Samedi 7 novembre 2026",
  plan: [
    { id: "a", skill: "reading", title: "Lire un article sur la mobilité", meta: "Lecture · 20 min · B1", minutes: 20, checked: true },
    { id: "b", skill: "grammar", title: "Réviser le passé composé", meta: "Grammaire · 10 min · B1", minutes: 10, checked: true },
    { id: "c", skill: "listening", title: "Écouter une conversation au marché", meta: "Écoute · 15 min · B1", minutes: 15, checked: false },
    { id: "d", skill: "writing", title: "Écrire un message à un voisin", meta: "Écriture · 25 min · B1", minutes: 25, checked: false },
  ] satisfies PlanItem[],
  remaining: "40 min",
  word: {
    french: "la réussite",
    english: "success",
    partOfSpeech: "nom",
    level: "B2",
    definition: "Action de rendre une solution plus efficace.",
    example: "Cette réussite change tout pour nous.",
    exampleEnglish: "This success changes everything for us.",
    synonyms: ["amélioration", "progrès"],
    antonyms: ["recul"],
    others: [
      { french: "s’épanouir", english: "to flourish" },
      { french: "un défi", english: "a challenge" },
      { french: "un échange", english: "an exchange" },
    ],
  },
  due: 4,
  resume: { title: "Vocabulaire", detail: "0 réponse sur 12 · Le travail" },
  news: [
    { id: "1", title: "Les trains reprennent leur rythme", source: "franceinfo", category: "Société" },
    { id: "2", title: "Un festival de cinéma s’ouvre à Lyon", source: "RFI", category: "Culture" },
    { id: "3", title: "La météo change pour le week-end", source: "franceinfo", category: "Météo" },
  ],
  totals: [
    { id: "words", label: "Mots enregistrés", count: 4, skill: "vocabulary" },
    { id: "activities", label: "Activités & révisions", count: 1 },
    { id: "talks", label: "Conversations", count: 0 },
    { id: "writing", label: "Expression écrite", count: 1, skill: "writing" },
    { id: "speaking", label: "Expression orale", count: 0, skill: "speaking" },
    { id: "grammar", label: "Leçons de grammaire", count: 7, skill: "grammar" },
  ] as Array<{ id: string; label: string; count: number; skill?: SkillId }>,
  completed: 2,
  recent: [
    { id: "r1", label: "Grammaire", title: "Le passé composé", date: "7 nov." },
    { id: "r2", label: "Expression écrite", title: "Un message à un voisin", date: "6 nov." },
  ],
  shortcuts: [
    { label: "Vocabulaire", skill: "vocabulary" },
    { label: "Grammaire", skill: "grammar" },
    { label: "Écriture libre", skill: "writing" },
    { label: "Daily French", skill: "speaking" },
  ] as Array<{ label: string; skill: SkillId }>,
};
