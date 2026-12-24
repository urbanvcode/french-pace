// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { countWords } from "@/lib/reading-set/shape";

/**
 * How a question is worded (the user, 24 Dec 2026: ours felt « grammatically elite »). In the TCF and the TEF
 * the document is hard, never the question about it.
 */
export const PLAIN_QUESTIONS = `LA QUESTION ET LES RÉPONSES SONT SIMPLES, comme au TCF et au TEF : la difficulté est dans le document, jamais dans la question.
- Question : 3 à 12 mots, une seule idée, comme on la poserait à voix haute : « Que va faire Karim ? », « Pourquoi Manon appelle-t-elle ? », « Que pense Gilles du marché ? », « Quel est le problème ? ».
- Réponses : 2 à 10 mots de tous les jours, toutes de la même forme : « Elle a trop de bagages. », « Attendre une place. ».
- À éviter : « Pourquoi une nouvelle commande serait-elle inutile pour le marché ? » (dis : « Pourquoi ne refait-on pas les affiches ? »), « Dans quelle phrase Lucien était-il encore occupé au planning quand Amandine a frappé ? », « Quel compromis acceptent-ils ? » (dis : « Que décident-ils à la fin ? »). Pas de conditionnel, de participe ou de nom abstrait quand un verbe simple suffit.`;

/** What code can see of a question that is harder to read than its document. */
export function heavyWording(question: string, options: string[]) {
  const asked = countWords(question), longest = Math.max(0, ...options.map(countWords));
  if (asked > 16) return `la question fait ${asked} mots : 12 au plus, comme on la poserait à voix haute`;
  if (longest > 14) return `une réponse fait ${longest} mots : 10 au plus`;
  return null;
}
