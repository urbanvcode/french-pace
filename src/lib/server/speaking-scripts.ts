// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { turnDeadline } from "@/lib/ai/client";
import { classifyGenerationError } from "@/lib/ai/telemetry";
import { speakingPlanOf, type SpeakingInput } from "@/lib/generation/recipes/speaking";
import { speakingLineLength, speakingTaskSpec } from "@/lib/schedule/speaking-task";
import { writeSpeakingScript, type SpeakingScript, type SpeakingScriptRequest } from "@/lib/spoken-script/speaking";
import { writeScript } from "./script-writer";

const TOTAL_MS = 7 * 60_000, TURN_MS = 4 * 60_000;

export function speakingScriptRequest(input: SpeakingInput): SpeakingScriptRequest {
  const spec = speakingPlanOf(input), task = speakingTaskSpec({ exam: input.exam, task: input.task }), size = speakingLineLength({ exam: input.exam, task: input.task }, input.level);
  // The day's subject alone: the plan's lesson notes and grammar pull a script back to a lesson.
  const mission = (() => {
    try {
      const { title, brief } = JSON.parse(input.mission ?? "null") as { title?: string; brief?: { theme?: string; mission?: { topic?: string; situation?: string; task?: string; twist?: string } } };
      return JSON.stringify({ title, theme: brief?.theme, topic: brief?.mission?.topic, situation: brief?.mission?.situation, task: brief?.mission?.task, imprévu: brief?.mission?.twist });
    } catch { return input.mission?.slice(0, 2000); }
  })();
  return {
    level: input.level,
    task: { exam: spec.exam, id: spec.id, label: `${spec.examLabel}, ${spec.label}`, genre: task.genre, mode: spec.mode },
    size: { min: size.min, max: size.max, target: size.target, developed: size.developed, moments: spec.moments },
    ...(input.topic ? { topic: input.topic } : {}),
    ...(mission ? { mission } : {}),
    ...(input.sources ? { sources: input.sources } : {}),
    words: input.words ?? [],
    avoid: (input.recent ?? []).map(({ title, situation }) => `${title}${situation ? ` : ${situation.slice(0, 160)}` : ""}`),
    ...(input.learnerAddress ? { address: input.learnerAddress } : {}),
  };
}

/** The exchange of a speaking activity, or null when it couldn't be written: the recipe then does it all itself. */
export async function speakingScriptOf(input: SpeakingInput): Promise<SpeakingScript | null> {
  const total = turnDeadline(TOTAL_MS);
  try {
    return await writeSpeakingScript(speakingScriptRequest(input), (prompt) => writeScript("speaking", prompt, { deadlines: [total, turnDeadline(TURN_MS)] }));
  } catch (error) {
    if (classifyGenerationError(error) === "cancelled") throw error;
    return null;
  }
}
