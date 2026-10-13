import Link from "next/link";
import { db } from "@/lib/db";
import {
  competencyLabels,
  type Competency,
  type LevelEstimate,
} from "@/lib/exam-scoring";
import { CreateLessonButton } from "@/components/lesson-creator/LessonCreator";
import ExamLibrary from "@/components/exams/ExamLibrary";
import ExamHistory from "@/components/exams/ExamHistory";
import s from "@/components/exams/ExamWorkspace.module.css";
export const dynamic = "force-dynamic";
export default async function Exams() {
  const attempts = await db.practiceSession.findMany({
    where: {
      kind: { in: ["competency_exam_attempt", "reading_exam_attempt"] },
      status: "completed",
    },
    orderBy: { completedAt: "desc" },
  });
  const sets = await db.practiceSession.findMany({
    where: { kind: { in: ["competency_exam_set", "reading_exam_set"] } },
  });
  const records = attempts.flatMap((a) => {
    const set = sets.find((s) =>
      a.kind === "reading_exam_attempt"
        ? s.reference === a.reference
        : s.id === a.reference,
    );
    if (!set) return [];
    const c = JSON.parse(set.metaJson!).config;
    const state = JSON.parse(a.metaJson!);
    return [
      {
        attempt: a,
        set,
        exam: c.exam,
        skill: (c.skill ?? "reading") as Competency,
        estimate: state.result?.estimate as LevelEstimate | undefined,
        config: c,
        mode: (state.mode || "practice") as string,
        interrupted: !!state.interrupted,
      },
    ];
  });
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">TCF ET TEF CANADA · QUATRE COMPÉTENCES</span>
        <h1>Mes examens et mes progrès</h1>
        <p>
          Chaque compétence garde son résultat, sa date et son échelle. Les
          niveaux sont estimés pour vos entraînements.
        </p>
      </div>
      {(["tcf", "tef"] as const).map((exam) => (
        <section className="stack" key={exam}>
          <h2>{exam.toUpperCase()} Canada</h2>
          <div className={s.choiceGrid}>
            {(Object.keys(competencyLabels) as Competency[]).map((skill) => {
              const record = records.find(
                (r) => r.exam === exam && r.skill === skill,
              );
              return (
                <div className="panel" key={skill}>
                  <span className="eyebrow">{competencyLabels[skill]}</span>
                  <h3>{record?.estimate?.cefr ?? "Pas encore d'estimation"}</h3>
                  <p>NCLC estimé : {record?.estimate?.nclc ?? "—"}</p>
                  {record ? (
                    <>
                      <small>
                        {record.attempt.completedAt?.toLocaleDateString(
                          "fr-FR",
                          { timeZone: "Asia/Kolkata" },
                        )}{" "}
                        ·{" "}
                        {record.estimate?.status === "provisional"
                          ? "Provisoire"
                          : "Entraînement"}
                      </small>
                      <p>
                        <Link
                          href={
                            record.set.kind === "reading_exam_set"
                              ? `/study/${record.set.reference}?attempt=${record.attempt.id}`
                              : `/exams/${record.set.id}?attempt=${record.attempt.id}`
                          }
                        >
                          Voir le bilan →
                        </Link>
                      </p>
                    </>
                  ) : (
                    <CreateLessonButton skill={skill} className="button" />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <ExamLibrary />
      <ExamHistory
        items={records.map((r) => ({
          id: r.attempt.id,
          title:
            JSON.parse(r.set.metaJson!).title ||
            r.set.searchText ||
            "Épreuve de lecture",
          href:
            r.set.kind === "reading_exam_set"
              ? `/study/${r.set.reference}?attempt=${r.attempt.id}`
              : `/exams/${r.set.id}?attempt=${r.attempt.id}`,
          date: (r.attempt.completedAt || r.attempt.createdAt).toISOString(),
          exam: r.exam,
          skill: r.skill,
          mode: r.mode,
          scope: r.config.scope,
          level: r.config.scope === "full" ? "Niveaux variés" : r.config.level,
          cefr: r.estimate?.cefr || "Bilan de pratique",
          nclc: r.estimate?.nclc || "—",
          interrupted: r.interrupted,
          seconds: r.attempt.durationSeconds,
        }))}
      />
    </>
  );
}
