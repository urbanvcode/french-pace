// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * A lesson's text as something a voice can read. Safe to import from a browser component: the
 * screen and the server have to agree on which spoken line belongs to which sentence.
 */
import type { ListeningExercise } from "../schedule/listening-content";
import { LESSON_LINE_MAX } from "./config";

export const LESSON_NARRATOR_ID = "narrator";
export const LESSON_NARRATOR_GENDERS = ["female", "male"] as const;
export type LessonNarratorGender = (typeof LESSON_NARRATOR_GENDERS)[number];

type LessonSentence = { frenchText: string };
export type LessonSpokenLine = { sentenceIndex: number; text: string };

/** Cuts at the last sentence end, else the last space, before the limit; never inside a word. */
function splitLongLine(text: string): string[] {
  const parts: string[] = [];
  let rest = text;
  while ([...rest].length > LESSON_LINE_MAX) {
    const head = [...rest].slice(0, LESSON_LINE_MAX).join("");
    const sentenceEnd = Math.max(
      head.lastIndexOf(". "),
      head.lastIndexOf("! "),
      head.lastIndexOf("? "),
      head.lastIndexOf("; "),
    );
    const cut = sentenceEnd > 0 ? sentenceEnd + 1 : head.lastIndexOf(" ");
    const end = cut > 0 ? cut : head.length;
    parts.push(rest.slice(0, end).trim());
    rest = rest.slice(end).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/**
 * What is spoken, in order. Notes between brackets (« [Musique] » in a video's captions) are not
 * speech and the paid voice refuses them; a sentence with nothing left is skipped, not sent.
 */
export function lessonSpokenLines(sentences: LessonSentence[]): LessonSpokenLine[] {
  return sentences.flatMap((sentence, sentenceIndex) =>
    splitLongLine(
      sentence.frenchText
        .replace(/\[[^\]]*\]/g, " ")
        .replace(/[[\]]/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    ).map((text) => ({ sentenceIndex, text })),
  );
}

/** A lesson read aloud by one voice, in the shape every audio provider already takes. */
export function lessonAudioExercise(
  lesson: { title: string; sentences: LessonSentence[] },
  narrator: LessonNarratorGender = "female",
): Omit<ListeningExercise, "questions"> {
  return {
    format: "listening",
    listeningType: "details",
    title: lesson.title,
    instructions: "Écoutez le texte de la leçon.",
    scene: {
      setting: "studio",
      description: "Une personne lit le texte de la leçon, posément et clairement.",
    },
    speakers: [
      {
        id: LESSON_NARRATOR_ID,
        name: "Narration",
        gender: narrator,
        role: "Lit le texte de la leçon",
      },
    ],
    turns: lessonSpokenLines(lesson.sentences).map(({ text }) => ({
      speakerId: LESSON_NARRATOR_ID,
      text,
      intent: "narrate",
    })),
    hints: [],
  } as unknown as Omit<ListeningExercise, "questions">;
}

/**
 * The sentences timed to a voice instead of to the lesson's own audio, so following the text,
 * jumping to a sentence and repeating it stay right. A sentence the voice never read has no time.
 */
export function sentencesTimedToVoice<Sentence extends LessonSentence>(
  sentences: Sentence[],
  segments: { turnIndex: number; start: number; end: number }[],
): (Sentence & { startTimeMs: number | null; endTimeMs: number | null })[] {
  const lines = lessonSpokenLines(sentences);
  return sentences.map((sentence, sentenceIndex) => {
    const spoken = segments.filter(
      (segment) => lines[segment.turnIndex]?.sentenceIndex === sentenceIndex,
    );
    return {
      ...sentence,
      startTimeMs: spoken.length
        ? Math.round(Math.min(...spoken.map((item) => item.start)) * 1000)
        : null,
      endTimeMs: spoken.length
        ? Math.round(Math.max(...spoken.map((item) => item.end)) * 1000)
        : null,
    };
  });
}
