// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ListeningAudioProgress } from "./listening-audio";

export type ActivityPreparation = {
  stage: "queued" | "content" | "checking" | "repairing" | "saving" | "audio" | "ready" | "failed";
  startedAt: number;
  attemptId?: string;
  /** Writing round of the current preparation, 1-based. */
  round?: number;
  maxRounds?: number;
  audio?: ListeningAudioProgress;
  error?: string;
};
export const activityPreparationLabels: Record<ActivityPreparation["stage"], string> = {
  queued: "Demande en attente",
  content: "Création de votre activité",
  checking: "Vérification des consignes et des réponses",
  repairing: "Ajustement de l’activité après vérification",
  saving: "Enregistrement de l’exercice",
  audio: "Exercice prêt · préparation des voix",
  ready: "Votre activité est prête",
  failed: "La préparation a été interrompue",
};
