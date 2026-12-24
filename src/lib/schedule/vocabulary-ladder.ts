// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ActivityExercise } from "./activity-content";

/** One earlier exercise of the day, with the learner's verdicts when graded. */
export type PracticedExercise = {
  exercise: ActivityExercise;
  verdicts?: Record<string, string>;
};

/** The day's words are met again and again, but each time one step further:
 * meaning, a short story, choosing in a new situation, building a sentence,
 * then hearing it. Repeating the same exercise style is not deeper study. */
const LADDER = [
  { key: "matching", step: "associer le mot à son sens (matching, une seule fois par jour)" },
  { key: "story", step: "le comprendre dans un court récit (QCM sur le récit)" },
  { key: "choice", step: "choisir le mot juste dans une nouvelle situation (choice)" },
  { key: "conversation_gaps", step: "le retrouver parmi les autres mots appris dans un court texte à trous, à la forme qu’exige la phrase (conversation_gaps)" },
  { key: "sentence_builder", step: "construire une phrase qui l’emploie (sentence_builder)" },
  { key: "listen_build", step: "l’entendre dans une phrase puis la reconstituer (listen_build)" },
] as const;

export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr");

/** "un bail" and "les charges" are found as "bail" and "charge". */
export function wordStem(word: string) {
  const bare = normalize(word)
    // « une » before « un », or « une caution » would leave « e caution ».
    .replace(/^(?:(?:une|un|des|les|le|la|se)\s+|[ls]['’]\s*)/u, "")
    .trim();
  // A verb is met conjugated (« loue », « déménagera »): match its stem.
  const isVerb = !/^(?:un|une|des|le|la|les|l'|l’)\s/u.test(normalize(word)) && /^[\p{L}-]+$/u.test(bare);
  if (isVerb && bare.length >= 5 && /(?:er|ir|re)$/u.test(bare)) return bare.slice(0, -2);
  return bare.length > 4 ? bare.replace(/s$/u, "") : bare;
}

const SMALL = new Set("a au aux avec ca ce ces cette dans de des du elle en entre et il j je la le les leur ma mes mon n ne nos notre on ou par pas plus pour qu que qui quelque quelqu chose quelques s sa sans se ses si son sur ta te tes ton tout toute un une vers vos votre vous y m t l d c est sont".split(" "));
// Conjugated, these no longer look like their infinitive: they can't tell whether an expression is there.
const CHANGING = new Set("aller avoir etre faire mettre prendre tenir venir devenir revenir pouvoir vouloir devoir savoir voir recevoir dire mourir comprendre apprendre remettre permettre promettre soutenir obtenir retenir convenir prevenir servir sortir partir sentir suivre vivre boire croire craindre peindre joindre rejoindre".split(" "));
/** The words that carry an expression: « se retrouver sans rien » is found by « rien », « tenir compte de » by « compte ». */
function carriers(expression: string) {
  const words = (normalize(expression).match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !SMALL.has(word) && !CHANGING.has(word));
  const verb = (word: string) => /^\p{L}{3,}(?:er|ir|re)$/u.test(word);
  const others = words.filter((word) => !verb(word));
  return others.length ? others.map((word) => word.replace(/s$/u, "")) : words.map((word) => word.slice(0, -2));
}
export const isExpression = (word: string) => /[\s’'-]\p{L}/u.test(normalize(word).replace(/^(?:(?:une|un|des|les|le|la|se)\s+|[ls]['’]\s*)/u, "").trim());
/** Is this word or expression in the text, whatever its form? An expression made of small or changing words can't be told, and passes. */
export function usesWord(text: string, word: string, cut = 0) {
  if (!isExpression(word)) {
    const stem = wordStem(word);
    return normalize(text).includes(cut ? stem.slice(0, Math.max(3, stem.length - cut)) : stem);
  }
  const said = normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [];
  return carriers(word).every((part) => said.some((one) => one.startsWith(part)));
}

/** The words a question really practises: its pairs, its correct option and
 * the sentence it builds, plus its stem. Distractors are not practice, and a
 * mistake belongs to the word that was the right answer; in a text with gaps,
 * the right word of each gap. */
function questionText(question: Record<string, unknown>) {
  const gapAnswers = Array.isArray(question.gaps)
    ? (question.gaps as { options?: string[]; correctIndex?: number }[]).map((gap) => gap.options?.[gap.correctIndex ?? 0] || "")
    : [];
  const pairs = Array.isArray(question.pairs)
    ? (question.pairs as { left?: string; right?: string }[]).flatMap((pair) => [pair.left || "", pair.right || ""])
    : [];
  const options = Array.isArray(question.options) ? (question.options as string[]) : [];
  const correct =
    typeof question.correctIndex === "number" && options.length ? options[question.correctIndex] : undefined;
  return normalize(
    [question.question, correct, ...pairs, ...gapAnswers, question.expectedAnswer, question.audioText]
      .filter((part) => typeof part === "string")
      .join(" "),
  );
}

/** Steps each target word already went through today, and its mistakes. */
export function vocabularyDayHistory(words: string[], practiced: PracticedExercise[]) {
  const history = new Map(words.map((word) => [word, { steps: new Set<string>(), mistakes: 0 }]));
  for (const { exercise, verdicts } of practiced) {
    if (exercise.format === "writing" || exercise.format === "speaking" || exercise.format === "atelier") continue;
    const hasStory = exercise.format === "interactive" && !!exercise.story;
    for (const question of exercise.questions) {
      const text = questionText(question as unknown as Record<string, unknown>);
      const format = question.practiceFormat || "choice";
      for (const word of words) {
        const stem = wordStem(word);
        if (stem.length < 3 || !usesWord(text, word)) continue;
        const entry = history.get(word)!;
        entry.steps.add(format === "choice" && hasStory ? "story" : format);
        if (verdicts?.[question.id] && verdicts[question.id] !== "correct") entry.mistakes++;
      }
    }
  }
  return history;
}

/** Generation guidance for a vocabulary step: the next rungs per word, the
 * learner's mistakes first, depth instead of repetition, and a short story. */
export function vocabularyLadderGuidance(
  words: string[],
  practiced: PracticedExercise[],
  options: { retrieve?: boolean; previousStory?: boolean } = {},
) {
  if (!words.length) return "";
  const history = vocabularyDayHistory(words, practiced);
  const lines = [...history].map(([word, entry]) => {
    const next = LADDER.filter((rung) => !entry.steps.has(rung.key)).map((rung) => rung.key);
    return `- ${word} : déjà travaillé aujourd’hui en ${entry.steps.size ? [...entry.steps].join(", ") : "rien"}${entry.mistakes ? ` ; ${entry.mistakes} erreur(s)` : ""} ; prochaines étapes : ${next.join(", ") || "approfondissement"}`;
  });
  const weak = [...history].filter(([, entry]) => entry.mistakes).map(([word]) => word);
  return `
PROGRESSION DU JOUR SUR LES MOTS CIBLÉS (données) :
${lines.join("\n")}
Les mots du jour restent les cibles de cette activité : ne les retire jamais. Fais progresser l’élève sur cette échelle : ${LADDER.map((rung, index) => `${index + 1}. ${rung.step}`).join(" → ")}. Pour chaque mot, choisis d’abord une étape pas encore faite aujourd’hui, sans refaire le même type d’exercice sur les mêmes mots.${weak.length ? ` Commence par ${weak.join(", ")}, où l’élève s’est trompé, dans un autre format que celui de l’erreur.` : ""} Quand les étapes sont faites, approfondis au lieu de répéter : collocations (signer un bail, payer le loyer), famille de mots, mots proches à ne pas confondre, registre (annonce, courriel, conversation). Ces règles priment sur l’ordre de formats prévu pour une première découverte. Texte à trous des mots appris (conversation_gaps) : {"practiceFormat":"conversation_gaps","responseType":"conversation","questionType":"phrase_completion","textLayout":"text","textTitle":"titre court","question":"Complétez le texte avec les mots appris.","options":[],"correctIndex":0,"explanation":"…","turns":[{"speaker":"A","french":"… {{g1}} …","english":"… … …"}],"gaps":[{"id":"g1","options":["…","…","…","…"],"correctIndex":0}]} : 3 à 5 courts paragraphes, 4 trous, un seul par phrase ; chaque trou propose quatre mots appris différents, tous à la forme qu’exige la phrase (un verbe se conjugue), et un seul a du sens ; rien n’est à saisir. Les questions listen_build utilisent la voix par défaut de l’application.
${
  options.retrieve
    ? "Pas de récit pour ce rappel : les mots ciblés restent cachés jusqu’aux choix."
    : `RÉCIT : fournis story {"title":"…","text":"…"}, un court récit original de 4 à 6 phrases au niveau CECR demandé, qui emploie naturellement les mots ciblés. ${options.previousStory ? "Continue l’histoire du récit précédent par un nouveau chapitre : mêmes personnages, nouvelle situation, sans recopier ses phrases. " : ""}Au moins deux questions portent sur ce récit. instructions reste une consigne courte qui ne recopie pas le récit. Si le récit réunit plusieurs documents (des notes, un message, une annonce), fournis aussi story.documents : 2 ou 3 éléments {"kind":"note"|"message"|"text","title":"…","from":"expéditeur d’un message","to":"destinataire d’un message","text":"…"}, chacun avec son propre texte, et garde dans story.text leur texte complet à la suite, sans étiquettes « Texte A — ».`
}`;
}
