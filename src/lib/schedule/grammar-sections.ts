// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { allSteps } from "@/lib/atelier/schema";
import { explanationContradictions, fillBlank, sentenceErrors } from "./french-checks";
import type { ActivityExercise } from "./activity-content";
import type { Activity } from "./planner";
import { choiceContract } from "../quiz/choice-contract";
import { wordStem } from "./vocabulary-ladder";

type Question = Extract<ActivityExercise, { format: "interactive" }>["questions"][number];

/** A grammar activity is a short circuit of parts, each a different kind of
 * real decision on the notion: about one part per ten minutes, so a long
 * activity is not six multiple-choice questions finished in ten. */
export const GRAMMAR_SECTION_KINDS = ["story", "meaning", "form", "dialogue", "message", "story_gaps", "notice", "words", "listen", "correct"] as const;
export type GrammarSectionKind = (typeof GRAMMAR_SECTION_KINDS)[number];

export const GRAMMAR_SECTION_LABELS: Record<GrammarSectionKind, string> = {
  story: "Le récit",
  meaning: "Comprendre le sens",
  form: "Choisir la forme",
  dialogue: "Le dialogue",
  message: "Le message",
  story_gaps: "Le récit à compléter",
  notice: "L’annonce",
  words: "Les mots appris",
  listen: "Écouter et distinguer",
  correct: "Repérer et corriger",
};

/** Parts where the learner applies the notion inside a whole text (a
 * conversation, a message, a story, a notice), choosing each gap's form. */
export const GAP_TEXT_KINDS: GrammarSectionKind[] = ["dialogue", "message", "story_gaps", "notice", "words"];
export const GAP_TEXT_LAYOUT: Partial<Record<GrammarSectionKind, "conversation" | "message" | "text">> = {
  dialogue: "conversation",
  message: "message",
  story_gaps: "text",
  notice: "text",
  words: "text",
};

/** Expected questions per part; a gap text counts once however many gaps it has. */
export const GRAMMAR_SECTION_SIZE: Record<GrammarSectionKind, number> = {
  story: 4,
  meaning: 4,
  form: 4,
  dialogue: 3,
  message: 3,
  story_gaps: 3,
  notice: 3,
  words: 3,
  listen: 4,
  correct: 4,
};

const STEP_KINDS: [RegExp, GrammarSectionKind][] = [
  [/récit|racont|histoire|\blis/iu, "story"],
  [/message|courriel|e-?mail|lettre|écri/iu, "message"],
  [/annonce|affiche|\bavis\b|règlement/iu, "notice"],
  [/dialogu|conversation|répon|répliqu|conseil/iu, "dialogue"],
  [/complét|trou|choisi|conjug|forme/iu, "form"],
  [/corrig|erreur|fautiv|vérifi/iu, "correct"],
  [/sens|interpr|compar|différen|expliqu|reformul/iu, "meaning"],
  [/écout|entend|oral|prononc/iu, "listen"],
];

/** Parts left out of the plan until they are reliable. « Les mots appris »
 * produced a meaning error no check catches (« sa sœur peut lui emprunter
 * cent euros » keyed for « prêter »); paused 29 Oct 2026 at the learner's request. */
