import { connection } from "next/server";
import { listScheduledActivities } from "@/lib/server/scheduled-activities";
import { scheduledActivityLink } from "@/lib/schedule/activity-launch";
import { localDate } from "@/lib/schedule/planner";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import { stageLabels } from "@/lib/schedule/engine";
import { skills, type SkillId } from "@/lib/skill-appearance";
import ActivitesSample, { type SampleTask } from "./ActivitesSample";

/**
 * Two directions for the Activités list (12.15), on the learner's real activities through the
 * screen's own loader, for the user to pick one. Dev only: the /design layout answers 404 in production.
 */
export default async function ActivitesSamplePage({
  searchParams,
}: {
  searchParams: Promise<{ direction?: string }>;
}) {
  await connection();
  const { direction } = await searchParams;
  const today = localDate();
  const tasks: SampleTask[] = (await listScheduledActivities()).map((task) => {
    const a = task.activity;
    const skill = (a.skill in skills ? a.skill : "reading") as SkillId;
    const link = scheduledActivityLink(a, task.scheduleId) || "/flashcards?tab=activities";
    return {
      key: `${task.scheduleId}:${a.id}`,
      scheduleId: task.scheduleId,
      activityId: a.id,
      dateKey: task.dateKey,
      skill,
      heading: studentActivityCopy(a).heading,
      context: studentActivityCopy(a).context || "",
      level: a.cefrLevel || "",
      minutes: a.minutes,
      stage: a.learningStage ? stageLabels[a.learningStage] : "Pratique",
      custom: !!task.custom,
      checked: !!a.checked,
      state: a.checked ? "done" : task.dateKey < today ? "overdue" : task.dateKey === today ? "today" : "planned",
      href: task.resumeAttemptId ? `${link}&attempt=${encodeURIComponent(task.resumeAttemptId)}` : link,
      resumed: !!task.resumeAttemptId,
      reportHref: task.reportAttemptId ? `${link}&attempt=${encodeURIComponent(task.reportAttemptId)}&report=1` : null,
    };
  });
  return <ActivitesSample direction={direction === "b" ? "b" : "a"} tasks={tasks} today={today} />;
}
