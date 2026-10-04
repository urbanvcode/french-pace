import { weekday } from "../schedule/planner";

import { GRAMMAR_TOPICS, type GrammarTopic } from "../grammar-topics";

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

const THEMATIC_MODULES = [
  {
    theme: "Société contemporaine & monde du travail",

    vocab:
      "Télétravail, conditions de travail, équilibre vie pro-vie perso, reconversion",
  },

  {
    theme: "Environnement, climat & développement durable",

    vocab: "Énergies renouvelables, biodiversité, empreinte carbone, écogestes",
  },

  {
    theme: "Technologies, intelligence artificielle & médias",

    vocab:
      "Réseaux sociaux, désinformation, algorithmes, protection des données",
  },

  {
    theme: "Culture, arts, patrimoine & francophonie",

    vocab: "Cinéma, littérature, patrimoine historique, diversité linguistique",
  },

  {
    theme: "Éducation, jeunesse & apprentissage",

    vocab:
      "Système éducatif, réformes scolaires, mobilité étudiante, insertion des jeunes",
  },

  {
    theme: "Santé, bien-être & alimentation",

    vocab:
      "Système de soins, prévention, alimentation biologique, santé mentale",
  },

  {
    theme: "Consommation, économie & mondialisation",

    vocab:
      "Pouvoir d'achat, commerce équitable, circuits courts, économie circulaire",
  },

  {
    theme: "Débats citoyens, démocratie & solidarité",

    vocab:
      "Engagement associatif, égalité des chances, justice sociale, vivre-ensemble",
  },
];

export interface DayActivity {
  id: string;

  skill:
    | "grammar"
    | "reading"
    | "writing"
    | "listening"
    | "speaking"
    | "vocabulary"
    | "immersion";

  title: string;

  guidance: string;

  steps?: string[];
  deliverable?: string;
  focusItems?: string[];
  vocabularyDraft?: import("@/lib/schedule/vocabulary-draft").VocabularyDraft;

  minutes: number;

  cefrLevel: string;

  category: string;

  appLink: string | null;

  appLinkLabel?: string | null;

  checked?: boolean;
  grammarTopicId?: string;
  lessonDraft?: import("../schedule/daily-blocks").LessonDraft;
}

export interface GeneratedScheduleDay {
  dateKey: string;

  weekNumber: number;

  dayLabel: string;

  totalMinutes: number;

  activitiesJson: string;

  themeLabel: string;

  isRestDay: boolean;
}

export { sustainableActivities } from "../schedule/daily-blocks";
import { sustainableActivities } from "../schedule/daily-blocks";

export function generateFullCurriculum(params: {
  track: "learning" | "exam";

  currentLevel: string;

  targetLevel: string;

  hoursPerDay: number;

  startDate: string;

  totalDays: number;

  examType?: string;

  aiDays?: any[];
  aiCurriculum?: import("../schedule/daily-blocks").CurriculumWeek[];

  currentSubLevel?: "start" | "mid" | "full";

  targetSubLevel?: "start" | "mid" | "full";

  priorityFocus?:
    "oral" | "listening" | "writing" | "grammar" | "vocabulary" | "balanced";

  weeklyRhythm?: number;

  thematicFocus?: string[];

  selectedWeekdays?: number[];

  sessionMinutes?: Record<string, number>;
}): GeneratedScheduleDay[] {
  const {
    track,

    currentLevel,

    targetLevel,

    hoursPerDay,

    startDate,

    totalDays,

    examType,

    aiDays = [],

    priorityFocus = "balanced",

    weeklyRhythm = 6,

    thematicFocus = [],
  } = params;

  const fromIdx = LEVELS.indexOf(currentLevel);

  const toIdx = LEVELS.indexOf(targetLevel);

  // Relevant grammar topics in progression order

  const relevantTopics = GRAMMAR_TOPICS.filter((t) => {
    const idx = LEVELS.indexOf(t.level);

    return idx >= fromIdx && idx <= toIdx;
  });

  const startDateObj = new Date(startDate);

  const days: GeneratedScheduleDay[] = [];

  const seenDates = new Set<string>();

  const totalWeeks = Math.ceil(totalDays / 7);

  for (let i = 0; i < totalDays; i++) {
    const d = new Date(startDateObj);

    d.setUTCDate(d.getUTCDate() + i);

    const dateKey = d.toISOString().split("T")[0];

    if (seenDates.has(dateKey)) continue;

    seenDates.add(dateKey);

    const weekNum = Math.floor(i / 7) + 1;

    const dayInWeek = (i % 7) + 1; // 1 = Mon .. 7 = Sun

    const isRest = params.sessionMinutes
      ? !params.sessionMinutes[dateKey]
      : params.selectedWeekdays
        ? !params.selectedWeekdays.includes(weekday(dateKey))
        : dayInWeek > weeklyRhythm;

    const progressRatio = i / Math.max(1, totalDays);

    const aiDay = aiDays.find((day) => day?.dateKey === dateKey) || (aiDays[i]?.dateKey ? undefined : aiDays[i]);

    // Determine phase

    let phaseName = "";

    if (progressRatio < 0.2) {
      phaseName =
        track === "exam"
          ? "Diagnostic & Fondations"
          : "Immersion & Réactivation";
    } else if (progressRatio < 0.65) {
      phaseName =
        track === "exam"
          ? "Entraînement Chronométré"
          : "Expansion & Pratique active";
    } else if (progressRatio < 0.85) {
      phaseName =
        track === "exam"
          ? "Approfondissement & Pièges"
          : "Perfectionnement & Nuances";
    } else {
      phaseName =
        track === "exam"
          ? "Simulations & Sprint Final"
          : "Maîtrise & Autonomie";
    }

    // Pick weekly theme from module rotation

    const module = THEMATIC_MODULES[(weekNum - 1) % THEMATIC_MODULES.length];
    const aiWeek = params.aiCurriculum?.find((week) => week?.week === weekNum);

    const weeklyTheme = `${phaseName} · ${typeof aiWeek?.theme === "string" ? aiWeek.theme : module.theme}`;

    // Pick progressive grammar topic

    const grammarTopicIndex =
      (weekNum - 1) % Math.max(1, relevantTopics.length);

    const currentTopic: GrammarTopic | undefined =
      relevantTopics[grammarTopicIndex];

    const dayHours =
      params.sessionMinutes?.[dateKey] !== undefined
        ? params.sessionMinutes[dateKey] / 60
        : hoursPerDay;

    const totalMinutes = isRest ? 0 : Math.min(210, Math.round(dayHours * 60));

    const activities = isRest ? [] : sustainableActivities(
      aiDay && Array.isArray(aiDay.activities) ? aiDay.activities : [],
      dayHours, targetLevel, i + 1, priorityFocus,
      { theme: module.theme, vocabulary: module.vocab, grammarTopic: currentTopic,
        exam: track === "exam" ? examType || "tcf" : "general", curriculum: aiWeek },
    );

    days.push({
      dateKey,

      weekNumber: weekNum,

      dayLabel: `Jour ${i + 1}`,

      totalMinutes,

      activitiesJson: JSON.stringify(activities),

      themeLabel: weeklyTheme,

      isRestDay: isRest,
    });
  }

  return days;
}
