// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { countWords } from "@/lib/reading-set/shape";

/**
 * How a question is worded (the user, 24 Dec 2026: ours felt « grammatically elite »). In the TCF, the TEF
 * and the DELF the document is hard, never the question about it: 4 to 10 words, answers of 2 to 9, at B2 too.
 * Blind trial on Luna the same day: with « niveau B1 », « C1 » or no level at all it wrote the same heavy
 * questions, so the level isn't the cause. Short limits with models to follow are what changed it.
 */
export const PLAIN_QUESTIONS = `COMME AU TCF ET AU TEF : LE DOCUMENT PEUT ÊTRE DIFFICILE, LA QUESTION EST FACILE À LIRE. Le niveau demandé ne concerne que le document et ce qu’il faut y comprendre. La question et les réponses se comprennent en une seule lecture.
- Question : 3 à 10 mots, une idée, un verbe simple : « Pourquoi Manon appelle-t-elle ? », « Que pense Gilles du marché ? », « Que va faire Karim ? ». Ou un début à finir : « Selon la gérante, la salle… ». Courte ne veut pas dire facile : demande surtout une raison, une intention, un avis, une conséquence ou ce qu’on peut comprendre sans que ce soit dit ; un nom, une heure ou un chiffre à repérer, une fois au plus.
- Réponses : 2 à 9 mots, une seule idée, toutes de la même forme : « Elle a trop de bagages. », « Attendre une place. ». Si l’exercice demande des phrases entières, elles restent courtes et courantes.
- La bonne réponse dit l’idée du document comme on la dirait à un ami ; un mot du document peut y rester, jamais toute une phrase. Les mauvaises sont aussi simples : un détail vrai du document qui répond à autre chose, un détail changé, une idée plausible.`;

/** Grammar and vocabulary: the sentence carries the point, the question around it stays plain. Asked for short
 * sentences too, Luna dropped the details that left one right form (live runs, 24 Dec 2026). */
export const PLAIN_LANGUAGE_QUESTIONS = `LA QUESTION EST FACILE À LIRE, COMME AU TCF ET AU TEF : la difficulté est dans le point travaillé et dans la phrase à comprendre, jamais dans la consigne. Le niveau demandé ne concerne pas la façon de poser la question.
- Une phrase à compléter se présente simplement : « Complétez la phrase. », autant de fois qu’il le faut. Ce qui aide à choisir est dans la phrase ou dans la petite situation, pas dans la consigne. Quand le format demande la phrase à trou dans la question elle-même, elle y reste.
- Une question de sens tient en 12 mots au plus et dit la chose sans employer la forme étudiée : « Quelle phrase dit que le travail était fini avant ? », « Que dit cette phrase ? », « Que répond Nadia ? ».
- Les sens proposés sont courts et concrets, de la même forme : « Le train était déjà parti. », « Le train partait à ce moment-là. ». Aucun mot plus difficile que le point travaillé.
- Cette règle raccourcit la question, jamais la phrase à comprendre ou à compléter : elle garde sa longueur et tous les détails qui rendent une seule réponse possible.`;

/** What code can see of a question that is harder to read than its document. */
export function heavyWording(question: string, options: string[]) {
  const asked = countWords(question), longest = Math.max(0, ...options.map(countWords));
  if (asked > 16) return `la question fait ${asked} mots : 10 au plus, comme on la poserait à voix haute`;
  if (longest > 14) return `une réponse fait ${longest} mots : 9 au plus`;
  return null;
}
