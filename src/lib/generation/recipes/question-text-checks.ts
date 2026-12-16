// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Two code checks on written questions, no AI call (6.5f).
 *
 * 1. `sorting_as_order`: a sorting question whose categories are steps (« D’abord / Ensuite / Enfin »)
 *    is an order question in disguise. The blind order solve and the `order_not_stated` note look only
 *    at order questions, so this one went past both with a wrong key (`h-news-B2` q7 in 6.5f).
 * 2. `name_not_in_document`: a proper name in a stem, option, item or category that the document never
 *    has. « Lina » in `03-09-1` q2 was a made-up person, and the key leaned on her.
 *
 * Both are pure, on plain text, so a replay over stored sets uses the same code as a job.
 */

/** Lower case, no accents, one kind of apostrophe, no punctuation at the ends. */
export function foldText(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[’ʼ`´]/gu, "'")
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
}

const STEP_WORDS = [
  "d'abord",
  "tout d'abord",
  "pour commencer",
  "au debut",
  "au depart",
  "en premier",
  "en premier lieu",
  "premier",
  "premiere",
  "premierement",
  "ensuite",
  "puis",
  "en second lieu",
  "second",
  "seconde",
  "deuxieme",
  "deuxiemement",
  "troisieme",
  "troisiemement",
  "quatrieme",
  "enfin",
  "finalement",
  "pour finir",
  "pour terminer",
  "a la fin",
  "en dernier",
  "en dernier lieu",
  "dernier",
  "derniere",
];
const STEP_NOUNS = "(?:temps|etape|moment|lieu|partie|point)";
const STEP_LABEL = new RegExp(
  `^(?:(?:${STEP_WORDS.join("|")})(?: ${STEP_NOUNS})?|(?:${STEP_NOUNS}|etape|phase) \\d+|\\d+(?:er|re|e|eme)?(?: ${STEP_NOUNS})?)$`,
  "u",
);

/** True when a category label is only a step in a sequence, such as « Ensuite » or « Deuxième étape ». */
export function isStepLabel(label: string) {
  const folded = foldText(label).replace(/^[\s.,;:!?«»"()\-–—]+|[\s.,;:!?«»"()\-–—]+$/gu, "");
  return STEP_LABEL.test(folded);
}

/** The step labels of a sorting question, when two or more of its categories are steps. */
export function stepCategories(labels: string[]) {
  const steps = labels.filter(isStepLabel);
  return steps.length >= 2 ? steps : [];
}

export const SORTING_AS_ORDER_MESSAGE = (steps: string[]) =>
  `Ce classement range dans un ordre : ses catégories (${steps.map((step) => `« ${step.trim()} »`).join(", ")}) sont des étapes. ` +
  "Faites-en une remise en ordre si l’activité la permet, sinon choisissez des catégories qui ne sont pas des étapes.";

/** Words that start with a capital inside a sentence but aren't names on their own. */
const NOT_NAMES = new Set(["monsieur", "madame", "mademoiselle", "m", "mme", "mlle", "dr", "docteur", "maitre", "pr", "professeur"]);

/**
 * Capitalised words that stand inside a sentence: not the first word, nor the first after `.`, `?`,
 * `!`, `:`, `…`, an opening quote or bracket, a dash or a line break. A capital after an apostrophe
 * (« d’Inès ») counts as inside. Words in capitals (« TCF », « CAF ») count too.
 */
export function namesIn(text: string) {
  const names: string[] = [];
  const tokens = text.match(/[\p{L}][\p{L}\p{M}'’-]*|[.?!:…«»"“”()[\]\n—–]/gu) ?? [];
  let start = true;
  for (const token of tokens) {
    if (/^[.?!:…«»"“”()[\]\n—–]$/u.test(token)) {
      // A closing quote or bracket doesn't start a sentence; the rest do.
      if (!/^[»”)\]]$/u.test(token)) start = true;
      continue;
    }
    // « d’Inès », « l’Union »: the name is after the apostrophe, and is never a sentence start.
    const parts = token.split(/['’]/u);
    const word = parts.length > 1 && parts[0].length <= 2 ? parts.slice(1).join("'") : token;
    const elided = word !== token;
    if ((elided || !start) && /^\p{Lu}/u.test(word)) {
      for (const piece of word.split("-")) if (/^\p{Lu}/u.test(piece) && !NOT_NAMES.has(foldText(piece))) names.push(piece);
    }
    start = false;
  }
  return names;
}

/** Small words an acronym skips: « relevé d’identité bancaire » is « RIB ». */
const ACRONYM_SKIPS = new Set(["d", "de", "du", "des", "l", "la", "le", "les", "et", "a", "au", "aux", "en", "pour", "sur"]);

/**
 * Folded words of the document, for the lookup below, plus the initials of every run of 2 to 6
 * words, so an acronym the document spells out (« RIB ») counts as there.
 */
export function documentWords(texts: string[]) {
  const words = new Set<string>();
  for (const text of texts) {
    const list = foldText(text).split(/[^\p{L}\d]+/u).filter(Boolean);
    for (const word of list) words.add(word);
    const content = list.filter((word) => !ACRONYM_SKIPS.has(word));
    for (let at = 0; at < content.length; at += 1) {
      let initials = content[at][0];
      for (let size = 2; size <= 6 && at + size <= content.length; size += 1) {
        initials += content[at + size - 1][0];
        words.add(`acronym:${initials}`);
      }
    }
  }
  return words;
}

/**
 * Whether the document has this name: the same word, any case or accents, or for a long word one that
 * shares all but its ending (« Lyonnais » and « Lyon », « Européens » and « Europe » are other forms).
 */
export function documentHasName(name: string, words: Set<string>) {
  const folded = foldText(name);
  if (words.has(folded)) return true;
  if (name.length >= 2 && name === name.toUpperCase() && words.has(`acronym:${folded}`)) return true;
  if (folded.length < 5) return false;
  const stem = folded.slice(0, Math.max(5, folded.length - 3));
  for (const word of words) if (word.startsWith(stem) || (word.length >= 4 && folded.startsWith(word) && word.length >= folded.length - 4)) return true;
  return false;
}

/** The names in these texts that the document never has, each once. */
export function missingNames(texts: string[], words: Set<string>) {
  const missing = new Map<string, string>();
  for (const text of texts) for (const name of namesIn(text)) if (!documentHasName(name, words)) missing.set(foldText(name), name);
  return [...missing.values()];
}

export const NAME_NOT_IN_DOCUMENT_MESSAGE = (names: string[]) =>
  `Nom absent du document : ${names.map((name) => `« ${name} »`).join(", ")}. Une question ne nomme que des personnes, lieux ou titres que le document contient.`;
