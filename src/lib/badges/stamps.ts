// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { StreakDayState } from "../streak/engine";
import { addDays, localDate, weekday } from "../schedule/planner";

/*
 * « Les petites victoires » (22 Dec 2026): 32 small things, each won once, each a stamp
 * (public/stamps/<id>.avif). Like the badges, they count from the day the game began. The rules are here,
 * without a database; lib/server/game-progress.ts gathers the facts and dates each stamp the day it is won.
 */
export type StampDef = { id: string; name: string; about: string; secret?: boolean };
const stamp = (id: string, name: string, about: string, secret?: true): StampDef => ({ id, name, about, ...(secret && { secret }) });

export const STAMP_GROUPS: { name: string; stamps: StampDef[] }[] = [
  {
    name: "Premières fois",
    stamps: [
      stamp("pousse", "Première pousse", "Un premier mot ajouté"),
      stamp("coeur", "Coup de cœur", "Un premier mot favori"),
      stamp("perroquet", "Le perroquet", "Un premier message au tuteur"),
      stamp("coquillage", "Tout ouïe", "Une première écoute"),
      stamp("journal", "Les nouvelles", "Un premier article lu"),
      stamp("gomme", "Coup de gomme", "Une première erreur vaincue"),
    ],
  },
  {
    name: "Au quotidien",
    stamps: [
      stamp("velo", "Sans les petites roues", "Une activité finie sans aide"),
      stamp("cerises", "Les deux cerises", "Deux activités le même jour"),
      stamp("trefle", "Le trèfle", "Écouter, lire, écrire et parler le même jour"),
      stamp("filet", "Rattrapé !", "Une activité manquée, puis finie"),
      stamp("avion", "Le petit mot", "Une note écrite sur un jour du plan"),
      stamp("cage", "En liberté", "Une séance de français libre"),
      stamp("parapluie", "Le parapluie", "De retour le lendemain d’un jour manqué"),
    ],
  },
  {
    name: "À toute heure",
    stamps: [
      stamp("sandwich", "La pause déjeuner", "Une activité entre midi et 14 h"),
      stamp("croissant", "Le croissant du dimanche", "Une activité un dimanche matin"),
      stamp("escargot", "Courage, c’est lundi", "Une activité un lundi"),
      stamp("souliers", "Vendredi soir", "Une activité un vendredi après 18 h", true),
      stamp("lune", "Avant minuit", "Une activité après 23 h"),
    ],
  },
  {
    name: "Jours de fête",
    stamps: [
      stamp("galette", "La galette", "Étudier le 6 janvier"),
      stamp("crepe", "La Chandeleur", "Étudier le 2 février"),
      stamp("avril", "Poisson d’avril", "Étudier le 1er avril", true),
      stamp("muguet", "Le muguet", "Étudier le 1er mai"),
      stamp("accordeon", "Fête de la musique", "Étudier le 21 juin"),
      stamp("cocarde", "La cocarde", "Étudier le 14 juillet"),
      stamp("reveillon", "Le réveillon", "Étudier le 31 décembre"),
    ],
  },
  {
    name: "Mots curieux",
    stamps: [
      stamp("teckel", "Mot à rallonge", "Ajouter un mot de 15 lettres ou plus", true),
      stamp("oeuf", "L’œuf", "Ajouter un mot avec œ", true),
      stamp("lapin", "Poser un lapin", "Ajouter une expression", true),
      stamp("crayons", "De A à Z", "Avoir un mot pour chaque lettre"),
      stamp("macarons", "Les cinq macarons", "Ajouter cinq mots en un jour"),
      stamp("pomme", "Dans le mille", "Trouver le mot du jour au défi"),
      stamp("baguette", "La baguette", "Ajouter un mot chaque jour pendant une semaine"),
    ],
  },
];
export const ALL_STAMPS = STAMP_GROUPS.flatMap((group) => group.stamps);
export const stampPicture = (id: string) => `/stamps/${id}.avif`;

