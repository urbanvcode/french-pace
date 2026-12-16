// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Lines that get a learner out of trouble in any oral exam: not understanding, needing time,
 * missing a word, being asked to explain, being interrupted or challenged. Fixed, not generated:
 * they are the same in every activity, so the learner can learn them once.
 */
export type RescueLine = { french: string; english: string; use: string };

export const speakingRescueLines: RescueLine[] = [
  { french: "Pardon, pourriez-vous répéter la question ?", english: "Sorry, could you repeat the question?", use: "Vous n’avez pas compris" },
  { french: "Si je comprends bien, vous me demandez si…", english: "If I understand correctly, you’re asking me whether…", use: "Vérifier la question" },
  { french: "C’est une bonne question. Laissez-moi réfléchir un instant.", english: "That’s a good question. Let me think for a moment.", use: "Gagner du temps" },
  { french: "Comment dire… c’est une sorte de…", english: "How can I put it… it’s a kind of…", use: "Un mot vous manque" },
  { french: "Je ne trouve pas le mot exact, mais c’est ce qui sert à…", english: "I can’t find the exact word, but it’s what is used for…", use: "Un mot vous manque" },
  { french: "Autrement dit, je veux dire que…", english: "In other words, I mean that…", use: "Expliquer autrement" },
  { french: "C’est vrai que…, mais je pense quand même que…", english: "It’s true that…, but I still think that…", use: "Répondre à une objection" },
  { french: "Pour revenir à ce que je disais, …", english: "To get back to what I was saying, …", use: "Reprendre le fil" },
];
