// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export const listeningActivity = {
  id: "listening-mission",
  skill: "listening",
  category: "listening",
  title: "Reconstruire la chronologie : deux sorties culturelles",
  objective: "Reconstruire la chronologie",
  cefrLevel: "B1",
  minutes: 33,
  learningStage: "recognition" as const,
  guidance:
    "Écoutez un dialogue sur deux sorties culturelles. Reconstruisez la chronologie des décisions et distinguez les obligations de budget des recommandations de lieu.",
  steps: [
    "Écouter l’enregistrement.",
    "Noter les étapes dans l’ordre.",
    "Répondre aux questions de compréhension.",
  ],
  deliverable: "Résumé chronologique des options.",
};
export const listeningExercise = {
  format: "listening" as const,
  listeningType: "chronology" as const,
  title: "Choisir notre sortie de samedi",
  instructions:
    "Écoutez le dialogue, retrouvez l’ordre des décisions et distinguez contraintes et conseils.",
  speakers: [
    { id: "lea", name: "Léa", gender: "female" as const },
    { id: "marc", name: "Marc", gender: "male" as const },
  ],
  turns: [
    {
      speakerId: "lea",
      text: "Pour samedi, on pourrait aller au musée ou au cinéma. Commençons par vérifier notre budget : nous ne devons pas dépasser vingt euros chacun.",
    },
    {
      speakerId: "marc",
      text: "D’accord. Le musée coûte douze euros, alors que le cinéma en coûte huit. Je te conseille le cinéma du centre, car il est près de la gare.",
    },
    {
      speakerId: "lea",
      text: "Ensuite, vérifions les horaires. La séance de dix-neuf heures nous permet de rentrer avant vingt-deux heures. C’est obligatoire pour moi.",
    },
    {
      speakerId: "marc",
      text: "Alors, décidons de voir le film à dix-neuf heures. Pour finir, je réserve les billets. Nous pourrons visiter le musée une autre fois.",
    },
  ],
  hints: ["Repérez d’abord les contraintes, puis les décisions."],
  questions: [
    ...[
      {
        id: "q1",
        question: "Que vérifient-ils en premier ?",
        options: ["Le budget", "Les horaires", "La météo", "Les réservations"],
        correctIndex: 0,
        evidence: "Commençons par vérifier notre budget",
        explanation: "Léa propose de commencer par vérifier le budget.",
      },
      {
        id: "q2",
        question: "Quelle somme ne doivent-ils pas dépasser chacun ?",
        options: ["Huit euros", "Douze euros", "Vingt euros", "Trente euros"],
        correctIndex: 2,
        evidence: "nous ne devons pas dépasser vingt euros chacun",
        explanation: "La limite imposée est de vingt euros par personne.",
      },
      {
        id: "q3",
        question:
          "Quelle proposition est un conseil plutôt qu’une obligation ?",
        options: [
          "Respecter le budget",
          "Choisir le cinéma du centre",
          "Rentrer avant vingt-deux heures",
          "Payer les billets",
        ],
        correctIndex: 1,
        evidence: "Je te conseille le cinéma du centre",
        explanation: "Marc recommande ce cinéma car il est près de la gare.",
      },
      {
        id: "q4",
        question: "Quelle est la dernière étape de leur organisation ?",
        options: [
          "Choisir le musée",
          "Vérifier les horaires",
          "Fixer un budget",
          "Réserver les billets",
        ],
        correctIndex: 3,
        evidence: "Pour finir, je réserve les billets",
        explanation:
          "Marc réserve les billets après la décision de voir le film.",
      },
    ].map((question) => ({
      ...question,
      practiceFormat: "choice" as const,
      responseType: "choice" as const,
    })),
    {
      id: "q5",
      question: "Résumez les décisions dans l’ordre en deux ou trois phrases.",
      practiceFormat: "typed_gap" as const,
      responseType: "text" as const,
      expectedAnswer:
        "Ils vérifient le budget, puis les horaires. Ils choisissent le cinéma à dix-neuf heures et réservent les billets.",
      options: [] as string[],
      correctIndex: 0,
      evidence: "Pour finir, je réserve les billets",
      explanation:
        "Le résumé doit respecter la progression du budget aux horaires, puis au choix et à la réservation.",
    },
  ],
};
