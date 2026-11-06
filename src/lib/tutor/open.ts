import type { ContextPack } from "./context";

/**
 * The one way into the tutor from any screen. A sender says what the learner is looking at and,
 * if it likes, the question to start from; the tutor opens beside the page with that attached and
 * visible. Nothing is sent until the learner sends it.
 */
export const OPEN_TUTOR_EVENT = "frenchprep:open-tutor";

export type OpenTutorRequest = { context?: ContextPack; draft?: string };

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Keeps a pack within what the route accepts, so a long passage can't fail a send later. */
export function fitContext(context: ContextPack): ContextPack {
  return {
    ...context,
    title: clip(context.title.replace(/\s+/gu, " ").trim(), 120),
    ...(context.text ? { text: clip(context.text, 4000) } : {}),
    ...(context.learnerAnswer ? { learnerAnswer: clip(context.learnerAnswer, 500) } : {}),
    ...(context.rightAnswer ? { rightAnswer: clip(context.rightAnswer, 500) } : {}),
    ...(context.href && !/^\/(?!\/)/u.test(context.href) ? { href: undefined } : {}),
  };
}

export function openTutor(request: OpenTutorRequest = {}) {
  window.dispatchEvent(
    new CustomEvent<OpenTutorRequest>(OPEN_TUTOR_EVENT, {
      detail: { ...request, context: request.context && fitContext(request.context) },
    }),
  );
}

/** A chip's label from a passage: short, on one line. */
export const contextTitle = (prefix: string, text: string) =>
  `${prefix} : ${clip(text.replace(/\s+/gu, " ").trim(), 60)}`;

/** The old mini window has no context, so it gets all of it as text. Goes with it in T.3f. */
export function legacyPrompt({ context, draft }: OpenTutorRequest) {
  return [
    draft,
    context?.text && `Contexte : « ${context.text} »`,
    context?.learnerAnswer && `Ma réponse : ${context.learnerAnswer}`,
    context?.rightAnswer && `La bonne réponse : ${context.rightAnswer}`,
  ]
    .filter(Boolean)
    .join(" ");
}
