// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { analysisSchema } from "./schemas";

/**
 * Rows a link lesson's enrichment parts (7.4) get back from a model, cleaned one at a time. No
 * database and no model call, so screens, recipes and tests can all use it.
 *
 * Rules every function here follows:
 * - A row is normalised when the fix is known (a spelling of an enum, a number written as text) and
 *   dropped when it isn't. It never changes another row, and it never moves a row to a new place.
 * - French comes from the source, never from the model. A translation attaches to a sentence by its
 *   number, and a word or connector counts only if the source really holds it.
 * - Every change is returned as a note, so nothing disappears without being reported.
 */

export type RowNote = {
  code: string;
  /** What the note is about: a sentence id, a row's text or an index. */
  path: string;
  message: string;
};

export type SourceSentence = { id: string; text: string };

// ---------- matching text in the source ----------

/** Keeps each character's place, so a position found in the folded text is one in the source. */
export const foldFrench = (value: string) =>
  value
    .normalize("NFC")
    .toLocaleLowerCase("fr")
    .replace(/[’ʼ‘`´]/gu, "'")
    .replace(/[   ]/gu, " ")
    .replace(/[‑–—]/gu, "-");

const collapse = (value: string) => value.normalize("NFC").replace(/\s+/gu, " ").trim();
const isWordChar = (char: string | undefined) => !!char && /[\p{L}\p{N}]/u.test(char);

/**
 * Where `needle` stands in `haystack` as whole words, or -1. Case, apostrophe and space variants
 * may differ; the letters may not, and part of a longer word doesn't count.
 */
export function findWords(needle: string, haystack: string, from = 0) {
  const wanted = foldFrench(collapse(needle)).replace(/^[\s«»"'(\[]+/u, "").replace(/[\s.,;:!?…«»"')\]]+$/u, "");
  if (!wanted) return -1;
  const source = foldFrench(collapse(haystack));
  for (let at = source.indexOf(wanted, from); at >= 0; at = source.indexOf(wanted, at + 1)) {
    const end = at + wanted.length;
    if (isWordChar(source[at - 1]) && isWordChar(wanted[0])) continue;
    if (isWordChar(source[end]) && isWordChar(wanted.at(-1))) continue;
    return at;
  }
  return -1;
}

/** The sentence of a longer passage that holds `at`, as written. A source row may be a paragraph. */
export function sentenceAround(passage: string, form: string) {
  const text = collapse(passage);
  const pieces = text.match(/[^.!?…]+(?:[.!?…]+["»”)\]]*|$)\s*/gu) ?? [text];
  const found = pieces.map((piece) => piece.trim()).find((piece) => piece && findWords(form, piece) >= 0);
  return found ?? text;
}

// ---------- batching ----------

/** Consecutive groups under both limits. A single item over the character limit is its own group. */
export function batchesOf<T>(items: readonly T[], size: (item: T) => number, maxItems: number, maxChars: number): T[][] {
  const batches: T[][] = [];
  let current: T[] = [];
  let chars = 0;
  for (const item of items) {
    const weight = size(item);
    if (current.length && (current.length >= maxItems || chars + weight > maxChars)) {
      batches.push(current);
      current = [];
      chars = 0;
    }
    current.push(item);
    chars += weight;
  }
  if (current.length) batches.push(current);
  return batches;
}

// ---------- translations ----------

export type TranslationDefect = { code: string; message: string };

/** Words only: dates and figures read the same in both languages, so they say nothing about a copy. */
const tokens = (value: string) => foldFrench(value).match(/\p{L}+/gu) ?? [];

/**
 * What is wrong with one translation of one sentence, or null. These are the faults a model makes
 * that code can see without reading: nothing came back, French came back, or the length is far
 * from any translation of that sentence.
 */
export function translationFault(french: string, english: string, { allowCopy = false }: { allowCopy?: boolean } = {}): TranslationDefect | null {
  const text = collapse(english);
  if (!text) return { code: "translation_empty", message: "La traduction est vide." };
  if (/^[\s\p{P}\p{S}]*$/u.test(text) && /[\p{L}\p{N}]/u.test(french))
    return { code: "translation_empty", message: "La traduction ne contient aucun mot." };
  const source = tokens(french);
  const target = tokens(text);
  if (!allowCopy && source.length >= 4) {
    const known = new Set(source);
    const shared = target.filter((word) => known.has(word)).length;
    if (target.length && shared / target.length >= 0.75)
      return { code: "translation_copied", message: "La traduction recopie le français au lieu de le traduire." };
  }
  const base = collapse(french).length;
  if (base >= 20 && (text.length < base * 0.25 || text.length > base * 4))
    return {
      code: "translation_length",
      message: `La traduction (${text.length} caractères) est très éloignée de la phrase (${base} caractères).`,
    };
  return null;
}

export type TranslationReading = {
  /** English by position (0-based) in the batch that was asked. */
  english: Map<number, string>;
  /** A position with no usable row, and why. A row is never moved to fill it. */
  missing: Map<number, TranslationDefect>;
  /** Rows that name no sentence of the batch. Reported and ignored. */
  stray: RowNote[];
};

const asIndex = (value: unknown) => {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^\s*\d+\s*$/u.test(value)) return Number(value);
  return null;
};

/**
 * One model reply, read against the `count` sentences it was asked about, numbered 1 to `count`.
 * Row by row: a row naming no sentence is ignored, two different rows for one sentence leave it
 * unanswered, an empty row leaves it unanswered. Nothing shifts, so row 4 stays sentence 4 whatever
 * happened to rows 2 and 3.
 */
export function readTranslationReply(parsed: unknown, count: number): TranslationReading {
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as { translations?: unknown } | null)?.translations)
      ? (parsed as { translations: unknown[] }).translations
      : null;
  const reading: TranslationReading = { english: new Map(), missing: new Map(), stray: [] };
  if (!list) {
    for (let i = 0; i < count; i++)
      reading.missing.set(i, { code: "translation_reply", message: "La réponse n’est pas une liste de traductions." });
    return reading;
  }
  const rows = new Map<number, string[]>();
  list.forEach((row, at) => {
    const index = asIndex((row as { index?: unknown } | null)?.index);
    const english = (row as { english?: unknown } | null)?.english;
    if (index === null || index < 1 || index > count) {
      reading.stray.push({
        code: "row_out_of_range",
        path: String((row as { index?: unknown } | null)?.index ?? `#${at + 1}`),
        message: `Une ligne porte le numéro « ${String((row as { index?: unknown } | null)?.index ?? "aucun")} », hors des ${count} phrases demandées : ignorée.`,
      });
      return;
    }
    rows.set(index - 1, [...(rows.get(index - 1) ?? []), typeof english === "string" ? english : ""]);
  });
  for (let i = 0; i < count; i++) {
    const got = rows.get(i);
    if (!got) {
      reading.missing.set(i, { code: "translation_missing", message: "Aucune traduction n’est revenue pour cette phrase." });
      continue;
    }
    const texts = [...new Set(got.map((value) => collapse(value)).filter(Boolean))];
    if (texts.length > 1) {
      reading.missing.set(i, {
        code: "translation_duplicate",
        message: `Deux traductions différentes sont revenues avec le numéro ${i + 1} : aucune n’est gardée.`,
      });
      continue;
    }
    if (!texts.length) {
      reading.missing.set(i, { code: "translation_empty", message: "La traduction est vide." });
      continue;
    }
    reading.english.set(i, texts[0]);
  }
  return reading;
}

