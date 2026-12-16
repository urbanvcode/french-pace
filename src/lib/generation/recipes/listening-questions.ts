// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { parseGeneratedJson } from "@/lib/ai/parse-generated-json";
import { checkListeningExercise } from "@/lib/quiz/checks";
import { toExerciseQuestion } from "@/lib/quiz/activity-adapter";
import { answerPositionCounts, balanceAnswerPositions } from "@/lib/quiz/positions";
import type { QuestionDocument, QuestionKind } from "@/lib/quiz/question-prompt";
import { settleReplyIds, settleReplyVersion } from "@/lib/quiz/reply-version";
import { quizItemSchema, type QuizItem } from "@/lib/quiz/schema";
import { listeningGroundingGuidance } from "@/lib/schedule/listening-grounding";
import { listeningExerciseSchema, listeningTypes, type ListeningExercise } from "@/lib/schedule/listening-content";
import type { Activity } from "@/lib/schedule/planner";
import { PartDefectError, type DefectDraft } from "../engine/defects";
import type { PartRunContext, RecipePart } from "../engine/recipe";
import { REVIEW_PART, questionReviewPart } from "./question-review";
import { questionsPart } from "./questions";
import { missionForClick } from "./listening-prompts";
import { documentWords, missingNames, NAME_NOT_IN_DOCUMENT_MESSAGE, SORTING_AS_ORDER_MESSAGE, stepCategories } from "./question-text-checks";

/**
 * The questions and required review of a listening document. It reuses the shared questions
 * stage without touching it: that stage reads a document from the job input, and here the
 * document is the part it depends on, so the wrapper hands it the input it expects. 6.1 does
 * the same, so neither recipe changes `questions.ts`.
 */
export const QUESTION_MIN = 4;
export const QUESTION_MAX = 8;

/** Same tests as `checkListeningExercise`, so the prompt asks for what the check will want. */
const missionText = (activity: Activity) =>
  `${activity.title} ${activity.objective || ""} ${activity.guidance || ""} ${activity.deliverable || ""}`;
export const wantsChronology = (activity: Activity) =>
  activity.listeningType === "chronology" ||
  !!activity.listeningObjectives?.includes("chronology") ||
  /chronolog|remettre.{0,30}ordre|ordonner.{0,30}(étapes|événements)|ordre des (étapes|événements|décisions)/iu.test(
    `${activity.objective || ""} ${activity.deliverable || ""}`,
  );
export const wantsClassification = (activity: Activity) =>
  /obligation|contrainte/iu.test(missionText(activity)) && /recommand|conseil/iu.test(missionText(activity));
export const wantsSummary = (activity: Activity) => /résum|synth[èe]se|compte rendu/iu.test(activity.deliverable || "");
const wantsDictation = (activity: Activity) =>
  activity.listeningType === "dictation" || !!activity.listeningObjectives?.includes("dictation");

/**
 * Clicks only. Ordering only when the mission asks for it: asked for nothing in particular,
 * the model ordered things the document doesn't order, or simply the order they were told in.
 */
export const listeningAllowedKinds = (activity: Activity): readonly QuestionKind[] =>
  activity.listeningQuestionMode === "mcq" ? ["choice"] : wantsChronology(activity) ? ["choice", "order", "classify"] : ["choice", "classify"];

const SKILLS = listeningTypes.join(", ");

