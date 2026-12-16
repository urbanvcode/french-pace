// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { PracticeQuestion } from "./grammar";
import {
  normalizePracticeAnswer,
  validateInteractiveQuestion,
} from "./interactive-practice";
import { practicePrompt } from "./practice-presentation";

export const QUIZ_REVIEW_VERSION = "quiz-integrity-v1";
/** Fresh authoring only. Legacy sets remain readable and immutable. */
export function assertFreshQuizIntegrity(questions: PracticeQuestion[]) {
  const ids = new Set<string>();
  const issues: string[] = [];
  for (const q of questions) {
    try {
      const label = `Question ${q.id}`;
      if (ids.has(q.id)) throw new Error(`${label} : identifiant répété.`);
      ids.add(q.id);
      if (!q.instruction?.trim() || q.sourceText === undefined || !q.answerMode)
        throw new Error(
          `${label} : séparez instruction, sourceText et answerMode.`,
        );
      if (!q.learningObjective?.trim() || !q.grammarTargets?.length)
        throw new Error(
          `${label} : précisez learningObjective et grammarTargets enseignés dans la leçon.`,
        );
      if (!validateInteractiveQuestion(q))
        throw new Error(
          `${label} : construction ou format de réponse incohérent.`,
        );
      const source = practicePrompt(q).sentence;
      if (
        q.practiceFormat === "typed_gap" &&
        ((source.match(/_{2,}/g) || []).length !== 1 || q.answerMode !== "word")
      )
        throw new Error(
          `${label} : une lacune doit demander uniquement son contenu.`,
        );
      if (
        q.responseType === "text" &&
        q.practiceFormat !== "typed_gap" &&
        q.answerMode !== "sentence"
      )
        throw new Error(
          `${label} : demandez une phrase complète pour cette reformulation.`,
        );
      if (
        q.practiceFormat === "repair" &&
        (!source ||
          normalizePracticeAnswer(source) ===
            normalizePracticeAnswer(
              q.correctedSentence || q.expectedAnswer || "",
            ))
      )
        throw new Error(
          `${label} : la source doit contenir une véritable erreur.`,
        );
      if (
        q.responseType === "tiles" &&
        q.expectedAnswer &&
        normalizePracticeAnswer(`${q.instruction} ${source}`).includes(
          normalizePracticeAnswer(q.expectedAnswer),
        )
      )
        throw new Error(
          `${label} : la consigne révèle la phrase à reconstruire.`,
        );
      if (!q.responseType || q.responseType === "choice") {
        if (
          !q.options.every((option) =>
            q.feedbackRules?.some(
              (rule) =>
                normalizePracticeAnswer(rule.answer) ===
                  normalizePracticeAnswer(option) &&
                rule.explanation.trim().length >= 12,
            ),
          )
        )
          throw new Error(
            `${label} : fournissez feedbackRules pour chaque option, y compris les alternatives valides mais inadaptées.`,
          );
      }
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      issues.push(error.message);
    }
  }
  if (issues.length) throw new Error(issues.join(" ; "));
}
