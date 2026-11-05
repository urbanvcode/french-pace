import { grammarLaunchLink } from "./lesson-draft";
import {
  calculateTimeline,
  estimateHours,
  overloadWarning,
} from "../ai/schedule-prompt";

export const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
export const DEFAULT_WEEKDAYS = [1, 2, 3, 4, 5];
export type Activity = {
  customTopic?: string;
  requestedFormat?: "interactive" | "writing" | "reading" | "listening" | "speaking";
  listeningObjectives?: import("./listening-content").ListeningExercise["listeningType"][];
  listeningPresentation?: "dialogue" | "news" | "explainer" | "argument";
  listeningReferenceDate?: string;
  listeningQuestionMode?: "mcq" | "mixed";
  listeningType?: import("./listening-content").ListeningExercise["listeningType"];
  readingPassageCount?: 1 | 2;
  /** The écrit format of a writing activity (TCF task, TEF section…). */
  writingTask?: import("./writing-task").WritingTask;
  speakingTask?: import("./speaking-task").SpeakingTask;
  id: string;
  objective?: string;
  conceptId?: string;
  grammarTopicId?: string;
  learningStage?: import("./engine").LearningStage;
  practiceFormat?: "focused" | "recall" | "timed";
  reviewSourceId?: string;
  reviewInterval?: number;
  cefrLevel?: string;
  category?: string;
  skill: string;
  title: string;
  minutes: number;
  guidance?: string;
  steps?: string[];
  deliverable?: string;
  focusItems?: string[];
  vocabularyDraft?: import("@/lib/schedule/vocabulary-draft").VocabularyDraft;
  /** Teaching contract; absent on activities planned before brief-v1. */
  brief?: import("./engine").ActivityBrief;
  /** What answers this activity's format accepts (chunk 5.8); absent on older plans. */
  formatContract?: import("./format-contract").FormatContract;
  checked?: boolean;
  checkedAt?: string;
  appLink?: string | null;
  appLinkLabel?: string | null;
  lessonDraft?: import("./daily-blocks").LessonDraft;
};
function legacyActivitySteps(skill: string, guidance: string, minutes: number) {
  const focus = guidance.trim().replace(/\s+/g, " ");
  const bySkill: Record<string, string[]> = {
    listening: [
      `Choisissez un extrait de ${Math.max(2, Math.floor(minutes / 5))} à ${Math.max(3, Math.floor(minutes / 3))} minutes lié à : « ${focus} »`,
      "Écoutez une première fois sans pause et résumez l’idée principale en une phrase.",
      "Réécoutez en notant trois informations et deux expressions utiles.",
      "Comparez votre compréhension et gardez une expression à réutiliser.",
    ],
    vocabulary: [
      `Relevez cinq à huit mots ou expressions utiles à partir de : « ${focus} »`,
      "Écrivez le sens et une phrase personnelle complète pour chaque élément.",
      "Cachez les réponses et testez-vous dans les deux sens.",
      "Réutilisez trois mots dans un mini-paragraphe ou à l’oral.",
    ],
    grammar: [
      `Repérez la règle concernée par : « ${focus} » et reformulez-la avec vos mots.`,
      "Créez trois exemples corrects et un contre-exemple.",
      "Faites quelques exercices sans regarder la correction, puis corrigez-les.",
      "Notez une phrase personnelle qui réutilise la règle.",
    ],
    reading: [
      `Lisez un texte court en rapport avec : « ${focus} », d’abord sans dictionnaire.`,
      "Identifiez le sujet, la thèse et deux arguments ou informations.",
      "Relevez trois expressions et déduisez leur sens grâce au contexte.",
      "Résumez le texte en deux phrases et vérifiez leur fidélité.",
    ],
    speaking: [
      `Apprenez quoi dire pour : « ${focus} », avec quelques connecteurs.`,
      "Répétez chaque réplique à voix haute pendant la pause.",
      "Jouez la scène avec l’intention seule, puis comparez.",
      "Parlez dans le temps de l’épreuve et faites votre bilan.",
    ],
    writing: [
      `Répondez à : « ${focus} » avec une idée principale et deux arguments.`,
      "Rédigez un premier jet avec une introduction, des connecteurs et un exemple.",
      "Relisez les accords, les temps et la clarté ; corrigez deux points.",
      "Réécrivez la phrase la moins claire et conservez votre version finale.",
    ],
    immersion: [
      `Choisissez un contenu francophone en lien avec : « ${focus} »`,
      "Profitez du contenu sans l’interrompre pour suivre le sujet.",
      "Revenez sur un passage et repérez une expression ou une référence culturelle.",
      "Racontez en trois phrases ce que vous avez découvert.",
    ],
  };
  return (
    bySkill[skill] || [
      focus,
      "Réalisez l’activité sans consulter vos notes.",
      "Vérifiez le résultat et notez un point à retenir.",
    ]
  );
}
export type PlannerDay = {
  dateKey: string;
  activitiesJson: string;
  totalMinutes: number;
  completed: boolean;
  isRestDay: boolean;
  notesJson?: string;
  weekNumber: number;
  dayLabel?: string;
  themeLabel?: string | null;
};
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function dateOrdinal(key: string) {
  const value = Date.parse(`${key}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(key) ||
    !Number.isFinite(value) ||
    new Date(value).toISOString().slice(0, 10) !== key
  )
    throw new Error("Date invalide.");
  return value / 86400000;
}
export function addDays(key: string, days: number) {
  return new Date((dateOrdinal(key) + days) * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function weekday(key: string) {
  return ((new Date(dateOrdinal(key) * 86400000).getUTCDay() + 6) % 7) + 1;
}
export function formatDate(key: string) {
  return new Date(`${key}T12:00:00`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
export function formatMinutes(value: number) {
  const n = Math.round(value);
  return n < 60
    ? `${n} min`
    : `${Math.floor(n / 60)} h${n % 60 ? ` ${String(n % 60).padStart(2, "0")}` : ""}`;
}
export function readJson<T>(json: string | undefined, fallback: T): T {
  try {
    return JSON.parse(json || "") ?? fallback;
  } catch {
    return fallback;
  }
}
export function activitiesFor(day: PlannerDay): Activity[] {
  const raw = readJson<unknown>(day.activitiesJson, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (a) =>
        a &&
        typeof a.title === "string" &&
        Number.isFinite(a.minutes) &&
        a.minutes > 0,
    )
    .map((a, i) => ({
      ...a,
      skill: a.skill === "immersion" ? "listening" : a.skill,
      id: a.id || `${day.dateKey}-legacy-${i}`,
      checked: day.completed || !!a.checked,
      steps:
        Array.isArray(a.steps) && a.steps.length >= 3
          ? a.steps
          : legacyActivitySteps(a.skill, a.guidance || a.title, a.minutes),
    }));
}
export function validatedMinutes(day: PlannerDay) {
  return day.isRestDay
    ? 0
    : day.completed
      ? day.totalMinutes
      : activitiesFor(day)
          .filter((a) => a.checked)
          .reduce((n, a) => n + a.minutes, 0);
}
/** Steps that complete the day's mission; reviews and the end-of-day check are extras. */
const OPTIONAL_ROLES = ["review", "exit", "simulation-feedback"];

/**
 * An achievable daily goal: the mission's input, one language step and its
 * output (or the simulation). Unlike `completed`, it never ticks unfinished work.
 * Days planned before briefs existed meet it at 75% of their planned minutes.
 */
export function dailyGoal(day: PlannerDay) {
  const activities = activitiesFor(day);
  const threaded = activities.filter((a) => a.brief);
  if (!threaded.length) {
    const total = activities.reduce((n, a) => n + a.minutes, 0);
    const done = activities.filter((a) => a.checked).reduce((n, a) => n + a.minutes, 0);
    return {
      met: total > 0 && done >= total * 0.75,
      required: activities.length,
      done: activities.filter((a) => a.checked).length,
      next: activities.find((a) => !a.checked),
      mission: undefined,
      words: [] as string[],
      structure: undefined as string | undefined,
    };
  }
  const core = threaded.filter((a) => ["input", "output", "simulation"].includes(a.brief!.dayRole));
  const language = threaded.filter((a) => ["vocabulary", "grammar"].includes(a.brief!.dayRole));
  const languageDone = !language.length || language.some((a) => a.checked);
  const required = core.length + (language.length ? 1 : 0);
  const done = core.filter((a) => a.checked).length + (language.length && languageDone ? 1 : 0);
  const thread = threaded.find((a) => a.brief!.mission);
  return {
    met: required > 0 && done === required,
    required,
    done,
    next: activities.find((a) => !a.checked && !OPTIONAL_ROLES.includes(a.brief?.dayRole || "")) ||
      activities.find((a) => !a.checked),
    mission: thread?.brief!.mission,
    words: thread?.brief!.targets.words || [],
    structure: thread?.brief!.targets.grammarTitle,
  };
}

export function missedActivities<T extends PlannerDay>(
  days: T[],
  today: string,
) {
  return days
    .filter((day) => day.dateKey < today && !day.isRestDay && !day.completed)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .flatMap((day) => {
      const goalMet = dailyGoal(day).met;
      // Optional extras of a day whose mission was done never become backlog.
      return activitiesFor(day)
        .filter(
          (activity) =>
            !activity.checked &&
            !(goalMet && OPTIONAL_ROLES.includes(activity.brief?.dayRole || "")),
        )
        .map((activity) => ({ day, activity }));
    });
}
export function selectedWeekdays(selected?: number[], frequency = 5) {
  const days = selected ?? Array.from({ length: frequency }, (_, i) => i + 1);
  if (
    !days.length ||
    days.length > 7 ||
    new Set(days).size !== days.length ||
    days.some((d) => !Number.isInteger(d) || d < 1 || d > 7)
  )
    throw new Error("Choisissez au moins un jour d’étude valide.");
  return [...days].sort((a, b) => a - b);
}
export function inferWeekdays(
  profileJson: string | undefined,
  days: PlannerDay[],
) {
  const profile = readJson<{ selectedWeekdays?: number[] }>(profileJson, {});
  if (profile.selectedWeekdays?.length)
    return selectedWeekdays(profile.selectedWeekdays);
  const firstWeek = days
    .slice(0, 7)
    .filter((d) => !d.isRestDay)
    .map((d) => weekday(d.dateKey));
  return firstWeek.length
    ? [...new Set(firstWeek)].sort((a, b) => a - b)
    : DEFAULT_WEEKDAYS;
}
export function plannerPreview(config: {
  currentLevel: string;
  targetLevel: string;
  planMode: "pace" | "goal";
  hoursPerDay: number;
  startDate: string;
  endDate?: string;
  selectedWeekdays?: number[];
  weeklyRhythm?: number;
}) {
  dateOrdinal(config.startDate);
  if (config.endDate && config.planMode === "goal") dateOrdinal(config.endDate);
  const weekdays = selectedWeekdays(
    config.selectedWeekdays,
    config.weeklyRhythm ?? 5,
  );
  const totalHours = estimateHours(config.currentLevel, config.targetLevel);
  const timeline = calculateTimeline({
    ...config,
    totalHours,
    weeklyRhythm: weekdays.length,
  });
  if (config.planMode === "goal") {
    const available = Array.from({ length: timeline.totalDays }, (_, i) =>
      addDays(config.startDate, i),
    ).filter((date) => weekdays.includes(weekday(date))).length;
    if (!available)
      throw new Error(
        "Aucun jour d’étude n’est disponible avant cette échéance.",
      );
    timeline.requiredHoursPerDay = totalHours / available;
    timeline.scheduledHoursPerDay = Math.min(3.5, timeline.requiredHoursPerDay);
    timeline.warning = overloadWarning(timeline.requiredHoursPerDay);
  }
  const dailyMinutes = Math.max(
    1,
    Math.min(210, Math.round(timeline.scheduledHoursPerDay * 60)),
  );
  let remaining = totalHours * 60;
  const sessions: { dateKey: string; minutes: number }[] = [];
  let cursor = config.startDate;
  // Pace plans cover the pool. Goal plans never silently extend the deadline.
  while (
    remaining > 0 &&
    (config.planMode === "pace" || cursor < timeline.endDate)
  ) {
    if (weekdays.includes(weekday(cursor))) {
      const minutes = Math.min(remaining, dailyMinutes);
      sessions.push({ dateKey: cursor, minutes });
      remaining -= minutes;
    }
    cursor = addDays(cursor, 1);
    if (sessions.length > 100000)
      throw new Error("Choisissez un rythme plus soutenu.");
  }
  return {
    ...timeline,
    selectedWeekdays: weekdays,
    totalHours,
    dailyMinutes,
    sessions,
    actualEndDate: sessions.at(-1)?.dateKey ?? null,
    scheduledMinutes: totalHours * 60 - remaining,
    uncoveredMinutes: remaining,
    calendarDays:
      config.planMode === "goal"
        ? timeline.totalDays
        : Math.max(1, dateOrdinal(cursor) - dateOrdinal(config.startDate)),
  };
}
export function updateCompletion(
  day: PlannerDay,
  change: { activityId?: string; checked?: boolean; completed?: boolean },
) {
  if (day.isRestDay)
    throw new Error("Une journée de repos ne peut pas être validée.");
  const activities = activitiesFor(day);
  if (change.activityId) {
    const found = activities.find((a) => a.id === change.activityId);
    if (!found)
      throw new Error("Activité introuvable. Actualisez le programme.");
    found.checkedAt = change.checked
      ? found.checkedAt || new Date().toISOString()
      : undefined;
    found.checked = !!change.checked;
  } else if (change.completed !== undefined)
    activities.forEach((a) => {
      a.checkedAt = change.completed
        ? a.checkedAt || new Date().toISOString()
        : undefined;
      a.checked = change.completed;
    });
  return {
    activitiesJson: JSON.stringify(activities),
    completed: activities.length
      ? activities.every((a) => a.checked)
      : !!change.completed,
  };
}

// Older plans can contain oversized tasks. Split them without losing practice minutes.
export function boundedActivityParts(
  activity: Activity,
  dailyBudget = 40,
): Activity[] {
  // New assignments are already bounded, and timed sections must remain intact.
  if (
    activity.practiceFormat === "timed" ||
    (activity.learningStage && activity.minutes <= dailyBudget) ||
    (!activity.learningStage && activity.minutes <= Math.min(40, dailyBudget))
  )
    return [activity];
  const stages = [
    "Repérer les éléments utiles",
    "Appliquer sans modèle",
    "Corriger et expliquer",
    "Réutiliser dans une autre situation",
  ];
  const count = Math.ceil(activity.minutes / Math.min(35, dailyBudget));
  const base = Math.floor(activity.minutes / count);
  return Array.from({ length: count }, (_, index) => {
    const objective = activity.learningStage
      ? index === 0
        ? "Réaliser la réponse sans correction"
        : "Analyser et corriger la réponse précédente"
      : stages[index % stages.length];
    const guidance = `${objective}. ${index > 0 ? "Reprenez votre réponse précédente, comparez-la à la correction, expliquez deux erreurs et réécrivez les passages concernés." : "Réalisez la consigne suivante sans consulter la correction."} Consigne de référence : ${activity.guidance || activity.title}.`;
    const part: Activity = {
      ...activity,
      id: index ? `${activity.id}-stage-${index + 1}` : activity.id,
      skill: activity.skill === "immersion" ? "listening" : activity.skill,
      minutes:
        count === 2 && activity.learningStage
          ? index === 0
            ? Math.min(dailyBudget, Math.max(20, activity.minutes - 15))
            : activity.minutes -
              Math.min(dailyBudget, Math.max(20, activity.minutes - 15))
          : base + (index < activity.minutes % count ? 1 : 0),
      title: `${objective} · ${activity.title}`,
      guidance,
      objective,
      learningStage:
        index === 0
          ? activity.learningStage || ("recognition" as const)
          : activity.learningStage
            ? "correction"
            : index === 1
              ? ("application" as const)
              : ("correction" as const),
      steps: [
        objective,
        index > 0
          ? "Comparez votre réponse et expliquez les corrections."
          : "Réalisez cette étape sans consulter la correction.",
        "Vérifiez votre réponse et expliquez une erreur.",
      ],
      deliverable: `${objective} : une réponse vérifiée et une correction expliquée.`,
      lessonDraft: activity.lessonDraft
        ? { ...activity.lessonDraft, instructions: guidance }
        : undefined,
    };
    if (part.grammarTopicId) part.appLink = grammarLaunchLink(part);
    return part;
  });
}

export function rescheduleRemaining(
  days: PlannerDay[],
  config: {
    today: string;
    startDate: string;
    endDate: string;
    hoursPerDay: number;
    selectedWeekdays: number[];
    planMode?: "pace" | "goal";
    backlog?: Activity[];
  },
) {
  dateOrdinal(config.today);
  const weekdays = selectedWeekdays(config.selectedWeekdays);
  const budget = Math.round(config.hoursPerDay * 60);
  if (budget < 30 || budget > 210)
    throw new Error("Choisissez entre 30 min et 3 h 30 par jour.");
  const ordered = [...days].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const queue = ordered.flatMap((day) =>
    activitiesFor(day)
      .filter((a) => !a.checked)
      .flatMap((activity) => boundedActivityParts(activity, budget))
      .map((a) => ({ activity: a, from: day.dateKey })),
  );
  queue.push(
    ...(config.backlog || [])
      .flatMap((activity) => boundedActivityParts(activity, budget))
      .map((activity) => ({
        activity,
        from: config.endDate,
      })),
  );
  if (queue.some(({ activity }) => activity.minutes > budget))
    throw new Error(
      "Une activité dépasse ce rythme. Choisissez un temps quotidien plus long avant de déplacer les séances.",
    );
  const revised = new Map(
    ordered.map((day) => [
      day.dateKey,
      {
        ...day,
        activitiesJson: JSON.stringify(
          activitiesFor(day).filter((a) => a.checked),
        ),
      },
    ]),
  );
  let cursor =
    config.today > config.startDate ? config.today : config.startDate;
  let index = 0;
  let movedActivities = 0;
  let movedMinutes = 0;
  const affected = new Set<string>();
  const sourceDates = new Map(
    ordered.flatMap((day) =>
      activitiesFor(day)
        .filter((a) => a.checked)
        .map((a) => [a.id, day.dateKey] as const),
    ),
  );
  while (
    index < queue.length &&
    (config.planMode !== "goal" || cursor < config.endDate)
  ) {
    let day = revised.get(cursor);
    if (!day) {
      day = {
        dateKey: cursor,
        weekNumber:
          Math.floor(
            (dateOrdinal(cursor) - dateOrdinal(config.startDate)) / 7,
          ) + 1,
        dayLabel: "Séance replanifiée",
        themeLabel: "Reprise du programme",
        activitiesJson: "[]",
        notesJson: "{}",
        totalMinutes: 0,
        completed: false,
        isRestDay: !weekdays.includes(weekday(cursor)),
      };
      revised.set(cursor, day);
    }
    const kept = activitiesFor({ ...day, completed: false });
    let used = kept.reduce((n, a) => n + a.minutes, 0);
    if (!day.completed && weekdays.includes(weekday(cursor))) {
      while (
        index < queue.length &&
        used + queue[index].activity.minutes <= budget
      ) {
        const candidate = queue[index].activity;
        if (candidate.reviewSourceId) {
          const sourceDate = sourceDates.get(candidate.reviewSourceId);
          if (!sourceDate)
            throw new Error(
              "La découverte liée à ce rappel est introuvable. Régénérez le programme.",
            );
          if (cursor < addDays(sourceDate, candidate.reviewInterval || 1))
            break;
        }
        const item = queue[index++];
        sourceDates.set(item.activity.id, cursor);
        kept.push(item.activity);
        used += item.activity.minutes;
        if (item.from !== cursor) {
          movedActivities++;
          movedMinutes += item.activity.minutes;
          affected.add(item.from);
          affected.add(cursor);
        }
      }
      day.activitiesJson = JSON.stringify(kept);
    }
    cursor = addDays(cursor, 1);
  }
  const result = [...revised.values()]
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .map((day) => {
      // Preserve completed days byte-for-byte, and retain notes on their original dates.
      const original = ordered.find((d) => d.dateKey === day.dateKey);
      if (original?.completed) return original;
      const activities = activitiesFor({ ...day, completed: false });
      return {
        ...day,
        totalMinutes: activities.reduce((n, a) => n + a.minutes, 0),
        completed:
          day.dateKey < config.today
            ? !!original?.completed
            : activities.length > 0 && activities.every((a) => a.checked),
        isRestDay:
          day.dateKey < config.today
            ? !!original?.isRestDay
            : !activities.length,
        activitiesJson: JSON.stringify(activities),
      };
    });
  const last =
    result.filter((d) => !d.isRestDay).at(-1)?.dateKey || config.endDate;
  return {
    days: result,
    endDate:
      config.planMode === "goal"
        ? config.endDate
        : last > config.endDate
          ? last
          : config.endDate,
    unallocatedActivities: queue.slice(index).map((item) => item.activity),
    uncoveredMinutes: queue
      .slice(index)
      .reduce((n, item) => n + item.activity.minutes, 0),
    movedActivities,
    movedMinutes,
    affectedSessions: affected.size,
    remainingMinutes: queue.reduce((n, item) => n + item.activity.minutes, 0),
  };
}
