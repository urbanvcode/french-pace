import type { ActivityExercise } from "./activity-content";
import type { Activity } from "./planner";

type Question = Extract<ActivityExercise, { format: "interactive" }>["questions"][number];

/** A grammar activity is a short circuit of parts, each a different kind of
 * real decision on the notion: about one part per ten minutes, so a long
 * activity is not six multiple-choice questions finished in ten. */
export const GRAMMAR_SECTION_KINDS = ["story", "meaning", "form", "dialogue", "listen", "correct"] as const;
export type GrammarSectionKind = (typeof GRAMMAR_SECTION_KINDS)[number];

export const GRAMMAR_SECTION_LABELS: Record<GrammarSectionKind, string> = {
  story: "Le récit",
  meaning: "Comprendre le sens",
  form: "Choisir la forme",
  dialogue: "Le dialogue",
  listen: "Écouter et distinguer",
  correct: "Repérer et corriger",
};

/** Expected questions per part; the dialogue counts its multi-gap exchange once. */
export const GRAMMAR_SECTION_SIZE: Record<GrammarSectionKind, number> = {
  story: 4,
  meaning: 4,
  form: 4,
  dialogue: 3,
  listen: 4,
  correct: 4,
};

const STEP_KINDS: [RegExp, GrammarSectionKind][] = [
  [/récit|racont|histoire|\blis/iu, "story"],
  [/dialogu|conversation|répon|répliqu|conseil/iu, "dialogue"],
  [/complét|trou|choisi|conjug|forme/iu, "form"],
  [/corrig|erreur|fautiv|vérifi/iu, "correct"],
  [/sens|interpr|compar|différen|expliqu|reformul/iu, "meaning"],
  [/écout|entend|oral|prononc/iu, "listen"],
];

export function grammarSectionCount(minutes: number) {
  return Math.min(4, Math.max(2, Math.round(minutes / 10)));
}

/** The parts of this version: the mission's steps first (only the main one
 * once the learner has done a version), then kinds the previous version did
 * not use, rotating with each version so the mix keeps changing. */
export function grammarSectionPlan(
  activity: Pick<Activity, "minutes" | "steps">,
  worked = 0,
  previous: GrammarSectionKind[] = [],
): GrammarSectionKind[] {
  const unique = <T,>(items: T[]) => [...new Set(items)];
  const fromSteps = unique(
    (activity.steps || []).flatMap((step) => STEP_KINDS.filter(([pattern]) => pattern.test(step)).map(([, kind]) => kind)),
  ).slice(0, worked ? 1 : 2);
  const rotation = GRAMMAR_SECTION_KINDS.map(
    (_, index) => GRAMMAR_SECTION_KINDS[(index + worked * 2) % GRAMMAR_SECTION_KINDS.length],
  );
  const rest = [...rotation.filter((kind) => !previous.includes(kind)), ...rotation.filter((kind) => previous.includes(kind))];
  const chosen = unique([...fromSteps, ...rest]).slice(0, grammarSectionCount(activity.minutes));
  return GRAMMAR_SECTION_KINDS.filter((kind) => chosen.includes(kind));
}

/** Kinds a saved version used, read back from its questions' part labels. */
export function grammarSectionsOf(exercise: ActivityExercise): GrammarSectionKind[] {
  if (exercise.format !== "interactive") return [];
  const labels = new Set(exercise.questions.map((question) => question.section));
  return GRAMMAR_SECTION_KINDS.filter((kind) => labels.has(GRAMMAR_SECTION_LABELS[kind]));
}

/** Each part works on its own corner of the mission's situation, so parts
 * written side by side do not reach for the same sentences. */
const ANGLES = [
  "la décision à prendre et ses raisons",
  "l’argent, le temps et les contraintes",
  "une autre personne concernée et son point de vue",
  "ce qui pourrait se passer ensuite",
];