export type StampFacts = {
  /** The day the game began: nothing before it counts. */
  launch: string;
  /** Every finished activity since then; `day` is the plan's day for it, when it has one. */
  activities: { at: Date; skill: string; helped: boolean; day?: string }[];
  /** Every finished thing that is study: activities, practice, Révision, the défi. */
  study: Date[];
  /** The saved words, whenever they were added. */
  words: { french: string; partOfSpeech?: string | null; favorite: boolean; createdAt: Date }[];
  streak: Record<string, StreakDayState>;
  tutorMessages: number;
  articles: number;
  mistakesBeaten: number;
  freeSessions: number;
  notes: number;
  wordsOfDay: number;
};

const FEASTS: Record<string, string> = { "01-06": "galette", "02-02": "crepe", "04-01": "avril", "05-01": "muguet", "06-21": "accordeon", "07-14": "cocarde", "12-31": "reveillon" };
const SKILLS = ["listening", "reading", "writing", "speaking"];
/** The letter a word is filed under: past its article, without its accent. */
const letterOf = (word: string) =>
  word
    .trim()
    .toLowerCase()
    .replace(/^(?:l['’]|d['’]|s['’]|(?:le|la|les|un|une|des|du|de|se)\s+)/, "")
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .charAt(0);

/** The stamps these facts have won. */
export function stampsWon(facts: StampFacts): Set<string> {
  const won = new Set<string>();
  const add = (id: string, on: boolean) => on && won.add(id);
  const words = facts.words.filter((word) => localDate(word.createdAt) >= facts.launch);

  add("pousse", words.length > 0);
  add("coeur", facts.words.some((word) => word.favorite));
  add("perroquet", facts.tutorMessages > 0);
  add("coquillage", facts.activities.some((activity) => activity.skill === "listening"));
  add("journal", facts.articles > 0);
  add("gomme", facts.mistakesBeaten > 0);

  const byDay = new Map<string, string[]>();
  for (const activity of facts.activities) {
    const day = localDate(activity.at);
    byDay.set(day, [...(byDay.get(day) || []), activity.skill]);
    add("filet", !!activity.day && activity.day >= facts.launch && day > activity.day);
  }
  add("velo", facts.activities.some((activity) => !activity.helped));
  add("cerises", [...byDay.values()].some((skills) => skills.length > 1));
  add("trefle", [...byDay.values()].some((skills) => SKILLS.every((skill) => skills.includes(skill))));
  add("avion", facts.notes > 0);
  add("cage", facts.freeSessions > 0);
  const counted = (state?: StreakDayState) => state === "done" || state === "today-done";
  add("parapluie", Object.keys(facts.streak).some((date) => date >= facts.launch && facts.streak[date] === "missed" && counted(facts.streak[addDays(date, 1)])));

  for (const at of facts.study) {
    const day = localDate(at);
    const hour = at.getHours();
    const name = weekday(day);
    add("sandwich", hour >= 12 && hour < 14);
    add("croissant", name === 7 && hour >= 4 && hour < 12);
    add("escargot", name === 1);
    add("souliers", name === 5 && hour >= 18);
    add("lune", hour >= 23);
    const feast = FEASTS[day.slice(5)];
    if (feast) won.add(feast);
  }

  const added = new Map<string, number>();
  for (const word of words) {
    const day = localDate(word.createdAt);
    added.set(day, (added.get(day) || 0) + 1);
    add("teckel", word.french.split(/[^\p{L}]+/u).some((part) => part.length >= 15));
    add("oeuf", /œ/i.test(word.french));
    add("lapin", /locution|expression/i.test(word.partOfSpeech || ""));
  }
  add("macarons", [...added.values()].some((count) => count >= 5));
  add("baguette", [...added.keys()].some((day) => Array.from({ length: 7 }, (_, index) => addDays(day, index)).every((date) => added.has(date))));
  // The whole collection counts here: it is about what it holds, not about when.
  const letters = new Set(facts.words.map((word) => letterOf(word.french)));
  add("crayons", [..."abcdefghijklmnopqrstuvwxyz"].every((letter) => letters.has(letter)));
  add("pomme", facts.wordsOfDay > 0);
  return won;
}
