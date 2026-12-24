// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { countWords } from "@/lib/reading-set/shape";

/**
 * How a question is worded (the user, 24 Dec 2026: ours felt « grammatically elite »). In the TCF and the TEF
 * the document is hard, never the question about it.
 */
export const PLAIN_QUESTIONS = `LA QUESTION ET LES RÉPONSES SONT SIMPLES, comme au TCF et au TEF : la difficulté est dans le document, jamais dans la question.
- Question : 3 à 12 mots, une seule idée, comme on la poserait à voix haute : « Que va faire Karim ? », « Pourquoi Manon appelle-t-elle ? », « Que pense Gilles du marché ? », « Quel est le problème ? ».
- Réponses : 2 à 10 mots de tous les jours, toutes de la même forme : « Elle a trop de bagages. », « Attendre une place. ». Chacune répond vraiment à la question posée : à « Pourquoi… ? », « Pour… » ou « Parce que… ».
- On sait de qui on parle : « la cliente », « Benoît », pas « elle » tout seul.
- À éviter : « Pourquoi une nouvelle commande serait-elle inutile pour le marché ? » (dis : « Pourquoi ne refait-on pas les affiches ? »), « Dans quelle phrase Lucien était-il encore occupé au planning quand Amandine a frappé ? », « Quel compromis acceptent-ils ? » (dis : « Que décident-ils à la fin ? »). Pas de « que révèle », « que laisse entendre », « que montre la réaction » : demande ce que la personne pense, veut ou va faire. Pas de conditionnel, de participe ou de nom abstrait quand un verbe simple suffit.
- Simple ne veut pas dire facile. Le niveau reste entier : il est dans ce qu’il faut comprendre ou déduire, et dans des mauvaises réponses proches, celles qu’on choisit quand on a compris à moitié. Au niveau C1 ou C2, les mots peuvent être plus riches, toujours naturels.`;

/** What code can see of a question that is harder to read than its document. */
export function heavyWording(question: string, options: string[], level = "B1") {
  // A higher level may say more, never more stiffly.
  const more = /^C/iu.test(level) ? 6 : /^B2/iu.test(level) ? 2 : 0;
  const asked = countWords(question), longest = Math.max(0, ...options.map(countWords));
  if (asked > 16 + more) return `la question fait ${asked} mots : ${12 + more} au plus, comme on la poserait à voix haute`;
  if (longest > 14 + more) return `une réponse fait ${longest} mots : ${10 + more} au plus`;
  return null;
}
