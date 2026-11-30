import { db } from "@/lib/db";
import { calculateStudyStreak } from "@/lib/schedule/streak";
import ScheduleView from "@/components/schedule/ScheduleView";
export const dynamic = "force-dynamic";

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
  const scheduleDays = schedules.flatMap((schedule) => schedule.days);
  const studyDates = new Set(scheduleDays.filter((day) => !day.isRestDay).map((day) => day.dateKey));
  const streak = calculateStudyStreak({
    completedDateKeys: scheduleDays.filter((day) => day.completed && !day.isRestDay).map((day) => day.dateKey),
    restDateKeys: [...new Set(scheduleDays.filter((day) => day.isRestDay && !studyDates.has(day.dateKey)).map((day) => day.dateKey))],
    plannedDateKeys: scheduleDays.map((day) => day.dateKey),
  });
  const active = schedules.find((s) => s.active) || null;
  return (
    <ScheduleView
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
    />
  );
}
