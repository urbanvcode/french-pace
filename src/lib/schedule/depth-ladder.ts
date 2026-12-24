// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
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
    questions: "intention de l’auteur, ton, conclusion à tirer ou conseil à donner à partir du document. Plus difficiles à comprendre, jamais plus longues ni plus savantes.",
  },
] as const;

/** Grammar deepens the decision, not the text: the same notion against its
 * closest rival, then its tricky cases, then mixed into connected French. */
const GRAMMAR_LADDER = [
  "CONTRASTE — oppose la notion à la règle voisine qu’on confond avec elle ; le choix ne se fait que par le sens de la situation (ce qui est réel ou imaginé, achevé ou en cours, certain ou possible).",
  "CAS LIMITES — exceptions fréquentes, formes irrégulières, phrases plus longues où l’indice est plus loin du verbe, et erreurs réalistes d’apprenants à repérer.",
  "INTÉGRATION — la notion mêlée à d’autres temps et constructions dans des phrases suivies ; registre plus soutenu ; justifier pourquoi une forme convient et pas une autre.",
];

const cut = (text: string, length = 140) =>
  text.length > length ? `${text.slice(0, length)}…` : text;

/** Generation guidance for the next version of an activity already practised:
 * the next rung of depth, what stays and what changes, and the learner's
 * misses to revisit through new evidence rather than the same question. */
export function depthLadderGuidance(activity: Activity, practiced: PracticedExercise[]) {
  if (!practiced.length || activity.skill === "vocabulary" || activity.skill === "listening") return "";
  if (activity.skill === "speaking") {
    const rung = ["questions plus précises et relances", "objections et concessions nuancées", "compromis et arguments plus riches"][Math.min(practiced.length - 1, 2)];
    // What the learner struggled with comes back, capped so the version stays
    // mostly new: traps chosen first and expressions revealed instead of
    // rebuilt as firm targets, one unticked self-check as a soft hint.
    const speaking = practiced.flatMap(({ exercise, verdicts }) =>
      exercise.format === "speaking" && verdicts ? [{ exercise, verdicts }] : [],
    );
    const missed = speaking
      .flatMap(({ exercise, verdicts }) =>
        exercise.turns
          .filter((_, index) => verdicts[`turn-${index}`] === "incorrect")
          .map((turn) => `${turn.intent} (${turn.cueEnglish})`),
      )
      .slice(0, 3);
    const forgotten = speaking
      .flatMap(({ exercise, verdicts }) =>
        exercise.turns
          .filter((_, index) => verdicts[`revealed:${index}`] === "revealed")
          .map((turn) => turn.keyPhrase.french),
      )
      .slice(0, Math.max(0, 4 - missed.length));
    const unchecked = speaking
      .flatMap(({ exercise, verdicts }) =>
        exercise.checklist.filter((_, index) => verdicts[`unchecked:${index}`] === "unchecked"),
      )
      .slice(0, missed.length + forgotten.length < 4 ? 1 : 0);
    const targets = [
      missed.length
        ? `L’élève a d’abord choisi le piège pour ces intentions : ${JSON.stringify(missed)}. Fais revenir chacune une fois, reformulée dans un nouveau moment de la scène, avec un piège d’un autre type.`
        : "",
      forgotten.length
        ? `L’élève n’a pas su reconstruire ces expressions de mémoire : ${JSON.stringify(forgotten)}. Réemploie chacune dans une nouvelle réplique modèle, comme keyPhrase d’un moment.`
        : "",
      unchecked.length
        ? `Point d’auto-évaluation non coché, à travailler par un moment adapté si la scène s’y prête : ${JSON.stringify(unchecked)}.`
        : "",
    ].filter(Boolean);
    return `
APPROFONDISSEMENT ORAL (version ${practiced.length + 1}) : même situation et même tâche. Deux tiers de questions plus exigeantes, connecteurs plus riches et objections nouvelles (${rung}), un tiers d’un nouvel angle sur cette situation. Conserve le niveau CECR. Ne recopie pas les répliques déjà travaillées.${targets.length ? ` ${targets.join(" ")}` : ""}`;
  }
  const missed = practiced
    .flatMap(({ exercise, verdicts }) =>
      exercise.format === "writing" || exercise.format === "speaking" || exercise.format === "atelier" || !verdicts
        ? []
        : exercise.questions.filter((question) => verdicts[question.id] && verdicts[question.id] !== "correct"),
    )
    .slice(0, 4)
    .map((question) => cut(question.question));
  if (activity.skill === "grammar") {
    const grammarRung = GRAMMAR_LADDER[Math.min(practiced.length, GRAMMAR_LADDER.length) - 1];
    return `
APPROFONDISSEMENT DE GRAMMAIRE (version ${practiced.length + 1} ; l’élève a déjà fait ${practiced.length === 1 ? "la version précédente" : `${practiced.length} versions`}) :
Même notion, mais la décision devient plus exigeante : ${grammarRung}
Nouvelles phrases et nouvelles situations dans le même fil : aucune phrase des versions précédentes, même reformulée autour d’une autre consigne. Si la version précédente avait un récit, continue-le par un nouveau chapitre (mêmes personnages, nouvelle étape) sans recopier ses phrases.
${missed.length ? `Points manqués à retravailler dans une autre forme d’exercice que celle de l’erreur, jamais avec la même question : ${JSON.stringify(missed)}.\n` : ""}Garde la notion, l’objectif et le niveau CECR de la mission. Ces règles priment sur les consignes générales de variété ci-dessus.`;
  }
  const rung = DEPTH_LADDER[Math.min(practiced.length, DEPTH_LADDER.length) - 1];
  return `
APPROFONDISSEMENT (version ${practiced.length + 1} de cette activité ; l’élève a déjà fait ${practiced.length === 1 ? "la version précédente" : `${practiced.length} versions`}) :
Une nouvelle version n’est pas une copie déguisée ni un sujet entièrement différent : elle va plus loin. Environ deux tiers d’approfondissement du même sujet, un tiers de nouveauté. Changer seulement les prénoms, les chiffres ou le décor ne compte pas comme une nouvelle version ; remplacer tout le sujet non plus.
${rung.step}
Questions de cette version : ${rung.questions} Reprends au plus deux types de questions de la version précédente, avec d’autres indices.
${missed.length ? `Points manqués à retravailler par de nouveaux indices, jamais avec la même question : ${JSON.stringify(missed)}.\n` : ""}${activity.skill === "writing" || activity.skill === "speaking" ? "Production : même tâche, une contrainte en plus (argument opposé à intégrer, registre imposé, connecteurs de nuance) et une longueur légèrement supérieure.\n" : ""}Garde l’objectif, les notions, les mots ciblés et le niveau CECR de la mission. Ces règles priment sur les consignes générales de variété ci-dessus.`;
}
