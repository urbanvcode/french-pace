// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import type { grammarQuestionSchema } from "@/lib/generated-content";
import { activityExerciseSchema, type ActivityExercise } from "@/lib/schedule/activity-content";
import type { ListeningExercise } from "@/lib/schedule/listening-content";
import { quizItemSchema, quizItemVersion, type QuizItem } from "./schema";

type GrammarQuestion = z.infer<typeof grammarQuestionSchema>;
type ListeningQuestion = ListeningExercise["questions"][number];
/** A question as stored in `grammarQuestionSchema` or a listening exercise. */
export type ActivityQuestion = GrammarQuestion & Partial<ListeningQuestion>;
type Fields = Record<string, unknown>;
type QuizExercise = Exclude<ActivityExercise, { format: "writing" | "speaking" | "atelier" }>;

/** Copies only the keys that exist, so absent and empty stay different. */
function defined<T extends Fields>(values: T) {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as { [K in keyof T]?: Exclude<T[K], undefined> };
}

function kindOf(q: ActivityQuestion): QuizItem["kind"] {
  if (q.task?.kind === "chronology") return "order";
  if (q.task?.kind === "classification") return "classify";
  switch (q.responseType) {
    case "choice":
    case undefined:
      return q.options.length >= 2 ? "choice" : "legacyTyped";
    case "matching":
      return "match";
    case "conversation":
      return "gapText";
    case "tiles":
      return "build";
    case "repeat":
      return "repeat";
    // `text` and the blanks typed under `listening_gaps`, plus anything unknown.
    default:
      return "legacyTyped";
  }
}

/**
 * Stored question → QuizItem. Fields the kind models move into their slots and
 * everything else stays in `source.fields`, so `toExerciseQuestion` gives back
 * exactly what was stored.
 */
export function fromActivityQuestion(q: ActivityQuestion): QuizItem {
  const {
    id,
    question,
    questionEnglish,
    instruction,
    sourceText,
    errorSpan,
    section,
    questionLanguage,
    explanation,
    explanationEnglish,
    feedbackRules,
    evidence,
    evidenceTurnIndex,
    learningObjective,
    grammarTargets,
    questionType,
    listeningObjective,
    ...rest
  } = q;
  const kind = kindOf(q);
  const base = {
    v: quizItemVersion,
    id,
    prompt: {
      text: question,
      ...defined({
        textEnglish: questionEnglish,
        instruction,
        sourceText,
        errorSpan,
        section,
        language: questionLanguage,
      }),
    },
    rationale: {
      whyCorrect: explanation,
      ...defined({ whyCorrectEnglish: explanationEnglish }),
      perOption: (feedbackRules ?? []).map((rule) => ({
        answer: rule.answer,
        why: rule.explanation,
        // Required by today's schema, absent from older stored rules.
        ...defined({ whyEnglish: rule.explanationEnglish }),
      })),
      evidence:
        evidence !== undefined || evidenceTurnIndex !== undefined
          ? [defined({ quote: evidence, turnIndex: evidenceTurnIndex })]
          : [],
    },
    targets: defined({
      objective: learningObjective,
      grammar: grammarTargets,
      questionType,
      skill: listeningObjective,
    }),
  };
  // `feedbackRules: []` and no rules at all look the same in the model.
  const fields: Fields = feedbackRules && !feedbackRules.length ? { ...rest, feedbackRules } : { ...rest };
  const take = <K extends keyof typeof rest>(...keys: K[]) => keys.forEach((key) => delete fields[key]);
  const source = () => ({ source: { from: "activity" as const, fields } });

  let item: QuizItem;
  switch (kind) {
    case "choice":
      take("options", "optionsEnglish", "correctIndex");
      item = {
        ...base,
        kind,
        options: q.options,
        ...defined({ optionsEnglish: q.optionsEnglish }),
        correctIndex: q.correctIndex,
        ...source(),
      };
      break;
    case "order": {
      if (q.task?.kind !== "chronology") throw new Error("Expected a chronology task.");
      take("task");
      item = {
        ...base,
        kind,
        rationale: { ...base.rationale, evidence: [...base.rationale.evidence, ...taskEvidence(q.task.items)] },
        items: q.task.items.map(({ id, text }) => ({ id, text })),
        correctOrder: q.task.correctOrder,
        ...source(),
      };
      break;
    }
    case "classify": {
      if (q.task?.kind !== "classification") throw new Error("Expected a classification task.");
      take("task");
      item = {
        ...base,
        kind,
        rationale: { ...base.rationale, evidence: [...base.rationale.evidence, ...taskEvidence(q.task.items)] },
        items: q.task.items.map(({ id, text }) => ({ id, text })),
        categories: q.task.categories,
        correctCategories: q.task.correctCategories,
        ...source(),
      };
      break;
    }
    case "match":
      take("pairs", "matchLeftLanguage", "matchRightLanguage");
      item = {
        ...base,
        kind,
        pairs: q.pairs ?? [],
        ...defined({ leftLanguage: q.matchLeftLanguage, rightLanguage: q.matchRightLanguage }),
        ...source(),
      };
      break;
    case "gapText":
      take("turns", "gaps", "speakerNames", "textLayout", "textTitle");
      item = {
        ...base,
        kind,
        turns: q.turns ?? [],
        gaps: q.gaps ?? [],
        ...defined({ speakerNames: q.speakerNames, layout: q.textLayout, title: q.textTitle }),
        ...source(),
      };
      break;
    case "build":
      take("tokens", "expectedAnswer", "acceptedAnswers", "audioText");
      item = {
        ...base,
        kind,
        tokens: q.tokens ?? [],
        answer: q.expectedAnswer ?? "",
        ...defined({ acceptedAnswers: q.acceptedAnswers, audioText: q.audioText }),
        ...source(),
      };
      break;
    case "repeat":
      take("audioText");
      item = { ...base, kind, audioText: q.audioText ?? "", ...source() };
      break;
    case "legacyTyped":
      take("expectedAnswer", "acceptedAnswers");
      item = {
        ...base,
        kind,
        ...defined({ expectedAnswer: q.expectedAnswer, acceptedAnswers: q.acceptedAnswers }),
        ...source(),
      };
      break;
  }
  quizItemSchema.parse(item);
  return item;
}

