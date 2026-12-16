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
