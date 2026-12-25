// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { loadStreak } from "@/lib/server/streak-data";
import { unfinishedProgramme } from "@/lib/server/unfinished-programme";
import { activitiesFor, addDays, localDate, readJson } from "@/lib/schedule/planner";
import ScheduleView from "@/components/schedule/ScheduleView";
export const dynamic = "force-dynamic";

/**
 * Practice from the programmes this one was recalculated from or follows, all the way back, by
 * competence: a recalculation starts a new programme, but the work already done stays counted.
 */
function carriedSkillMinutes(schedules: { id: string; profileJson: string; days: Parameters<typeof activitiesFor>[0][] }[], activeId?: string) {
  const byId = new Map(schedules.map((s) => [s.id, s]));
  const carried: Record<string, number> = {};
  const seen = new Set<string>();
  let current = activeId ? byId.get(activeId) : undefined;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    const profile = readJson<{ recalculatedFrom?: { id?: string }; continuesFrom?: { id?: string } }>(current.profileJson, {});
    const parentId = profile.recalculatedFrom?.id || profile.continuesFrom?.id;
    const parent = parentId ? byId.get(parentId) : undefined;
    if (parent && !seen.has(parent.id))
      for (const day of parent.days)
        for (const activity of activitiesFor(day))
          if (activity.checked) carried[activity.skill] = (carried[activity.skill] || 0) + activity.minutes;
    current = parent;
  }
  return carried;
}

/** « Recalculé depuis … » or « Suite de … »: where a programme came from, for « Vos programmes ». */
function originOf(profileJson: string) {
  try {
    const profile = JSON.parse(profileJson || "{}");
    if (profile?.recalculatedFrom?.title) return `Recalculé depuis « ${profile.recalculatedFrom.title} »`;
    if (profile?.continuesFrom?.title) return `Suite de « ${profile.continuesFrom.title} »`;
  } catch {
    /* No origin to show. */
  }
  return null;
}
export default async function SchedulePage() {
  const schedules = await db.studySchedule.findMany({
    where: { track: { not: "on_demand" } },
    orderBy: { createdAt: "desc" },
    include: { days: { orderBy: { dateKey: "asc" } } },
  });
  const streak = await loadStreak();
  const { weekProgress } = await import("@/lib/server/game-progress");
  const week = await weekProgress().catch(() => null);
  const active = schedules.find((s) => s.active) || null;
  const unfinished = await unfinishedProgramme(active).catch(() => null);
  return (
    <ScheduleView
      // The real pace of the last weeks counts every programme: one recalculated on Monday hasn't erased the three before.
      recentDays={schedules.flatMap((s) => s.days.filter((d) => d.dateKey >= addDays(localDate(), -28) && activitiesFor(d).some((a) => a.checked))).map((d) => ({ ...d, completedAt: d.completedAt?.toISOString() || null }))}
      unfinished={unfinished}
      activeSchedule={
        active
          ? {
              ...active,
              summaryJson: active.summaryJson,
              createdAt: active.createdAt.toISOString(),
              updatedAt: active.updatedAt.toISOString(),
              days: active.days.map((d) => ({
                ...d,
                completedAt: d.completedAt?.toISOString() || null,
              })),
            }
          : null
      }
      pastSchedules={schedules.map((s) => ({
        id: s.id,
        title: s.title,
        track: s.track,
        currentLevel: s.currentLevel,
        targetLevel: s.targetLevel,
        active: s.active,
        createdAt: s.createdAt.toLocaleDateString("fr-FR", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
        totalDays: s.days.length,
        studyDays: s.days.filter((d) => !d.isRestDay).length,
        completedDays: s.days.filter((d) => d.completed && !d.isRestDay).length,
        origin: originOf(s.profileJson),
      }))}
      streak={streak}
      goalShare={week ? Math.min(1, week.total / week.target) : undefined}
      carriedSkills={carriedSkillMinutes(schedules, active?.id)}
    />
  );
}