const choice = `practiceFormat="choice", responseType="choice", options (4 chaînes distinctes), correctIndex (0..3)`;
const CONTRACTS: Record<GrammarSectionKind, string> = {
  story: `Fournis story {"title":"…","text":"…"} : un court récit original de 5 à 7 phrases au niveau CECR demandé, qui emploie la notion au moins quatre fois dans des emplois qui s’opposent (par exemple réel et imaginé, avant et après, certain et incertain, selon la notion). Puis exactement 4 QCM (${choice}), questionType contrast_choice ou contextual_use : chacun reprend dans sourceText UNE phrase exacte du récit et demande ce que sa forme révèle (sens, chronologie, certitude, point de vue). La réponse se déduit de la forme verbale, jamais d’un connecteur ou d’un fait raconté ailleurs.`,
  meaning: `Exactement 4 QCM (${choice}). Deux questionType=contrast_choice : une phrase dans sourceText, quatre interprétations mutuellement exclusives. Deux questionType=transformation : sourceText décrit une situation sans employer la notion (aucune construction ciblée, sinon la bonne option la recopie) ; la question demande quelle phrase exprime la même idée avec la notion ; les quatre options sont des phrases complètes, une seule fidèle au sens ET correcte.`,
  form: `Exactement 4 QCM questionType=form_choice (${choice}). sourceText contient une phrase avec un seul trou ___ ; les quatre options gardent le même verbe, le même sujet et la même personne et diffèrent par la forme ciblée. Au moins deux distracteurs viennent de la règle voisine la plus proche (celle qu’on confond avec la notion), et le contexte seul rend une seule forme défendable. Dans cette partie, la contrainte vient de la phrase, jamais de la consigne : ne nomme pas le temps, le mode ou la construction attendus (cela prime sur la règle générale qui demande d’annoncer la contrainte) ; c’est l’autre moitié de la phrase, écrite, qui impose la forme. Retire des options toute forme qui resterait correcte dans cette phrase (par exemple un présent possible dans la conséquence d’un si + présent).`,
  dialogue: `Exactement 3 questions. 1) Une question questionType="dialogue_completion", practiceFormat="conversation_gaps", responseType="conversation", options=[], correctIndex=0 : turns de 6 à 8 répliques entre speaker "A" et "B" (french et english), avec 4 trous {{g1}} à {{g4}} placés dans les répliques ; gaps [{id,options,correctIndex}] dans l’ordre des trous, chaque trou avec exactement 4 formes concurrentes du même verbe, une seule possible dans ce contexte. Un seul trou par phrase : l’autre moitié de la construction est écrite et impose la forme du trou (deux trous liés comme « si tu {{g1}}…, tu {{g2}}… » admettent deux couples corrects). Ce dialogue à trous à choix est autorisé : chaque trou est un choix de forme en contexte, rien n’est à saisir. 2) et 3) Deux QCM questionType=contextual_use (${choice}) : une réplique du dialogue appelle une réponse ; les quatre options sont des répliques complètes, une seule correcte et adaptée.`,
  listen: `Exactement 4 QCM questionType=form_choice (${choice}) d’écoute. audioText contient une phrase courte et naturelle qui emploie la notion ; audioText est EXACTEMENT identique à options[correctIndex]. Les trois autres options sont la même phrase avec une autre forme proche, de préférence une forme qui se prononce presque pareil (par exemple -ai / -ais, -é / -ait, -rai / -rais) quand la notion le permet. question demande d’écouter et de choisir la phrase entendue, sans recopier la phrase ; chaque question nomme une situation différente. sourceText reste vide.`,
  correct: `Exactement 4 QCM (${choice}). Deux questionType=error_detection : quatre phrases complètes en options, une seule contient une erreur sur la notion ; correctIndex désigne la phrase fautive. Deux questionType=sentence_correction : sourceText contient une seule erreur sur la notion, errorSpan est le passage fautif exact présent dans sourceText, et les quatre options sont des remplacements de ce passage ; aucune phrase de cet exercice ne montre ailleurs la forme corrigée.`,
};

export function grammarSectionContract(kind: GrammarSectionKind, index: number) {
  return `PARTIE ${index + 1} « ${GRAMMAR_SECTION_LABELS[kind]} » (code ${kind}). Tu écris uniquement cette partie d’une activité qui en compte plusieurs ; ces règles remplacent les consignes générales de nombre et de formats de questions données plus haut.
ANGLE DE CETTE PARTIE : ${ANGLES[index % ANGLES.length]}, dans la situation de la mission. Utilise des phrases propres à cette partie.
${CONTRACTS[kind]}
Chaque question contient id (q1, q2…), questionType, question, questionEnglish, instruction (consigne seule), sourceText (phrase seule, vide si aucune), explanation et explanationEnglish. Consignes courtes, sans annoncer la réponse. Retourne {"format":"interactive","title":"…","activityMission":"…","instructions":"…","hints":[],"questions":[…]}${kind === "story" ? ' avec "story"' : ""}.`;
}

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr")
    .replace(/\{\{[^}]+\}\}|_{2,}/gu, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const words = (text: string) => new Set(normalize(text).split(" ").filter(Boolean));
