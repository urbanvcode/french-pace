// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import type { Provider } from "../ai/client";
import {
  activityAudioChoice,
  type ActivityAudioChoice,
  type LessonAudioVersion,
} from "../activity-audio-versions";
import { PREMIUM_SCRIPT_LIMITS } from "../audio/config";
import {
  LESSON_NARRATOR_GENDERS,
  lessonAudioExercise,
  lessonSpokenLines,
  type LessonNarratorGender,
} from "../audio/lesson-script";
import { audioProvider } from "../audio/registry";
import {
  audioVersionResumeState,
  deleteAudioVersion,
  listAudioVersions,
  quoteAudioVersion,
  startAudioVersion,
  type AudioVersionSource,
} from "./activity-audio-versions";

export type LessonForAudio = {
  id: string;
  title: string;
  sourceType: string;
  analysisStatus: string;
  sentences: { frenchText: string }[];
};

/** Why this lesson can't get a voice right now. Nothing is priced or saved when there is one. */
export function lessonAudioBlocker(lesson: LessonForAudio): string | null {
  if (lesson.sourceType === "generated-reading-exam")
    return "Un examen de lecture ne se lit pas à voix haute.";
  // The analysis can rewrite the sentences, and a voice belongs to the exact text it read.
  if (lesson.analysisStatus !== "ready" && lesson.analysisStatus !== "partial")
    return "Attendez que la leçon soit prête pour lui donner une voix.";
  if (!lessonSpokenLines(lesson.sentences).length)
    return "Cette leçon n’a pas de texte à lire.";
  return null;
}

export const lessonSource = (lesson: LessonForAudio): AudioVersionSource => ({
  owner: { kind: "lesson", id: lesson.id },
  // The narrator's gender is part of a script, so a voice of either stays readable.
  scripts: LESSON_NARRATOR_GENDERS.map((gender) =>
    lessonAudioExercise(lesson, gender),
  ),
  options: [],
  purpose: "lesson-text",
});

export const listLessonAudio = async (lesson: LessonForAudio) =>
  (await listAudioVersions(lessonSource(lesson))) as LessonAudioVersion[];

export async function quoteLessonAudio(
  lesson: LessonForAudio,
  input: ActivityAudioChoice,
  options: {
    narrator?: LessonNarratorGender;
    client?: ElevenLabsClient;
    provider?: Provider;
    generator?: (provider: Provider, prompt: string) => Promise<string>;
  } = {},
) {
  const blocker = lessonAudioBlocker(lesson);
  if (blocker) throw new Error(blocker);
  const choice = activityAudioChoice.parse(input);
  const exercise = lessonAudioExercise(lesson, options.narrator);
  const characters = exercise.turns.reduce(
    (sum, turn) => sum + [...turn.text].length,
    0,
  );
  if (
    audioProvider(choice.provider, { client: options.client }).paid &&
    characters > PREMIUM_SCRIPT_LIMITS.activity
  )
    throw new Error(
      "Cette leçon est trop longue pour la voix premium. Choisissez une voix de l’application.",
    );
  const { version, remaining } = await quoteAudioVersion(
    lessonSource(lesson),
    exercise,
    choice,
    options.client,
    options.provider,
    options.generator,
  );
  return { version: version as LessonAudioVersion, remaining };
}

export const startLessonAudio = (
  lesson: LessonForAudio,
  id: string,
  client?: ElevenLabsClient,
  options: { payAgain?: boolean } = {},
) => startAudioVersion(lessonSource(lesson), id, client, options);

export const lessonAudioResumeState = (lesson: LessonForAudio, id: string) =>
  audioVersionResumeState(lessonSource(lesson), id);

export const deleteLessonAudio = (lesson: LessonForAudio, id: string) =>
  deleteAudioVersion(lessonSource(lesson), id);
