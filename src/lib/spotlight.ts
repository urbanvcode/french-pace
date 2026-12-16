// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export const SEARCH_CATEGORIES = {
  all: "Tout",
  word: "Mots",
  grammar: "Grammaire",
  activity: "Activités",
  series: "Séries",
  list: "Listes",
  lesson: "Leçons",
  conversation: "Conversations",
  news: "Actualités",
  navigation: "Navigation",
} as const;
export type SearchCategory = keyof typeof SEARCH_CATEGORIES;
export const SEARCH_SKILLS = {
  listening: "Écoute",
  reading: "Lecture",
  writing: "Écriture",
  speaking: "Expression orale",
  grammar: "Grammaire",
  vocabulary: "Vocabulaire",
} as const;
export type SearchSkill = keyof typeof SEARCH_SKILLS;
export type CreationKind =
  "word" | "grammar" | "activity" | "series" | "list" | "lesson";
export type SearchItem = {
  id: string;
  kind: Exclude<SearchCategory, "all">;
  title: string;
  description: string;
  aliases?: string[];
  href?: string;
  wordId?: string;
  create?: CreationKind;
  topic?: string;
  level?: string;
  grammarType?: string;
  skill?: SearchSkill;
  format?: string;
};
export type SearchReply = {
  results: SearchItem[];
  suggestions: SearchItem[];
  total: number;
  query: string;
};
export function searchKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’']/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function headword(value: string) {
  return searchKey(value).replace(/^(?:le|la|les|un|une|des|l) /, "");
}
const categories: Record<string, SearchCategory> = {
  mot: "word",
  mots: "word",
  word: "word",
  words: "word",
  dictionnaire: "word",
  grammaire: "grammar",
  grammar: "grammar",
  activité: "activity",
  activite: "activity",
  activités: "activity",
  activities: "activity",
  activity: "activity",
  série: "series",
  series: "series",
  serie: "series",
  liste: "list",
  list: "list",
  leçon: "lesson",
  lecon: "lesson",
  lesson: "lesson",
  navigation: "navigation",
};
export function searchIntent(raw: string, selected: SearchCategory = "all") {
  let query = raw.trim();
  let category = selected;
  let creating = false;
  if (query.startsWith(">")) {
    category = "navigation";
    query = query.slice(1).trim();
  }
  const prefix = query.match(/^([^:]+):\s*(.*)$/);
  if (prefix && categories[searchKey(prefix[1])]) {
    category = categories[searchKey(prefix[1])];
    query = prefix[2];
  }
  const create = query.match(
    /^(?:cr[eé]er|ajouter|create|add)\s+(?:(?:un|une|a|an)\s+)?(mot|word|le[çc]on(?:\s+de\s+grammaire)?|grammar(?:\s+lesson)?|activit[eé]|activity|s[eé]rie|series|liste|list)(?:\s+(?:de|sur|about|on|pour))?\s*(.*)$/i,
  );
  if (create) {
    const type = searchKey(create[1]);
    category =
      type.includes("grammaire") || type.startsWith("grammar")
        ? "grammar"
        : categories[type] || "all";
    query = create[2].trim();
    creating = true;
  }
  return { query: query.slice(0, 160), category, creating };
}
function distance(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const rows = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) =>
      i === 0 ? j : j === 0 ? i : 0,
    ),
  );
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  return rows[a.length][b.length];
}
export function rankSearch(
  items: SearchItem[],
  query: string,
  category: SearchCategory,
  lemmas: string[] = [],
) {
  const key = searchKey(query),
    tokens = key.split(" ").filter(Boolean),
    lexical = headword(query);
  return items
    .filter((item) => category === "all" || item.kind === category)
    .map((item, index) => {
      const title = searchKey(item.title),
        aliases = (item.aliases || []).map(searchKey),
        text = searchKey(
          [item.title, item.description, ...(item.aliases || [])].join(" "),
        );
      let score = 0;
      if (!key) score = item.kind === "navigation" ? 25 : 10;
      else if (
        title === key ||
        aliases.includes(key) ||
        (item.kind === "word" && headword(item.title) === lexical)
      )
        score = 120;
      else if (
        item.kind === "word" &&
        lemmas.some((lemma) => headword(lemma) === headword(item.title))
      )
        score = 110;
      else if (title.startsWith(key)) score = 90;
      else if (title.includes(key)) score = 75;
      else if (tokens.every((token) => text.includes(token))) score = 60;
      else if (
        key.length >= 4 &&
        key.length <= 40 &&
        !key.includes(" ") &&
        [
          ...title.split(" "),
          ...aliases.flatMap((alias) => alias.split(" ")),
        ].some((term) => distance(key, term) <= (key.length > 7 ? 2 : 1))
      )
        score = 35;
      return { item, score, index };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.item);
}
export const NAVIGATION_ITEMS: SearchItem[] = [
  ["Accueil", "Votre tableau de bord", "/", "home dashboard"],
  [
    "Dictionnaire",
    "Tous vos mots enregistrés",
    "/vocabulary?mode=dictionary",
    "dictionary vocabulary vocabulaire mots",
  ],
  [
    "Mots favoris",
    "Vos mots marqués d’une étoile",
    "/vocabulary?mode=dictionary&favorite=1",
    "favorites starred",
  ],
  [
    "Séries de mots",
    "Vos collections et séries quotidiennes",
    "/vocabulary?mode=daily",
    "word series collections",
  ],
  [
    "Grammaire",
    "Catalogue et leçons enregistrées",
    "/grammar",
    "grammar lessons règles",
  ],
  [
    "Activités",
    "Vos activités et exercices",
    "/flashcards?tab=activities",
    "activities exercices quiz",
  ],
  [
    "Révision",
    "Reprendre vos révisions",
    "/flashcards",
    "review flashcards revision",
  ],
  [
    "Mes leçons",
    "Vos documents d’apprentissage",
    "/lessons",
    "lessons saved documents",
  ],
  ["Lecture", "Compréhension écrite", "/reading", "reading"],
  ["Écoute", "Compréhension orale", "/listening", "listening audio"],
  ["Écriture", "Expression écrite", "/writing", "writing"],
  ["Parler", "Expression orale", "/speaking", "speaking oral"],
  [
    "Daily French",
    "Conversations du quotidien",
    "/daily-french",
    "daily conversations dialogue",
  ],
  [
    "Actualités faciles",
    "Lire et écouter l’actualité",
    "/easy-news",
    "news actualites",
  ],
  [
    "Analyse de texte",
    "Comprendre un texte en détail",
    "/text-analysis",
    "text analysis analyser",
  ],
  [
    "Examens et résultats",
    "Entraînement TCF et TEF",
    "/exams",
    "exam tests tcf tef",
  ],
  [
    "Planifier",
    "Votre programme d’apprentissage",
    "/schedule",
    "schedule planner calendrier",
  ],
  ["Tuteur IA", "Discuter avec votre tuteur", "/tutor", "tutor chat aide"],
  [
    "Apparence",
    "Thème et couleurs",
    "/settings?tab=appearance",
    "settings dark mode theme réglages",
  ],
  [
    "Audio et voix",
    "Réglages de prononciation",
    "/settings?tab=audio",
    "settings tts voice",
  ],
  [
    "IA et connexions",
    "Fournisseur et modèles",
    "/settings?tab=ai",
    "settings provider model api",
  ],
  [
    "Expérimental et raccourcis",
    "Activer les expériences et régler la recherche",
    "/settings?tab=experimental",
    "experimental shortcuts keybind keyboard settings paramètres raccourci",
  ],
].map(([title, description, href, alias], index) => ({
  id: `nav:${index}`,
  kind: "navigation",
  title,
  description,
  href,
  aliases: [alias],
}));
const creationNames: Record<CreationKind, [string, string]> = {
  word: [
    "Ajouter un mot",
    "Une fiche complète, conservée dans votre dictionnaire",
  ],
  grammar: [
    "Créer une leçon de grammaire",
    "Une règle expliquée avec exemples et exercices",
  ],
  activity: [
    "Préparer une activité",
    "Choisir la compétence, le niveau et la durée",
  ],
  series: [
    "Créer une série de mots",
    "Des fiches regroupées autour d’un thème",
  ],
  list: [
    "Créer une liste personnelle",
    "Une collection à remplir avec vos mots enregistrés",
  ],
  lesson: ["Créer une leçon", "Lecture, écoute, écriture ou expression orale"],
};
export function creationSuggestions(
  query: string,
  category: SearchCategory,
  saved: SearchItem[],
): SearchItem[] {
  const topic = query.trim();
  const kinds = (Object.keys(creationNames) as CreationKind[]).filter(
    (kind) => category === "all" || category === kind,
  );
  return kinds
    .filter(
      (kind) =>
        !topic ||
        !saved.some(
          (item) =>
            item.kind === kind &&
            !item.create &&
            [item.title, ...(item.aliases || [])].some(
              (value) => headword(value) === headword(topic),
            ),
        ),
    )
    .filter((kind) => kind !== "word" || !topic || topic.length <= 100)
    .map(
      (kind) =>
        ({
          id: `create:${kind}`,
          kind,
          title: creationNames[kind][0],
          description: creationNames[kind][1],
          create: kind,
          topic,
        }) satisfies SearchItem,
    );
}
