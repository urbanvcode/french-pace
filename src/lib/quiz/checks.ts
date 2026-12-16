// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  normalizePracticeAnswer,
  validateInteractiveQuestion,
  type InteractiveQuestion,
} from "@/lib/interactive-practice";
import { practicePrompt } from "@/lib/practice-presentation";
import { key, validateQuizQuality } from "@/lib/quiz-quality";
import { checkMainSpeaker, type ListeningExercise } from "@/lib/schedule/listening-content";
import { listeningSimilarity } from "@/lib/schedule/listening-quality";
import type { Activity } from "@/lib/schedule/planner";
import type { QuestionDocument } from "./question-prompt";
import { fromActivityQuestion, toExerciseQuestion, type ActivityQuestion } from "./activity-adapter";
import { quizItemSchema, type QuizItem } from "./schema";

/**
 * One set of coded checks over QuizItems, gathering what `validateInteractiveQuestion`,
 * `validateQuizQuality`, `assertFreshQuizIntegrity` and listening validation
 * test. Those validators stay in place for their callers; nothing in the app
 * uses this file yet. Unlike them, it reports every defect instead of stopping
 * at the first, and each defect has a code a program can act on.
 *
 * Two modes:
 * - `new` holds a question to the authoring rules: evidence, per-option
 *   rationale, no typed answer, no surface clue.
 * - `stored` only asks whether a saved question still works. Saved questions
 *   never had evidence or complete rationale and must not be rejected for it.
 *
 * Coded checks only see the surface. Whether two different options are both
 * defensible, or a distractor is plausible, stays with the review step.
 */
export const quizDefectCodes = [
  // Question defects seen in past generations.
  "malformed_output",
  "missing_key",
  "ambiguous_answer",
  "answer_leak",
  "weak_distractor",
  "repeated_stem",
  // Other question rules.
  "duplicate_id",
  "typed_answer",
  "tokens_mismatch",
  "repair_without_error",
  "missing_instruction",
  "missing_objective",
  // Evidence and rationale.
  "missing_evidence",
  "evidence_not_in_source",
  "missing_rationale",
  "missing_option_rationale",
  // Listening document and mission.
  "format_not_allowed",
  "speaker_mismatch",
  "audio_cue_invalid",
  "transcript_length",
  "dictation_not_in_source",
  "plan_incomplete",
  "mission_not_covered",
  "repeated_document",
] as const;
export type QuizDefectCode = (typeof quizDefectCodes)[number];

export type QuizDefect = {
  code: QuizDefectCode;
  /** Absent when the defect belongs to the whole output or document. */
  questionId?: string;
  /** French wording the old validators use, so a repair prompt can quote it. */
  message: string;
};

export type QuizCheckOptions = {
  mode: "new" | "stored";
  /** The text or transcript the questions are answered from, if any. */
  document?: string;
  /** Words the activity targets, for the word-spotting check. */
  targets?: string[];
  formsFor?: (word: string) => Promise<string[]>;
};

/** The shortest per-option explanation `assertFreshQuizIntegrity` accepts. */
const minRationaleLength = 12;
const maxOptions = 4;
const keyFields = new Set(["correctIndex", "correctOrder", "correctCategories", "answer"]);

const hasDuplicates = (values: string[]) =>
  [normalizePracticeAnswer, key].some(
    (normalize) => new Set(values.map(normalize)).size !== values.length,
  );

function itemsFromOutput(output: unknown, defects: QuizDefect[]): QuizItem[] {
  let value = output;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      defects.push({ code: "malformed_output", message: "La réponse n’est pas un JSON valide." });
      return [];
    }
  }
  if (!Array.isArray(value)) {
    defects.push({ code: "malformed_output", message: "La réponse doit être une liste de questions." });
    return [];
  }
  const items: QuizItem[] = [];
  for (const raw of value) {
    const parsed = quizItemSchema.safeParse(raw);
    if (parsed.success) {
      items.push(parsed.data);
      continue;
    }
    const id = (raw as { id?: unknown } | null)?.id;
    const questionId = typeof id === "string" ? id : undefined;
    const isKey = (path: PropertyKey[]) =>
      keyFields.has(String(path[0])) || (path[0] === "gaps" && path[2] === "correctIndex");
    const missingKey = parsed.error.issues.filter((issue) => isKey(issue.path));
    const other = parsed.error.issues.filter((issue) => !isKey(issue.path));
    if (missingKey.length)
      defects.push({
        code: "missing_key",
        questionId,
        message: `Corrigé absent ou invalide : ${missingKey.map((issue) => issue.path.join(".")).join(", ")}.`,
      });
    if (other.length)
      defects.push({
        code: "malformed_output",
        questionId,
        message: `Question mal formée : ${other.map((issue) => issue.path.join(".") || issue.message).join(", ")}.`,
      });
  }
  return items;
}

