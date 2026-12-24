// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { gradeMove, moveKey, type AtelierProgress } from "./engine";
import type { Atelier } from "./schema";

const ARTICLE = /^(?:(?:les|la|le|une|un|des|du)\s+|l[’'])/iu;
/** The article just before a gap, when it is the last word there. */
const BEFORE = /(^|[\s(«“])(les|la|le|une|un|des|du)(\s+)(?=_{2,})|(^|[\s(«“])(l[’'])(?=_{2,})/iu;
const bare = (word: string) => word.trim().replace(ARTICLE, "").trim();
const keyOf = (word: string) => bare(word).toLocaleLowerCase("fr");

/**
 * Vocabulary gaps where every word is offered once (the user, 24 Dec 2026). « encore une ___ » beside
 * « mission » and « une mission » gave the gender away and marked the right word wrong. An article that
 * is the learned word's own goes into the gap, and the words are offered as they are learned. Where the
 * sentence needs another word there (« cette ___ », « la ___ »), every choice stands without its article.
 */
export function fairGaps(atelier: Atelier): Atelier {
  if (atelier.skill !== "vocabulary") return atelier;
  const learned = new Map<string, string>();
  const words = [...atelier.points.map((point) => point.label), ...(atelier.use.bank ?? []), ...atelier.use.steps.flatMap((step) => step.moves.flatMap((move) => (move.kind === "type" ? [...move.choices, move.answer] : [])))];
  for (const word of words) if (ARTICLE.test(word.trim()) && !learned.has(keyOf(word))) learned.set(keyOf(word), word.trim());
  const once = (list: string[], show: (word: string) => string) => [...new Map(list.map((word) => [keyOf(word), show(word)] as const)).values()];
  const steps = atelier.use.steps.map((step) => {
    const [move] = step.moves;
    if (step.moves.length !== 1 || move.kind !== "type") return step;
    const own = learned.get(keyOf(move.answer)) ?? move.answer.trim();
    const full = (word: string) => learned.get(keyOf(word)) ?? word.trim();
    let text = step.text, answer = move.answer.trim();
    if (ARTICLE.test(answer)) {
      // « la mission » where « une mission » was learned: the article belongs to the sentence.
      if (answer.toLocaleLowerCase("fr") !== own.toLocaleLowerCase("fr")) {
        const article = answer.slice(0, answer.length - bare(answer).length);
        text = text.replace(/_{2,}/u, (gap) => article + gap);
        answer = bare(answer);
      }
    } else if (ARTICLE.test(own)) {
      const found = BEFORE.exec(text);
      const article = (found?.[2] ?? found?.[5] ?? "").toLocaleLowerCase("fr");
      if (found && own.toLocaleLowerCase("fr").startsWith(article) && own.length - bare(own).length === article.length + (found[3] ? 1 : 0)) {
        text = text.replace(BEFORE, (_whole, a?: string, _b?: string, _c?: string, d?: string) => a ?? d ?? "");
        answer = own;
      }
    }
    // Nothing to put right: the words were already offered one way, each once.
    const choices = ARTICLE.test(answer) || !ARTICLE.test(own) ? once(move.choices, full) : once(move.choices, bare);
    return { ...step, text, moves: [{ ...move, answer, choices, accepted: [...new Set([answer, ...move.accepted])].slice(0, 8) }] };
  });
  return { ...atelier, use: { ...atelier.use, steps } };
}

/** A right word once marked wrong for its article only is right. Nothing is ever taken back. */
export function fairProgress(atelier: Atelier, progress: AtelierProgress): AtelierProgress {
  if (atelier.skill !== "vocabulary") return progress;
  let answers = progress.answers;
  for (const step of atelier.use.steps)
    step.moves.forEach((move, index) => {
      const key = moveKey(step.id, index), given = answers[key];
      if (move.kind !== "type" || !given || given.right) return;
      if (keyOf(given.answer) === keyOf(move.answer) || gradeMove(move, given.answer).right) answers = { ...answers, [key]: { ...given, answer: move.answer, right: true } };
    });
  return answers === progress.answers ? progress : { ...progress, answers };
}
