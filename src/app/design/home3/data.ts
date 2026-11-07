import type { SkillId } from "@/lib/skill-appearance";

/** The cases the page must survive, on one set of data. */
export type SampleState = "normal" | "plein" | "fini" | "vide" | "sansmot" | "sansnews";
/** The two surfaces the user asked to compare: white cards, or clear glass. */
export type SurfaceKind = "cartes" | "verre";

export type Activity = {
  id: string;
  skill: SkillId;
  title: string;
  meta: string;
  minutes: number;
  checked: boolean;
};

const plan: Activity[] = [
  { id: "a", skill: "reading", title: "Lire un article sur la mobilité", meta: "Lecture · B1", minutes: 20, checked: true },
  { id: "b", skill: "grammar", title: "Réviser le passé composé", meta: "Grammaire · B1", minutes: 10, checked: true },
  { id: "c", skill: "listening", title: "Écouter une conversation au marché", meta: "Écoute · B1", minutes: 15, checked: false },
  { id: "d", skill: "writing", title: "Écrire un message à un voisin", meta: "Écriture · B1", minutes: 25, checked: false },
];

const more: Activity[] = [
  { id: "e", skill: "speaking", title: "Raconter votre week-end", meta: "Oral · B1", minutes: 10, checked: false },
  { id: "f", skill: "vocabulary", title: "Dix mots pour parler du travail", meta: "Vocabulaire · B1", minutes: 10, checked: false },
  { id: "g", skill: "reading", title: "Comprendre une petite annonce", meta: "Lecture · B1", minutes: 15, checked: false },
  { id: "h", skill: "listening", title: "Un message sur un répondeur", meta: "Écoute · B1", minutes: 10, checked: false },
];

const base = {
  date: "Samedi 7 novembre",
  plan,
  word: {
    french: "la réussite",
    english: "success",
    partOfSpeech: "nom",
    level: "B2",
    definition: "Le fait d’obtenir le résultat que l’on cherchait.",
    example: "Cette réussite change tout pour nous.",
    exampleEnglish: "This success changes everything for us.",
    others: ["s’épanouir", "un défi", "un échange"],
  } as {
    french: string;
    english: string;
    partOfSpeech: string;
    level: string;
    definition: string;
    example: string;
    exampleEnglish: string;
    others: string[];
  } | null,
  due: 4,
  resume: { title: "Vocabulaire", detail: "3 réponses sur 12" } as { title: string; detail: string } | null,
  news: [
    { id: "1", title: "Les trains reprennent leur rythme après trois jours de grève", source: "franceinfo" },
    { id: "2", title: "Un festival de cinéma s’ouvre à Lyon", source: "RFI" },
    { id: "3", title: "La météo change pour le week-end", source: "franceinfo" },
  ],
  totals: [
    { id: "words", label: "mots enregistrés", count: 48 },
    { id: "activities", label: "activités et révisions", count: 23 },
    { id: "talks", label: "conversations", count: 6 },
    { id: "writing", label: "textes écrits", count: 9 },
    { id: "speaking", label: "prises de parole", count: 4 },
    { id: "grammar", label: "leçons de grammaire", count: 7 },
  ],
  completed: 42,
  recent: [
    { id: "r1", label: "Grammaire", title: "Le passé composé", date: "7 nov." },
    { id: "r2", label: "Expression écrite", title: "Un message à un voisin", date: "6 nov." },
    { id: "r3", label: "Daily French", title: "Au marché", date: "5 nov." },
  ],
};

export type Day = typeof base;

export function dayFor(state: SampleState): Day {
  switch (state) {
    case "plein":
      return { ...base, plan: [...plan, ...more] };
    case "fini":
      return { ...base, plan: plan.map((item) => ({ ...item, checked: true })) };
    case "vide":
      return {
        ...base,
        plan: [],
        word: null,
        due: 0,
        resume: null,
        news: [],
        totals: base.totals.map((total) => ({ ...total, count: 0 })),
        completed: 0,
        recent: [],
      };
    case "sansmot":
      return { ...base, word: null };
    case "sansnews":
      return { ...base, news: [] };
    default:
      return base;
  }
}

export function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${String(rest).padStart(2, "0")}` : `${minutes / 60} h`;
}
