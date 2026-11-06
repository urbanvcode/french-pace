import { db } from "@/lib/db";
import type { ResolvedSource } from "./sources";

export type NewLessonOptions = {
  level: string;
  skill: "listening" | "reading" | "writing";
  exam?: "tcf" | "tef" | "general";
};

/** Saves a resolved source as a lesson with its sentences, ready for analysis. */
export async function createLessonFromSource(source: ResolvedSource, { level, skill, exam }: NewLessonOptions) {
  const { segments } = source;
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
      ...(exam && skill !== "writing"
        ? {
            tagsJson: JSON.stringify([
              exam === "general" ? "Français général" : `${exam.toUpperCase()} Canada`,
              skill === "listening" ? "Compréhension orale" : "Compréhension écrite",
            ]),
          }
        : {}),
      sentences: segments.length
        ? {
            create: segments.map((s, i) => ({
              orderIndex: i,
              frenchText: s.text,
              englishText: "",
              startTimeMs: s.startTimeMs,
              endTimeMs: s.endTimeMs,
            })),
          }
        : source.text.trim()
          ? {
              create: source.text
                .split(/\n\s*\n+/)
                .map((text) => text.trim())
                .filter(Boolean)
                .map((text, i) => ({
                  orderIndex: i,
                  frenchText: text,
                  englishText: "",
                  startTimeMs: null,
                  endTimeMs: null,
                })),
            }
          : undefined,
    },
  });
}
