// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { parseGeneratedJson } from "@/lib/ai/parse-generated-json";
import { checkChangedQuestionsFit, checkQuizItems } from "@/lib/quiz/checks";
import { fitOptionLengths, type LengthFit } from "@/lib/quiz/option-length";
import { balanceAnswerPositions, answerPositionCounts } from "@/lib/quiz/positions";
import {
  defaultQuestionSpec,
  documentText,
  questionRepairPrompt,
  questionsPrompt,
  type QuestionDocument,
  type QuestionSpec,
} from "@/lib/quiz/question-prompt";
import { quizItemSchema, type QuizItem } from "@/lib/quiz/schema";
import type { CodexReasoning } from "../config";
import { PartDefectError, type DefectDraft } from "../engine/defects";
import { alignItems } from "../engine/items";
import type { GenerationRecipe, PartRepair, RecipePart } from "../engine/recipe";
import { REVIEW_PART, questionReviewPart } from "./question-review";

/**
 * The questions stage. It asks for the questions of a document that is already
 * final: the part needs the document part, so the prompt is built from the
 * document that ships, never from a draft. Answer positions are chosen once in
 * the assemble step and saved. Not on the API allowlist: a real recipe (6.1, 6.2)
 * reuses `questionsPart` after its own document part. Every set is read by the AI
 * review (`reviewPart`); a recipe that leaves it out doesn't compile.
 */
export const QUESTIONS_RECIPE = "questions";

const documentSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("reading"),
    title: z.string().min(1),
    passages: z.array(z.object({ title: z.string(), text: z.string().min(1) })).min(1).max(2),
  }),
  z.object({
    kind: z.literal("listening"),
    title: z.string().min(1),
    speakers: z.array(z.object({ id: z.string(), name: z.string() })).min(1),
    turns: z.array(z.object({ speakerId: z.string(), text: z.string().min(1) })).min(1),
  }),
]);

export const questionsInputSchema = z.object({
  document: documentSchema,
  level: z.string().min(1).default("B1"),
  mission: z.string().optional(),
  min: z.number().int().min(1).optional(),
  max: z.number().int().min(1).optional(),
  allowedKinds: z.array(z.enum(["choice", "order", "classify"])).min(1).optional(),
});
export type QuestionsInput = z.infer<typeof questionsInputSchema>;

const specOf = (input: QuestionsInput): QuestionSpec => ({
  ...defaultQuestionSpec(input.document.kind),
  ...(input.min ? { min: input.min } : {}),
  ...(input.max ? { max: input.max } : {}),
  ...(input.allowedKinds ? { allowedKinds: input.allowedKinds } : {}),
});

/** What the questions part saves: the raw questions and the defects its checks found. */
type QuestionsTry = { items: unknown; found: { code: string; questionId?: string; message: string }[]; lengthFit: LengthFit[] };

/** Rules the unified checks leave to the recipe: how many (for a whole set), and click-only. */
function recipeDefects(items: unknown, spec: QuestionSpec, wholeSet = true) {
  const found: QuestionsTry["found"] = [];
  if (!Array.isArray(items)) return found;
  if (wholeSet && (items.length < spec.min || items.length > spec.max))
    found.push({
      code: "question_count",
      message: `Il faut de ${spec.min} à ${spec.max} questions ; il y en a ${items.length}.`,
    });
  for (const raw of items as { id?: unknown; kind?: unknown }[]) {
    const kind = String(raw?.kind);
    if (!(spec.allowedKinds as readonly string[]).includes(kind))
      found.push({
        code: kind === "legacyTyped" ? "typed_answer" : "format_not_allowed",
        questionId: typeof raw?.id === "string" ? raw.id : undefined,
        message: `Le type « ${kind} » n’est pas autorisé : réponses par clic uniquement (${spec.allowedKinds.join(", ")}).`,
      });
  }
  return found;
}

/** The final document: the same document gives the same choices on replay. */
const seedOf = (document: QuestionDocument) => `${document.title}\n${documentText(document)}`;

const parseReply = (text: string) => {
  try {
    return parseGeneratedJson(text);
  } catch {
    throw new PartDefectError([
      { code: "malformed_output", severity: "critical", message: "La réponse n’est pas un JSON valide." },
    ]);
  }
};

/** The prompt to replace only the rejected questions. */
function itemRepairPrompt(
  input: QuestionsInput,
  document: QuestionDocument,
  spec: QuestionSpec,
  repair: PartRepair,
  list: unknown[],
) {
  const idOf = (item: unknown) => (item as { id: string }).id;
  const targets = repair.targets!;
  const stemOf = (item: unknown) => String((item as { prompt?: { text?: unknown } }).prompt?.text ?? "");
  return questionRepairPrompt({
    document,
    level: input.level,
    spec,
    rejected: list
      .filter((item) => targets.includes(idOf(item)))
      .map((item) => ({
        item,
        defects: repair.defects
          .filter((defect) => defect.path === idOf(item))
          .map(({ code, message }) => ({ code, message })),
      })),
    keptStems: list.filter((item) => !targets.includes(idOf(item))).map(stemOf).filter(Boolean),
  });
}

export const documentPart = (): RecipePart => ({
  key: "document",
  stage: "document",
  // The document is the job's input. A real recipe replaces this part with its generator.
  run: async ({ jobInput }) => questionsInputSchema.parse(jobInput).document,
});

