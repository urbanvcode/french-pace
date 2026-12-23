// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { isTruth } from "@/lib/quiz/truth";
/** Shared pedagogical requirements for generated quizzes, independent of output schema. */
export const quizQualityGuidance = `QUALITÉ PÉDAGOGIQUE OBLIGATOIRE
- Teste une compétence précise par question : comprendre un sens en contexte, choisir une collocation, distinguer des intentions ou registres, appliquer une règle, interpréter une inférence ou reformuler fidèlement. Une question doit nécessiter de lire et comparer les réponses, pas de repérer un mot répété.
- Pour une question demandant quelle phrase emploie correctement un mot ou une expression, toutes les options doivent contenir ce même mot (ou ses formes fléchies). Ne mets jamais le verbe ciblé uniquement dans la bonne réponse. Pour une phrase à compléter, propose des candidats de même catégorie et de forme compatible avec la syntaxe, sauf si cette distinction grammaticale est précisément la compétence évaluée.
- Construis un à trois distracteurs plausibles à partir de confusions réelles : sens proche mais inadapté au contexte, collocation incorrecte, registre incompatible, interprétation trop large, détail inversé, confusion de temps ou d’accord ciblée. Évite les mots hors sujet, les phrases absurdes et les réponses éliminables sans la compétence visée.
- Donne un contexte suffisamment précis pour qu’une seule option soit défendable. Si plusieurs formulations sont naturelles, précise l’intention, la chronologie ou la situation, ou réécris les options. Ne transforme pas une préférence stylistique en erreur absolue.
- Garde des options parallèles : même type de réponse, longueur et niveau de détail comparables. La bonne réponse ne doit pas être signalée par sa longueur, une formulation plus soignée, un indice grammatical involontaire ou la reprise exclusive des mots de la question. Pas de toutes/aucune des réponses.
- Si l’objectif grammatical est le choix du mode ou du temps, ne laisse pas l’accord sujet/verbe éliminer tous les distracteurs : propose des formes compatibles avec la personne pour que le mode ou la chronologie soit décisif. Si la question demande un message pratique, toutes les options doivent être de vrais messages pratiques; si elle demande une suite d’actions, toutes les suites doivent être réalistes.
- Varie aussi la formulation des énoncés : pas plus de deux questions avec le même énoncé générique (« Complétez la phrase. », « Choisissez la forme qui convient. ») ; formule plutôt la question à partir de sa situation (ce que la personne veut dire, à qui, à quel moment).
- Varie les opérations intellectuelles au fil de la série sans sortir de l’objectif : compréhension en situation, contrastes de sens, reformulation, décision pratique, correction justifiée. Ne recycle pas la même question avec un autre nom. Respecte le niveau CECR : augmente la profondeur de compréhension, pas la rareté artificielle du vocabulaire ni les pièges gratuits. La reconnaissance simple reste pertinente si elle est l’objectif explicite, mais doit demander une véritable distinction.
- Pour la lecture et l’écoute, fonde la réponse sur une preuve de la source; les distracteurs peuvent reprendre ses mots avec une relation, intention ou conséquence erronée. Ne laisse pas la seule correspondance lexicale révéler la réponse.
- Dans l’explication, donne l’indice décisif et explique les erreurs des distracteurs, de façon concise et spécifique; ne te contente pas de “c’est correct” ou “cela ne convient pas”. Ne divulgue pas cette explication avant la réponse.
- AVANT de retourner le JSON, résous chaque question sans consulter son corrigé. Vérifie une seule bonne réponse, un à trois distracteurs justifiables et l’absence d’indices de surface. Réécris toute question solvable par simple repérage du mot cible. Répartis les bonnes réponses entre les positions sans créer de motif prévisible. Conserve strictement le schéma JSON demandé; n’ajoute pas ce contrôle interne à la réponse.`;