function allOptions(item: QuizItem) {
  if (item.kind === "choice") return item.options;
  if (item.kind === "gapText") return [...new Set(item.gaps.flatMap((gap) => gap.options))];
  return [];
}

/** Whether the question works at all: its answer key and shape. Applies to every mode. */
function integrityDefects(item: QuizItem, mode: QuizCheckOptions["mode"]) {
  const found: { code: QuizDefectCode; message: string }[] = [];
  const add = (code: QuizDefectCode, message: string) => found.push({ code, message });
  const fields = item.source?.fields ?? {};
  switch (item.kind) {
    case "choice":
      if (item.correctIndex >= item.options.length)
        add("missing_key", "correctIndex ne désigne aucune option.");
      if (item.options.length > maxOptions)
        add("malformed_output", "Fournissez deux à quatre options.");
      if (hasDuplicates(item.options))
        add("ambiguous_answer", "Options équivalentes après normalisation : fournissez des réponses distinctes.");
      break;
    case "gapText":
      if (item.gaps.some((gap) => gap.correctIndex >= gap.options.length))
        add("missing_key", "Une lacune a un correctIndex qui ne désigne aucune option.");
      if (item.gaps.some((gap) => gap.options.length > maxOptions))
        add("malformed_output", "Chaque lacune a deux à quatre options.");
      if (item.gaps.some((gap) => hasDuplicates(gap.options)))
        add("ambiguous_answer", "Une lacune propose des options équivalentes après normalisation.");
      break;
    case "match":
      if (
        hasDuplicates(item.pairs.map((pair) => pair.left)) ||
        hasDuplicates(item.pairs.map((pair) => pair.right))
      )
        add("ambiguous_answer", "Deux associations ont le même terme : l’appariement n’est pas unique.");
      break;
    case "order": {
      const ids = item.items.map((entry) => entry.id);
      if (new Set(ids).size !== ids.length) add("malformed_output", "Identifiants des éléments dupliqués.");
      if (
        item.correctOrder.length !== ids.length ||
        new Set(item.correctOrder).size !== ids.length ||
        item.correctOrder.some((id) => !ids.includes(id))
      )
        add("missing_key", "La chronologie doit contenir chaque élément exactement une fois.");
      break;
    }
    case "classify": {
      const ids = item.items.map((entry) => entry.id);
      const categoryIds = item.categories.map((category) => category.id);
      const assigned = Object.values(item.correctCategories);
      if (new Set(ids).size !== ids.length) add("malformed_output", "Identifiants des éléments dupliqués.");
      if (new Set(categoryIds).size !== categoryIds.length)
        add("malformed_output", "Identifiants des catégories dupliqués.");
      if (
        Object.keys(item.correctCategories).length !== ids.length ||
        ids.some((id) => !categoryIds.includes(item.correctCategories[id])) ||
        Object.keys(item.correctCategories).some((id) => !ids.includes(id))
      )
        add("missing_key", "Chaque élément doit être associé à une catégorie valide.");
      if (categoryIds.some((id) => !assigned.includes(id)))
        add("malformed_output", "Chaque catégorie doit avoir au moins un élément pertinent.");
      break;
    }
    case "build": {
      const signature = (value: string) => normalizePracticeAnswer(value).split(" ").sort().join("|");
      if (signature(item.tokens.join(" ")) !== signature(item.answer))
        add("tokens_mismatch", "Les étiquettes doivent reconstruire exactement la réponse, sans ajout ni oubli.");
      const { instruction, sentence } = practicePrompt({
        question: item.prompt.text,
        instruction: item.prompt.instruction,
        sourceText: item.prompt.sourceText,
      });
      const answer = normalizePracticeAnswer(item.answer);
      // Stored questions keep the older, looser test: a short answer may recur.
      const applies = mode === "new" || (item.prompt.sourceText !== undefined && answer.length > 12);
      if (applies && normalizePracticeAnswer(`${instruction} ${sentence}`).includes(answer))
        add("answer_leak", "La consigne révèle la phrase à reconstruire.");
      break;
    }
    case "legacyTyped": {
      const responseType = fields.responseType;
      if (responseType === "text" && !item.expectedAnswer?.trim())
        add("missing_key", "Une réponse tapée sans expectedAnswer ne peut pas être corrigée.");
      if (fields.practiceFormat === "repair" && item.prompt.sourceText !== undefined) {
        const corrected =
          typeof fields.correctedSentence === "string" && fields.correctedSentence
            ? fields.correctedSentence
            : item.expectedAnswer;
        if (
          corrected &&
          normalizePracticeAnswer(item.prompt.sourceText) === normalizePracticeAnswer(corrected)
        )
          add("repair_without_error", "La source doit contenir une véritable erreur.");
      }
      break;
    }
    case "repeat":
      break;
  }
  // Keeps every shape rule of the old validator without copying them: anything
  // it refuses that no code above named is still reported. It knows nothing of
  // sorting tasks, which are checked above.
  if (
    !found.length &&
    item.kind !== "order" &&
    item.kind !== "classify" &&
    !validateInteractiveQuestion(toExerciseQuestion(item) as InteractiveQuestion)
  )
    add("malformed_output", "Construction ou format de réponse incohérent.");
  return found;
}

