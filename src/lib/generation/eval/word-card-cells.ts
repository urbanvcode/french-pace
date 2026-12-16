// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { createHash } from "node:crypto";
import { normalizeWord } from "@/lib/vocabulary";

/**
 * The cells of the word card live run: real requests from the learner's queue history. The
 * order is a hash of the word, so the same history always gives the same cells. `tune` is what
 * the prompts were tuned on. `gate` is held back: nothing was changed after reading it, and if
 * something is, it has to be said. `edge` is a few hard shapes the history may not hold. `held`
 * (V.2) comes after them in the same order, and V.1 never ran it.
 */
export type WordCardCell = {
  id: string;
  set: "tune" | "gate" | "edge" | "held";
  input: { query: string; partOfSpeech?: string; contextSentence?: string; contextSentenceEnglish?: string; tags?: string[] };
};

const TUNE = 12;
const GATE = 30;
const HELD = 30;

const edge: WordCardCell["input"][] = [
  { query: "grâce à" },
  { query: "bien que", contextSentence: "Il est venu bien que la route soit longue." },
  { query: "se souvenir" },
  { query: "souviens", contextSentence: "Je me souviens de ce jour." },
  { query: "boujour" },
  { query: "doit", contextSentence: "Elle doit partir tôt." },
  { query: "avocat", contextSentence: "Ils ont consulté un avocat pour le contrat." },
  { query: "tirer parti" },
  { query: "heureuses" },
  { query: "lorsque", contextSentence: "Elle était encore là lorsque les autres sont partis." },
];

export const hashOf = (text: string) => createHash("sha1").update(text).digest("hex");

/** The series run's requests: themes and focuses a learner would pick. Not used for tuning. */
export const seriesCells = [
  { id: "series/cuisine", input: { count: 4, theme: "la cuisine de tous les jours", focus: "nouns" } },
  { id: "series/transports", input: { count: 4, theme: "prendre les transports en commun", focus: "verbs" } },
  { id: "series/sante", input: { count: 4, theme: "chez le médecin", focus: null } },
  { id: "series/travail", input: { count: 5, theme: "une réunion au travail", focus: "expressions" } },
  { id: "series/meteo", input: { count: 3, theme: "parler du temps qu'il fait", focus: "adjectives" } },
  { id: "series/libre", input: { count: 4, theme: "", focus: "balanced" } },
];

export function wordCardCells(history: string[]): WordCardCell[] {
  const requests = new Map<string, WordCardCell["input"]>();
  for (const json of history) {
    try {
      const raw = JSON.parse(json) as Record<string, unknown>;
      if (typeof raw.query !== "string" || !raw.query.trim()) continue;
      const input: WordCardCell["input"] = { query: raw.query };
      if (typeof raw.partOfSpeech === "string") input.partOfSpeech = raw.partOfSpeech;
      if (typeof raw.contextSentence === "string" && raw.contextSentence.trim()) input.contextSentence = raw.contextSentence;
      if (typeof raw.contextSentenceEnglish === "string" && raw.contextSentenceEnglish.trim()) input.contextSentenceEnglish = raw.contextSentenceEnglish;
      requests.set(normalizeWord(raw.query), input);
    } catch {
      /* Not a request we can replay. */
    }
  }
  const ordered = [...requests.values()].sort((a, b) => hashOf(normalizeWord(a.query)).localeCompare(hashOf(normalizeWord(b.query))));
  const cell = (set: WordCardCell["set"]) => (input: WordCardCell["input"]): WordCardCell => ({ id: `${set}/${input.query}`, set, input });
  return [
    ...ordered.slice(0, TUNE).map(cell("tune")),
    ...ordered.slice(TUNE, TUNE + GATE).map(cell("gate")),
    ...edge.map(cell("edge")),
    ...ordered.slice(TUNE + GATE, TUNE + GATE + HELD).map(cell("held")),
  ];
}