export const PAUSED_SECTION_KINDS: GrammarSectionKind[] = ["words"];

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
  /** Layouts of other grammar activities this week, most recent first: the mix moves on from them too. */
  recent: GrammarSectionKind[][] = [],
): GrammarSectionKind[] {
  const unique = <T,>(items: T[]) => [...new Set(items)];
  const fromSteps = unique(
    (activity.steps || []).flatMap((step) => STEP_KINDS.filter(([pattern]) => pattern.test(step)).map(([, kind]) => kind)),
  ).slice(0, worked || recent.length ? 1 : 2);
  const active = GRAMMAR_SECTION_KINDS.filter((kind) => !PAUSED_SECTION_KINDS.includes(kind));
  const rotation = active.map((_, index) => active[(index + worked * 2 + recent.length * 3) % active.length]);
  const lately = [...previous, ...recent.slice(0, 2).flat()];
  const rest = [...rotation.filter((kind) => !lately.includes(kind)), ...rotation.filter((kind) => lately.includes(kind))];
  const count = grammarSectionCount(activity.minutes);
  // Two stories in one activity are one too many.
  const clashes = (kind: GrammarSectionKind, picked: GrammarSectionKind[]) =>
    (kind === "story" && picked.includes("story_gaps")) || (kind === "story_gaps" && picked.includes("story"));
  const picked: GrammarSectionKind[] = [];
  for (const kind of unique([...fromSteps, ...rest]))
    if (picked.length < count && !clashes(kind, picked)) picked.push(kind);
  // Applying the notion in a whole text is the point: one such part at
  // least, two once there are three parts or more.
  const wanted = Math.min(count >= 3 ? 2 : 1, count);
  for (const apply of rest.filter((kind) => GAP_TEXT_KINDS.includes(kind))) {
    if (picked.filter((kind) => GAP_TEXT_KINDS.includes(kind)).length >= wanted) break;
    if (picked.includes(apply)) continue;
    const slot = picked.findLastIndex((kind) => !GAP_TEXT_KINDS.includes(kind) && !fromSteps.includes(kind));
    if (slot < 0) break;
    const without = picked.filter((_, index) => index !== slot);
    if (clashes(apply, without)) continue;
    picked[slot] = apply;
  }
  return GRAMMAR_SECTION_KINDS.filter((kind) => picked.includes(kind));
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

const choice = choiceContract;
/** How every gap text is written, whatever it looks like. */
const FORM_GAPS = "chaque trou avec exactement 4 formes concurrentes du même verbe, une seule possible dans ce contexte";
const gapText = (layout: "message" | "text", body: string, gaps = FORM_GAPS) =>
  `1) Une question questionType="phrase_completion", practiceFormat="conversation_gaps", responseType="conversation", textLayout="${layout}", options=[], correctIndex=0. ${body} Chaque paragraphe est un élément de turns {"speaker":"A","french":"…","english":"…"} (traduction anglaise fidèle). Place 5 trous {{g1}} à {{g5}} dans le texte, un seul par phrase : l’autre moitié de la construction est écrite et impose la forme du trou. gaps [{id,options,correctIndex}] dans l’ordre des trous, ${gaps}. Ce texte à trous à choix est autorisé : l’élève applique la notion dans un vrai texte, rien n’est à saisir.`;
const CONTRACTS: Record<GrammarSectionKind, string> = {
  story: `Fournis story {"title":"…","text":"…"} : un court récit original de 5 à 7 phrases au niveau CECR demandé, qui emploie la notion au moins quatre fois dans des emplois qui s’opposent (par exemple réel et imaginé, avant et après, certain et incertain, selon la notion). Puis exactement 4 QCM (${choice}), questionType contrast_choice ou contextual_use : chacun reprend dans sourceText UNE phrase exacte du récit et demande ce qu’elle dit vraiment (« Que dit cette phrase ? », « Où en était son sac ? »), jamais ce que « montre la forme ». Les quatre réponses parlent de LA MÊME action, avec les mêmes personnes, et ne diffèrent que par ce que la forme apprend ; elles disent ce que cela donne dans la scène, avec d’autres mots et sans reprendre le verbe de la phrase, sinon il suffit de le reconnaître. Pour « Quand Lina est arrivée, Paul avait préparé le repas » : « Le repas était prêt. », « Il était encore en cuisine. », « Il s’est mis à cuisiner après son arrivée. », « C’était lui qui cuisinait le soir. ». Chacune irait bien dans cette histoire : seule la forme du verbe dit laquelle est vraie. Prends les phrases du récit où l’on hésite vraiment, pas celles qu’un mot (déjà, encore, chaque jour) ou le reste du récit explique. La réponse se déduit de la forme verbale, jamais d’un connecteur ou d’un fait raconté ailleurs.`,
  meaning: `Exactement 4 QCM (${choice}). Deux questionType=contrast_choice : une phrase dans sourceText, quatre sens qui s’excluent, sur LA MÊME action, qui ne diffèrent que par ce que la forme apprend, dits par ce que cela donne dans la scène, sans reprendre le verbe de la phrase ni un mot de grammaire (« Le repas était déjà prêt. », « Il était encore en cuisine. »). Deux questionType=transformation : sourceText décrit une situation sans employer la notion (aucune construction ciblée, sinon la bonne option la recopie) ; la question demande quelle phrase exprime la même idée avec la notion ; les quatre options sont des phrases complètes, une seule fidèle au sens ET correcte.`,
  form: `Exactement 4 QCM questionType=form_choice (${choice}). sourceText contient une phrase avec un seul trou ___ ; les quatre options gardent le même verbe, le même sujet et la même personne et diffèrent par la forme ciblée. Au moins deux distracteurs viennent de la règle voisine la plus proche (celle qu’on confond avec la notion), et le contexte seul rend une seule forme défendable. Dans cette partie, la contrainte vient de la phrase, jamais de la consigne : ne nomme pas le temps, le mode ou la construction attendus (cela prime sur la règle générale qui demande d’annoncer la contrainte) ; c’est l’autre moitié de la phrase, écrite, qui impose la forme. Retire des options toute forme qui resterait correcte dans cette phrase (par exemple un présent possible dans la conséquence d’un si + présent).`,
  dialogue: `Exactement 3 questions. 1) Une question questionType="dialogue_completion", practiceFormat="conversation_gaps", responseType="conversation", options=[], correctIndex=0 : speakerNames {"A":"Prénom","B":"Prénom"} avec les prénoms des deux personnes de la situation de cette partie (jamais « A » ou « B » dans un texte montré à l’élève), turns de 6 à 8 répliques entre speaker "A" et "B" (french et english), avec 4 trous {{g1}} à {{g4}} placés dans les répliques ; gaps [{id,options,correctIndex}] dans l’ordre des trous, chaque trou avec exactement 4 formes concurrentes du même verbe, une seule possible dans ce contexte. Un seul trou par phrase : l’autre moitié de la construction est écrite et impose la forme du trou (deux trous liés comme « si tu {{g1}}…, tu {{g2}}… » admettent deux couples corrects). Ce dialogue à trous à choix est autorisé : chaque trou est un choix de forme en contexte, rien n’est à saisir. 2) et 3) Deux QCM questionType=contextual_use (${choice}), chacun un court échange à part : sourceText contient la réplique à laquelle on répond, au format « Prénom : … » (une vraie phrase de cette personne) ; la question demande la réponse adaptée de l’autre personne, sans nommer la construction attendue (ni « condition possible », ni « hypothèse », ni un temps) : c’est la réplique qui l’impose. Les quatre options sont des répliques complètes, une seule correcte et adaptée.`,
  message: `Exactement 3 questions. ${gapText("message", `speakerNames {"A":"Prénom de l’expéditeur","B":"destinataire"} : l’expéditeur est une personne de la situation de cette partie ; le destinataire est un prénom, ou un nom de famille avec Mme ou M. / « l’agence » pour un propriétaire ou une agence. Le message (courriel ou SMS) fait 3 à 5 paragraphes, du bonjour à la signature, dans le registre qui convient au destinataire, et sert un but concret sur le thème du jour (demander, proposer, prévenir, conseiller).`)} 2) et 3) Deux QCM questionType=contextual_use (${choice}), deux échanges différents : sourceText est une réponse du destinataire au format « Nom : … » ; la question demande ce que l’expéditeur répond ensuite, sans nommer la construction attendue ; les quatre options sont des phrases complètes, une seule correcte et adaptée.`,
  story_gaps: `Exactement 3 questions. ${gapText("text", `textTitle est le titre court du récit. Le récit fait 3 à 5 paragraphes, raconte une situation concrète et nouvelle sur le thème du jour, avec ses propres personnes, et emploie la notion dans des emplois qui s’opposent.`)} 2) et 3) Deux QCM questionType=contextual_use (${choice}) sur la suite du récit, sans recopier aucune phrase du récit : sourceText est une phrase NOUVELLE qui pose ce qui arrive ensuite (« Le lendemain, … ») ; la question demande quelle phrase peut suivre ; les quatre options sont des phrases complètes et nouvelles, une seule correcte et cohérente avec le récit.`,
  notice: `Exactement 3 questions. ${gapText("text", `textTitle est le titre de l’annonce, de l’affiche ou de l’avis (par exemple « Chambre à louer — quartier de la gare »). Le texte fait 3 à 5 courts paragraphes, comme une vraie annonce, un avis aux résidents ou un règlement lié à la mission : conditions, prix, démarches, ce qui se passera si…`)} 2) et 3) Deux QCM questionType=contextual_use (${choice}), deux lecteurs différents : sourceText est la question d’un lecteur au format « Prénom : … » ; la question demande quelle réponse correspond à l’annonce, sans nommer la construction attendue ; les quatre options sont des phrases complètes, une seule correcte et fidèle au texte.`,
  words: `Exactement 3 questions. Cette partie teste le SENS des mots appris, pas le choix d’un temps : la forme est déjà donnée, l’élève choisit le mot. Commence par choisir dans MOTS APPRIS cinq mots qui vont bien ensemble, puis écris pour eux un court texte où chacun est naturellement le seul mot possible ; ne force jamais un mot dans une phrase où il n’a pas de sens (« elle emprunte les dépenses » est faux). La situation peut s’éloigner de la mission si ces mots l’exigent. ${gapText("text", `textTitle est le titre court du texte. Le texte fait 3 à 5 paragraphes ; la notion de grammaire peut fixer la forme des verbes autour des trous.`, "chaque trou propose exactement 4 MOTS DIFFÉRENTS de la liste MOTS APPRIS (quatre verbes différents, ou quatre noms différents), jamais quatre formes du même mot ; les quatre sont à la même forme, celle qu’exige la phrase (un verbe conjugué au temps et à la personne voulus, un nom avec son article et son nombre) ; la bonne réponse est toujours un mot de la liste, et un seul mot a du sens dans la situation. Au moins trois trous sont des verbes appris, conjugués")} 2) et 3) Deux QCM questionType=contextual_use (${choice}) : sourceText est une phrase nouvelle avec un seul trou ___ ; les quatre options sont des mots de la liste MOTS APPRIS à la même forme, un seul a du sens. Ne nomme pas la construction attendue.`,
  listen: `Exactement 4 QCM questionType=form_choice (${choice}) d’écoute. audioText contient une phrase courte et naturelle qui emploie la notion ; audioText est EXACTEMENT identique à options[correctIndex]. Les trois autres options sont la même phrase avec une autre forme proche, de préférence une forme qui se prononce presque pareil (par exemple -ai / -ais, -é / -ait, -rai / -rais) quand la notion le permet. question demande d’écouter et de choisir la phrase entendue, sans recopier la phrase ; chaque question nomme une situation différente. sourceText reste vide.`,
  correct: `Exactement 4 QCM (${choice}). Deux questionType=error_detection : quatre phrases complètes en options, une seule contient une erreur sur la notion ; correctIndex désigne la phrase fautive. Deux questionType=sentence_correction : sourceText contient une seule erreur sur la notion, errorSpan est le passage fautif exact présent dans sourceText, et les quatre options sont des remplacements de ce passage ; aucune phrase de cet exercice ne montre ailleurs la forme corrigée.`,
};

export function grammarSectionContract(kind: GrammarSectionKind, index: number) {
  return `PARTIE ${index + 1} « ${GRAMMAR_SECTION_LABELS[kind]} » (code ${kind}). Tu écris uniquement cette partie d’une activité qui en compte plusieurs ; ces règles remplacent les consignes générales de nombre et de formats de questions données plus haut.
ANGLE DE CETTE PARTIE : ${ANGLES[index % ANGLES.length]}, dans une situation propre à cette partie, sur le thème du jour. Chaque partie a ses propres personnes et ses propres faits ; utilise des phrases propres à cette partie.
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
const TENSE_NAMES = /(?<!\p{L})(?:présent|imparfait|futur|conditionnel|passé composé|plus-que-parfait|subjonctif|indicatif|infinitif|participe|condition (?:possible|réelle|irréelle|réalisable)|hypoth[eè]se|irréel|potentiel)(?!\p{L})/iu;

/** The French sentences an exercise shows or makes the learner build. */
export function exerciseSentences(exercise: ActivityExercise): string[] {
  if (exercise.format === "writing") return [];
  if (exercise.format === "atelier") return allSteps(exercise).map((step) => step.result);
  if (exercise.format === "speaking") return exercise.turns.flatMap(turn => [turn.partnerFrench || "", ...turn.options.map(option => option.french)]).filter(Boolean);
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
 * answer: the written form then decides the remaining one. Runs on the raw
 * draft too, before the schema; left as is when fewer than two gaps would remain. */
export function untangleGaps(question: {
  turns?: { speaker: string; french: string }[];
  gaps?: { id: string; options: string[]; correctIndex: number }[];
}) {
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
  if (remaining.length < 2) return;
  question.turns = next;
  question.gaps = remaining;
}

/** A condition « si » never takes the future or the conditional (« si vous
 * rentreriez » is wrong), yet editors keyed it twice. A gap's options are one
 * verb in several forms; its future and conditional are the pair of the same
 * person sharing the longest stem (rentre-rez / rentre-riez, not the present
 * and imperfect rent-rez / rent-riez of a stem ending in r). Without that
 * pair, a conditional is an imperfect lengthened by « er » (louerait / louait). */
function futureOrConditional(key: string, options: string[]) {
  const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").trim();
  const k = fold(key);
  const all = [...new Set(options.map(fold))];
  // Person by person: je -rai/-rais, tu -ras/-rais, il -ra/-rait, nous -rons/-rions…
  const FUTURE = ["ai", "as", "a", "ons", "ez", "ont"];
  const CONDITIONAL = ["ais", "ais", "ait", "ions", "iez", "aient"];
  let best: { stem: string; forms: string[] } | null = null;
  for (const future of all)
    for (const conditional of all)
      FUTURE.forEach((ending, person) => {
        const other = CONDITIONAL[person];
        if (!future.endsWith(`r${ending}`) || !conditional.endsWith(`r${other}`)) return;
        const stem = future.slice(0, -(ending.length + 1));
        if (stem !== conditional.slice(0, -(other.length + 1))) return;
        if (!best || stem.length > best.stem.length) best = { stem, forms: [future, conditional] };
      });
  if (best) return (best as { forms: string[] }).forms.includes(k);
  const ending = /r(ais|ait|ions|iez|aient)$/u.exec(k);
  const prefix = (a: string, b: string) => {
    let n = 0;
    while (n < a.length && n < b.length && a[n] === b[n]) n++;
    return n;
  };
  return !!ending && all.some((option) => option !== k && option.endsWith(ending[1]) && option.length < k.length && prefix(option, k) >= 3);
}
/** Text just before a gap that opens a condition: « si », « s’il », and up to
 * three words of subject (« si j’ » too), but not « je ne sais pas si » (whether). */
const CONDITION_BEFORE = /(?:^|[^\p{L}])(?:si|s[’']ils?)\s+(?:[\p{L}-]+\s+|\p{L}+[’']){0,3}$/iu;
const WHETHER = /(?:sais|savoir|demande|demander|ignore|vérifie|vérifier)\s+(?:pas\s+)?$/iu;
function opensCondition(before: string) {
  const match = CONDITION_BEFORE.exec(before);
  return !!match && !WHETHER.test(before.slice(0, match.index + (match[0].match(/^[^\p{L}]/u) ? 1 : 0)));
}
/** A form right after the subject « vous » / « nous » (« si vous {{g5}} »,
 * « Nous ___ ») must be that person: « si vous aime » is keyed wrong. */
function wrongPerson(before: string, key: string) {
  // A subject opens the clause or follows a conjunction; « il vous aime » is an object.
  const subject = /(?:^\s*|(?:^|[^\p{L}])(?:si|quand|lorsque|que|et|mais)\s+)(vous|nous)\s+$/iu.exec(before);
  if (!subject) return false;
  const form = key.trim().split(/\s+/u)[0].normalize("NFC").toLocaleLowerCase("fr");
  return subject[1].toLocaleLowerCase("fr") === "vous"
    ? !/(?:ez|êtes|faites|dites)$/u.test(form)
    : !/(?:ons|sommes)$/u.test(form);
}
export function siClauseErrors(questions: Question[]) {
  const errors: string[] = [];
  const check = (id: string, before: string, key: string, options: string[]) => {
    if (opensCondition(before) && futureOrConditional(key, options))
      errors.push(`${id} (« ${key} » : jamais de futur ni de conditionnel après « si »)`);
    else if (wrongPerson(before, key)) errors.push(`${id} (« ${key} » ne s’accorde pas avec le sujet)`);
  };
  for (const question of questions) {
    for (const turn of question.turns || [])
      for (const match of turn.french.matchAll(/\{\{([^}]+)\}\}/gu)) {
        const gap = question.gaps?.find((item) => item.id === match[1]);
        const sentenceStart = Math.max(turn.french.lastIndexOf(".", match.index), turn.french.lastIndexOf("!", match.index), turn.french.lastIndexOf("?", match.index)) + 1;
        if (gap) check(`${question.id} trou ${gap.id}`, turn.french.slice(sentenceStart, match.index), gap.options[gap.correctIndex], gap.options);
      }
    const blank = question.sourceText ? question.sourceText.search(/_{2,}/u) : -1;
    if (question.responseType === "choice" && blank >= 0)
      check(question.id, question.sourceText!.slice(0, blank), question.options[question.correctIndex], question.options);
  }
  return errors;
}

/** Wrong French in the answer key, or an explanation that undoes it. Only the right option is read: a distractor is wrong on purpose. */
export function answerKeyErrors(questions: Question[]) {
  return questions.flatMap((question) => {
    const found: string[] = [];
    for (const turn of question.turns || [])
      found.push(
        ...sentenceErrors(
          turn.french.replace(/\{\{([^}]+)\}\}/gu, (marker, id) => {
            const gap = question.gaps?.find((item) => item.id === id);
            return gap ? gap.options[gap.correctIndex] : marker;
          }),
        ),
      );
    if (question.responseType === "choice" && question.questionType !== "error_detection") {
      const key = question.options[question.correctIndex] || "";
      found.push(...sentenceErrors(/_{2,}/u.test(question.sourceText || "") ? fillBlank(question.sourceText!, key) : key));
    }
    found.push(...explanationContradictions(question.explanation));
    return [...new Set(found)].map((issue) => `${question.id} (${issue})`);
  });
}

/** Structural rules of a part that the schema alone cannot check. */
/** An option is a learned word when it is that word or a form of it
 * (« loue », « louera » for « louer » ; « une caution » for « caution »). */
export function isLearnedWord(option: string, learned: string[]) {
  const text = option
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr")
    .replace(/^(?:(?:une|un|des|les|le|la|se)\s+|[ls]['’]\s*)/u, "")
    .trim();
  // « dois prêter » is learned through « prêter »: look at each word.
  const parts = [text, ...text.split(/\s+/u)];
  return learned.some((word) => {
    const stem = wordStem(word);
    return stem.length >= 3 && parts.some((part) => part.startsWith(stem));
  });
}

export function checkGrammarSection(
  kind: GrammarSectionKind,
  exercise: ActivityExercise,
  learned: string[] = [],
  // Every form of the learned verbs (« dois » for « devoir »), from the dictionary.
  learnedForms: string[] = [],
) {
  const known = [...learned, ...learnedForms];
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
  if (GAP_TEXT_KINDS.includes(kind)) {
    const label = GRAMMAR_SECTION_LABELS[kind];
    const texts = questions.filter((question) => question.responseType === "conversation");
    if (texts.length !== 1 || choices.length !== expected - 1)
      throw new Error(`La partie ${label} contient un texte à trous (responseType conversation) et ${expected - 1} QCM.`);
    const text = texts[0];
    if (text.gaps?.some((gap) => gap.options.length !== 4))
      throw new Error("Chaque trou propose exactement quatre formes.");
    untangleGaps(text);
    const linked = (text.turns || []).flatMap((turn) =>
      splitSentences(turn.french).filter((sentence) => (sentence.match(/\{\{[^}]+\}\}/gu) || []).length > 1),
    );
    if (linked.length)
      throw new Error(
        `Le texte a deux trous dans une même phrase (« ${linked[0]} ») : deux couples de formes y seraient corrects. Écris l’une des deux formes et ne garde qu’un trou par phrase.`,
      );
    if ((kind === "dialogue" || kind === "message") && !text.speakerNames)
      throw new Error(
        kind === "dialogue"
          ? "Le dialogue fournit speakerNames {\"A\":\"Prénom\",\"B\":\"Prénom\"} : l’élève doit savoir qui parle."
          : "Le message fournit speakerNames {\"A\":\"expéditeur\",\"B\":\"destinataire\"} : l’élève doit savoir qui écrit à qui.",
      );
    // « Les mots appris » asks for the learned word that fits: the right one
    // is always learned, and so is at least one distractor (a learner's list
    // spans many themes, so a few may come from outside it).
    // Four forms of one verb test the tense, not the word.
    const sameWord = kind === "words" && (text.gaps || []).find((gap) => new Set(gap.options.map((option) => wordStem(option).slice(0, 4))).size < 3);
    if (sameWord)
      throw new Error(
        `Le trou ${sameWord.id} (« ${sameWord.options.join(" / ")} ») propose des formes du même mot : cette partie teste le sens, propose quatre mots appris différents à la même forme.`,
      );
    if (kind === "words" && learned.length) {
      const unknown = (text.gaps || []).find(
        (gap) =>
          !isLearnedWord(gap.options[gap.correctIndex], known) ||
          gap.options.filter((option) => isLearnedWord(option, known)).length < 2,
      );
      if (unknown)
        throw new Error(
          `Le trou ${unknown.id} (« ${unknown.options.join(" / ")} ») : la bonne réponse et au moins un distracteur doivent venir de MOTS APPRIS, à la forme qu’exige la phrase. Mots disponibles : ${learned.slice(0, 30).join(", ")}.`,
        );
      const outside = choices.find((question) => !isLearnedWord(question.options[question.correctIndex] || "", known));
      if (outside)
        throw new Error(
          `questions[id=${outside.id}] : la bonne réponse (« ${outside.options[outside.correctIndex]} ») n’est pas un mot de MOTS APPRIS. Choisis une phrase où un mot appris est le seul possible. Mots disponibles : ${learned.slice(0, 30).join(", ")}.`,
        );
    }
    // A question that quotes a gap's sentence, filled in, gives that gap away.
    const filled = (text.turns || []).flatMap((turn) =>
      splitSentences(turn.french)
        .filter((sentence) => /\{\{[^}]+\}\}/u.test(sentence))
        .map((sentence) =>
          sentence.replace(/\{\{([^}]+)\}\}/gu, (marker, id) => {
            const gap = text.gaps?.find((item) => item.id === id);
            return gap ? gap.options[gap.correctIndex] : marker;
          }),
        ),
    );
    const revealing = choices.find((question) =>
      [question.sourceText || "", ...question.options].some((shown) => filled.some((sentence) => similarity(shown, sentence) >= 0.8)),
    );
    if (revealing)
      throw new Error(
        `questions[id=${revealing.id}] : cette question montre une phrase du texte avec son trou rempli, ce qui donne la réponse. Prends une phrase sans trou ou une autre situation.`,
      );
    // « B imagine que… » means nothing to a learner who sees names.
    const anonymous = choices.find((question) =>
      /(?<![\p{L}’'])[AB](?![\p{L}’'])\s*(?::|imagine|conseille|répond|dit|pense|propose)/u.test(`${question.question} ${question.sourceText || ""}`),
    );
    if (anonymous)
      throw new Error(`questions[id=${anonymous.id}] : appelle les personnes par leur prénom, pas « A » ou « B ».`);
    const replies = choices.filter((question) => question.questionType === "contextual_use");
    const silent = replies.find((question) => words(question.sourceText || "").size < 4);
    if (silent)
      throw new Error(
        `questions[id=${silent.id}] : sourceText doit contenir la réplique à laquelle on répond (« Prénom : … »), sinon l’élève choisit sans contexte.`,
      );
  } else if (choices.length !== questions.length) {
    throw new Error(`La partie ${GRAMMAR_SECTION_LABELS[kind]} n’utilise que des QCM à quatre options.`);
  }
  const wrongKeys = [...siClauseErrors(questions), ...answerKeyErrors(questions)];
  if (wrongKeys.length)
    throw new Error(
      `Clé fausse : ${wrongKeys.join(" ; ")}. Corrige la bonne réponse (et les options si la bonne forme n’y figure pas) ainsi que ses explications.`,
    );
  if (kind === "form" || GAP_TEXT_KINDS.includes(kind)) {
    const named = questions.find(
      (question) =>
        question.responseType === "choice" &&
        TENSE_NAMES.test(`${question.instruction || ""} ${question.question.replace(question.sourceText || "", "")}`),
    );
    if (named)
      throw new Error(
        `questions[id=${named.id}] : la consigne nomme la forme ou la construction attendue (« ${named.instruction || named.question} »), ce qui donne la réponse. Retire ce nom : la phrase ou la réplique doit imposer la forme.`,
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
