// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { FRENCH_CORPUS } from "@/lib/corpus";
import { FREQUENCY_WORDS, frequencyLabel, frequencyRank, normalizeCatalogueWord } from "@/lib/frequency";
import type { CollectionWord } from "@/lib/word-card-data";
import { VOCABULARY_THEMES } from "@/lib/vocabulary-themes";

export type Word = {
  id: string; saved: boolean; french: string; english: string; meaning: string; kind: string; level: string;
  example: string; exampleEnglish: string; status: string; difficulty: string; favorite: boolean; repetitions: number;
  date: string; tags: string[]; themes: string[]; ipa: string | null; simple: string | null; register: string | null; rank?: number; second?: string; secondEnglish?: string; usage?: string; lists?: string[];
};
/** A saved word, as any screen has it, in the shape the new words screens read. */
export function toWord(saved: CollectionWord): Word {
  const d = saved.details;
  const example = d?.examples?.find((item) => item.french.length <= 350 && item.english?.trim()) ?? d?.examples?.find((item) => item.french.length <= 350);
  return {
    id: saved.id, saved: saved.saved !== false && !saved.id.startsWith("family-preview:"), french: saved.french, english: saved.english, meaning: d?.definitionFrench || saved.definitionFrench || "",
    kind: saved.partOfSpeech || d?.partOfSpeech || "", level: saved.cefrLevel, example: example?.french || (saved.contextSentence && saved.contextSentence.length <= 350 ? saved.contextSentence : ""), exampleEnglish: example?.english ?? "",
    status: saved.status || (saved.learned ? "mastered" : "to_learn"), difficulty: saved.difficulty || "medium", favorite: !!saved.favorite, repetitions: saved.repetitions || 0, date: saved.createdAt ?? "", tags: d?.tags ?? [], themes: [],
    ipa: d?.pronunciation ?? null, simple: d?.pronunciationSimple ?? null, register: d?.register && d.register !== "courant" ? d.register : null, usage: d?.usageFrequency,
  };
}
export type Library = "mine" | "frequent";
export type Place = "dictionary" | "series" | "expressions" | "essentials";
export type NamedList = { id: string; name: string };
export type Pile = { id: string; title: string; subject: string; number: number; date: string; search: string; ids: string[]; list?: boolean };
export type View = "cards" | "book" | "table";
export type Filters = Record<string, string[]>;
export type Sort = { by: string; down: boolean };

export const STATUS = [
  { id: "to_learn", label: "À apprendre" },
  { id: "learning", label: "En cours" },
  { id: "review", label: "À réviser" },
  { id: "mastered", label: "Acquis" },
];
export const DIFFICULTY = [
  { id: "easy", label: "Facile" },
  { id: "medium", label: "Moyenne" },
  { id: "hard", label: "Difficile" },
];
const LEVELS = { A1: "Débutant", A2: "Élémentaire", B1: "Intermédiaire", B2: "Avancé", C1: "Autonome", C2: "Maîtrise" };
const KINDS: Record<string, string> = { verbe: "Verbes", nom: "Noms", adjectif: "Adjectifs", adverbe: "Adverbes", connecteur: "Connecteurs", locution: "Locutions", pronom: "Pronoms", préposition: "Prépositions", déterminant: "Déterminants", autre: "Autres" };
export const SORTS = [
  { by: "date", down: true, label: "Plus récents" },
  { by: "date", down: false, label: "Plus anciens" },
  { by: "french", down: false, label: "A → Z" },
  { by: "french", down: true, label: "Z → A" },
  { by: "favorite", down: true, label: "Favoris d’abord" },
];
export const COLUMNS = [
  { by: "french", label: "Mot" },
  { by: "english", label: "Sens anglais" },
  { by: "kind", label: "Catégorie" },
  { by: "level", label: "Niveau" },
  { by: "status", label: "Progression" },
  { by: "date", label: "Ajouté le" },
  { by: "favorite", label: "Favori" },
];

export const key = normalizeCatalogueWord;
const sortKey = (word: Word) => key(word.french).replace(/œ/g, "oe").replace(/^(se |s['’]|l['’])/, "");
export const letterOf = (word: Word) => key(word.french).replace(/œ/g, "oe").replace(/^(se |s['’]|l['’])/, "")[0]?.toUpperCase() ?? "";
export const rankOf = (word: Word) => word.rank || frequencyRank(word.french);
/** The AI's own estimate, for a word outside the ranked list. */
const USAGE: Record<string, [string, number]> = { very_common: ["Très fréquent", 4], common: ["Courant", 3], occasional: ["Occasionnel", 2], rare: ["Rare", 1] };
export const frequency = (word: Word) => {
  const rank = rankOf(word);
  if (!rank && word.usage && word.usage in USAGE) { const [label, bars] = USAGE[word.usage]; return { label, bars, rank }; }
  return { label: frequencyLabel(rank), bars: !rank ? 0 : rank <= 500 ? 4 : rank <= 1500 ? 3 : rank <= 3000 ? 2 : 1, rank };
};