// ---------- vocabulary ----------

const levels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
const text = (value: unknown) => (typeof value === "string" ? collapse(value) : "");
const optional = (value: unknown, max: number) => {
  const clean = text(value);
  return clean ? clean.slice(0, max) : undefined;
};

const normalizedLevel = (value: unknown) => {
  const clean = text(value).toUpperCase().replace(/\s+/gu, "");
  return levels.find((level) => level === clean) ?? null;
};

export type VocabularyRow = {
  french: string;
  english: string;
  definitionFrench?: string;
  grammarFrench?: string;
  partOfSpeech: string;
  cefrLevel: (typeof levels)[number];
  contextSentence: string;
  notes: string;
};

/**
 * The words a model chose from `sentences`, kept only when the source holds them. The model gives
 * the sentence number and the form as written there; the context sentence is then taken from the
 * source and never from the model. A number that is wrong but whose form is in another sentence of
 * the batch is corrected, and said so. A word that appears nowhere is dropped.
 */
export function cleanVocabularyRows(raw: unknown, sentences: readonly SourceSentence[], level: string) {
  const rows: VocabularyRow[] = [];
  const notes: RowNote[] = [];
  const seen = new Set<string>();
  const fallback = normalizedLevel(level) ?? "B1";
  const list = Array.isArray(raw) ? raw : [];
  if (!Array.isArray(raw)) notes.push({ code: "reply_not_a_list", path: "", message: "La liste de vocabulaire n’est pas une liste." });
  list.forEach((entry, at) => {
    const row = (entry ?? {}) as Record<string, unknown>;
    const french = text(row.french).slice(0, 200);
    const drop = (code: string, message: string) => notes.push({ code, path: french || `#${at + 1}`, message });
    if (!french) return drop("word_empty", "Un mot sans texte est ignoré.");
    const english = text(row.english).slice(0, 500);
    if (!english) return drop("word_no_english", `« ${french} » n’a pas de traduction : ignoré.`);
    const partOfSpeech = text(row.partOfSpeech).toLowerCase().slice(0, 60);
    if (!partOfSpeech) return drop("word_no_class", `« ${french} » n’a pas de catégorie grammaticale : ignoré.`);
    let form = text(row.form) || french;
    const index = asIndex(row.sentence);
    let sentence = index !== null && index >= 1 && index <= sentences.length ? sentences[index - 1] : null;
    if (!sentence || findWords(form, sentence.text) < 0) {
      // The number was wrong or missing. The text decides, so the word still points at the source.
      const byForm = sentences.find((candidate) => findWords(form, candidate.text) >= 0);
      const byWord = byForm ? undefined : sentences.find((candidate) => findWords(french, candidate.text) >= 0);
      const found = byForm ?? byWord;
      if (!found) return drop("word_not_in_text", `« ${form} » ne figure pas dans le texte source : mot ignoré.`);
      if (byWord) form = french;
      sentence = found;
      notes.push({ code: "word_sentence_corrected", path: french, message: `« ${french} » : le numéro de phrase était ${index === null ? "absent" : "faux"} ; la phrase qui contient « ${form} » est utilisée.` });
    }
    const key = foldFrench(french).replace(/^(?:l'|le |la |les |un |une |des |se |s')/u, "");
    if (seen.has(key)) return drop("word_duplicate", `« ${french} » est déjà dans la liste : doublon ignoré.`);
    seen.add(key);
    const cefrLevel = normalizedLevel(row.cefrLevel);
    if (!cefrLevel) notes.push({ code: "word_level_defaulted", path: french, message: `« ${french} » : niveau « ${text(row.cefrLevel) || "absent"} » inconnu, niveau de la leçon utilisé.` });
    rows.push({
      french,
      english,
      ...(optional(row.definitionFrench, 2000) ? { definitionFrench: optional(row.definitionFrench, 2000) } : {}),
      ...(optional(row.grammarFrench, 2000) ? { grammarFrench: optional(row.grammarFrench, 2000) } : {}),
      partOfSpeech,
      cefrLevel: cefrLevel ?? fallback,
      contextSentence: sentenceAround(sentence.text, form).slice(0, 4000),
      notes: text(row.notes).slice(0, 4000),
    });
  });
  return { rows, notes };
}

