// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { listeningExerciseSchema } from "../../src/lib/schedule/listening-content";
import { listeningExercise } from "./listening-activity";
export const modernListeningExercise = listeningExerciseSchema.parse({
  ...listeningExercise,
  scene: { setting: "home", description: "Deux amis préparent une sortie" },
  dialoguePlan: {
    situation:
      "Deux amis choisissent une sortie avec un budget et un horaire de retour.",
    speakerGoals: [
      {
        speakerId: "lea",
        personality: "Prudente et organisée",
        intention: "Respecter le budget et rentrer à temps",
      },
      {
        speakerId: "marc",
        personality: "Pragmatique et enthousiaste",
        intention: "Trouver une sortie simple et réserver",
      },
    ],
    beats: [
      {
        purpose: "Évaluer les deux possibilités et le budget",
        turnIndexes: [0, 1],
      },
      {
        purpose: "Vérifier les contraintes puis prendre une décision",
        turnIndexes: [2, 3],
      },
    ],
  },
  turns: listeningExercise.turns.map((turn, index) => ({
    ...turn,
    emotion: index % 2 ? "enthusiastic" : "calm",
    intent: index === 3 ? "decide" : "propose",
  })),
  questions: [
    ...listeningExercise.questions.map((q) => ({
      ...q,
      ...(q.id === "q5"
        ? {
            purpose: "summary",
            question: "Quel résumé respecte les décisions entendues ?",
            practiceFormat: "choice",
            responseType: "choice",
            expectedAnswer: undefined,
            options: [
              "Ils vérifient le budget et les horaires, choisissent le cinéma puis réservent.",
              "Ils réservent le musée avant de vérifier le budget.",
              "Ils choisissent le musée et rentrent après minuit.",
              "Ils annulent la sortie car le cinéma est complet.",
            ],
            correctIndex: 0,
          }
        : {}),
    })),
    {
      id: "order",
      question: "Remettez les décisions dans l’ordre où elles sont prises.",
      practiceFormat: "typed_gap",
      responseType: "text",
      options: [],
      correctIndex: 0,
      expectedAnswer: "Budget, horaires, décision, réservation.",
      evidence: "Commençons par vérifier notre budget",
      explanation:
        "Le budget est examiné avant les horaires et le choix final.",
      task: {
        kind: "chronology",
        items: [
          {
            id: "budget",
            text: "Vérifier le budget",
            evidence: "Commençons par vérifier notre budget",
          },
          {
            id: "hours",
            text: "Vérifier les horaires",
            evidence: "Ensuite, vérifions les horaires",
          },
          {
            id: "choice",
            text: "Choisir la séance",
            evidence: "Alors, décidons de voir le film",
          },
          {
            id: "booking",
            text: "Réserver les billets",
            evidence: "Pour finir, je réserve les billets",
          },
        ],
        correctOrder: ["budget", "hours", "choice", "booking"],
      },
    },
    {
      id: "classify",
      question: "Distinguez les contraintes des conseils.",
      practiceFormat: "typed_gap",
      responseType: "text",
      options: [],
      correctIndex: 0,
      expectedAnswer: "Budget et retour : obligations ; lieu : recommandation.",
      evidence: "C’est obligatoire pour moi",
      explanation:
        "Le budget et l’heure de retour sont des limites imposées, le lieu est un conseil.",
      task: {
        kind: "classification",
        items: [
          {
            id: "budget",
            text: "Ne pas dépasser vingt euros",
            evidence: "nous ne devons pas dépasser vingt euros",
          },
          {
            id: "return",
            text: "Rentrer avant vingt-deux heures",
            evidence: "rentrer avant vingt-deux heures. C’est obligatoire",
          },
          {
            id: "place",
            text: "Aller au cinéma du centre",
            evidence: "Je te conseille le cinéma du centre",
          },
        ],
        categories: [
          { id: "obligation", label: "Obligation" },
          { id: "recommendation", label: "Recommandation" },
        ],
        correctCategories: {
          budget: "obligation",
          return: "obligation",
          place: "recommendation",
        },
      },
    },
  ],
});
export const approvedListeningReview = {
  missionFit: true,
  answerSupport: true,
  levelFit: true,
  freshSituation: true,
  deliveryFit: true,
  issues: [],
};