export const questionsPart = (): RecipePart => ({
  key: "questions",
  stage: "questions",
  needs: ["document"],
  auditedBy: REVIEW_PART,
  async run({ deps, jobInput, repair, complete }) {
    const input = questionsInputSchema.parse(jobInput);
    const document = deps.document as QuestionDocument;
    const spec = specOf(input);
    const previous = repair?.previous as QuestionsTry | null | undefined;
    if (repair?.targets) {
      // Only the rejected questions go out, come back and get checked. The engine merges them.
      const list = previous!.items as unknown[];
      const prompt = itemRepairPrompt(input, document, spec, repair, list);
      const { text } = await complete({ prompt, responseFormat: { type: "json" } });
      const parsed = parseReply(text);
      const replies = Array.isArray(parsed) ? parsed : ((parsed as { questions?: unknown } | null)?.questions ?? [parsed]);
      if (!Array.isArray(replies))
        throw new PartDefectError([
          { code: "malformed_output", severity: "critical", message: "La réponse doit être une liste de questions." },
        ]);
      const kept = list.map((item) => (item as { id: string }).id).filter((id) => !repair.targets!.includes(id));
      const aligned = alignItems(replies, repair.targets, kept);
      const { items, fit: lengthFit } = fitOptionLengths(aligned, {
        seed: `${seedOf(document)}\n${repair.targets.join(" ")}`,
        document: documentText(document),
        kept: list.filter((item) => !repair.targets!.includes((item as { id: string }).id)),
      });
      const found = [
        ...recipeDefects(items, spec, false),
        ...(await checkQuizItems(items, { mode: "new", document: documentText(document) })),
      ];
      return { items, found, lengthFit } satisfies QuestionsTry;
    }
    const prompt = questionsPrompt({
      document,
      level: input.level,
      mission: input.mission,
      spec,
      repair: repair
        ? {
            defects: repair.defects.map((defect) => ({
              code: defect.code,
              message: defect.message,
              ...(defect.path ? { questionId: defect.path } : {}),
            })),
            previous: previous?.items ?? null,
          }
        : null,
    });
    const { text } = await complete({ prompt, responseFormat: { type: "json" } });
    const parsed = parseReply(text);
    const reply = Array.isArray(parsed) ? parsed : (parsed as { questions?: unknown } | null)?.questions ?? parsed;
    const { items, fit: lengthFit } = fitOptionLengths(reply, { seed: seedOf(document), document: documentText(document) });
    const found = [
      ...recipeDefects(items, spec),
      ...(await checkQuizItems(items, { mode: "new", document: documentText(document) })),
    ];
    return { items, found, lengthFit } satisfies QuestionsTry;
  },
  // Every coded defect is critical: nothing is shipped with a known fault.
  check: (output) =>
    (output as QuestionsTry).found.map(
      (defect): DefectDraft => ({
        code: defect.code,
        severity: "critical",
        message: defect.message,
        path: defect.questionId ?? "",
      }),
    ),
  items: {
    read: (output) => (output as QuestionsTry).items,
    // `found` described the try that wrote it; defects are tracked by the engine from here.
    write: (output, items) => ({ ...(output as QuestionsTry), items, found: [] }),
    minimum: (jobInput) => specOf(questionsInputSchema.parse(jobInput)).min,
    fit: (items, changed) =>
      checkChangedQuestionsFit(items, changed).map((defect): DefectDraft => ({
        code: defect.code,
        severity: "critical",
        message: defect.message,
        path: defect.questionId,
      })),
  },
});

/** The required review of `questionsPart`. */
export const reviewPart = (reasoning?: CodexReasoning): RecipePart =>
  questionReviewPart({
    read: (output) => (output as QuestionsTry).items,
    allowedKinds: (jobInput) => specOf(questionsInputSchema.parse(jobInput)).allowedKinds,
    ...(reasoning ? { reasoning } : {}),
  });

export type QuestionsResult = {
  items: QuizItem[];
  /** True only when the AI review finished on these questions. */
  reviewed: boolean;
  /** True: positions were chosen here and saved, so nothing rotates them again. */
  positionsBalanced: true;
  positions: number[];
};

export const questionsRecipe: GenerationRecipe = {
  name: QUESTIONS_RECIPE,
  parts: [documentPart(), questionsPart(), reviewPart()],
  assemble: {
    async run({ outputs, audited }) {
      const items = z.array(quizItemSchema).parse((outputs.questions as QuestionsTry).items);
      const document = outputs.document as QuestionDocument;
      // The seed is the final document, so the same document gives the same positions on replay.
      const balanced = balanceAnswerPositions(items, `${document.title}\n${documentText(document)}`);
      return {
        items: balanced,
        reviewed: audited.includes(REVIEW_PART),
        positionsBalanced: true,
        positions: answerPositionCounts(balanced),
      } satisfies QuestionsResult;
    },
    check(result) {
      const { items } = result as QuestionsResult;
      return items.flatMap((item): DefectDraft[] =>
        item.kind === "choice" && !item.options[item.correctIndex]
          ? [{ code: "missing_key", severity: "critical", message: `Corrigé hors des options : ${item.id}.` }]
          : [],
      );
    },
  },
};