// ---------- connectors ----------

const categoryAliases: Record<string, string> = {
  cause: "cause",
  causalite: "cause",
  causal: "cause",
  reason: "cause",
  consequence: "consequence",
  consequences: "consequence",
  result: "consequence",
  conclusion: "consequence",
  opposition: "opposition",
  contraste: "opposition",
  contrast: "opposition",
  restriction: "opposition",
  concession: "concession",
  condition: "condition",
  hypothese: "condition",
  but: "but",
  objectif: "but",
  purpose: "but",
  goal: "but",
  finalite: "but",
  addition: "addition",
  ajout: "addition",
  adjonction: "addition",
  cumul: "addition",
};

const registerAliases: Record<string, string> = {
  familier: "familier",
  familiar: "familier",
  informel: "familier",
  informal: "familier",
  courant: "courant",
  standard: "courant",
  neutre: "courant",
  neutral: "courant",
  common: "courant",
  soutenu: "soutenu",
  formel: "soutenu",
  formal: "soutenu",
  litteraire: "soutenu",
  literary: "soutenu",
};

const plain = (value: unknown) =>
  text(value)
    .toLocaleLowerCase("fr")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z]/gu, "");

export type ConnectorRow = { connector: string; category: string; explanation: string; register: string };

/** A connector, or the two halves of one such as « non seulement … mais aussi », found in order. */
function connectorInText(connector: string, source: string) {
  const pieces = connector.split(/\s*(?:…|\.{3}|\+)\s*/u).filter(Boolean);
  let from = 0;
  const folded = foldFrench(collapse(source));
  for (const piece of pieces) {
    const at = findWords(piece, folded.slice(from));
    if (at < 0) return false;
    from += at + foldFrench(collapse(piece)).length;
  }
  return pieces.length > 0;
}

