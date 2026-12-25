// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import type { GenerationMeta } from "@/lib/schedule/generation";
import { addDays, localDate, readJson, type PlanMode } from "@/lib/schedule/planner";

/** A programme whose preparation stopped part-way, with the answers it was made from. */
export type UnfinishedProgramme = {
  draftId: string;
  mode: "new" | "recalculate" | "next";
  completed: number;
  total: number;
  answers: {
    track: "learning" | "exam";
    examType?: string;
    currentLevel: string;
    targetLevel: string;
    priorityFocus: string;
    selectedWeekdays: number[];
    planMode: PlanMode;
    hoursPerDay: number;
    endDate: string;
    creditValidated: boolean;
    catchUp: boolean;
    slideMissed: boolean;
    subjects: string[];
    avoid: string[];
    situations: string;
  };
};

/**
 * The preparation the Planifier offers to pick up again. It comes from the database, not from the
 * browser: it survives a reload, another browser and a day in between. Only one that still fits is
 * offered: made after the active programme, from that programme (or from none), with days ahead.
 */
export async function unfinishedProgramme(
  active: { id: string; createdAt: Date } | null,
  today = localDate(),
): Promise<UnfinishedProgramme | null> {
  const drafts = await db.practiceSession.findMany({
    where: { kind: "schedule_plan_draft", ...(active ? { createdAt: { gt: active.createdAt } } : {}) },
    orderBy: { createdAt: "desc" },
    select: { id: true, metaJson: true },
    take: 10,
  });
  for (const draft of drafts) {
    const meta = readJson<GenerationMeta | null>(draft.metaJson ?? undefined, null);
    if (!meta?.config || meta.scheduleId || !meta.cursor) continue;
    const from = meta.profile.fromScheduleId;
    if (from && from !== active?.id) continue;
    if (addDays(meta.config.startDate, meta.cursor) <= today) continue;
    const answers = meta.profile as UnfinishedProgramme["answers"];
    return {
      draftId: draft.id,
      mode: !from ? "new" : meta.profile.continuesFrom ? "next" : "recalculate",
      completed: Math.min(meta.cursor, meta.config.totalDays),
      total: meta.config.totalDays,
      answers: {
        track: answers.track,
        examType: answers.examType,
        currentLevel: answers.currentLevel,
        targetLevel: answers.targetLevel,
        priorityFocus: answers.priorityFocus,
        selectedWeekdays: answers.selectedWeekdays,
        planMode: answers.planMode,
        hoursPerDay: answers.hoursPerDay,
        endDate: answers.endDate,
        creditValidated: !!answers.creditValidated,
        catchUp: !!answers.catchUp,
        slideMissed: !!answers.slideMissed,
        subjects: answers.subjects ?? [],
        avoid: answers.avoid ?? [],
        situations: answers.situations ?? "",
      },
    };
  }
  return null;
}
