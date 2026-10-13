export type ExamName = "tcf" | "tef";
export type Competency = "reading" | "listening" | "writing" | "speaking";
export const levels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const competencyLabels: Record<Competency, string> = {
  reading: "Compréhension écrite",
  listening: "Compréhension orale",
  writing: "Expression écrite",
  speaking: "Expression orale",
};
export const scoringVersion = "practice-ability-v2";
export const equivalencySource =
  "https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/caregivers/home-care-worker-immigration-pilots/child-care-home-support/eligibility/language-test.html";
// Ascending lower boundaries. The IRCC TCF table groups 10 and higher.
const tcf: Record<Competency, number[]> = {
  reading: [342, 375, 406, 453, 499, 524, 549],
  listening: [331, 369, 398, 458, 503, 523, 549],
  writing: [4, 6, 7, 10, 12, 14, 16],
  speaking: [4, 6, 7, 10, 12, 14, 16],
};
const tef: Record<Competency, number[]> = {
  reading: [306, 352, 393, 434, 462, 503, 546, 573, 615],
  listening: [306, 352, 393, 434, 462, 503, 546, 573, 615],
  writing: [268, 330, 379, 428, 472, 512, 558, 577, 619],
  speaking: [328, 387, 422, 456, 494, 518, 556, 592, 642],
};
export function officialNclc(exam: ExamName, skill: Competency, score: number) {
  const max =
    exam === "tcf" && (skill === "writing" || skill === "speaking") ? 20 : 699;
  if (!Number.isFinite(score) || score < 0 || score > max)
    throw new Error("Score hors échelle.");
  const thresholds = (exam === "tcf" ? tcf : tef)[skill];
  let index = -1;
  thresholds.forEach((min, i) => {
    if (score >= min) index = i;
  });
  return index < 0
    ? "<4"
    : exam === "tcf" && index === 6
      ? "10+"
      : String(index + 4);
}
export function officialCefr(exam: ExamName, skill: Competency, score: number) {
  if (exam === "tcf" && (skill === "writing" || skill === "speaking")) {
    return score < 1
      ? "<A1"
      : score < 4
        ? "A1"
        : score < 6
          ? "A2"
          : score < 10
            ? "B1"
            : score < 14
              ? "B2"
              : score < 18
                ? "C1"
                : "C2";
  }
  return score < 100 ? "<A1" : levels[Math.min(5, Math.floor(score / 100) - 1)];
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
    scale:
      exam === "tcf" && ["writing", "speaking"].includes(skill)
        ? "/20"
        : "/699",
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
  const max =
    exam === "tcf" && ["writing", "speaking"].includes(skill) ? 20 : 699;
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
  const anchors =
    exam === "tcf" ? [2.5, 4.5, 8, 12, 16, 19] : [150, 250, 350, 450, 550, 650];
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
