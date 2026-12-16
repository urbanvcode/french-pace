// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import "server-only";
import { db } from "@/lib/db";
import type { Competency, ExamName, LevelEstimate } from "@/lib/exam-scoring";

/**
 * Everything the exams page shows (13.9), read once: the latest estimate per exam and competence,
 * every exam set with its attempts, and every attempt. Plain data, so the page can be a client view.
 * Reading sets live under their lesson (`reference`), the others under their own id.
 */

export const examCompetences: Competency[] = ["reading", "listening", "writing", "speaking"];
export const examNames: ExamName[] = ["tcf", "tef"];

export type ExamScope = "full" | "practice";

export type ExamAttemptRow = {
  id: string;
  setId: string;
  setTitle: string;
  /** Which attempts route holds it. */
  family: "reading" | "competency";
  exam: ExamName;
  skill: Competency;
  scope: ExamScope;
  level: string;
  mode: "simulation" | "practice";
  status: "completed" | "in_progress";
  interrupted: boolean;
  /** When it was handed in, or started for one still open. ISO. */
  date: string;
  seconds: number | null;
  /** Comprehension: right out of total. Expression: tasks handed in out of tasks. */
  right: number | null;
  total: number | null;
  /** "23/39", or "2/3 tâches remises" for writing and speaking. */
  marks: string;
  estimate: Pick<LevelEstimate, "status" | "cefr" | "nclc"> | null;
  href: string;
};

export type ExamSetRow = {
  id: string;
  /** For the library's delete route: a reading set is a lesson. */
  entity: "lesson" | "examSet";
  title: string;
  exam: ExamName;
  skill: Competency;
  scope: ExamScope;
  /** « Examen complet », « Série d’entraînement », « Extrait authentique », « Entraînement ciblé ». */
  scopeLabel: string;
  level: string;
  date: string;
  href: string;
  /** « 39 questions » or « 3 tâches ». */
  size: string;
  minutes: number | null;
  attempts: number;
  completed: number;
  last: ExamAttemptRow | null;
  /** An attempt still open, to take up again. */
  open: ExamAttemptRow | null;
};

export type ExamBoardCell = {
  exam: ExamName;
  skill: Competency;
  /** The latest finished attempt that gave an estimate, or the latest finished one. */
  latest: ExamAttemptRow | null;
  /** Finished attempts in this exam and competence. */
  count: number;
};

export type ExamOverview = {
  board: ExamBoardCell[];
  sets: ExamSetRow[];
  attempts: ExamAttemptRow[];
};

const scopeLabel = (scope: string | undefined) =>
  scope === "full"
    ? "Examen complet"
    : scope === "source"
      ? "Extrait authentique"
      : scope === "targeted"
        ? "Entraînement ciblé"
        : "Série d’entraînement";

function parse<T>(text: string | null | undefined, fallback: T): T {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function getExamOverview(): Promise<ExamOverview> {
  const [setRows, attemptRows] = await Promise.all([
    db.practiceSession.findMany({
      // Every set, so an attempt is never lost; only finished sets are listed as series below.
      where: { kind: { in: ["competency_exam_set", "reading_exam_set"] } },
      orderBy: { createdAt: "desc" },
    }),
    db.practiceSession.findMany({
      where: { kind: { in: ["competency_exam_attempt", "reading_exam_attempt"] } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
  ]);

  const sets: ExamSetRow[] = [];
  const attempts: ExamAttemptRow[] = [];
  for (const set of setRows) {
    const meta = parse<{ title?: string; config?: Record<string, string> }>(set.metaJson, {});
    const c = meta.config;
    const reading = set.kind === "reading_exam_set";
    const skill = (reading ? "reading" : c?.skill) as Competency;
    if (!c || !examCompetences.includes(skill) || !examNames.includes(c.exam as ExamName)) continue;
    if (reading && !set.reference) continue;
    const exam = c.exam as ExamName;
    const scope: ExamScope = c.scope === "full" ? "full" : "practice";
    const level = scope === "full" ? "Niveaux variés" : c.level || "Non indiqué";
    const id = reading ? set.reference! : set.id;
    const href = reading ? `/study/${id}?mode=reading` : `/exams/${id}`;
    const title = meta.title || set.searchText || `${exam.toUpperCase()} Canada`;
    const units = reading ? [] : parse<{ id: string }[]>(set.questionsJson, []);
    const expression = skill === "writing" || skill === "speaking";
    const taskCount = expression ? units.length || (exam === "tcf" ? 3 : 2) : 0;

    const own = attemptRows
      .filter((a) => a.kind === (reading ? "reading_exam_attempt" : "competency_exam_attempt") && a.reference === id)
      .map((a): ExamAttemptRow => {
        const state = parse<{
          mode?: string;
          interrupted?: boolean;
          result?: { score: number; total: number; estimate?: LevelEstimate };
          drafts?: Record<string, string>;
          recordings?: Record<string, { status: string }[]>;
        }>(a.metaJson, {});
        const done = a.status === "completed";
        const handedIn = expression
          ? units.filter((u) =>
              skill === "writing"
                ? !!state.drafts?.[u.id]?.trim()
                : state.recordings?.[u.id]?.some((r) => r.status === "ready"),
            ).length
          : null;
        const right = expression ? handedIn : (state.result?.score ?? (done ? a.score : null));
        const total = expression ? taskCount : (state.result?.total ?? a.questionCount ?? null);
        const estimate = state.result?.estimate;
        return {
          id: a.id,
          setId: id,
          setTitle: title,
          family: reading ? "reading" : "competency",
          exam,
          skill,
          scope,
          level,
          mode: state.mode === "simulation" ? "simulation" : "practice",
          status: done ? "completed" : "in_progress",
          interrupted: !!state.interrupted,
          date: (a.completedAt || a.createdAt).toISOString(),
          seconds: a.durationSeconds,
          right: right ?? null,
          total: total ?? null,
          marks: expression ? `${handedIn}/${taskCount} tâches remises` : right != null && total ? `${right}/${total}` : "—",
          estimate: estimate ? { status: estimate.status, cefr: estimate.cefr, nclc: estimate.nclc } : null,
          href: reading ? `/study/${id}?mode=reading&attempt=${a.id}` : `/exams/${id}?view=exam&attempt=${a.id}`,
        };
      });
    attempts.push(...own);
    const finished = own.filter((a) => a.status === "completed");
    if (set.status !== "completed") continue;
    sets.push({
      id,
      entity: reading ? "lesson" : "examSet",
      title,
      exam,
      skill,
      scope,
      scopeLabel: scopeLabel(c.scope),
      level,
      date: set.createdAt.toISOString(),
      href,
      size: expression ? `${taskCount} tâches` : `${set.questionCount || units.length} questions`,
      minutes: set.durationSeconds ? Math.ceil(set.durationSeconds / 60) : null,
      attempts: own.length,
      completed: finished.length,
      last: finished[0] ?? null,
      open: own.find((a) => a.status === "in_progress") ?? null,
    });
  }

  const finished = attempts
    .filter((a) => a.status === "completed")
    .sort((a, b) => b.date.localeCompare(a.date));
  const board = examNames.flatMap((exam) =>
    examCompetences.map((skill): ExamBoardCell => {
      const mine = finished.filter((a) => a.exam === exam && a.skill === skill);
      return { exam, skill, latest: mine.find((a) => a.estimate) ?? mine[0] ?? null, count: mine.length };
    }),
  );
  return { board, sets, attempts };
}
