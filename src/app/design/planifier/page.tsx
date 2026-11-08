import { db } from "@/lib/db";
import { calculateStudyStreak } from "@/lib/schedule/streak";
import { addDays, localDate, weekday } from "@/lib/schedule/planner";
import PlanifierSamples, { type SampleDay, type SamplePlan } from "./PlanifierSamples";

export const dynamic = "force-dynamic";

/**
 * Chunk 12.13's samples: three directions for the Planifier, for the user to pick one. They read
 * the real active programme (or a small example plan when there is none, or with ?donnees=exemple)
 * and nothing they do is saved. /schedule itself is unchanged until a direction is chosen.
 */
export default async function PlanifierSamplePage({
  searchParams,
}: {
  searchParams: Promise<{ direction?: string; donnees?: string }>;
}) {
  const params = await searchParams;
  const direction = params.direction === "b" || params.direction === "c" ? params.direction : "a";
  const real =
    params.donnees === "exemple"
      ? null
      : await db.studySchedule.findFirst({
          where: { active: true, track: { not: "on_demand" } },
          include: { days: { orderBy: { dateKey: "asc" } } },
        });
  const plan: SamplePlan = real
    ? {
        title: real.title,
        currentLevel: real.currentLevel,
        targetLevel: real.targetLevel,
        startDate: real.startDate,
        endDate: real.endDate,
        days: real.days.map((d) => ({
          id: d.id,
          dateKey: d.dateKey,
          weekNumber: d.weekNumber,
          totalMinutes: d.totalMinutes,
          activitiesJson: d.activitiesJson,
          themeLabel: d.themeLabel,
          isRestDay: d.isRestDay,
          completed: d.completed,
          notesJson: d.notesJson,
        })),
      }
    : examplePlan();
  const study = plan.days.filter((d) => !d.isRestDay);
  const streak = calculateStudyStreak({
    completedDateKeys: study.filter((d) => d.completed).map((d) => d.dateKey),
    restDateKeys: plan.days.filter((d) => d.isRestDay).map((d) => d.dateKey),
    plannedDateKeys: plan.days.map((d) => d.dateKey),
  });
  return (
    <PlanifierSamples
      direction={direction}
      plan={plan}
      streak={streak.currentStreak}
      example={!real}
    />
  );
}

/** Four weeks around today, five study days a week, so every direction has something to show. */
function examplePlan(): SamplePlan {
  const today = localDate();
  const monday = addDays(today, 1 - weekday(today) - 7);
  const pool: [string, string, number][] = [
    ["listening", "Écouter un bulletin météo et noter les températures", 20],
    ["grammar", "Le passé composé avec être : les verbes de mouvement", 15],
    ["reading", "Lire une annonce de colocation et repérer les conditions", 20],
    ["vocabulary", "Les mots du logement : louer, le loyer, les charges", 10],
    ["speaking", "Décrire votre quartier en une minute", 15],
    ["writing", "Écrire un message pour proposer une sortie", 20],
  ];
  const days: SampleDay[] = [];
  for (let i = 0; i < 28; i++) {
    const dateKey = addDays(monday, i);
    const rest = weekday(dateKey) > 5;
    const past = dateKey < today;
    const picks = rest ? [] : [0, 1, 2].map((n) => pool[(i + n * 2) % pool.length]);
    const activities = picks.map(([skill, title, minutes], n) => ({
      id: `exemple-${i}-${n}`,
      skill,
      title,
      minutes,
      cefrLevel: "A2",
      // Two past days are left unfinished, so « À rattraper » has entries.
      checked: past && !(i === 3 && n > 0) && !(i === 8 && n === 2),
    }));
    days.push({
      id: `exemple-${i}`,
      dateKey,
      weekNumber: Math.floor(i / 7) + 1,
      totalMinutes: activities.reduce((sum, a) => sum + a.minutes, 0),
      activitiesJson: JSON.stringify(activities),
      themeLabel: rest ? null : ["Le logement", "La ville", "Les sorties", "Le temps qu’il fait"][Math.floor(i / 7)],
      isRestDay: rest,
      completed: past && activities.every((a) => a.checked),
      notesJson: "{}",
    });
  }
  return {
    title: "Programme d’exemple",
    currentLevel: "A2",
    targetLevel: "B1",
    startDate: monday,
    endDate: addDays(monday, 27),
    days,
  };
}
