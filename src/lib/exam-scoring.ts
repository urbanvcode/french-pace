import {
  cefrFromScore,
  nclcFromScore,
  scoreMaximum,
  sources,
  type Competency,
  type ExamName,
} from "./exams/formats";

export type { Competency, ExamName };
export const levels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const competencyLabels: Record<Competency, string> = {
  reading: "Compréhension écrite",
  listening: "Compréhension orale",
  writing: "Expression écrite",
  speaking: "Expression orale",
};
export const scoringVersion = "practice-ability-v2";
export const equivalencySource = sources["ircc-language-test"].url;
export function officialNclc(exam: ExamName, skill: Competency, score: number) {
  if (
    !Number.isFinite(score) ||
    score < 0 ||
    score > scoreMaximum(exam, skill)
  )
    throw new Error("Score hors échelle.");
  return nclcFromScore(exam, skill, score);
}
export function officialCefr(exam: ExamName, skill: Competency, score: number) {
  return cefrFromScore(exam, skill, score);
}
export type LevelEstimate = {
  status: "provisional" | "insufficient";
  cefr: string;
  nclc: string;
  scoreRange: [number, number] | null;
  centralScore?: number;
  scale: string;
  explanation: string;
  version: string;
};
export function insufficientEstimate(
  exam: ExamName,
  skill: Competency,
  explanation: string,
): LevelEstimate {
  return {
    status: "insufficient",
    cefr: "Estimation insuffisante",
    nclc: "—",
    scoreRange: null,
    scale: `/${scoreMaximum(exam, skill)}`,
    explanation,
    version: scoringVersion,
  };
}
function estimateRange(
  exam: ExamName,
  skill: Competency,
  low: number,
  high: number,
  explanation: string,
  centre = (low + high) / 2,
): LevelEstimate {
  const max = scoreMaximum(exam, skill);
  const range: [number, number] = [
    Math.max(0, Math.floor(low)),
    Math.min(max, Math.ceil(high)),
  ];
  const centralScore = Math.round(Math.max(0, Math.min(max, centre)));
  return {
    status: "provisional",
    cefr: officialCefr(exam, skill, centralScore),
    nclc: officialNclc(exam, skill, centralScore),
    centralScore,
    scoreRange: range,
    scale: `/${max}`,
    explanation,
    version: scoringVersion,
  };
}
// Transparent provisional model, NOT official TCF/TEF item calibration.
// Item band centres are approximate; a 25% guessing floor avoids treating random
// four-choice responses as fluent performance. Broad intervals retain uncertainty.
export function estimateComprehension(
  exam: ExamName,
  skill: "reading" | "listening",
  items: { level: string; correct: boolean }[],
  eligible: boolean,
) {
  if (
    !eligible ||
    items.length < 30 ||
    new Set(items.map((i) => i.level)).size < 5
  )
    return insufficientEstimate(
      exam,
      skill,
      "Une série complète, diversifiée et sans interruption technique est nécessaire.",
    );
  const weighted = items.map((i) => ({
    difficulty: levels.indexOf(i.level as (typeof levels)[number]) + 0.5,
    correct: i.correct,
  }));
  if (weighted.some((i) => i.difficulty < 0))
    return insufficientEstimate(
      exam,
      skill,
      "Difficulté des questions non renseignée.",
    );
  let best = 0,
    bestLog = -Infinity;
  for (let theta = -1; theta <= 7; theta += 0.02) {
    const log = weighted.reduce((sum, i) => {
      const p = 0.25 + 0.75 / (1 + Math.exp(-(theta - i.difficulty) * 1.6));
      return sum + Math.log(i.correct ? p : 1 - p);
    }, 0);
    if (log > bestLog) {
      best = theta;
      bestLog = log;
    }
  }
  const centre = 100 + Math.max(0, Math.min(5.99, best)) * 100;
  return estimateRange(
    exam,
    skill,
    centre - 80,
    centre + 80,
    "Repère de pratique basé sur la difficulté des questions et votre profil de réponses. Ce niveau sert à orienter votre entraînement ; il ne constitue pas un résultat officiel TCF ou TEF.",
    centre,
  );
}
export function estimateExpression(
  exam: ExamName,
  skill: "writing" | "speaking",
  bands: string[],
  eligible: boolean,
) {
  if (
    !eligible ||
    !bands.length ||
    bands.some((b) => !levels.includes(b as (typeof levels)[number]))
  )
    return insufficientEstimate(
      exam,
      skill,
      "Toutes les tâches et les preuves nécessaires doivent être disponibles.",
    );
  const ability =
    bands.reduce(
      (sum, b) => sum + levels.indexOf(b as (typeof levels)[number]),
      0,
    ) / bands.length;
  // CEFR rubric anchors, not a conversion of the legacy /100 or /10 practice mark.
  // TCF A1 is exactly 1/20 on the official grid, so its anchor can't sit higher (13.1).
  const anchors =
    exam === "tcf" ? [1, 4.5, 8, 12, 16, 19] : [150, 250, 350, 450, 550, 650];
  const index = Math.floor(ability),
    fraction = ability - index;
  const centre =
    anchors[index] +
    fraction * (anchors[Math.min(5, index + 1)] - anchors[index]);
  return estimateRange(
    exam,
    skill,
    centre - (exam === "tcf" ? 2 : 70),
    centre + (exam === "tcf" ? 2 : 70),
    "Projection indicative de la grille CECR sur l’échelle de cet examen. Évaluation IA formative, sans calibration officielle.",
    centre,
  );
}
