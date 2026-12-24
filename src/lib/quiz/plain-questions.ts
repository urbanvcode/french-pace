// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { countWords } from "@/lib/reading-set/shape";

/**
 * How a question on a document is worded (the user, 24 Dec 2026: ours felt « grammatically elite »). In the TCF,
 * the TEF and the DELF it takes 4 to 10 words and its answers 2 to 9, at B2 too: the document is hard, never the
 * question. Blind trial on Luna the same day: with « niveau B1 », « C1 » or no level at all it wrote the same
 * heavy questions, so the level isn't the cause. Short limits with models to follow are what changed it.
 * Plainer is never easier: the learner aims for B2, others for A2 to C2.
 */
export const PLAIN_QUESTIONS = `LA QUESTION EST FACILE À LIRE, COMME AU TCF ET AU TEF, ET RESTE AUSSI DIFFICILE À RÉUSSIR QUE LE NIVEAU LE DEMANDE. La difficulté est dans le document, dans ce qu’il faut comprendre ou déduire et dans des mauvaises réponses proches, jamais dans une phrase lourde.
- Question : 3 à 12 mots, une idée, un verbe simple, comme à voix haute : « Pourquoi Manon appelle-t-elle ? », « Que pense Gilles du marché ? », « Que va faire Karim ? ». Ou un début à finir : « La personne appelle pour… », « Selon la gérante, la salle… ». On sait de qui on parle : « la cliente », « Benoît », pas « elle » tout seul.
- Elle demande surtout un but, une raison, un avis (pour, contre, à condition que), ce que quelqu’un affirme ou va faire, ce qu’on comprend sans que ce soit dit. Un simple détail à repérer, une fois au plus. Pas de « que révèle », « que laisse entendre », « quel rôle joue ».
- Réponses : 2 à 10 mots, une seule idée, toutes de la même forme, et chacune répond vraiment à la question : « Elle a trop de bagages. », « Attendre une place. ». Si l’exercice demande des phrases entières, elles restent courtes.
- La bonne réponse dit l’idée du document avec d’autres mots courants, sans en recopier une phrase. Les mauvaises restent sur le sujet et déforment le document : un détail vrai qui répond à autre chose, une condition oubliée, ce que croit quelqu’un qui a compris à moitié. Aucune ne s’écarte d’un coup d’œil.
- À partir de B2, les mots peuvent être plus précis (« contre-productif », « un manque de moyens ») et les mauvaises réponses plus proches ; la phrase, elle, reste courte et naturelle.`;

/** Grammar and vocabulary, which the exams don't test as such: everyday questions around a sentence that carries
 * the point. Asked for short sentences too, Luna dropped the details that left one right form (24 Dec 2026). */
export const PLAIN_LANGUAGE_QUESTIONS = `LA QUESTION EST SIMPLE À LIRE, COMME ON LA POSERAIT À VOIX HAUTE ; LE POINT TRAVAILLÉ RESTE AUSSI DIFFICILE QUE LE NIVEAU LE DEMANDE. La difficulté est dans la phrase à comprendre et dans des choix qu’on confond vraiment à ce niveau, jamais dans la consigne.
- Une phrase à compléter se présente simplement : « Complétez la phrase. », autant de fois qu’il le faut. Ce qui aide à choisir est dans la phrase ou dans la petite situation, pas dans la consigne. Quand le format demande la phrase à trou dans la question elle-même, elle y reste.
- Une question de sens tient en 12 mots au plus et dit la chose sans employer la forme étudiée : « Quelle phrase dit que le travail était fini avant ? », « Que dit cette phrase ? », « Que répond Nadia ? ».
- Les sens proposés sont courts et concrets, de la même forme : « Le train était déjà parti. », « Le train partait à ce moment-là. ». Les mauvais sont ceux que choisirait quelqu’un qui connaît le mot ou la règle à moitié.
- Cette règle raccourcit la question, jamais la phrase à comprendre ou à compléter : elle garde sa longueur, son niveau et tous les détails qui rendent une seule réponse possible.`;

/** What code can see of a question that is harder to read than its document. */
export function heavyWording(question: string, options: string[], level = "B1") {
  // A higher level may say more, never more stiffly.
  const more = /^C/iu.test(level) ? 6 : /^B2/iu.test(level) ? 2 : 0;
  const asked = countWords(question), longest = Math.max(0, ...options.map(countWords));
  if (asked > 16 + more) return `la question fait ${asked} mots : ${12 + more} au plus, comme on la poserait à voix haute`;
  if (longest > 14 + more) return `une réponse fait ${longest} mots : ${10 + more} au plus`;
  return null;
}
