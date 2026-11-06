import { z } from "zod";
import { generate, providers, type Provider } from "@/lib/ai/client";
import { GENERATION_PROVIDERS } from "@/lib/generation/providers";
import { attachedLabels, targetsFrom } from "@/lib/tutor/context";
import { classifyTutorFailure, tutorErrorResponse, TutorError } from "@/lib/tutor/errors";
import { buildTutorPrompt, FORM_LIMITS } from "@/lib/tutor/prompt";
import { checkReplyQuizzes } from "@/lib/tutor/quiz-check";
import { askForReply } from "@/lib/tutor/reply";
import { tutorTurnFields, type TutorTurnReply } from "@/lib/tutor/request";
import { readTutorSnapshot } from "./tutor-snapshot";
import { conversationExists, findSavedTurn, recentTurns, saveTurn } from "./tutor-store";

const turnSchema = z.object({ provider: z.enum(providers), ...tutorTurnFields });
export type TutorTurnInput = z.infer<typeof turnSchema>;

/** The picture control shows only when this is true. */
export function acceptsImages(provider: Provider) {
  return provider !== "manual" && GENERATION_PROVIDERS[provider].capabilities().image;
}

/** A quiz's reread doesn't hold a reply for long: past this it counts as a failed check. */
export const QUIZ_CHECK_CALL = { feature: "tutor-quiz-check", json: true, task: "assessment", timeoutMs: 60_000 } as const;

/** `check` is the one reread of a quiz: a separate job, with no picture and a reader's settings. */
type ModelCall = (prompt: string, input: TutorTurnInput, purpose?: "reply" | "check") => Promise<string>;

/** Through the gateway, under the two names the tutor already has. */
const gatewayCall =
  (signal?: AbortSignal): ModelCall =>
  (prompt, input, purpose = "reply") =>
    purpose === "check"
      ? generate(input.provider, prompt, { ...QUIZ_CHECK_CALL, signal })
      : generate(input.provider, prompt, {
          feature: input.form === "mini" ? "mini-tutor" : "tutor",
          json: true,
          task: "tutor",
          signal,
          image: input.image ? { mimeType: input.image.mimeType, data: input.image.base64 } : undefined,
        });

/**
 * One turn: read what it needs, ask, and save the question and the reply together. Nothing is saved
 * before the reply is good, so a failure can't enter the history or the next prompt.
 */
export async function runTutorTurn(input: TutorTurnInput, call: ModelCall, stop?: AbortSignal): Promise<TutorTurnReply> {
  if (input.provider === "manual") throw new TutorError("no_connection");
  if (input.image && !acceptsImages(input.provider)) throw new TutorError("image_not_accepted");

  const saved = await findSavedTurn(input.conversationId, input.turnId);
  if (saved) return { version: 2, ...saved, replayed: true, stats: null };
  if (input.conversationId && !(await conversationExists(input.conversationId))) throw new TutorError("not_found");

  const [history, sections] = await Promise.all([
    input.conversationId ? recentTurns(input.conversationId, FORM_LIMITS[input.form].history) : Promise.resolve([]),
    readTutorSnapshot(input.exclude),
  ]);
  const targets = targetsFrom(input.context, sections);
  const prompt = buildTutorPrompt({
    form: input.form,
    level: input.level,
    frenchOnly: input.frenchOnly,
    history,
    message: input.text,
    pack: input.context,
    sections,
    targets,
    hasImage: !!input.image,
  });
  const { parts: asked, stats } = await askForReply(prompt, (text) => call(text, input), {
    maxParts: FORM_LIMITS[input.form].maxParts,
    learnerText: input.text,
    targets: Object.fromEntries(targets.map((target) => [target.ref, target.href])),
  });
  // Cancelled while the reply was arriving: the learner took the question back.
  if (stop?.aborted) throw new TutorError("stopped");
  const { parts, stats: quizCheck } = await checkReplyQuizzes(asked, (text) => call(text, input, "check"), input.level);
  // Cancelled during the check: the same, so nothing is saved.
  if (stop?.aborted) throw new TutorError("stopped");
  const turn = await saveTurn({
    conversationId: input.conversationId,
    turnId: input.turnId,
    text: input.text,
    parts,
    attached: attachedLabels(input.context, sections),
    hadImage: !!input.image,
  });
  return {
    version: 2,
    ...turn,
    replayed: false,
    stats: {
      promptChars: stats.promptChars,
      calls: stats.calls,
      droppedParts: stats.dropped.length,
      plainFallback: stats.plainFallback,
      ms: stats.ms,
      quizCheck: quizCheck && {
        quizzes: quizCheck.quizzes,
        kept: quizCheck.kept,
        dropped: quizCheck.dropped,
        failed: quizCheck.failed,
        ms: quizCheck.ms,
      },
    },
  };
}

/** The route's half: every failure leaves as a typed value, with its cause kept in the log only. */
export async function tutorTurnResponse(raw: unknown, signal?: AbortSignal, call: ModelCall = gatewayCall(signal)) {
  const input = turnSchema.safeParse(raw);
  if (!input.success) return tutorErrorResponse("bad_request");
  try {
    return Response.json(await runTutorTurn(input.data, call, signal));
  } catch (error) {
    const code = classifyTutorFailure(error);
    if (code === "service" || code === "invalid_reply") console.error("[tutor] turn failed", error);
    return tutorErrorResponse(code);
  }
}
