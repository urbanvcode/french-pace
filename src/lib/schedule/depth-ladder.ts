import type { Activity } from "./planner";
import type { PracticedExercise } from "./vocabulary-ladder";

/** A new version of the same activity goes one step deeper on the same
 * subject instead of swapping it for a look-alike: about two thirds depth,
 * one third new ground. Vocabulary has its own per-word ladder; listening
 * keeps its own fresh-situation rules. */
const DEPTH_LADDER = [
  {
    key: "approfondir",
    step: "APPROFONDIR : reste sur le même sujet et prolonge la même situation (mêmes personnes plus tard, ou la même décision vue sous un autre angle) avec une complication nouvelle : coût caché, condition, changement d’avis, conséquence imprévue. Texte ou document 20 à 30 % plus riche, vocabulaire un peu plus précis.",
    questions: "moins de repérage littéral ; davantage d’inférence, de cause et conséquence, d’attitude implicite et de sens d’un mot en contexte ; distracteurs plus proches, chacun plausible à une lecture rapide.",
  },
  {
    key: "élargir",
    step: "ÉLARGIR : garde le sujet et ajoute une voix ou un document voisin (l’autre partie concernée, une annonce, un courriel, un avis) qui nuance ou contredit en partie la version précédente. Informations partielles ou conditionnelles à recouper.",
    questions: "comparaison et recoupement entre sources, hypothèses et conditions, justification par la formulation exacte, distinction entre fait, opinion et supposition.",
  },
  {
    key: "transférer",
    step: "TRANSFÉRER : haut du niveau CECR demandé. Même sujet, enjeu plus abstrait ou plus général (règle, compromis, conseil à quelqu’un d’autre), registre plus soutenu, opinions moins explicites.",
    questions: "intention de l’auteur, nuance entre deux reformulations proches, ton et registre, conclusion à tirer ou conseil à donner à partir du document.",
  },
] as const;

const cut = (text: string, length = 140) =>
  text.length > length ? `${text.slice(0, length)}…` : text;

/** Generation guidance for the next version of an activity already practised:
 * the next rung of depth, what stays and what changes, and the learner's
 * misses to revisit through new evidence rather than the same question. */
export function depthLadderGuidance(activity: Activity, practiced: PracticedExercise[]) {
  if (!practiced.length || activity.skill === "vocabulary" || activity.skill === "listening") return "";
  const rung = DEPTH_LADDER[Math.min(practiced.length, DEPTH_LADDER.length) - 1];
  const missed = practiced
    .flatMap(({ exercise, verdicts }) =>
      exercise.format === "writing" || !verdicts
        ? []
        : exercise.questions.filter((question) => verdicts[question.id] && verdicts[question.id] !== "correct"),
    )
    .slice(0, 4)
    .map((question) => cut(question.question));
  return `
APPROFONDISSEMENT (version ${practiced.length + 1} de cette activité ; l’élève a déjà fait ${practiced.length === 1 ? "la version précédente" : `${practiced.length} versions`}) :
Une nouvelle version n’est pas une copie déguisée ni un sujet entièrement différent : elle va plus loin. Environ deux tiers d’approfondissement du même sujet, un tiers de nouveauté. Changer seulement les prénoms, les chiffres ou le décor ne compte pas comme une nouvelle version ; remplacer tout le sujet non plus.
${rung.step}
Questions de cette version : ${rung.questions} Reprends au plus deux types de questions de la version précédente, avec d’autres indices.
${missed.length ? `Points manqués à retravailler par de nouveaux indices, jamais avec la même question : ${JSON.stringify(missed)}.\n` : ""}${activity.skill === "grammar" ? "Grammaire : même règle, contextes moins prévisibles, cas limites et exceptions fréquentes, phrases plus longues où le choix dépend du sens.\n" : ""}${activity.skill === "writing" || activity.skill === "speaking" ? "Production : même tâche, une contrainte en plus (argument opposé à intégrer, registre imposé, connecteurs de nuance) et une longueur légèrement supérieure.\n" : ""}Garde l’objectif, les notions, les mots ciblés et le niveau CECR de la mission. Ces règles priment sur les consignes générales de variété ci-dessus.`;
}
