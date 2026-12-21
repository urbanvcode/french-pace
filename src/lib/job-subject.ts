// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { AIFeature } from "@/lib/ai/features";
import type { SkillId } from "@/lib/skill-appearance";

/**
 * What a job is about, for its icon in « Vos générations », the bell and the small notice: a
 * competence, or one of the app's other areas. Data only, so server code can import it; the icons
 * are in src/components/ui/SubjectMark.tsx.
 */
export type JobSubject = SkillId | "plan" | "exam" | "lesson" | "news" | "tutor" | "practice" | "ai";

/** In order: the first that matches wins. A key is a route without « /api/ », or a feature's name. */
const SUBJECTS: [RegExp, JobSubject][] = [
  [/^(?:schedule|course-plan)\b/u, "plan"],
  [/^(?:exams?|reading\/exam|reading-exam)\b/u, "exam"],
  [/^(?:listening|voice-director)/u, "listening"],
  [/^(?:speaking|pronunciation)/u, "speaking"],
  [/^reading/u, "reading"],
  [/^writing/u, "writing"],
  [/^(?:grammar|studio)/u, "grammar"],
  [/^(?:vocabulary|word|lookup)/u, "vocabulary"],
  [/^(?:easy-news|news|daily-french)/u, "news"],
  [/^(?:tutor|mini-tutor|learning-help|explain|sentence-explanation)/u, "tutor"],
  [/^(?:analyze|lesson|link|text-analysis|audio-lesson)/u, "lesson"],
  [/^(?:activity|atelier|revanche|quiz|practice|revision|free-french|scheduled-activities)/u, "practice"],
];

export function subjectOfJob({ path, feature }: { path?: string; feature?: AIFeature | string }): JobSubject {
  const key = path ? path.replace(/^\/api\//u, "") : (feature ?? "").replace(/^recipe:/u, "");
  return SUBJECTS.find(([pattern]) => pattern.test(key))?.[1] ?? "ai";
}

/** What an activity's job is doing: making it, marking the learner's answers, or writing another example. */
export type ActivityWork = "making" | "marking" | "example";

/** An activity's job in plain words: what the AI is doing now, and what is there when it ends. */
export function activityWords(work: ActivityWork, step?: string) {
  if (work === "marking") return { doing: "L’IA corrige vos réponses", ready: "Correction prête" };
  if (work === "example") return { doing: "L’IA écrit un autre exemple", ready: "Exemple prêt" };
  const doing =
    step === "Vérification"
      ? "L’IA vérifie et ajuste les questions"
      : step === "Enregistrement"
        ? "Dernière étape : l’enregistrement"
        : "L’IA écrit l’activité";
  return { doing, ready: "Activité prête" };
}
