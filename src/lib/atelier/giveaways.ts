// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Atelier, AtelierStep } from "./schema";

/**
 * What lets a grammar question be answered without its grammar, found by reading a whole real set
 * (24 Dec 2026): the mistake was always the middle one of three pieces, the gap's verb already stood in the
 * sentence, one small word went with every answer of a point, and a clock stood in for the story.
 */
const AUXILIARY = /^(?:(?:j|l|m|t|s|n|qu)[’'])?(?:ai|as|a|avons|avez|ont|avais|avait|avions|aviez|avaient|aurai|auras|aura|aurons|aurez|auront|suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient|serai|seras|sera|serons|serez|seront)$/iu;
const MOST_PIECES = 12;

/** « a » or « avait » alone: its participle belongs to the same mistake. */
export const loneAuxiliary = (piece: string) => AUXILIARY.test(piece.trim());
/** « confirm ait »: a verb the writer cut from its ending. */
export const wholeForm = (form: string) => form.replace(/(\p{L}{3,}) (ais|ait|aient|ions|iez)$/u, "$1$2");

/** Cuts the right parts of a sentence as finely as its wrong one, so its place tells nothing. An auxiliary keeps its participle. */
export function cutFiner(parts: string[], wrong: number): { parts: string[]; wrong: number } {
  const size = Math.max(2, Math.ceil(parts.join("").trim().split(/\s+/u).length / (MOST_PIECES - 2)));
  const cut = (part: string) => {
    const words = part.match(/\s*\S+\s*/gu) ?? [part], pieces: string[] = [];
    let piece: string[] = [];
    words.forEach((word, index) => {
      piece.push(word);
      const bare = word.trim();
      if (index === words.length - 1 || (piece.length >= size && !AUXILIARY.test(bare)) || /[,;:.!?]$/u.test(bare)) {
        pieces.push(piece.join(""));
        piece = [];
      }
    });
    return pieces;
  };
  const before = parts.slice(0, wrong).flatMap(cut), after = parts.slice(wrong + 1).flatMap(cut);
  // A « ; » or a full stop alone is nothing to press: it joins its neighbour, never the mistake.
  const joined = (list: string[]) => list.reduce<string[]>((done, piece) => (done.length && !/[\p{L}\p{N}]/u.test(piece) ? [...done.slice(0, -1), done[done.length - 1] + piece] : [...done, piece]), []);
  const start = joined(before), end = joined(after);
  if (end.length > 1 && !/[\p{L}\p{N}]/u.test(end[0])) end.splice(0, 2, end[0] + end[1]);
  const all = [...start, parts[wrong], ...end];
  return all.length <= MOST_PIECES ? { parts: all, wrong: start.length } : { parts, wrong };
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
const CUES = ["puis", "ensuite", "encore", "déjà", "soudain", "tout à coup"];
const CLOCK = /\b\d{1,2}\s?h(?:\s?\d{2})?\b/u;

/** The steps to write again, each with its reason. */
export function giveaways(atelier: Pick<Atelier, "points" | "discover" | "play" | "use">): { id: string; text: string }[] {
  const found: { id: string; text: string }[] = [], flag = (step: AtelierStep, text: string) => found.push({ id: step.id, text: `${step.id} : ${text}` });
  const worked = [...atelier.play.steps, ...atelier.use.steps];
  for (const step of worked) {
    const verb = /_{2,}\s*\((?:se\s+|s[’'])?(\p{L}+)(?:er|ir|re|oir)\)/iu.exec(step.text)?.[1];
    if (verb && verb.length >= 3 && plain(step.text.replace(/_{2,}\s*\([^)]*\)/u, "")).match(new RegExp(`(?:^|[^a-z])${plain(verb).slice(0, 6)}`, "u"))) flag(step, "le verbe du trou est déjà dans la phrase, qui donne donc la réponse ; dis le repère avec un autre verbe");
  }
  for (const point of atelier.points) {
    const own = worked.filter((step) => step.point === point.id);
    for (const cue of CUES) {
      const same = own.filter((step) => new RegExp(`(?:^|[^\\p{L}])${cue}(?:[^\\p{L}]|$)`, "iu").test(step.text)), most = Math.max(1, Math.ceil(own.length / 3));
      for (const step of same.slice(most)) flag(step, `« ${cue} » accompagne trop souvent « ${point.label} » : il suffirait de le repérer ; montre-le par la situation`);
    }
  }
  const timed = worked.filter((step) => CLOCK.test(step.text));
  for (const step of timed.slice(Math.max(1, Math.floor(worked.length / 6)))) flag(step, "encore une heure précise : raconte plutôt ce qui a changé entre les deux moments");
  return found.filter((item, index) => found.findIndex((other) => other.id === item.id) === index);
}
