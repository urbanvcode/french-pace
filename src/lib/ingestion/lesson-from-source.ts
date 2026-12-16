// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import type { ResolvedSource } from "./sources";

export type NewLessonOptions = {
  level: string;
  skill: "listening" | "reading" | "writing";
  exam?: "tcf" | "tef" | "general";
};

/** The sentence rows of a resolved source: its timed segments, else its paragraphs. */
export function sentenceRows(source: ResolvedSource) {
  if (source.segments.length)
    return source.segments.map((s, i) => ({
      orderIndex: i,
      frenchText: s.text,
      englishText: "",
      startTimeMs: s.startTimeMs,
      endTimeMs: s.endTimeMs,
    }));
  return source.text
    .split(/\n\s*\n+/)
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text, i) => ({
      orderIndex: i,
      frenchText: text,
      englishText: "",
      startTimeMs: null,
      endTimeMs: null,
    }));
}

/** The tags a lesson made for an exam carries. */
export function lessonTags({ skill, exam }: Pick<NewLessonOptions, "skill" | "exam">) {
  return exam && skill !== "writing"
    ? JSON.stringify([
        exam === "general" ? "Français général" : `${exam.toUpperCase()} Canada`,
        skill === "listening" ? "Compréhension orale" : "Compréhension écrite",
      ])
    : undefined;
}

/** Saves a resolved source as a lesson with its sentences, ready for analysis. */
export async function createLessonFromSource(source: ResolvedSource, { level, skill, exam }: NewLessonOptions) {
  const rows = sentenceRows(source);
  const tagsJson = lessonTags({ skill, exam });
  return db.lesson.create({
    data: {
      title: source.title,
      rawText: source.text,
      sourceType: source.sourceType,
      sourceUrl: source.sourceUrl,
      audioUrl: source.audio ?? undefined,
      durationSeconds: source.durationSeconds,
      timingSource: source.timingSource,
      cefrLevel: level,
      primarySkill: skill,
      ...(tagsJson ? { tagsJson } : {}),
      sentences: rows.length ? { create: rows } : undefined,
    },
  });
}

/**
 * Fills a lesson that was opened before its source was read (7.6): the same fields and the same
 * sentence rows a lesson made from the source would have had. The lesson's level, skill and tags
 * stay as they were.
 */
export async function fillLessonFromSource(lessonId: string, source: ResolvedSource) {
  const rows = sentenceRows(source);
  return db.$transaction([
    db.sentence.deleteMany({ where: { lessonId } }),
    db.lesson.update({
      where: { id: lessonId },
      data: {
        title: source.title,
        rawText: source.text,
        sourceType: source.sourceType,
        sourceUrl: source.sourceUrl,
        audioUrl: source.audio ?? undefined,
        durationSeconds: source.durationSeconds,
        timingSource: source.timingSource,
        sentences: rows.length ? { create: rows } : undefined,
      },
    }),
  ]);
}

/**
 * Gives a lesson new sentence rows from timed segments, and the text that goes with them. Only for a
 * lesson whose rows have no translations yet: the rows it had are removed.
 */
export async function replaceLessonSegments(lessonId: string, segments: { text: string; startTimeMs: number; endTimeMs: number }[]) {
  return db.$transaction([
    db.sentence.deleteMany({ where: { lessonId } }),
    db.lesson.update({
      where: { id: lessonId },
      data: {
        rawText: segments.map((s) => s.text).join(" "),
        sentences: {
          create: segments.map((s, i) => ({ orderIndex: i, frenchText: s.text, englishText: "", startTimeMs: s.startTimeMs, endTimeMs: s.endTimeMs })),
        },
      },
    }),
  ]);
}