/** An order "as told" tests memory of the recording, and its key proves nothing about events. */
const ORDER_AS_TOLD = /ordre\s+(?:où|dans lequel|dans laquelle)[^.?!]{0,40}(?:racont|entend|évoqu|mentionn|cit[ée]|présent|annonc|dit|parl)|ordre\s+d[’'](?:apparition|évocation)/iu;
export function orderDefects(items: unknown) {
  if (!Array.isArray(items)) return [];
  return (items as { id?: unknown; kind?: unknown; prompt?: { text?: unknown } }[]).flatMap((item) =>
    item?.kind === "order" && typeof item.prompt?.text === "string" && ORDER_AS_TOLD.test(item.prompt.text)
      ? [
          {
            code: "order_as_told",
            questionId: typeof item.id === "string" ? item.id : undefined,
            message: "La remise en ordre porte sur l’ordre des événements eux-mêmes, jamais sur l’ordre où ils sont racontés.",
          },
        ]
      : [],
  );
}

/**
 * What the old single prompt said about listening questions and the shared stage doesn't:
 * chronology, classification, dictation, summary and the grounding of inferences. It goes on
 * every call of the part. `wholeSet` is false on a repair of single questions, which keeps
 * their format and doesn't plan a set.
 */
export function listeningQuestionRules(activity: Activity, wholeSet: boolean) {
  const mcq = activity.listeningQuestionMode === "mcq";
  const presentation = activity.listeningPresentation;
  const objectives = activity.listeningObjectives ?? [];
  const lines = [
    "",
    `RÈGLES DE L’ÉCOUTE. Chaque question porte sur les paroles finales. Les énoncés et les options ne dévoilent ni le texte à écouter ni les réponses. targets.skill vaut l’un de : ${SKILLS}, et dit ce que la question teste vraiment : ce qui est dit explicitement est details, jamais inference ; comparison exige deux options comparées. Une question ne présuppose rien que le document ne dise (motif, désir, inquiétude d’une personne).`,
    listeningGroundingGuidance,
  ];
  if (objectives.length > 1)
    lines.push(
      `OBJECTIFS CHOISIS : ${objectives.join(", ")}. targets.skill de chaque question est l’un de ces objectifs${wholeSet ? ", et chacun a au moins une question réellement adaptée ; un tag décoratif ne suffit pas" : ""}.`,
    );
  if (wholeSet) {
    if (wantsChronology(activity))
      lines.push(
        mcq
          ? "CHRONOLOGIE EN QCM : au moins une question fait choisir la bonne séquence d’événements parmi quatre."
          : "REMISE EN ORDRE OBLIGATOIRE : au moins une question de kind order, targets.skill chronology.",
      );
    if (wantsClassification(activity))
      lines.push(
        mcq
          ? "OBLIGATIONS ET RECOMMANDATIONS EN QCM : au moins une question fait choisir la bonne distinction."
          : 'CLASSEMENT OBLIGATOIRE : au moins une question de kind classify, avec exactement les catégories [{"id":"obligation","label":"Obligation"},{"id":"recommendation","label":"Recommandation"}], chacune utilisée.',
      );
    if (wantsSummary(activity))
      lines.push(
        'RÉSUMÉ : une question de kind choice fait choisir la synthèse fidèle parmi quatre synthèses plausibles, avec targets.questionType "summary". Rien à rédiger.',
      );
    if (!mcq && !wantsClassification(activity))
      lines.push("Une question classify seulement si le document établit lui-même la distinction ; sinon des choice. Ne force aucun format.");
    if (presentation === "argument" || presentation === "explainer")
      lines.push(
        "MANIÈRE DE PARLER : au moins une question porte sur l’expression utilisée pour donner son avis, reconnaître l’avis contraire, répondre à une objection ou donner un exemple, posée en mots simples (« Quelle expression X utilise-t-elle pour… ? »).",
      );
    if (presentation && presentation !== "dialogue")
      lines.push("Quand le contenu s’y prête : faits et opinions, causes et conséquences, raisons et réponses à une objection.");
    if (activity.listeningType === "announcement") lines.push("ANNONCE : teste horaires, lieux, actions et contraintes.");
    if (activity.listeningType === "comparison" || objectives.includes("comparison")) lines.push("COMPARAISON : teste les différences entre les options entendues.");
    if (activity.listeningType === "inference" || objectives.includes("inference"))
      lines.push("INFÉRENCE : les indices entendus suffisent ; la bonne réponse se déduit sans être dite.");
  }
  if (wantsChronology(activity) && !mcq)
    lines.push(
      "POUR UNE REMISE EN ORDRE : items sont les événements ou décisions, chacun avec sa preuve (une entrée d’evidence par élément, avec son itemId), et seulement ceux dont le document marque l’ordre par un mot de temps ou d’enchaînement (d’abord, puis, ensuite, après, avant, une fois que), une date ou une heure. Jamais pour des habitudes, des définitions ou l’ordre des phrases : ces éléments n’ont pas d’ordre, même racontés l’un après l’autre. L’énoncé demande l’ordre des événements, jamais l’ordre où on les raconte. correctOrder suit la séquence des événements racontés, pas la place des citations : une même réplique peut prouver deux événements ordonnés par avant, après ou puis. Ne force aucun ordre entre des tâches simultanées ou confiées à deux personnes sans séquence explicite : regroupe-les en une seule étape. Ne mélange pas des calculs déjà faits, des conditions hypothétiques et des actions futures pour inventer un ordre.",
    );
  if (wantsDictation(activity))
    lines.push(
      "DICTÉE : une question avec targets.skill dictation fait choisir la transcription exacte d’un court extrait parmi quatre variantes proches. La bonne option est copiée mot pour mot du document ; les trois autres sont des phrases de français correct qui sonnent presque pareil, sans faute d’orthographe. L’énoncé ne cite pas l’extrait.",
    );
  lines.push("Retourne uniquement le tableau JSON.");
  return lines.join("\n");
}

const typography = (value: string) =>
  value.toLocaleLowerCase("fr").replace(/[’ʼ‘`]/gu, "'").replace(/[  ]/gu, " ").replace(/[‑–—]/gu, "-");

/** The text of `turn` a quote stands for, if only its typography or case differs. */
function snapToTurn(quote: string, turn: string) {
  const piece = quote.split(/…|\.\.\.|\[…\]/u).map((part) => part.trim()).sort((a, b) => b.length - a.length)[0] ?? "";
  const wanted = typography(piece).replace(/[\s.,;:!?»"]+$/u, "").replace(/^[\s«"]+/u, "");
  // These replacements keep each character's place, so the slice below lines up.
  const at = wanted.length >= 3 ? typography(turn).indexOf(wanted) : -1;
  return at < 0 ? null : turn.slice(at, at + wanted.length);
}

type EvidenceEntry = { quote?: unknown; turnIndex?: unknown; itemId?: unknown };

/**
 * Evidence linked to the real line, by code. A quote is found in its line even if only its
 * typography differs, and `turnIndex` always ends up naming the line that holds the quote;
 * nothing else checks that. A quote found nowhere stays as written, for the check to refuse.
 * A sorting question also gets its question-level proof, which the shared format doesn't ask for.
 */
export function linkEvidence(reply: string, document: { turns: { text: string }[] }) {
  let parsed: unknown;
  try {
    parsed = parseGeneratedJson(reply);
  } catch {
    return reply;
  }
  const list = Array.isArray(parsed) ? parsed : (parsed as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(list)) return reply;
  const lines = document.turns.map((turn) => turn.text);
  for (const raw of list as { kind?: unknown; rationale?: { evidence?: EvidenceEntry[] } }[]) {
    const evidence = raw?.rationale?.evidence;
    if (!Array.isArray(evidence)) continue;
    for (const entry of evidence) {
      if (typeof entry?.quote !== "string") continue;
      const given = typeof entry.turnIndex === "number" ? entry.turnIndex : -1;
      const order = [given, ...lines.keys()].filter((index) => lines[index] !== undefined);
      const found = order.flatMap((index) => {
        const quote = snapToTurn(entry.quote as string, lines[index]);
        return quote ? [{ index, quote }] : [];
      })[0];
      if (found) {
        entry.quote = found.quote;
        entry.turnIndex = found.index;
      } else if (lines[given] === undefined) delete entry.turnIndex;
    }
    if ((raw.kind === "order" || raw.kind === "classify") && !evidence.some((entry) => entry?.itemId === undefined)) {
      const first = evidence.find((entry) => typeof entry?.quote === "string");
      if (first) evidence.unshift({ quote: first.quote, ...(first.turnIndex !== undefined ? { turnIndex: first.turnIndex } : {}) });
    }
  }
  return JSON.stringify(parsed);
}

const SUMMARY = "summary";
const isObjective = (skill: string | undefined): skill is (typeof listeningTypes)[number] =>
  !!skill && (listeningTypes as readonly string[]).includes(skill);

/** The questions in the shape the player reads. A label the schema has no slot for stays out;
 * the summary marker becomes the `purpose` the old rules look for. */
export function listeningQuestionsFrom(items: QuizItem[]) {
  return items.map((item) => {
    const { listeningObjective: _objective, questionType: _type, ...question } = toExerciseQuestion(item) as Record<string, unknown>;
    return {
      ...question,
      ...(isObjective(item.targets.skill) ? { listeningObjective: item.targets.skill } : {}),
      ...(item.targets.questionType === SUMMARY ? { purpose: SUMMARY } : {}),
    };
  });
}

/** The whole-exercise rules the question set can break: what the mission asks for and dictation. */
async function setDefects(items: unknown, document: object, activity: Activity) {
  const parsed = z.array(quizItemSchema).safeParse(items);
  // Malformed questions have their own defects, and a repair comes anyway.
  if (!parsed.success) return [];
  const exercise = { ...document, questions: listeningQuestionsFrom(parsed.data) } as unknown as ListeningExercise;
  const found = await checkListeningExercise(exercise, { mode: "new", activity });
  return found.filter((defect) => defect.code === "mission_not_covered" || defect.code === "dictation_not_in_source");
}

type QuestionsOutput = { items: unknown; found: { code: string; questionId?: string; message: string }[] };
type SourceOutput = { activity: Activity };

const baseQuestions = questionsPart();

/**
 * The model sometimes numbers `v` (2, 3, 4…) or leaves it out, and its repairs repeat that, which
 * failed whole jobs (« Question mal formée : v. ») in reading and here. It carries no meaning, so
 * it is set by code, as reading's `tidyReply` does. What it found stays in `versionFrom`, in the
 * saved row only: the question schema leaves that field out of what ships. Unlike reading, quotes
 * aren't touched here.
 */
export function tidyVersion(reply: string) {
  let parsed: unknown;
  try {
    parsed = parseGeneratedJson(reply);
  } catch {
    return reply;
  }
  const record = parsed as { questions?: unknown; kind?: unknown } | null;
  // A repair of one question may come back as the question alone.
  const list = Array.isArray(parsed) ? parsed : Array.isArray(record?.questions) ? record.questions : typeof record?.kind === "string" ? [record] : null;
  if (!list) return reply;
  for (const item of list as ({ v?: unknown; id?: unknown; versionFrom?: unknown } | null)[]) if (item && typeof item === "object") settleReplyVersion(item);
  settleReplyIds(list);
  return JSON.stringify(parsed);
}

type SortingDraft = { id?: unknown; kind?: unknown; items?: { id?: unknown; text?: unknown }[]; rationale?: { evidence?: EvidenceEntry[] } };

/**
 * A repair of a sorting question's explanation twice dropped the proof of each item, and the job
 * failed on the missing proof (6.5a). An item that comes back with the same words keeps the proof
 * it had: nothing about it changed, so nothing needs writing again.
 */
export function carrySortingEvidence(reply: string, previous: unknown) {
  let parsed: unknown;
  try {
    parsed = parseGeneratedJson(reply);
  } catch {
    return reply;
  }
  const record = parsed as { questions?: unknown; kind?: unknown } | null;
  const list = Array.isArray(parsed) ? parsed : Array.isArray(record?.questions) ? record.questions : typeof record?.kind === "string" ? [record] : null;
  if (!list || !Array.isArray(previous)) return reply;
  for (const raw of list as (SortingDraft | null)[]) {
    if (raw?.kind !== "order" && raw?.kind !== "classify") continue;
    const before = (previous as SortingDraft[]).find((item) => item?.id === raw.id);
    if (!before?.rationale?.evidence || !Array.isArray(raw.items)) continue;
    raw.rationale = { ...(raw.rationale ?? {}), evidence: Array.isArray(raw.rationale?.evidence) ? raw.rationale.evidence : [] };
    const evidence = raw.rationale.evidence!;
    for (const item of raw.items) {
      if (evidence.some((entry) => entry?.itemId === item?.id && typeof entry?.quote === "string" && entry.quote)) continue;
      if (before.items?.find((old) => old?.id === item?.id)?.text !== item?.text) continue;
      const proof = before.rationale.evidence.find((entry) => entry?.itemId === item?.id);
      if (proof) evidence.push(proof);
    }
  }
  return JSON.stringify(parsed);
}

/**
 * What assembly would refuse in a sorting question, found while the question can still be repaired
 * alone. An ordering of 2 passed the shared schema, was refused only at assembly, and failed a whole
 * job (6.5a). Sizes and category use are the player's own schema; the proof has its own check.
 */
export function sortingShapeDefects(items: unknown) {
  if (!Array.isArray(items)) return [];
  return (items as unknown[]).flatMap((raw) => {
    const parsed = quizItemSchema.safeParse(raw);
    if (!parsed.success || (parsed.data.kind !== "order" && parsed.data.kind !== "classify")) return [];
    const item = parsed.data;
    const rules: string[] = [];
    if (item.kind === "order" && (item.items.length < 3 || item.items.length > 7)) rules.push(`une remise en ordre a de 3 à 7 éléments, il y en a ${item.items.length}`);
    if (item.kind === "classify") {
      if (item.items.length > 8) rules.push(`un classement a au plus 8 éléments, il y en a ${item.items.length}`);
      if (item.categories.length > 4) rules.push(`un classement a au plus 4 catégories, il y en a ${item.categories.length}`);
      const ids = item.categories.map((category) => category.id);
      if (item.items.some((entry) => !ids.includes(item.correctCategories[entry.id]))) rules.push("chaque élément doit aller dans une catégorie existante");
      if (ids.some((id) => !Object.values(item.correctCategories).includes(id))) rules.push("chaque catégorie doit recevoir au moins un élément");
    }
    if (item.kind === "order") {
      const ids = item.items.map((entry) => entry.id);
      if (item.correctOrder.length !== ids.length || new Set(item.correctOrder).size !== ids.length || item.correctOrder.some((id) => !ids.includes(id))) rules.push("correctOrder doit reprendre chaque élément une seule fois");
    }
    return rules.length ? [{ code: "sorting_shape", questionId: item.id, message: `Tri impossible à afficher : ${rules.join(" ; ")}.` }] : [];
  });
}

/**
 * Two text checks, code only (6.5f): a sorting question whose categories are steps is an order
 * question the order checks can't see, and a name the document never has is a made-up person or
 * place. Each costs that question's repair, like `sorting_shape`. Explanations aren't read.
 */
export function questionTextDefects(items: unknown, document: { title?: string; speakers?: { name?: string }[]; turns?: { text?: string }[] }) {
  if (!Array.isArray(items)) return [];
  const words = documentWords([document.title ?? "", ...(document.speakers ?? []).map((speaker) => speaker.name ?? ""), ...(document.turns ?? []).map((turn) => turn.text ?? "")]);
  return (items as unknown[]).flatMap((raw) => {
    const parsed = quizItemSchema.safeParse(raw);
    if (!parsed.success) return [];
    const item = parsed.data;
    const found: { code: string; questionId: string; message: string }[] = [];
    if (item.kind === "classify") {
      const steps = stepCategories(item.categories.map((category) => category.label));
      if (steps.length) found.push({ code: "sorting_as_order", questionId: item.id, message: SORTING_AS_ORDER_MESSAGE(steps) });
    }
    const texts = [
      item.prompt.text,
      ...(item.kind === "choice" ? item.options : []),
      ...(item.kind === "order" || item.kind === "classify" ? item.items.map((entry) => entry.text) : []),
      ...(item.kind === "classify" ? item.categories.map((category) => category.label) : []),
    ];
    const missing = missingNames(texts, words);
    if (missing.length) found.push({ code: "name_not_in_document", questionId: item.id, message: NAME_NOT_IN_DOCUMENT_MESSAGE(missing) });
    return found;
  });
}

export const listeningQuestionsPart = (): RecipePart => ({
  ...baseQuestions,
  needs: ["source", "document"],
  async run(context: PartRunContext) {
    const { complete, deps, repair } = context;
    const { activity } = deps.source as SourceOutput;
    const document = deps.document as QuestionDocument & { kind: "listening"; title: string; activityMission?: string };
    const targeted = !!repair?.targets;
    const mission = missionForClick(activity);
    const output = (await baseQuestions.run({
      ...context,
      jobInput: {
        document: {
          kind: "listening",
          title: document.title,
          speakers: document.speakers.map(({ id, name }) => ({ id, name })),
          turns: document.turns.map(({ speakerId, text }) => ({ speakerId, text })),
        },
        level: activity.cefrLevel || "B1",
        mission: [
          document.activityMission,
          mission.objective,
          mission.brief?.mission?.task,
          mission.deliverable ? `Livrable : ${mission.deliverable}` : "",
          mission.brief?.successEvidence ? `Réussite : ${mission.brief.successEvidence}` : "",
        ]
          .filter(Boolean)
          .join(" "),
        min: QUESTION_MIN,
        max: QUESTION_MAX,
        allowedKinds: [...listeningAllowedKinds(activity)],
      },
      complete: async (request) => {
        const result = await complete({ ...request, prompt: request.prompt + listeningQuestionRules(activity, !targeted) });
        const tidied = tidyVersion(result.text);
        const carried = targeted ? carrySortingEvidence(tidied, (repair?.previous as { items?: unknown } | null | undefined)?.items) : tidied;
        return { ...result, text: linkEvidence(carried, document) };
      },
    })) as QuestionsOutput;
    // On a repair of single questions the list holds only those, so set rules wait for `fit`.
    const extra = await setDefects(output.items, document, activity);
    return {
      ...output,
      found: [...output.found, ...orderDefects(output.items), ...sortingShapeDefects(output.items), ...questionTextDefects(output.items, document), ...extra.filter((defect) => (targeted ? defect.code !== "mission_not_covered" : true))],
    } satisfies QuestionsOutput;
  },
  items: {
    ...baseQuestions.items!,
    minimum: () => QUESTION_MIN,
    /** A replacement can lose what the mission asked for: it can only be its fault. */
    async fit(items, changed, deps, jobInput) {
      const base = (await baseQuestions.items!.fit?.(items, changed, deps, jobInput)) ?? [];
      if (!changed.length) return base;
      const { activity } = deps.source as SourceOutput;
      const lost = await setDefects(items, deps.document as object, activity);
      return [
        ...base,
        ...lost
          .filter((defect) => defect.code === "mission_not_covered")
          .map((defect): DefectDraft => ({ code: defect.code, severity: "critical", message: defect.message, path: changed[0] })),
      ];
    },
  },
});

export const listeningReviewPart = (): RecipePart =>
  questionReviewPart({
    read: (output) => (output as QuestionsOutput).items,
    allowedKinds: (jobInput) => listeningAllowedKinds((jobInput as { activity: Activity }).activity),
  });

export const listeningQuestionParts = (): RecipePart[] => [listeningQuestionsPart(), listeningReviewPart()];

export type AssembledQuestions = {
  exercise: ListeningExercise;
  /** True only when the AI review finished on these questions. */
  reviewed: boolean;
  positionsBalanced: true;
  positions: number[];
  /** What the mission asked for and a removed question took with it. Shipped, and visible. */
  missionGaps: string[];
};

/** Positions chosen once, the exercise in the player's shape, and every rule on the whole. */
export async function assembleListeningExercise(
  document: { title: string; turns: { text: string; speakerId: string }[] },
  activity: Activity,
  rawItems: unknown,
  audited: string[],
): Promise<AssembledQuestions> {
  const items = z.array(quizItemSchema).parse(rawItems);
  // The seed is the final document, so the same document gives the same positions on replay.
  const balanced = balanceAnswerPositions(items, `${document.title}\n${document.turns.map((turn) => turn.text).join("\n")}`);
  const exercise = listeningExerciseSchema.safeParse({ ...document, questions: listeningQuestionsFrom(balanced), positionsBalanced: true });
  if (!exercise.success)
    throw new PartDefectError([
      {
        code: "exercise_invalid",
        severity: "critical",
        message: `Exercice invalide : ${exercise.error.issues
          .slice(0, 5)
          .map((issue) => `${issue.path.join(".")} (${issue.message})`)
          .join(" ; ")}`,
      },
    ]);
  const found = await checkListeningExercise(exercise.data, { mode: "new", activity });
  const fatal = found.filter((defect) => defect.code !== "mission_not_covered");
  if (fatal.length)
    throw new PartDefectError(fatal.map(({ code, message, questionId }) => ({ code, severity: "critical", message, path: questionId ?? "" })));
  return {
    exercise: exercise.data,
    reviewed: audited.includes(REVIEW_PART),
    positionsBalanced: true,
    positions: answerPositionCounts(balanced),
    missionGaps: found.map((defect) => defect.message),
  };
}