function similarity(a: string, b: string) {
  const left = words(a),
    right = words(b);
  const shared = [...left].filter((word) => right.has(word)).length;
  return shared / (left.size + right.size - shared || 1);
}
const splitSentences = (text: string) =>
  text.split(/(?<=[.!?…])\s+/u).map((sentence) => sentence.trim()).filter(Boolean);
const fullSentence = (text: string) => words(text).size >= 6;
/** Naming the expected tense in a form question turns a decision into a lookup. */
const TENSE_NAMES = /présent|imparfait|futur|conditionnel|passé composé|plus-que-parfait|subjonctif|indicatif|infinitif|participe/iu;

/** The French sentences an exercise shows or makes the learner build. */
export function exerciseSentences(exercise: ActivityExercise): string[] {
  if (exercise.format === "writing") return [];
  const out: string[] = [];
  if (exercise.format === "interactive" && exercise.story) out.push(...splitSentences(exercise.story.text));
  for (const question of exercise.questions) {
    if (question.sourceText) out.push(question.sourceText);
    if (question.audioText) out.push(question.audioText);
    if (question.turns) out.push(...question.turns.map((turn) => turn.french));
    if (["error_detection", "transformation", "contextual_use"].includes(question.questionType || ""))
      out.push(...question.options);
  }
  return out.filter(fullSentence);
}

/** Sentences of a new part that copy an earlier version or another activity
 * of the day: rewording the instruction around the same sentence is a copy. */
export function repeatedSentences(exercise: ActivityExercise, previous: ActivityExercise[]) {
  const before = previous.flatMap(exerciseSentences);
  return [...new Set(exerciseSentences(exercise).filter((sentence) => before.some((other) => similarity(sentence, other) >= 0.8)))];
}

/** The correct sentence a question asks for, when it is a whole sentence. */
function answerSentence(question: Question) {
  const right = question.options[question.correctIndex];
  if (!right) return "";
  if (question.questionType === "sentence_correction" && question.sourceText && question.errorSpan && question.sourceText.includes(question.errorSpan))
    return question.sourceText.replace(question.errorSpan, right);
  if (question.sourceText && /_{2,}/u.test(question.sourceText)) return question.sourceText.replace(/_{2,}/u, right);
  return "";
}

/** Questions whose answer another question shows as a finished sentence,
 * like a correction exercise whose corrected sentence is quoted elsewhere. */
export function answerGiveaways(exercise: ActivityExercise) {
  if (exercise.format !== "interactive") return [];
  const leaks: { id: string; sentence: string }[] = [];
  for (const question of exercise.questions) {
    const answer = answerSentence(question);
    if (!fullSentence(answer)) continue;
    const shown = [
      ...(exercise.story ? splitSentences(exercise.story.text) : []),
      ...exercise.questions
        .filter((other) => other.id !== question.id)
        .flatMap((other) => [
          ...(other.sourceText && !/_{2,}/u.test(other.sourceText) ? [other.sourceText] : []),
          ...(other.turns || []).map((turn) => turn.french),
          ...(["error_detection", "transformation", "contextual_use"].includes(other.questionType || "") ? other.options : []),
        ]),
    ];
    const leak = shown.find((sentence) => similarity(sentence, answer) >= 0.95);
    if (leak) leaks.push({ id: question.id, sentence: leak });
  }
  return leaks;
}

/** Two gaps in one sentence ("si tu {{g1}}…, tu {{g2}}…") admit two correct
 * pairs. Writers keep producing them, so the later gap is filled with its
 * answer: the written form then decides the remaining one. Left as is when
 * that would leave a speaker without a gap. */
