// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { parseActivities } from "./dashboard-summary";
import { db } from "./db";
import { NON_PRACTICE_SPEAKING_KINDS } from "./learning-evidence";
import { mistakeThemes } from "./mistakes";
import { roadOf, skillReport, TEXT_WEIGHT, type Marked, type Road, type RoadDay, type SkillReport } from "./progress";
import { localDate } from "./schedule/planner";
import { mistakesOverview } from "./server/mistakes";
import { skills, type SkillId } from "./skill-appearance";

export type ProgressSkill = SkillReport & {
  label: string;
  /** What keeps coming back, from « Mes erreurs ». */
  themes: { id: string; label: string; count: number }[];
};
export type ProgressSummary = { now: string; road: Road | null; skills: ProgressSkill[] };

const skillOf = (value: unknown): SkillId | null => (typeof value === "string" && Object.hasOwn(skills, value) ? (value as SkillId) : null);
const revisionSkill = (kind: string): SkillId | null => (kind === "grammar" ? "grammar" : ["vocabulary", "flashcards", "essentials"].includes(kind) ? "vocabulary" : null);

/** The active programme's road: how far along, and whether the date holds. The home shows it too. */
export async function getRoad(today = localDate()): Promise<Road | null> {
  const schedule = await db.studySchedule.findFirst({ where: { active: true }, orderBy: { createdAt: "desc" }, include: { days: { select: { dateKey: true, activitiesJson: true, completed: true, isRestDay: true } } } });
  if (!schedule) return null;
  const days: RoadDay[] = schedule.days.map((day) => {
    const list = parseActivities(day.activitiesJson);
    const minutes = (activity: (typeof list)[number]) => (typeof activity.minutes === "number" ? activity.minutes : 0);
    return { dateKey: day.dateKey, rest: day.isRestDay, planned: list.reduce((sum, item) => sum + minutes(item), 0), validated: list.reduce((sum, item) => sum + (day.completed || item.checked ? minutes(item) : 0), 0) };
  });
  return roadOf(schedule, days, today);
}

/** Everything « Mes progrès » shows: the active programme's road, and each competence's marked answers. */
export async function getProgressSummary(now = new Date()): Promise<ProgressSummary> {
  const today = localDate(now);
  const since = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  const window = { gte: since, lte: now };
  const [attempts, revisions, writing, speaking, road, mistakes] = await Promise.all([
    db.scheduledActivityAttempt.findMany({ where: { status: "completed", completedAt: window }, select: { activityJson: true, completedAt: true, practiceSessionId: true, submissionId: true } }),
    db.practiceSession.findMany({ where: { reference: "revision", status: "completed", completedAt: window }, select: { kind: true, completedAt: true, score: true, questionCount: true } }),
    db.writingSubmission.findMany({ where: { submittedAt: window }, select: { id: true, submittedAt: true, scoreGrammar: true, scoreVocabulary: true, scoreCoherence: true } }),
    db.speakingSubmission.findMany({ where: { submittedAt: window, kind: { notIn: ["conversation", ...NON_PRACTICE_SPEAKING_KINDS] } }, select: { submittedAt: true } }),
    getRoad(today),
    mistakesOverview(today),
  ]);
  const scores = new Map(
    (await db.practiceSession.findMany({ where: { id: { in: attempts.flatMap((item) => item.practiceSessionId ?? []) } }, select: { id: true, score: true, questionCount: true } })).map((item) => [item.id, item]),
  );
  const marked: Marked[] = [];
  const done: { skill: SkillId; at: Date }[] = [];
  for (const item of attempts) {
    let skill: SkillId | null = null;
    try {
      skill = skillOf((JSON.parse(item.activityJson) as { skill?: unknown }).skill);
    } catch {}
    if (!skill) continue;
    // A planned text is counted once, with its correction below.
    if (skill !== "writing" || !item.submissionId) done.push({ skill, at: item.completedAt! });
    const score = item.practiceSessionId ? scores.get(item.practiceSessionId) : undefined;
    // Speaking is never judged, only practised.
    if (score && skill !== "speaking") marked.push({ at: item.completedAt!, skill, score: score.score, total: score.questionCount });
  }
  for (const item of revisions) {
    const skill = revisionSkill(item.kind);
    if (!skill) continue;
    done.push({ skill, at: item.completedAt! });
    marked.push({ at: item.completedAt!, skill, score: item.score, total: item.questionCount });
  }
  for (const item of writing) {
    done.push({ skill: "writing", at: item.submittedAt });
    const mean = (item.scoreGrammar + item.scoreVocabulary + item.scoreCoherence) / 3;
    // Zero everywhere is a text that was never marked.
    if (mean > 0) marked.push({ at: item.submittedAt, skill: "writing", score: (mean / 100) * TEXT_WEIGHT, total: TEXT_WEIGHT });
  }
  for (const item of speaking) done.push({ skill: "speaking", at: item.submittedAt });

  const themes = mistakeThemes(mistakes.mistakes.filter((item) => item.status === "active"), mistakes.points);
  return {
    now: now.toISOString(),
    road,
    skills: (Object.keys(skills) as SkillId[]).map((id) => ({
      ...skillReport(id, marked, done.filter((item) => item.skill === id).map((item) => item.at), now),
      label: skills[id].label,
      themes: themes.filter((item) => item.skill === id).slice(0, 3).map((item) => ({ id: item.id, label: item.label, count: item.items.length })),
    })),
  };
}
