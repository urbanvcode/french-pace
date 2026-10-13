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

export function instructionParagraphs(text: string) {
  return text
    .trim()
    .split(/\n+|(?<=[.!?])\s+(?=[A-ZÀÂÇÉÈÊËÎÏÔÙÛÜ])/u)
    .filter(Boolean);
}
