// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Deterministic checks of a trap: a real learner error, fully explained. */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
const words = (text: string) =>
  fold(text).match(/[\p{L}\p{N}]+/gu) || [];

/** Word-level changes between two sentences, as removed → added hunks. */
export function trapChanges(before: string, after: string) {
  const a = words(before),
    b = words(after);
  const lcs = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      lcs[i][j] =
        a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const hunks: { removed: string[]; added: string[] }[] = [];
  let current: { removed: string[]; added: string[] } | null = null;
  let i = 0,
    j = 0;
  const flush = () => {
    if (current) hunks.push(current);
    current = null;
  };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      flush();
      i++;
      j++;
    } else if (j < b.length && (i === a.length || lcs[i][j + 1] >= lcs[i + 1][j])) {
      (current ??= { removed: [], added: [] }).added.push(b[j++]);
    } else {
      (current ??= { removed: [], added: [] }).removed.push(a[i++]);
    }
  }
  flush();
  return hunks;
}

const INSTRUCTION =
  /^(?:transpos|transform|reecri|mett|mets|complet|conjugu|remplac|choisi|ecri|traduis|tradui|indiqu|soulign)\p{L}*\b/u;

/** « Choisir X : « Je pars parce qu’il soit tard. » » → the quoted learner sentence. */
export function trapSentence(before: string) {
  // Only « instruction : « sentence » »; a quoted gloss after the sentence
  // (« … (pour dire « … ») ») is not the learner's error.
  const match = before.trim().match(/^[^«»]*:\s*«\s*([^«»]+?)\s*»\s*\.?$/);
  return match && words(match[1]).length >= 3 ? match[1] : before;
}
/** Returns a repairable message, or null when the trap is usable. */
export function trapIssue(
  trap: { before: string; after: { text: string }; why: string },
  path: string,
) {
  const before = fold(trap.before).trim();
  if (/[→«»]|->/.test(trap.before))
    return `${path}.before : uniquement la phrase fautive complète telle qu’un apprenant l’écrirait, sans flèche, guillemets ni consigne (par exemple « Les factures que nous avons reçu sont là. »).`;
  if (INSTRUCTION.test(before) || /\bcette phrase\b/.test(before))
    return `${path}.before : une consigne n’est pas une erreur. Donnez la phrase fautive qu’un apprenant écrirait réellement.`;
  const hunks = trapChanges(trap.before, trap.after.text);
  if (!hunks.length)
    return `${path} : une correction doit modifier une vraie erreur.`;
  if (hunks.length > 3)
    return `${path} : un piège isole une ou deux erreurs; cette correction change ${hunks.length} passages.`;
  const why = ` ${words(trap.why).join(" ")} `;
  // An ending change on the same word (oublié → oubliées) is explained in
  // grammatical terms; only a different word must be named.
  const inflection = (hunk: { removed: string[]; added: string[] }) =>
    hunk.removed.length === hunk.added.length &&
    hunk.removed.every((word, i) => {
      const other = hunk.added[i];
      let shared = 0;
      while (shared < word.length && word[shared] === other[shared]) shared++;
      return shared >= 2 && Math.min(word.length, other.length) >= 4;
    });
  // With one change the explanation is about it; with several, each is named
  // so a second error cannot go unexplained.
  if (hunks.length === 1) return null;
  const unexplained = hunks.filter(
    (hunk) =>
      !inflection(hunk) &&
      ![...hunk.removed, ...hunk.added].some((word) => why.includes(` ${word} `)),
  );
  if (unexplained.length)
    return `${path}.why : expliquez aussi ${unexplained
      .map(
        (hunk) =>
          `« ${hunk.removed.join(" ") || "∅"} → ${hunk.added.join(" ") || "∅"} »`,
      )
      .join(", ")}; chaque changement entre l’erreur et la correction est justifié.`;
  return null;
}