function taskEvidence(items: { id: string; evidence?: string; evidenceTurnIndex?: number }[]) {
  return items
    .filter((item) => item.evidence !== undefined || item.evidenceTurnIndex !== undefined)
    .map((item) => ({
      itemId: item.id,
      ...defined({ quote: item.evidence, turnIndex: item.evidenceTurnIndex }),
    }));
}

function restoreTaskItems(item: Extract<QuizItem, { kind: "order" | "classify" }>) {
  return item.items.map(({ id, text }) => {
    const evidence = item.rationale.evidence.find((entry) => entry.itemId === id);
    return {
      id,
      text,
      ...defined({ evidence: evidence?.quote, evidenceTurnIndex: evidence?.turnIndex }),
    };
  });
}

/** What a task's text fallback says when an item was not read from storage. */
function readableSolution(item: Extract<QuizItem, { kind: "order" | "classify" }>) {
  const text = (id: string) => item.items.find((entry) => entry.id === id)?.text ?? id;
  if (item.kind === "order") return item.correctOrder.map(text).join(" → ");
  return item.categories
    .map((category) => {
      const members = item.items.filter((entry) => item.correctCategories[entry.id] === category.id);
      return `${category.label} : ${members.map((entry) => entry.text).join(", ")}`;
    })
    .join(" ; ");
}

/**
 * The shape new content uses for a kind. A question read from an activity skips
 * this: it may predate `responseType`, and must come back as it was stored.
 */
function newQuestionDefaults(item: QuizItem): Partial<ActivityQuestion> {
  const noChoices = { options: [], correctIndex: 0 };
  switch (item.kind) {
    case "choice":
      return { responseType: "choice", practiceFormat: "choice" };
    case "match":
      return { ...noChoices, responseType: "matching", practiceFormat: "matching" };
    case "gapText":
      return { ...noChoices, responseType: "conversation", practiceFormat: "conversation_gaps" };
    case "build":
      return {
        ...noChoices,
        responseType: "tiles",
        practiceFormat: item.audioText ? "listen_build" : "sentence_builder",
      };
    case "repeat":
      return { ...noChoices, responseType: "repeat", practiceFormat: "listen_repeat" };
    // The sorting task is clicked; these fields are how the schema stores it.
    case "order":
    case "classify":
      return {
        ...noChoices,
        responseType: "text",
        practiceFormat: "typed_gap",
        expectedAnswer: readableSolution(item),
      };
    case "legacyTyped":
      return {};
  }
}

/**
 * QuizItem → a question for `activityExerciseSchema`. Lossless for an item read
 * from an activity. The schema has no slot for `targets.level`, `targets.skill`
 * on a non-listening question, or exam source ids, so those stay behind for
 * items from elsewhere; `evidence` needs a listening exercise, see below.
 */