/** A quote counts when its words appear in the document in the same order, whole
 * words only. Capitalisation and punctuation or spaces at its end are ignored,
 * because models add a capital or a final full stop to an exact quote. */
export function quoteInDocument(quote: string, document: string) {
  const fold = (value: string) => value.toLocaleLowerCase("fr");
  const wanted = fold(quote.trim().replace(/[\s.,;:!?…»"'’)\]]+$/u, ""));
  if (!wanted) return false;
  const text = fold(document);
  for (let at = text.indexOf(wanted); at >= 0; at = text.indexOf(wanted, at + 1)) {
    const before = text.slice(0, at).match(/[\p{L}\p{N}]$/u);
    const after = text.slice(at + wanted.length).match(/^[\p{L}\p{N}]/u);
    if (!before && !after) return true;
  }
  return false;
}

function evidenceDefects(item: QuizItem, document: string | undefined, mode: QuizCheckOptions["mode"]) {
  const found: { code: QuizDefectCode; message: string }[] = [];
  const { evidence } = item.rationale;
  if (document !== undefined)
    for (const entry of evidence)
      if (entry.quote !== undefined && !quoteInDocument(entry.quote, document))
        found.push({
          code: "evidence_not_in_source",
          message: `La preuve doit citer exactement le document : ${JSON.stringify(entry.quote)}.`,
        });
  // Nothing to justify in a sentence the learner simply repeats.
  if (mode !== "new" || item.kind === "repeat") return found;
  // With a document the proof is a quote from it; without one, the reasoning.
  const usable = (entry: (typeof evidence)[number]) =>
    !!entry.quote?.trim() || (document === undefined && !!entry.reasoning?.trim());
  if (!evidence.some((entry) => entry.itemId === undefined && usable(entry)))
    found.push({ code: "missing_evidence", message: "Fournissez une preuve pour la bonne réponse." });
  if (item.kind === "order" || item.kind === "classify") {
    const unsupported = item.items.filter(
      (entry) => !evidence.some((proof) => proof.itemId === entry.id && usable(proof)),
    );
    if (unsupported.length)
      found.push({
        code: "missing_evidence",
        message: `Chaque élément doit avoir sa preuve : ${unsupported.map((entry) => entry.id).join(", ")}.`,
      });
  }
  return found;
}

/** The rules only new questions must meet. */
async function authoringDefects(item: QuizItem, options: QuizCheckOptions) {
  const found: { code: QuizDefectCode; message: string }[] = [];
  const add = (code: QuizDefectCode, message: string) => found.push({ code, message });
  if (item.kind === "legacyTyped")
    add("typed_answer", "La pratique générée se fait au clic, sans réponse à rédiger.");
  if (
    (item.kind === "order" || item.kind === "classify") &&
    hasDuplicates(item.items.map((entry) => entry.text))
  )
    add("ambiguous_answer", "Deux éléments à trier ont le même texte.");
  if (!item.rationale.whyCorrect.trim())
    add("missing_rationale", "Expliquez pourquoi la bonne réponse est correcte.");
  const unexplained = allOptions(item).filter(
    (option) =>
      !item.rationale.perOption.some(
        (entry) =>
          normalizePracticeAnswer(entry.answer) === normalizePracticeAnswer(option) &&
          entry.why.trim().length >= minRationaleLength,
      ),
  );
  if (unexplained.length)
    add(
      "missing_option_rationale",
      `Fournissez une explication pour chaque option : ${unexplained.map((option) => JSON.stringify(option)).join(", ")}.`,
    );
  // A question on a document takes its task and target from the document's
  // activity; a practice question must state them itself.
  if (options.document === undefined) {
    if (!item.prompt.instruction?.trim() || item.prompt.sourceText === undefined)
      add("missing_instruction", "Séparez la consigne (instruction) et la source (sourceText).");
    if (!item.targets.objective?.trim() || !item.targets.grammar?.length)
      add("missing_objective", "Précisez l’objectif et les notions enseignés dans la leçon.");
  }
  if (item.kind === "choice" && !hasDuplicates(item.options)) {
    try {
      await validateQuizQuality(
        [{ question: item.prompt.text, responseType: "choice", options: item.options, correctIndex: item.correctIndex }],
        options.targets,
        options.formsFor,
      );
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      add("weak_distractor", error.message);
    }
  }
  return found;
}

function audioTextOf(item: QuizItem) {
  if (item.kind === "build" || item.kind === "repeat") return item.audioText ?? "";
  const stored = item.source?.fields.audioText;
  return typeof stored === "string" ? stored : "";
}

/** Questions often share their wording and differ by the sentence shown or heard. */
const stemOf = (item: QuizItem) => key(`${item.prompt.text} ${item.prompt.sourceText || ""} ${audioTextOf(item)}`);

/** Shorter answers turn up in ordinary sentences without giving anything away. */
const minLeakLength = 12;

/**
 * Quick check after some questions were replaced: do they still fit with the others?
 * Same stem as another question, or one question's stem giving away another's answer.
 * Reports only on `changed`, so a repair never reaches a question that didn't change.
 */
export function checkChangedQuestionsFit(list: unknown[], changed: string[]): QuizDefect[] {
  const items = list.flatMap((raw) => {
    const parsed = quizItemSchema.safeParse(raw);
    return parsed.success ? [parsed.data] : [];
  });
  const answerOf = (item: QuizItem) =>
    item.kind === "choice" ? key(item.options[item.correctIndex] ?? "") : "";
  const gives = (from: QuizItem, to: QuizItem) => {
    const answer = answerOf(to);
    return answer.length >= minLeakLength && ` ${stemOf(from)} `.includes(` ${answer} `);
  };
  return items
    .filter((item) => changed.includes(item.id))
    .flatMap((item) => {
      const others = items.filter((other) => other.id !== item.id);
      const found: QuizDefect[] = [];
      if (others.some((other) => stemOf(other) === stemOf(item)))
        found.push({ code: "repeated_stem", questionId: item.id, message: "Énoncé répété : variez la compétence ou la situation." });
      if (others.some((other) => gives(item, other) || gives(other, item)))
        found.push({ code: "answer_leak", questionId: item.id, message: "L’énoncé d’une question révèle la réponse d’une autre." });
      return found;
    });
}

export type ReviewHint = {
  questionId: string;
  code: "explanation_speaker" | "option_near_document" | "stem_near_answer";
  message: string;
};

/** How much of a wrong option has to come word for word from one line to be worth a look. */
const nearDocumentSimilarity = 0.5;
const minOptionWords = 4;

const stopWords = new Set(
  "le la les un une des du de d l à au aux et ou mais que qui qu ne pas se s ce c il elle ils elles on en y dans par pour sur avec sans est sont a ont son sa ses leur leurs plus moins aussi car si cette ces cet je tu nous vous n m t très comme être avoir peut peuvent doit doivent".split(" "),
);
const contentWords = (text: string) =>
  new Set(text.toLocaleLowerCase("fr").split(/[^\p{L}\p{N}]+/u).filter((word) => word && !stopWords.has(word)));

/** How much of an answer's meaningful words a stem repeats. A phrase the stem quotes from the
 * document, or a bare number, says nothing about whether it gives the answer away. */
export function answerOverlap(answer: string, stem: string) {
  const words = [...contentWords(answer)].filter((word) => !/^\p{N}+$/u.test(word));
  const said = contentWords(stem.replace(/«[^»]*»|"[^"]*"/gu, " "));
  return { share: words.length ? words.filter((word) => said.has(word)).length / words.length : 0, words: words.length };
}

/** So much of the answer is in the stem that it needs no second opinion. */
export function stemGivesAnswer(answer: string, stem: string) {
  const { share, words } = answerOverlap(answer, stem);
  return (words >= 5 && share >= 0.6) || (words >= 8 && share >= 0.45);
}

/** Worth a look by the reviewer, who decides. */
export function stemNearAnswer(answer: string, stem: string) {
  const { share, words } = answerOverlap(answer, stem);
  return (words >= 5 && share >= 0.5) || (words >= 6 && share >= 0.35);
}

/**
 * Cheap code hints for the AI review, never a verdict: an explanation that credits someone
 * other than the speaker of its evidence, a wrong option too close to a line of the
 * document (a good trap, or a second defensible answer), and a stem repeating an answer.
 * The review decides. `kept` are the questions a re-check doesn't read again.
 */
export function reviewHints(items: QuizItem[], document: QuestionDocument, kept: QuizItem[] = []): ReviewHint[] {
  const hints: ReviewHint[] = [];
  const answerOf = (item: QuizItem) => (item.kind === "choice" ? (item.options[item.correctIndex] ?? "") : "");
  for (const stem of [...items, ...kept])
    for (const answer of [...items, ...kept]) {
      if (!items.includes(stem) && !items.includes(answer)) continue;
      if (stemNearAnswer(answerOf(answer), stem.prompt.text))
        hints.push({
          questionId: answer.id,
          code: "stem_near_answer",
          message: `L’énoncé de ${stem.id} ressemble à la bonne réponse de ${answer.id} : ${JSON.stringify(answerOf(answer))}.`,
        });
    }
  const lower = (value: string) => value.toLocaleLowerCase("fr");
  const lines =
    document.kind === "listening"
      ? document.turns.map((turn) => turn.text)
      : document.passages.flatMap((passage) => passage.text.split(/(?<=[.!?…])\s+|\n+/u));
  for (const item of items) {
    if (document.kind === "listening") {
      const proof = item.rationale.evidence.find((entry) => entry.itemId === undefined);
      const turn =
        proof?.turnIndex ?? (proof?.quote ? lines.findIndex((line) => quoteInDocument(proof.quote!, line)) : -1);
      const speaker = document.speakers.find((candidate) => candidate.id === document.turns[turn]?.speakerId);
      const correct = item.kind === "choice" ? item.options[item.correctIndex] : undefined;
      const explanation = lower(
        [
          item.rationale.whyCorrect,
          ...item.rationale.perOption
            .filter((entry) => correct !== undefined && normalizePracticeAnswer(entry.answer) === normalizePracticeAnswer(correct))
            .map((entry) => entry.why),
        ].join(" "),
      );
      const named = (name: string) => {
        const at = explanation.indexOf(lower(name));
        return at >= 0 && !/\p{L}/u.test(explanation[at - 1] ?? "") && !/\p{L}/u.test(explanation[at + name.length] ?? "");
      };
      if (speaker && !named(speaker.name)) {
        const other = document.speakers.find((candidate) => candidate.id !== speaker.id && named(candidate.name));
        if (other)
          hints.push({
            questionId: item.id,
            code: "explanation_speaker",
            message: `L’explication nomme ${other.name}, mais la preuve citée est dite par ${speaker.name} (réplique ${turn}).`,
          });
      }
    }
    if (item.kind !== "choice") continue;
    item.options.forEach((option, index) => {
      if (index === item.correctIndex || option.trim().split(/\s+/u).length < minOptionWords) return;
      const line = lines.find((candidate) => listeningSimilarity(option, candidate) >= nearDocumentSimilarity);
      if (line)
        hints.push({
          questionId: item.id,
          code: "option_near_document",
          message: `L’option fausse ${JSON.stringify(option)} reprend de près : ${JSON.stringify(line)}.`,
        });
    });
  }
  return hints;
}

/** Checks a set of questions. `output` may be raw model text, raw JSON or QuizItems. */
export async function checkQuizItems(output: unknown, options: QuizCheckOptions): Promise<QuizDefect[]> {
  const defects: QuizDefect[] = [];
  const items = itemsFromOutput(output, defects);
  const ids = new Set<string>();
  const stems = new Set<string>();
  for (const item of items) {
    const found = [...integrityDefects(item, options.mode), ...evidenceDefects(item, options.document, options.mode)];
    if (options.mode === "new") {
      found.push(...(await authoringDefects(item, options)));
      if (ids.has(item.id)) found.push({ code: "duplicate_id", message: "Identifiant répété." });
      ids.add(item.id);
      const stem = stemOf(item);
      if (stems.has(stem))
        found.push({ code: "repeated_stem", message: "Énoncé répété : variez la compétence ou la situation." });
      stems.add(stem);
    }
    defects.push(...found.map((defect) => ({ ...defect, questionId: item.id })));
  }
  return defects;
}

/**
 * Checks a whole listening exercise: its questions against the transcript, then
 * the document. `stored` covers `validateListeningExercise`; `new` adds
 * `validateNewListeningExercise`.
 */
export async function checkListeningExercise(
  exercise: ListeningExercise,
  options: Omit<QuizCheckOptions, "document"> & { activity?: Activity; recent?: ListeningExercise[] },
): Promise<QuizDefect[]> {
  const { activity, recent = [], mode } = options;
  const transcript = exercise.turns.map((turn) => turn.text).join("\n");
  const questions = exercise.questions as ActivityQuestion[];
  const defects = await checkQuizItems(questions.map(fromActivityQuestion), {
    ...options,
    document: transcript,
  });
  const add = (code: QuizDefectCode, message: string, questionId?: string) =>
    defects.push({ code, message, ...(questionId === undefined ? {} : { questionId }) });

  if (
    activity?.listeningQuestionMode === "mcq" &&
    questions.some(
      (question) =>
        question.responseType !== "choice" ||
        question.practiceFormat !== "choice" ||
        !!question.task ||
        question.options.length !== 4,
    )
  )
    add("format_not_allowed", "Le mode QCM uniquement exige quatre choix par question.");
  if (activity?.listeningPresentation && activity.listeningPresentation !== "dialogue") {
    try {
      checkMainSpeaker(exercise);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      add("speaker_mismatch", error.message);
    }
  }
  const speakers = new Set(exercise.speakers.map((speaker) => speaker.id));
  if (
    speakers.size !== exercise.speakers.length ||
    exercise.turns.some((turn) => !speakers.has(turn.speakerId))
  )
    add("speaker_mismatch", "Chaque réplique doit correspondre à un interlocuteur unique et connu.");
  if (exercise.speakers.some((speaker) => !exercise.turns.some((turn) => turn.speakerId === speaker.id)))
    add("speaker_mismatch", "Chaque interlocuteur doit avoir au moins une réplique.");
  if (
    activity &&
    /dialogue|conversation/i.test(`${activity.guidance || ""} ${activity.objective || ""}`) &&
    exercise.speakers.length < 2
  )
    add("speaker_mismatch", "Cette mission demande un dialogue avec au moins deux interlocuteurs.");
  if (
    activity &&
    activity.listeningQuestionMode !== "mcq" &&
    /résum|synth[èe]se|compte rendu/i.test(activity.deliverable || "") &&
    !questions.some((question) => question.purpose === "summary")
  )
    add("mission_not_covered", "Le livrable demande un résumé : ajoutez un résumé fidèle à choisir.");
  exercise.turns.forEach((turn, index) => {
    for (const cue of turn.audioCues || [])
      if (
        cue.triggerTurn >= index ||
        !turn.text.includes(cue.before) ||
        turn.text.indexOf(cue.before) !== turn.text.lastIndexOf(cue.before)
      )
        add(
          "audio_cue_invalid",
          "Une indication audio doit cibler un passage exact et avoir une cause antérieure dans le dialogue.",
        );
  });
  if (transcript.length < 120 || transcript.length > 14000)
    add("transcript_length", "Le document sonore doit contenir de 120 à 14 000 caractères.");
  for (const question of questions) {
    if (question.task && question.responseType !== "text")
      add("format_not_allowed", "Une mission de classement utilise une réponse textuelle structurée.", question.id);
    if (!["choice", "typed_gap"].includes(question.practiceFormat || ""))
      add("format_not_allowed", "L’écoute utilise des QCM ou des réponses courtes.", question.id);
    if (
      (exercise.listeningType === "dictation" || question.listeningObjective === "dictation") &&
      (!!question.task ||
        !transcript.includes(
          (question.responseType === "choice"
            ? question.options[question.correctIndex]
            : question.expectedAnswer) || "\u0000",
        ))
    )
      add(
        "dictation_not_in_source",
        "Chaque réponse de dictée doit être un extrait exact du document sonore.",
        question.id,
      );
  }
  if (mode !== "new") return defects;

  for (const question of questions)
    if (question.responseType !== "choice" && !question.task)
      add("format_not_allowed", "L’écoute utilise des QCM, de la remise en ordre ou du classement.", question.id);
  const objectives = activity?.listeningObjectives;
  if (objectives && objectives.length > 1) {
    const missing = objectives.filter(
      (objective) => !questions.some((question) => question.listeningObjective === objective),
    );
    if (missing.length)
      add("mission_not_covered", `Des objectifs d’écoute sélectionnés ne sont pas évalués : ${missing.join(", ")}.`);
    if (
      questions.some(
        (question) => !question.listeningObjective || !objectives.includes(question.listeningObjective),
      )
    )
      add("mission_not_covered", "Chaque question doit indiquer un listeningObjective parmi les objectifs sélectionnés.");
  }
  const plan = exercise.dialoguePlan;
  if (!plan || !exercise.scene) {
    add("plan_incomplete", "Préparez un dialoguePlan et une scène avant la rédaction du dialogue.");
  } else {
    const speakerIds = exercise.speakers.map((speaker) => speaker.id);
    if (
      plan.speakerGoals.length !== speakerIds.length ||
      new Set(plan.speakerGoals.map((goal) => goal.speakerId)).size !== speakerIds.length ||
      plan.speakerGoals.some((goal) => !speakerIds.includes(goal.speakerId))
    )
      add("plan_incomplete", "Le plan doit donner une personnalité et une intention à chaque interlocuteur.");
    const indexes = plan.beats.flatMap((beat) => beat.turnIndexes);
    if (
      indexes.length !== exercise.turns.length ||
      new Set(indexes).size !== exercise.turns.length ||
      indexes.some((index) => index >= exercise.turns.length)
    )
      add("plan_incomplete", "Chaque réplique doit appartenir exactement à un temps du plan, sans omission.");
  }
  if (exercise.turns.some((turn) => !turn.intent || !turn.emotion))
    add("plan_incomplete", "Chaque réplique doit préciser son intention et sa direction émotionnelle.");
  if (activity && activity.listeningQuestionMode !== "mcq") {
    const mission = `${activity.title} ${activity.objective || ""} ${activity.guidance || ""} ${activity.deliverable || ""}`;
    if (
      (activity.listeningType === "chronology" ||
        activity.listeningObjectives?.includes("chronology") ||
        /chronolog|remettre.{0,30}ordre|ordonner.{0,30}(étapes|événements)|ordre des (étapes|événements|décisions)/iu.test(
          `${activity.objective || ""} ${activity.deliverable || ""}`,
        )) &&
      !questions.some((question) => question.task?.kind === "chronology")
    )
      add("mission_not_covered", "Cette mission exige un véritable exercice de remise en ordre, pas seulement un QCM.");
    if (/obligation|contrainte/iu.test(mission) && /recommand|conseil/iu.test(mission)) {
      const task = questions.find((question) => question.task?.kind === "classification")?.task;
      if (
        !task ||
        task.kind !== "classification" ||
        !["obligation", "recommendation"].every((id) => task.categories.some((category) => category.id === id))
      )
        add("mission_not_covered", "Ajoutez le classement effectif des obligations et recommandations demandé par la mission.");
    }
    if (
      /résum|synth[èe]se|compte rendu/iu.test(activity.deliverable || "") &&
      !questions.some(
        (question) => question.purpose === "summary" && question.responseType === "choice" && !question.task,
      )
    )
      add("mission_not_covered", "Ajoutez une véritable tâche finale de résumé, marquée purpose=summary.");
  }
  const spoken = exercise.turns.map((turn) => turn.text).join(" ");
  if (recent.some((previous) => listeningSimilarity(spoken, previous.turns.map((turn) => turn.text).join(" ")) > 0.72))
    add("repeated_document", "Ce dialogue reprend trop de formulations d’une variante récente.");
  return defects;
}