function untangleGaps(question: Question) {
  const turns = question.turns || [];
  const gaps = question.gaps || [];
  const filled = new Set<string>();
  const next = turns.map((turn) => ({
    ...turn,
    french: splitSentences(turn.french)
      .map((sentence) => {
        const ids = [...sentence.matchAll(/\{\{([^}]+)\}\}/gu)].map((match) => match[1]);
        let text = sentence;
        for (const id of ids.slice(1)) {
          const gap = gaps.find((item) => item.id === id);
          if (!gap) continue;
          text = text.replace(`{{${id}}}`, gap.options[gap.correctIndex]);
          filled.add(id);
        }
        return text;
      })
      .join(" "),
  }));
  if (!filled.size) return;
  const remaining = gaps.filter((gap) => !filled.has(gap.id));
  const speakers = new Set(next.filter((turn) => /\{\{[^}]+\}\}/u.test(turn.french)).map((turn) => turn.speaker));
  if (remaining.length < 2 || speakers.size < 2) return;
  question.turns = next;
  question.gaps = remaining;
}

/** Structural rules of a part that the schema alone cannot check. */
export function checkGrammarSection(kind: GrammarSectionKind, exercise: ActivityExercise) {
  if (exercise.format !== "interactive") throw new Error("Chaque partie de grammaire est un exercice interactive.");
  const questions = exercise.questions;
  const choices = questions.filter((question) => question.responseType === "choice");
  const expected = GRAMMAR_SECTION_SIZE[kind];
  if (questions.length !== expected)
    throw new Error(`La partie ${GRAMMAR_SECTION_LABELS[kind]} contient exactement ${expected} questions (actuellement ${questions.length}).`);
  if (choices.some((question) => question.options.length !== 4))
    throw new Error("Chaque QCM propose exactement quatre options.");
  if (kind === "story" && !exercise.story) throw new Error("La partie Le récit fournit story avec un court récit.");
  if (kind !== "story" && exercise.story) delete exercise.story;
  if (kind === "dialogue") {
    const dialogue = questions.filter((question) => question.responseType === "conversation");
    if (dialogue.length !== 1 || choices.length !== 2)
      throw new Error("La partie Le dialogue contient un dialogue à trous (responseType conversation) et deux QCM.");
    if (dialogue[0].gaps?.some((gap) => gap.options.length !== 4))
      throw new Error("Chaque trou du dialogue propose exactement quatre formes.");
    untangleGaps(dialogue[0]);
    const linked = (dialogue[0].turns || []).flatMap((turn) =>
      splitSentences(turn.french).filter((sentence) => (sentence.match(/\{\{[^}]+\}\}/gu) || []).length > 1),
    );
    if (linked.length)
      throw new Error(
        `Le dialogue a deux trous dans une même phrase (« ${linked[0]} ») : deux couples de formes y seraient corrects. Écris l’une des deux formes et ne garde qu’un trou par phrase.`,
      );
  } else if (choices.length !== questions.length) {
    throw new Error(`La partie ${GRAMMAR_SECTION_LABELS[kind]} n’utilise que des QCM à quatre options.`);
  }
  if (kind === "form") {
    const named = questions.find((question) => TENSE_NAMES.test(question.instruction || question.question.replace(question.sourceText || "", "")));
    if (named)
      throw new Error(
        `questions[id=${named.id}] : la consigne nomme la forme attendue (« ${named.instruction || named.question} »), ce qui donne la réponse. Retire ce nom : la phrase doit imposer la forme.`,
      );
  }
  if (kind === "meaning") {
    const copied = questions.find(
      (question) =>
        question.questionType === "transformation" &&
        similarity(question.sourceText || "", question.options[question.correctIndex] || "") >= 0.7,
    );
    if (copied)
      throw new Error(
        `questions[id=${copied.id}] : sourceText emploie déjà la construction, la bonne option le recopie. Décris la situation sans la notion.`,
      );
  }
  if (kind === "listen")
    for (const question of questions) {
      if (!question.audioText || normalize(question.audioText) !== normalize(question.options[question.correctIndex] || ""))
        throw new Error(`questions[id=${question.id}] : audioText doit être exactement la bonne option.`);
      if (normalize(question.question).includes(normalize(question.audioText)))
        throw new Error(`questions[id=${question.id}] : la question recopie la phrase à écouter.`);
    }
  if (kind === "correct") {
    const corrections = questions.filter((question) => question.questionType === "sentence_correction");
    if (corrections.length !== 2 || questions.filter((question) => question.questionType === "error_detection").length !== 2)
      throw new Error("La partie Repérer et corriger contient deux error_detection et deux sentence_correction.");
    for (const question of corrections)
      if (!question.sourceText || !question.errorSpan || !question.sourceText.includes(question.errorSpan))
        throw new Error(`questions[id=${question.id}] : errorSpan doit être le passage fautif exact de sourceText.`);
  }
}