const blank = { saved: false, meaning: "", example: "", exampleEnglish: "", status: "to_learn", difficulty: "medium", favorite: false, repetitions: 0, date: "", tags: [], themes: [], ipa: null, simple: null, register: null };
const ranked = new Set(FREQUENCY_WORDS.map((word) => key(word.french)));
export const FREQUENT: Word[] = [
  ...FREQUENCY_WORDS.map((word) => ({ ...blank, id: `f${word.rank}`, french: word.french, english: word.english, kind: word.partOfSpeech, level: "", rank: word.rank })),
  ...FRENCH_CORPUS.filter((word) => !ranked.has(key(word.french))).map((word, index) => ({
    ...blank, id: `c${index}`, french: word.french, english: word.english, kind: word.partOfSpeech, level: word.cefrLevel, meaning: word.definitionFrench, example: word.contextSentence, exampleEnglish: word.contextSentenceEnglish,
  })),
];

export type Group = { id: string; label: string; options: { id: string; label: string; note?: string; count: number }[]; one?: boolean };
const values: Record<string, (word: Word) => string[]> = {
  kind: (word) => [word.kind],
  theme: (word) => word.themes,
  status: (word) => [word.status],
  level: (word) => [word.level],
  difficulty: (word) => [word.difficulty],
  favorite: (word) => [word.favorite ? "1" : "0"],
  list: (word) => word.lists ?? [],
  rank: (word) => (word.rank ? [String(Math.ceil(word.rank / 500) * 500)] : []),
};
export function groupsOf(library: Library, words: Word[], lists: NamedList[] = []): Group[] {
  const count = (group: string) => {
    const all = new Map<string, number>();
    for (const word of words) for (const value of values[group](word)) all.set(value, (all.get(value) ?? 0) + 1);
    return all;
  };
  const make = (id: string, label: string, options: { id: string; label: string; note?: string }[], one?: boolean): Group => {
    const all = count(id);
    return { id, label, one, options: options.map((option) => ({ ...option, count: all.get(option.id) ?? 0 })) };
  };
  const kinds = make("kind", "Catégorie", Object.entries(KINDS).map(([id, label]) => ({ id, label })));
  kinds.options = kinds.options.filter((option) => option.count);
  if (library === "frequent")
    return [make("rank", "Fréquence", Array.from({ length: 10 }, (_, i) => ({ id: String((i + 1) * 500), label: i ? `${i * 500 + 1} à ${(i + 1) * 500}` : "Top 500" })), true), kinds];
  return [
    kinds,
    make("level", "Niveau", Object.entries(LEVELS).map(([id, note]) => ({ id, label: id, note }))),
    make("status", "Progression", STATUS),
    make("difficulty", "Difficulté", DIFFICULTY),
    make("favorite", "Favoris", [{ id: "1", label: "Favoris uniquement" }, { id: "0", label: "Sans favoris" }], true),
    make("theme", "Thème", VOCABULARY_THEMES.map(({ id, label }) => ({ id, label }))),
    ...(lists.length ? [make("list", "Mes listes", lists.map(({ id, name }) => ({ id, label: name })))] : []),
  ];
}
export const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
/** `also`: the ids the server found for the same text, by a conjugated form or despite a slip. */
export function select(words: Word[], query: string, filters: Filters, sort: Sort, also?: string[]) {
  const wanted = plain(query.trim());
  const score = (word: Word) => (key(word.french) === key(query) ? 0 : key(word.french).startsWith(key(query)) ? 1 : 2);
  const extra = new Set(also);
  const found = words.filter(
    (word) =>
      (!wanted || plain(`${word.french} ${word.english} ${word.meaning} ${word.tags.join(" ")}`).includes(wanted) || extra.has(word.id)) &&
      Object.entries(filters).every(([group, chosen]) => !chosen.length || values[group](word).some((value) => chosen.includes(value))),
  );
  const at = sort.by as keyof Word;
  const order = (a: Word, b: Word) => {
    if (sort.by === "french") return sortKey(a).localeCompare(sortKey(b), "fr");
    if (sort.by === "status") return STATUS.findIndex((s) => s.id === a.status) - STATUS.findIndex((s) => s.id === b.status);
    if (typeof a[at] === "boolean") return Number(a[at]) - Number(b[at]);
    return String(a[at] ?? "").localeCompare(String(b[at] ?? ""), "fr", { numeric: true });
  };
  // The frequent words come by rank already.
  if (sort.by !== "own" && !(sort.by === "date" && words[0] && !words[0].saved)) found.sort((a, b) => (sort.down ? -1 : 1) * order(a, b));
  return wanted ? found.sort((a, b) => score(a) - score(b)) : found;
}
export function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
export const near = (query: string, words: Word[]) =>
  words.map((word) => ({ word, off: distance(key(query), key(word.french)) })).filter(({ off }) => off > 0 && off <= 3).sort((a, b) => a.off - b.off).slice(0, 4).map(({ word }) => word);

/** Where a word sits in its list: the day it came in, its letter, or its rank. */
export function headingOf(word: Word, library: Library, sort: Sort, now: number) {
  if (sort.by === "french") return letterOf(word);
  if (library === "frequent") return word.rank ? (word.rank <= 500 ? "Les 500 premiers" : `${Math.floor((word.rank - 1) / 500) * 500 + 1} à ${Math.ceil(word.rank / 500) * 500}`) : "Mots et expressions par thème";
  if (sort.by !== "date") return "";
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(word.date).setHours(0, 0, 0, 0)) / 864e5);
  if (days < 1) return "Aujourd’hui";
  if (days < 7) return "Cette semaine";
  const month = new Date(word.date).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return month[0].toUpperCase() + month.slice(1);
}