/**
 * Connectors from a model, one at a time. A spelling of a category or register that means one of
 * ours becomes ours; one that doesn't (« temps » is not a category here) drops that row alone.
 * With `source`, a connector the text never contains is dropped. Without it only the shape is checked.
 */
export function cleanConnectorRows(raw: unknown, source?: string) {
  const rows: ConnectorRow[] = [];
  const notes: RowNote[] = [];
  const seen = new Set<string>();
  const list = Array.isArray(raw) ? raw : [];
  if (!Array.isArray(raw)) notes.push({ code: "reply_not_a_list", path: "", message: "La liste de connecteurs n’est pas une liste." });
  list.forEach((entry, at) => {
    const row = (entry ?? {}) as Record<string, unknown>;
    const connector = text(row.connector).replace(/^[\s«"'(]+|[\s»"'),.;:!?]+$/gu, "").slice(0, 200);
    const drop = (code: string, message: string) => notes.push({ code, path: connector || `#${at + 1}`, message });
    if (!connector) return drop("connector_empty", "Un connecteur sans texte est ignoré.");
    const category = categoryAliases[plain(row.category)];
    if (!category) return drop("connector_category", `« ${connector} » : la catégorie « ${text(row.category) || "absente"} » n’existe pas ici : ligne ignorée.`);
    const register = registerAliases[plain(row.register)];
    if (!register) return drop("connector_register", `« ${connector} » : le registre « ${text(row.register) || "absent"} » est inconnu : ligne ignorée.`);
    const explanation = text(row.explanation).slice(0, 2000);
    if (!explanation) return drop("connector_no_explanation", `« ${connector} » n’a pas d’explication : ligne ignorée.`);
    if (source !== undefined && !connectorInText(connector, source))
      return drop("connector_not_in_text", `« ${connector} » ne figure pas dans le texte source : connecteur ignoré.`);
    const key = foldFrench(connector);
    if (seen.has(key)) return drop("connector_duplicate", `« ${connector} » est déjà dans la liste : doublon ignoré.`);
    seen.add(key);
    if (text(row.category).toLowerCase() !== category)
      notes.push({ code: "connector_category_normalised", path: connector, message: `« ${connector} » : catégorie « ${text(row.category)} » comprise comme « ${category} ».` });
    rows.push({ connector, category, explanation, register });
  });
  return { rows, notes };
}

// ---------- a whole old-style analysis ----------

/**
 * An analysis whose vocabulary and connector rows are cleaned one by one, so a bad row can't take the
 * rest of the analysis with it. The source check needs the lesson, so it runs only when `source` is
 * given. Used by the part-by-part path; the all-or-nothing path keeps its own rules.
 */
export function cleanAnalysisRows(input: unknown, source?: { text: string; sentences?: SourceSentence[]; level?: string }) {
  if (!input || typeof input !== "object") return input;
  const value = { ...(input as Record<string, unknown>) };
  if (Array.isArray(value.connectors)) value.connectors = cleanConnectorRows(value.connectors, source?.text).rows;
  if (Array.isArray(value.vocabularies) && source?.sentences)
    value.vocabularies = cleanVocabularyRows(value.vocabularies, source.sentences, source.level ?? "B1").rows;
  else if (Array.isArray(value.vocabularies))
    value.vocabularies = value.vocabularies.filter((row) => analysisSchema.shape.vocabularies.element.safeParse(row).success);
  return value;
}