type ChoiceQuestion = {
  id?: string;
  question: string;
  sourceText?: string;
  audioText?: string;
  responseType?: string;
  options: string[];
  correctIndex: number;
};
export const key = (text: string) =>
  text
    .normalize("NFC")
    .toLocaleLowerCase("fr")
    .replace(/[«»“”"']/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const contains = (text: string, form: string) =>
  ` ${key(text)} `.includes(` ${key(form)} `);

const sameWordRules = (question: string) => ({
  useQuestion:
    /(?:phrase|énoncé)/i.test(question) &&
    /(?:emploie|employer|emploi|utilise|utiliser|utilisation)/i.test(question),
  explicitInclusion: /(?:doit|doivent)\s+(?:inclure|contenir)/i.test(question),
});
/** The question is about a word, so every option has to carry that word. */
export const requiresSameWord = (question: string) => {
  const { useQuestion, explicitInclusion } = sameWordRules(question);
  return useQuestion || explicitInclusion;
};

/** Conservative surface checks; applied only to fresh content, never to saved attempts. */
/** The right answer is far longer than every distractor: guessable without the skill. */
export function lengthGiveaway(question: Pick<ChoiceQuestion, "options" | "correctIndex">) {
  const right = question.options[question.correctIndex];
  if (right === undefined || question.options.length < 3 || isTruth(question.options)) return null;
  const others = question.options.filter((_, index) => index !== question.correctIndex).map((option) => option.length);
  const longest = Math.max(...others);
  return right.length >= longest * 1.5 && right.length - longest >= 15
    ? `${right.length} caractères contre ${longest} au plus pour les autres`
    : null;
}

function rejectLengthGiveaway(question: Pick<ChoiceQuestion, "options" | "correctIndex">, label: string) {
  const giveaway = lengthGiveaway(question);
  if (giveaway)
    throw new Error(
      `${label} : la bonne réponse se repère à sa longueur (${giveaway}). Donnez aux options une longueur et un niveau de détail comparables : allongez les distracteurs ou resserrez la bonne réponse.`,
    );
}

export async function validateQuizQuality(
  questions: ChoiceQuestion[],
  targets: string[] = [],
  formsFor: (word: string) => Promise<string[]> = async (word) => [word],
  /** Planner activities also refuse a right answer that stands out by its length. */
  options: { lengthCheck?: boolean } = {},
) {
  const seen = new Set<string>();
  const forms = new Map<string, string[]>();
  for (const [index, question] of questions.entries()) {
    const label = `Question ${question.id || index + 1}`;
    // Questions often share their wording (« Complétez la phrase. ») and differ
    // by the sentence shown or heard; the learner sees all three.
    const signature = key(`${question.question} ${question.sourceText || ""} ${question.audioText || ""}`);
    if (seen.has(signature))
      throw new Error(
        `${label} : énoncé répété. Variez la compétence ou la situation, pas seulement l’identifiant.`,
      );
    seen.add(signature);
    if (question.responseType !== "choice") continue;
    if (new Set(question.options.map(key)).size !== question.options.length)
      throw new Error(
        `${label} : options équivalentes après normalisation. Fournissez deux à quatre réponses distinctes.`,
      );
    // A contextual sentence-use question must not become a word-spotting exercise.
    const { useQuestion, explicitInclusion } = sameWordRules(question.question);
    if (!useQuestion && !explicitInclusion) {
      if (options.lengthCheck) rejectLengthGiveaway(question, label);
      continue;
    }
    const quoted = [
      ...question.question.matchAll(/[«“"]\s*([^«»“”"]+?)\s*[»”"]/g),
    ].map((match) => match[1]);
    const candidates = [
      ...new Set([
        ...targets.filter((word) => contains(question.question, word)),
        ...quoted,
      ]),
    ];
    const matchesAll = question.options.map(() => true);
    for (const target of candidates) {
      if (target.split(/\s+/).length > 5) continue;
      if (!forms.has(target))
        forms.set(target, [...new Set([target, ...(await formsFor(target))])]);
      const inventory = forms.get(target)!;
      const matches = question.options.map((option) =>
        inventory.some((form) => contains(option, form)),
      );
      matches.forEach((match, index) => {
        matchesAll[index] &&= match;
      });
      if (
        matches[question.correctIndex] &&
        matches.filter(Boolean).length === 1
      )
        throw new Error(
          `${label} : la bonne réponse est la seule contenant le mot cible ${JSON.stringify(target)} ou une forme fléchie. Utilisez ce mot dans toutes les options et testez réellement son sens ou son emploi en contexte.`,
        );
    }
    if (
      explicitInclusion &&
      candidates.length > 1 &&
      matchesAll[question.correctIndex] &&
      matchesAll.filter(Boolean).length === 1
    )
      throw new Error(
        `${label} : seule la bonne option contient tous les mots imposés. Incluez-les dans chaque option afin de tester leur emploi, pas leur présence.`,
      );
    if (options.lengthCheck) rejectLengthGiveaway(question, label);
  }
}
