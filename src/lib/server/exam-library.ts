// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import "server-only";
import { db } from "@/lib/db";
import { formatDuration } from "@/lib/format-duration";
import { competencyLabels, type Competency } from "@/lib/exam-scoring";
import type { LibraryItem } from "@/lib/library-items";
import type { SkillLibraryItem } from "@/components/SkillLibrary";

export async function getExamLibraryItems(
  skill?: Competency,
): Promise<LibraryItem[]> {
  const [sets, attempts] = await Promise.all([
    db.practiceSession.findMany({
      where: {
        kind: { in: ["competency_exam_set", "reading_exam_set"] },
        status: "completed",
      },
      orderBy: { createdAt: "desc" },
    }),
    db.practiceSession.findMany({
      where: {
        kind: { in: ["competency_exam_attempt", "reading_exam_attempt"] },
      },
      select: {
        reference: true,
        kind: true,
        status: true,
        durationSeconds: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  return sets.flatMap((set) => {
    try {
      const meta = JSON.parse(set.metaJson || "{}"),
        c = meta.config;
      const competency = (
        set.kind === "reading_exam_set" ? "reading" : c?.skill
      ) as Competency;
      if (
        !c ||
        !["reading", "listening", "writing", "speaking"].includes(competency) ||
        (skill && skill !== competency) ||
        !["tef", "tcf"].includes(c.exam)
      )
        return [];
      const full = c.scope === "full",
        reading = set.kind === "reading_exam_set";
      const related = attempts.filter(
        (a) =>
          a.kind ===
            (reading ? "reading_exam_attempt" : "competency_exam_attempt") &&
          a.reference === (reading ? set.reference : set.id),
      );
      const tasks =
        competency === "writing" || competency === "speaking"
          ? c.exam === "tcf"
            ? ["Tâche 1", "Tâche 2", "Tâche 3"]
            : ["Section A", "Section B"]
          : [];
      const lastCompleted = related.find(
        (attempt) =>
          attempt.status === "completed" && attempt.durationSeconds !== null,
      );
      const scope = full
        ? "Examen complet"
        : c.scope === "source"
          ? "Extrait authentique"
          : c.scope === "targeted"
            ? "Entraînement ciblé"
            : "Série d’entraînement";
      const exam = `${c.exam.toUpperCase()} Canada`;
      const level = full ? "Niveaux variés" : c.level || "Non indiqué";
      const count = set.questionCount
        ? `${set.questionCount} questions`
        : `${tasks.length} tâches`;
      return [
        {
          id: reading ? set.reference! : set.id,
          entity: reading ? "lesson" : "examSet",
          kind: competency,
          title:
            meta.title ||
            set.searchText ||
            `${exam} · ${competencyLabels[competency]}`,
          typeLabel: `Format examen · ${scope}`,
          level,
          date: set.createdAt.toISOString(),
          href: reading
            ? `/study/${set.reference}?mode=reading`
            : `/exams/${set.id}`,
          tags: [exam, scope, ...tasks],
          summary: `${competencyLabels[competency]} · ${count}${set.durationSeconds ? ` · ${Math.ceil(set.durationSeconds / 60)} min` : ""}`,
          activity: related.length
            ? `${related.length} tentative(s) · ${related.filter((a) => a.status === "completed").length} terminée(s)${lastCompleted ? ` · Dernière durée : ${formatDuration(lastCompleted.durationSeconds!)}` : ""}`
            : "Prêt à pratiquer",
          activityCount: related.length,
          format: "exam",
          exam,
          scope: c.scope,
          tasks,
        } satisfies LibraryItem,
      ];
    } catch {
      return [];
    }
  });
}

export function examSkillItems(items: LibraryItem[]): SkillLibraryItem[] {
  return items.map((item) => ({
    id: `exam:${item.id}`,
    title: item.title,
    href: item.href,
    label: item.typeLabel,
    level: item.level,
    detail: `${item.summary} · ${item.activity}`,
    createdAt: item.date,
    exam: item.exam,
    format: item.format,
    scope: item.scope,
    tasks: item.tasks,
    searchText: item.tags.join(" "),
  }));
}
