// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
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
  /** From the starter pack: shown with a « Démo » tag. */
  demo?: boolean;
  /** Its audio was made with a premium voice (ElevenLabs): the card says so. */
  premiumVoice?: boolean;
};
function legacyActivitySteps(skill: string, guidance: string, minutes: number) {
  const focus = guidance.trim().replace(/\s+/g, " ");
  const bySkill: Record<string, string[]> = {
    listening: [
      `Choisissez un extrait de ${Math.max(2, Math.floor(minutes / 5))} à ${Math.max(3, Math.floor(minutes / 3))} minutes lié à : « ${focus} »`,
      "Écoutez une première fois sans pause pour saisir l’idée principale.",
      "Réécoutez en repérant trois informations et deux expressions utiles.",
      "Vérifiez votre compréhension et gardez une expression à réutiliser.",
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
      "Retenez une chose que vous avez découverte.",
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
export type PlanMode = "pace" | "goal" | "open";
/** An open-ended programme plans this many weeks ahead, then adds more as they are used. */
export const OPEN_WEEKS = 4;
/** The catch-up slot keeps this share of a session for new work; the rest holds the week's misses. */
export const CATCH_UP_SHARE = 0.5;
/** How many later activities a day looks through to fill a gap the next one can't (7 Dec 2026). */
export const GAP_LOOKAHEAD = 6;
/** A credited programme still plans at least this share of its benchmark. */
const MIN_PLANNED_SHARE = 0.1;

/**
 * The weekly catch-up slot: the last study day of the week, when the week has at least two.
 * Returns null when there is no slot.
 */
export function catchUpWeekday(weekdays: number[], enabled = true) {
  return enabled && weekdays.length >= 2 ? Math.max(...weekdays) : null;
}
/** Whether a day is its programme's catch-up slot (the profile keeps the slot's weekday). */
export function isCatchUpDay(day: Pick<PlannerDay, "dateKey" | "isRestDay">, slot?: number | null) {
  return !!slot && !day.isRestDay && weekday(day.dateKey) === slot;
}
/** The Monday of a date's week. */
export function weekStart(key: string) {
  return addDays(key, 1 - weekday(key));
}

/**
 * What the learner really practised lately: validated minutes over the four weeks before today,
 * per week and per planned study day, so a new rhythm can be compared with it.
 */
export function realRhythm(days: PlannerDay[], today: string, studyDaysPerWeek: number) {
  const from = addDays(today, -28);
  const recent = days.filter((d) => d.dateKey >= from && d.dateKey < today);
  const minutes = recent.reduce((n, d) => n + validatedMinutes(d), 0);
  const activeWeeks = new Set(
    recent.filter((d) => validatedMinutes(d) > 0).map((d) => weekStart(d.dateKey)),
  ).size;
  return {
    minutes,
    perWeek: Math.round(minutes / 4),
    perStudyDay: Math.round(minutes / (4 * Math.max(1, studyDaysPerWeek))),
    activeWeeks,
  };
}
/** Weeks from the start up to last week in which no planned activity was validated. */
export function missedWeeks(days: PlannerDay[], today: string) {
  const current = weekStart(today);
  const weeks = new Map<string, number>();
  for (const d of days) {
    if (d.isRestDay || d.dateKey >= current) continue;
    const key = weekStart(d.dateKey);
    weeks.set(key, (weeks.get(key) || 0) + validatedMinutes(d));
  }
  return [...weeks.values()].filter((m) => m === 0).length;
}

export function plannerPreview(config: {
  currentLevel: string;
  targetLevel: string;
  planMode: PlanMode;
  hoursPerDay: number;
  startDate: string;
  endDate?: string;
  selectedWeekdays?: number[];
  weeklyRhythm?: number;
  /** Validated minutes from earlier programmes that count toward this one's volume. */
  creditedMinutes?: number;
  /** One lighter study day a week that holds the week's missed work. */
  catchUp?: boolean;
}) {
  dateOrdinal(config.startDate);
  if (config.endDate && config.planMode === "goal") dateOrdinal(config.endDate);
  const weekdays = selectedWeekdays(
    config.selectedWeekdays,
    config.weeklyRhythm ?? 5,
  );
  const slot = catchUpWeekday(weekdays, !!config.catchUp);
  const benchmarkHours = estimateHours(config.currentLevel, config.targetLevel);
  const creditedMinutes = Math.max(0, Math.round(config.creditedMinutes || 0));
  const openSessions = OPEN_WEEKS * weekdays.length - (slot ? OPEN_WEEKS * CATCH_UP_SHARE : 0);
  const totalHours =
    config.planMode === "open"
      ? Math.max(1, Math.round(openSessions * Math.min(3.5, config.hoursPerDay)))
      : Math.max(
          Math.ceil(benchmarkHours * MIN_PLANNED_SHARE),
          Math.round(benchmarkHours - creditedMinutes / 60),
        );
  const timeline = calculateTimeline({
    ...config,
    planMode: config.planMode === "goal" ? "goal" : "pace",
    totalHours,
    weeklyRhythm: weekdays.length,
  });
  if (config.planMode === "goal") {
    const studyDates = Array.from({ length: timeline.totalDays }, (_, i) =>
      addDays(config.startDate, i),
    ).filter((date) => weekdays.includes(weekday(date)));
    // A catch-up slot counts for part of a session: the rest is kept free.
    const available = studyDates.reduce(
      (n, date) => n + (weekday(date) === slot ? CATCH_UP_SHARE : 1),
      0,
    );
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
  const sessions: { dateKey: string; minutes: number; catchUp?: boolean }[] = [];
  let cursor = config.startDate;
  // Pace and open plans cover the pool. Goal plans never silently extend the deadline.
  while (
    remaining > 0 &&
    (config.planMode !== "goal" || cursor < timeline.endDate)
  ) {
    if (weekdays.includes(weekday(cursor))) {
      const catchUp = weekday(cursor) === slot;
      const budget = catchUp ? Math.round(dailyMinutes * CATCH_UP_SHARE) : dailyMinutes;
      const minutes = Math.min(remaining, Math.max(1, budget));
      sessions.push({ dateKey: cursor, minutes, ...(catchUp ? { catchUp } : {}) });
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
    benchmarkHours,
    creditedMinutes: config.planMode === "open" ? 0 : creditedMinutes,
    catchUpWeekday: slot,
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
    planMode?: PlanMode;
    backlog?: Activity[];
    /** Past days from this date to yesterday keep their missed work (it waits for the catch-up slot). */
    holdFrom?: string;
    /** The catch-up slot's weekday: its session keeps part of its time free. */
    catchUpWeekday?: number | null;
    /** A session's own length on a given date, in minutes (a gentle day back). */
    budgets?: Record<string, number>;
  },
) {
  dateOrdinal(config.today);
  const weekdays = selectedWeekdays(config.selectedWeekdays);
  const budget = Math.round(config.hoursPerDay * 60);
  if (budget < 30 || budget > 210)
    throw new Error("Choisissez entre 30 min et 3 h 30 par jour.");
  const budgetOn = (date: string) =>
    config.budgets?.[date] ??
    (weekday(date) === config.catchUpWeekday ? Math.round(budget * CATCH_UP_SHARE) : budget);
  const held = (date: string) =>
    !!config.holdFrom && date >= config.holdFrom && date < config.today;
  const ordered = [...days].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const queue = ordered.filter((day) => !held(day.dateKey)).flatMap((day) =>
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
  const queuedMinutes = queue.reduce((n, item) => n + item.activity.minutes, 0);
  const revised = new Map(
    ordered.map((day) => [
      day.dateKey,
      {
        ...day,
        activitiesJson: JSON.stringify(
          activitiesFor(day).filter((a) => a.checked || held(day.dateKey)),
        ),
      },
    ]),
  );
  let cursor =
    config.today > config.startDate ? config.today : config.startDate;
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
  // A review waits for its interval without holding up the work behind it (7 Dec 2026: a 7-day
  // review at the head of the queue used to leave the rest of the week empty).
  const dueOn = (activity: Activity) => {
    if (!activity.reviewSourceId) return "";
    const sourceDate = sourceDates.get(activity.reviewSourceId);
    // Its discovery is still waiting in the queue: the review can't come first.
    if (!sourceDate && queue.some((item) => item.activity.id === activity.reviewSourceId))
      return "￿";
    if (!sourceDate)
      throw new Error(
        "La découverte liée à ce rappel est introuvable. Régénérez le programme.",
      );
    return addDays(sourceDate, activity.reviewInterval || 1);
  };
  while (
    queue.length &&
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
      let skipped = 0;
      for (let i = 0; i < queue.length; ) {
        const candidate = queue[i].activity;
        if (cursor < dueOn(candidate)) {
          i++;
          continue;
        }
        if (used + candidate.minutes > Math.max(budgetOn(cursor), used ? 0 : candidate.minutes)) {
          // A gap the next activity can't fill takes a later one that fits, a few places ahead.
          if (++skipped > GAP_LOOKAHEAD) break;
          i++;
          continue;
        }
        const [item] = queue.splice(i, 1);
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
  const lastFilled = [...revised.values()]
    .filter((d) => activitiesFor({ ...d, completed: false }).length)
    .map((d) => d.dateKey)
    .sort()
    .at(-1) || "";
  const result = [...revised.values()]
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .map((day) => {
      // Preserve completed days byte-for-byte, and retain notes on their original dates.
      const original = ordered.find((d) => d.dateKey === day.dateKey);
      if (original?.completed || (original && held(day.dateKey))) return original;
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
            : !activities.length &&
              (!weekdays.includes(weekday(day.dateKey)) || day.dateKey > lastFilled),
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
    unallocatedActivities: queue.map((item) => item.activity),
    uncoveredMinutes: queue.reduce((n, item) => n + item.activity.minutes, 0),
    movedActivities,
    movedMinutes,
    affectedSessions: affected.size,
    remainingMinutes: queuedMinutes,
  };
}

/**
 * The catch-up pool (7 Dec 2026): planned days never move. Missed work waits in « À rattraper » for
 * the rest of its week, where the learner can do it or add it to today. Once its week is over,
 * whatever is still undone leaves its past day and joins new sessions after the programme's last
 * one, so the end date moves and nothing already planned is re-packed.
 * Returns only the days that change, or null when nothing waits from earlier weeks.
 */
export function slideMissed(
  days: PlannerDay[],
  config: {
    today: string;
    startDate: string;
    endDate: string;
    hoursPerDay: number;
    selectedWeekdays: number[];
    catchUpWeekday?: number | null;
  },
) {
  const waiting = missedActivities(days, weekStart(config.today));
  if (!waiting.length) return null;
  const weekdays = selectedWeekdays(config.selectedWeekdays);
  const budget = Math.round(Math.min(3.5, Math.max(0.5, config.hoursPerDay)) * 60);
  const budgetOn = (date: string) =>
    weekday(date) === config.catchUpWeekday ? Math.round(budget * CATCH_UP_SHARE) : budget;
  const moving = new Set(waiting.map(({ activity }) => activity.id));
  const changed = new Map<string, PlannerDay>();
  // The past days lose what leaves them; they keep their notes, ticks and completion.
  for (const { day } of waiting) {
    if (changed.has(day.dateKey)) continue;
    const kept = activitiesFor(day).filter((a) => !moving.has(a.id));
    changed.set(day.dateKey, {
      ...day,
      activitiesJson: JSON.stringify(kept),
      totalMinutes: kept.reduce((n, a) => n + a.minutes, 0),
    });
  }
  // Where each activity sits now, so a review keeps its interval after its discovery.
  const placedOn = new Map<string, string>();
  for (const day of days) for (const a of activitiesFor(day)) placedOn.set(a.id, day.dateKey);
  const queue = waiting.flatMap(({ activity }) => boundedActivityParts(activity, budget));
  const byDate = new Map(days.map((d) => [d.dateKey, d]));
  const lastFilled =
    days
      .filter((d) => activitiesFor(d).some((a) => !moving.has(a.id)))
      .map((d) => d.dateKey)
      .sort()
      .at(-1) || config.today;
  let cursor = addDays(lastFilled > config.today ? lastFilled : config.today, 1);
  while (queue.length) {
    if (weekdays.includes(weekday(cursor))) {
      const existing = byDate.get(cursor);
      const kept = existing ? activitiesFor(existing) : [];
      let used = kept.reduce((n, a) => n + a.minutes, 0);
      let skipped = 0;
      for (let i = 0; i < queue.length; ) {
        const candidate = queue[i];
        const source = candidate.reviewSourceId ? placedOn.get(candidate.reviewSourceId) : "";
        if (source && cursor < addDays(source, candidate.reviewInterval || 1)) {
          i++;
          continue;
        }
        if (used + candidate.minutes > Math.max(budgetOn(cursor), used ? 0 : candidate.minutes)) {
          if (++skipped > GAP_LOOKAHEAD) break;
          i++;
          continue;
        }
        queue.splice(i, 1);
        kept.push(candidate);
        placedOn.set(candidate.id, cursor);
        used += candidate.minutes;
      }
      if (kept.length)
        changed.set(cursor, {
          ...(existing || {
            dateKey: cursor,
            weekNumber: Math.floor((dateOrdinal(cursor) - dateOrdinal(config.startDate)) / 7) + 1,
            dayLabel: "Séance ajoutée",
            themeLabel: "Rattrapage",
            notesJson: "{}",
            completed: false,
          }),
          activitiesJson: JSON.stringify(kept),
          totalMinutes: used,
          completed: false,
          isRestDay: false,
        } as PlannerDay);
    }
    cursor = addDays(cursor, 1);
  }
  const lastStudy = [...days.map((d) => (changed.get(d.dateKey) || d)), ...changed.values()]
    .filter((d) => activitiesFor(d).length)
    .map((d) => d.dateKey)
    .sort()
    .at(-1);
  return {
    slid: waiting.length,
    days: [...changed.values()].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    endDate: lastStudy && lastStudy > config.endDate ? lastStudy : config.endDate,
  };
}

/**
 * « Ajouter à aujourd’hui »: one missed activity leaves its past day and joins today's session,
 * which becomes a study day if it was a rest day. Nothing else moves.
 */
export function pullToToday<T extends PlannerDay>(from: T, to: T, activityId: string) {
  const source = activitiesFor(from);
  const activity = source.find((a) => a.id === activityId);
  if (!activity || activity.checked) throw new Error("Activité introuvable. Actualisez le programme.");
  if (to.completed && activitiesFor(to).length)
    throw new Error("La séance d’aujourd’hui est déjà validée.");
  const left = source.filter((a) => a.id !== activityId);
  const joined = [...activitiesFor(to), activity];
  return {
    from: {
      activitiesJson: JSON.stringify(left),
      totalMinutes: left.reduce((n, a) => n + a.minutes, 0),
    },
    to: {
      activitiesJson: JSON.stringify(joined),
      totalMinutes: joined.reduce((n, a) => n + a.minutes, 0),
      isRestDay: false,
      completed: false,
    },
  };
}

/** A gentle day back keeps this share of a session. */
export const GENTLE_SHARE = 0.5;
/**
 * « Reprendre en douceur » (30 Nov 2026): after a break, today is half a session, and everything not
 * done (today's and the days missed) moves forward from today in order; the end date moves with it.
 */
export function gentleDay(
  days: PlannerDay[],
  config: {
    today: string;
    startDate: string;
    endDate: string;
    hoursPerDay: number;
    selectedWeekdays: number[];
    catchUpWeekday?: number | null;
  },
) {
  const hoursPerDay = Math.min(3.5, Math.max(0.5, config.hoursPerDay));
  const today = Math.max(15, Math.round(hoursPerDay * 60 * GENTLE_SHARE));
  return rescheduleRemaining(days, {
    ...config,
    hoursPerDay,
    planMode: "pace",
    holdFrom: config.today,
    budgets: { [config.today]: today },
  });
}