export function toExerciseQuestion(item: QuizItem): ActivityQuestion {
  const { prompt, rationale, targets } = item;
  const stored = item.source?.from === "activity" ? item.source.fields : {};
  const questionEvidence = rationale.evidence.find((entry) => entry.itemId === undefined);
  const base = {
    ...(item.source?.from === "activity" ? {} : newQuestionDefaults(item)),
    ...stored,
    id: item.id,
    question: prompt.text,
    explanation: rationale.whyCorrect,
    ...defined({
      questionEnglish: prompt.textEnglish,
      instruction: prompt.instruction,
      sourceText: prompt.sourceText,
      errorSpan: prompt.errorSpan,
      section: prompt.section,
      questionLanguage: prompt.language,
      explanationEnglish: rationale.whyCorrectEnglish,
      learningObjective: targets.objective,
      grammarTargets: targets.grammar,
      questionType: targets.questionType,
      // Exam skills such as `main_idea` are not listening objectives.
      listeningObjective: !item.source || item.source.from === "activity" ? targets.skill : undefined,
      evidence: questionEvidence?.quote,
      evidenceTurnIndex: questionEvidence?.turnIndex,
    }),
    ...(rationale.perOption.length
      ? {
          feedbackRules: rationale.perOption.map((entry) => ({
            answer: entry.answer,
            explanation: entry.why,
            // Exam notes have no translation; the schema requires a value and
            // we do not invent one, so the original wording stands in. A stored
            // activity rule that had no translation stays without one.
            ...defined({
              explanationEnglish:
                entry.whyEnglish ?? (item.source?.from === "activity" ? undefined : entry.why),
            }),
          })),
        }
      : {}),
  };
  switch (item.kind) {
    case "choice":
      return {
        ...base,
        options: item.options,
        ...defined({ optionsEnglish: item.optionsEnglish }),
        correctIndex: item.correctIndex,
      } as ActivityQuestion;
    case "order":
      return {
        ...base,
        task: { kind: "chronology", items: restoreTaskItems(item), correctOrder: item.correctOrder },
      } as ActivityQuestion;
    case "classify":
      return {
        ...base,
        task: {
          kind: "classification",
          items: restoreTaskItems(item),
          categories: item.categories,
          correctCategories: item.correctCategories,
        },
      } as ActivityQuestion;
    case "match":
      return {
        ...base,
        pairs: item.pairs,
        ...defined({ matchLeftLanguage: item.leftLanguage, matchRightLanguage: item.rightLanguage }),
      } as ActivityQuestion;
    case "gapText":
      return {
        ...base,
        turns: item.turns,
        gaps: item.gaps,
        ...defined({ speakerNames: item.speakerNames, textLayout: item.layout, textTitle: item.title }),
      } as ActivityQuestion;
    case "build":
      return {
        ...base,
        tokens: item.tokens,
        expectedAnswer: item.answer,
        ...defined({ acceptedAnswers: item.acceptedAnswers, audioText: item.audioText }),
      } as ActivityQuestion;
    case "repeat":
      return { ...base, audioText: item.audioText } as ActivityQuestion;
    case "legacyTyped":
      return {
        ...base,
        ...defined({ expectedAnswer: item.expectedAnswer, acceptedAnswers: item.acceptedAnswers }),
      } as ActivityQuestion;
  }
}

/** Every question in a stored exercise as QuizItems; writing and speaking have none. */
export function exerciseToQuizItems(exercise: ActivityExercise): QuizItem[] {
  if (exercise.format === "writing" || exercise.format === "speaking" || exercise.format === "atelier") return [];
  return (exercise.questions as ActivityQuestion[]).map(fromActivityQuestion);
}

/**
 * Puts QuizItems back into an exercise and validates it against
 * `activityExerciseSchema`, which is the output contract. Reading, interactive and listening questions keep `evidence` (since 5.3). Only a listening
 * exercise can hold a sorting task: other formats' questions have
 * no such field, and a sorting task without `task` would read as a typed
 * question, so that combination is refused rather than silently broken.
 */
export function quizItemsToExercise(
  shell: { format: QuizExercise["format"]; positionsBalanced?: boolean },
  items: QuizItem[],
): ActivityExercise {
  if (shell.format !== "listening") {
    const task = items.find((item) => item.kind === "order" || item.kind === "classify");
    if (task) throw new Error(`Question ${task.id} : une tâche de tri n’existe que dans une écoute.`);
  }
  return activityExerciseSchema.parse({ ...shell, questions: items.map(toExerciseQuestion) });
}
