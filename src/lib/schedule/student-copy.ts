// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { stageLabels } from "./engine";
import type { Activity } from "./planner";

/** Presentation only: retain original assignments and launch instructions. */
export function studentActivityCopy(activity: Activity) {
  const pieces = activity.title.split(/\s*·\s*/);
  const staged =
    pieces.length >= 3 && Object.values(stageLabels).includes(pieces[0]);
  const subject = staged ? pieces[2].split(/\s+—\s+/)[0].trim() : "";
  const heading = staged
    ? activity.skill === "grammar"
      ? subject
      : pieces[1].trim()
    : activity.title.trim();
  const context = staged && activity.skill !== "grammar" ? subject : "";
  const objective =
    activity.objective && activity.objective !== heading
      ? activity.objective
      : "";
  return { heading, context, objective };
}

/** "M. Diallo : Bonjour…" — a speaker label of a few words, then the turn. */
const DIALOGUE_LINE = /^([\p{Lu}][\p{L}.'’ -]{0,40}?)\s?:\s+(.+)$/u;
const ABBREVIATIONS = /(?:^|\s)(?:M|Mme|Mlle|MM|Dr|Pr|St|Ste|etc|p\.\s?ex|cf)\.$/u;

/** Sentence paragraphs that never split "M. Diallo" or a dialogue turn. */
export function instructionParagraphs(text: string) {
  return text
    .trim()
    .split(/\n+/)
    .flatMap((line) => {
      if (DIALOGUE_LINE.test(line.trim())) return [line.trim()];
      const out: string[] = [];
      for (const piece of line.split(/(?<=[.!?])\s+(?=[A-ZÀÂÇÉÈÊËÎÏÔÙÛÜ])/u)) {
        if (out.length && ABBREVIATIONS.test(out[out.length - 1]))
          out[out.length - 1] += ` ${piece}`;
        else out.push(piece);
      }
      return out;
    })
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Splits instructions into the task itself and an embedded document (a run of
 * at least two "Speaker : text" lines), so the document can be shown on its own.
 */
export function instructionsWithDocument(text: string) {
  const lines = text.trim().split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const first = lines.findIndex((l) => DIALOGUE_LINE.test(l));
  const turns = first < 0 ? [] : lines.slice(first).filter((l) => DIALOGUE_LINE.test(l));
  if (turns.length < 2)
    return { task: instructionParagraphs(text), turns: [] as { speaker: string; text: string }[] };
  const rest = lines.slice(first).filter((l) => !DIALOGUE_LINE.test(l));
  return {
    task: instructionParagraphs([...lines.slice(0, first), ...rest].join("\n")),
    turns: turns.map((l) => {
      const [, speaker, said] = l.match(DIALOGUE_LINE)!;
      return { speaker: speaker.trim(), text: said.trim() };
    }),
  };
}

export type SaidBy = { speaker: string; /** Who they are and when they wrote, when the text says it. */ about?: string; text: string };
/** « **Chantal, groupe des bénévoles — 8 h 42** »: who wrote, and when, on a line of its own above the message. */
const MESSAGE_HEAD = /^\*{0,2}(\p{Lu}[^*\n:!?]{1,70}?)\s+[—–-]\s+((?:\p{L}+[\s,]+){0,4}\d{1,2}(?:\s?[h:]\s?(?:\d{2})?)?(?:\s?[ap]\.?m\.?)?)\s*\*{0,2}$/u;
/** The text without the marks of a file: they are for the page to show, never to read. */
export const unmarked = (text: string) => text.replace(/\*\*/g, "");

/**
 * A reading text as a conversation, when it is one: messages under their heads, or « Nadia : Bonjour » lines.
 * No word is ever left out: what comes before the first turn is in `lead`, a line without a name goes on with the turn above.
 */
export function conversationIn(text: string): { lead: string[]; turns: SaidBy[] } {
  const lines = text.trim().split(/\n+/).map((line) => line.trim()).filter(Boolean), lead: string[] = [], turns: SaidBy[] = [], none = { lead: [], turns: [] };
  const heads = lines.filter((line) => MESSAGE_HEAD.test(line)).length;
  for (const line of lines) {
    const head = heads >= 2 ? line.match(MESSAGE_HEAD) : null, said = heads >= 2 ? null : unmarked(line).match(DIALOGUE_LINE), last = turns.at(-1);
    if (head) { const [speaker, ...role] = head[1].split(","); turns.push({ speaker: speaker.trim(), about: [role.join(",").trim(), head[2].trim()].filter(Boolean).join(" · "), text: "" }); }
    else if (said) turns.push({ speaker: said[1].trim(), text: said[2].trim() });
    else if (last) last.text = `${last.text}\n${unmarked(line)}`.trim();
    else lead.push(unmarked(line));
  }
  if (turns.length < 2 || turns.some((turn) => !turn.text)) return none;
  // « Lieu : … », « À noter : … » in an article or a notice are not people talking.
  if (!heads && (turns.length < (lines.length - lead.length) / 2 || (turns.length > 2 && new Set(turns.map((turn) => turn.speaker)).size === turns.length))) return none;
  return { lead, turns };
}
