// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { generate, providers, type Provider } from "@/lib/ai/client";
import { GENERATION_PROVIDERS } from "@/lib/generation/providers";
import { attachedLabels, targetsFrom } from "@/lib/tutor/context";
import { classifyTutorFailure, tutorErrorResponse, TutorError } from "@/lib/tutor/errors";
import { buildTutorPrompt, FORM_LIMITS, replyLimits } from "@/lib/tutor/prompt";
import { checkReplyQuizzes, withinLimit, type QuizCallPurpose } from "@/lib/tutor/quiz-check";
import { askForReply } from "@/lib/tutor/reply";
import { conversationTitle, readTitle, tutorTurnFields, type TutorTurnReply } from "@/lib/tutor/request";
import type { TutorPart } from "@/lib/tutor/parts";
import { nextFor } from "@/lib/tutor/suggestions";
import { readTutorSnapshot } from "./tutor-snapshot";
import { previewReply } from "@/lib/tutor/stream-reader";
import { conversationExists, findSavedTurn, recentTurns, saveTurn } from "./tutor-store";
import { publishTurnPreview, turnHasListener } from "./tutor-stream";
import { clearTurnStage, setTurnStage } from "./tutor-turn-stage";

const turnSchema = z.object({ provider: z.enum(providers), ...tutorTurnFields });
export type TutorTurnInput = z.infer<typeof turnSchema>;

/** The picture control shows only when this is true. */
export function acceptsImages(provider: Provider) {
  return provider !== "manual" && GENERATION_PROVIDERS[provider].capabilities().image;
}

/**
 * The time a turn may take, from when its job runs: the reply within this, then the quiz work within
 * QUIZ_WORK_LIMITS.total. A reply past it fails as any failed reply does; the question stays.
 */
export const REPLY_LIMIT_MS = 150_000;

/** Rereading and rewriting a quiz: separate jobs, with no picture and a reader's settings. */
export const QUIZ_CALLS = {
  check: { feature: "tutor-quiz-check", json: true, task: "assessment" },
  recheck: { feature: "tutor-quiz-check", json: true, task: "tutor-quiz-recheck" },
  rewrite: { feature: "tutor-quiz-rewrite", json: true, task: "assessment" },
} as const;

type ModelCall = (
  prompt: string,
  input: TutorTurnInput,
  purpose?: "reply" | QuizCallPurpose,
  limit?: AbortSignal,
  /** The reply so far, where the connection can stream it. */
  onText?: (soFar: string) => void,
) => Promise<string>;

/** Through the gateway, under the two names the tutor already has. */
const gatewayCall =
  (signal?: AbortSignal): ModelCall =>
  (prompt, input, purpose = "reply", limit, onText) => {
    const both = signal && limit ? AbortSignal.any([signal, limit]) : (signal ?? limit);
    return purpose !== "reply"
      ? generate(input.provider, prompt, { ...QUIZ_CALLS[purpose], signal: both })
      : generate(input.provider, prompt, {
          feature: input.form === "mini" ? "mini-tutor" : "tutor",
          json: true,
          task: "tutor",
          signal: both,
          onText,
          image: input.image ? { mimeType: input.image.mimeType, data: input.image.base64 } : undefined,
        });
  };

/**
 * One turn: read what it needs, ask, and save the question and the reply together. Nothing is saved
 * before the reply is good, so a failure can't enter the history or the next prompt.
 */
export async function runTutorTurn(input: TutorTurnInput, call: ModelCall, stop?: AbortSignal): Promise<TutorTurnReply> {
  setTurnStage(input.turnId, "reply");
  try {
    return await answerTurn(input, call, stop);
  } finally {
    clearTurnStage(input.turnId);
  }
}

async function answerTurn(input: TutorTurnInput, call: ModelCall, stop?: AbortSignal): Promise<TutorTurnReply> {
  const started = Date.now();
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
    depth: input.depth,
    level: input.level,
    frenchOnly: input.frenchOnly,
    history,
    message: input.text,
    pack: input.context,
    sections,
    targets,
    hasImage: !!input.image,
  });
  const limits = {
    maxParts: replyLimits(input.form, input.depth).maxParts,
    learnerText: input.text,
    targets: Object.fromEntries(targets.map((target) => [target.ref, target.href])),
  };
  const preview = previewer(input.turnId, limits);
  const { parts: asked, raw, stats } = await askForReply(prompt, (text) => {
    const left = REPLY_LIMIT_MS - (Date.now() - started);
    // A second ask starts its reply from nothing, and so does what the learner sees.
    preview.reset();
    return withinLimit(left, stop, (limit) => call(text, input, "reply", limit, turnHasListener(input.turnId) ? preview.onText : undefined));
  }, limits);
  // Cancelled while the reply was arriving: the learner took the question back.
  if (stop?.aborted) throw new TutorError("stopped");
  const { parts, stats: quizCheck } = await checkReplyQuizzes(
    asked,
    (text, purpose, signal) => call(text, input, purpose, signal),
    input.level,
    { stop, onStage: (stage) => setTurnStage(input.turnId, stage) },
  );
  if (stop?.aborted) throw new TutorError("stopped");
  // Read after the quiz check, which may have dropped a quiz the steps would point at. No extra call.
  const linkTargets = Object.fromEntries(targets.map((target) => [target.ref, target.href]));
  const next = nextFor(raw, parts, sections, { targets: linkTargets, learnerText: input.text });
  const turn = await saveTurn({
    conversationId: input.conversationId,
    turnId: input.turnId,
    text: input.text,
    parts,
    next,
    // The tutor's own title; failing that, its French version of a message written in another language.
    title: input.conversationId ? null : (readTitle(raw) ?? frenchTitle(parts)),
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
        rewriteTried: quizCheck.rewriteTried,
        rewritten: quizCheck.rewritten,
        dropped: quizCheck.dropped,
        failed: quizCheck.failed,
        calls: quizCheck.calls,
        ms: quizCheck.ms,
      },
    },
  };
}

/**
 * Turns the reply so far into what the chat may show, for whoever listens to this turn. Only a preview:
 * the saved message is read from the finished reply, whatever was shown.
 */
function previewer(turnId: string, limits: Parameters<typeof previewReply>[1]) {
  let shown = false;
  const reset = () => {
    if (shown) publishTurnPreview(turnId, null);
    shown = false;
  };
  const onText = (soFar: string) => {
    if (!turnHasListener(turnId)) return;
    if (!soFar) return reset();
    const next = previewReply(soFar, limits);
    if (!next.parts.length && !next.writing) return;
    shown = true;
    publishTurnPreview(turnId, next);
  };
  return { onText, reset };
}

function frenchTitle(parts: readonly TutorPart[]) {
  const rephrase = parts.find((part) => part.kind === "rephrase");
  return rephrase?.kind === "rephrase" ? conversationTitle(rephrase.french.replace(/[«»]/gu, "").replace(/[.!?]+$/u, "")) : null;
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
