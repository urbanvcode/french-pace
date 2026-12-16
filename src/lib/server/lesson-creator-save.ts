// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../db";
import { writingBounds, type GeneratedWriting } from "../generated-content";
import {
  coachPackOf,
  speakingTimings,
  type GeneratedOpeningPractice,
  type GeneratedSpeakingCore,
} from "../generated-speaking";

/**
 * The records the creator writes, in one place. The old routes, the new recipes' adapters
 * (`lesson-creator-adapters.ts`) and the MCP server all save through these, so a writing prompt
 * or a speaking lesson is the same row whichever way it was made.
 */

/** What a writing prompt keeps of a generated exercise. `GeneratedWriting` has more than the row needs. */
export type SavedWriting = Pick<GeneratedWriting, "titleFrench" | "instructionsFrench" | "instructionsEnglish" | "level" | "tags">;

export function saveGeneratedWriting({
  exam,
  task,
  lessonId,
  result,
}: {
  exam: string;
  task: string;
  lessonId?: string | null;
  result: SavedWriting;
}) {
  const bounds = writingBounds(exam, task);
  return db.writingPrompt.create({
    data: {
      lessonId: lessonId || undefined,
      promptType: task,
      title: result.titleFrench,
      instructions: result.instructionsFrench,
      englishInstructions: result.instructionsEnglish,
      examType: exam,
      minWords: bounds.min,
      maxWords: bounds.max,
      suggestedWords: bounds.suggested,
      targetCefr: result.level,
      tagsJson: JSON.stringify(result.tags),
      generated: true,
    },
  });
}

/**
 * The exam fixes the times, so what the model wrote for them is replaced, on `result` itself: a
 * pasted complete reply is both the lesson and its opening, and the old route showed and stored
 * the replaced times in both. Returns the lesson as saved.
 */
export async function saveGeneratedSpeaking({
  exam,
  task,
  lessonId,
  result,
  openingPractice,
}: {
  exam: string;
  task: string;
  lessonId?: string | null;
  result: GeneratedSpeakingCore;
  openingPractice?: GeneratedOpeningPractice | Partial<GeneratedOpeningPractice>;
}) {
  const [prepMinutes, speakMinutes] = speakingTimings(exam, task);
  result.prepMinutes = prepMinutes;
  result.speakMinutes = speakMinutes;
  const lesson = result;
  const saved = await db.speakingPrompt.create({
    data: {
      lessonId: lessonId || null,
      promptType: `${exam}_${task}`,
      title: lesson.title,
      scenario: lesson.context ? `${lesson.context}\n\n${lesson.scenario}` : lesson.scenario,
      targetCefr: lesson.level,
      prepMinutes,
      speakMinutes,
      tipsJson: JSON.stringify({ ...coachPackOf(lesson), ...(openingPractice ?? {}) }),
      generated: true,
    },
  });
  return { saved, lesson };
}

/** The opening the old path asks for after the lesson is saved, added to what is stored. */
export function saveOpeningPractice(id: string, lesson: GeneratedSpeakingCore, openingPractice: GeneratedOpeningPractice) {
  return db.speakingPrompt.update({
    where: { id },
    data: { tipsJson: JSON.stringify({ ...coachPackOf(lesson), ...openingPractice }) },
  });
}
