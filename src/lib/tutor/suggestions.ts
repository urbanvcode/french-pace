// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import type { SnapshotSection } from "./context";
import { comparable, exerciseActions, tutorActionSchema, type TutorAction, type TutorPart } from "./parts";

/**
 * What the learner can do next, written with the reply in the same model call. Three kinds:
 * - a step: a message to send with one tap (« Donnez-moi un exemple »), with what it asks for;
 * - an action: one of the four buttons, which still acts only on the learner's click;
 * - a choice: an answer to a question the tutor just asked, exam-like, so no typing is needed.
 * Safe in the browser: nothing here touches the database or a provider.
 */
export const NEXT_INTENTS = ["example", "quiz", "explain", "simpler", "deeper", "practice", "word", "plan", "other"] as const;
export type NextIntent = (typeof NEXT_INTENTS)[number];

/** 2 to 3 next steps, actions counted with them; up to 4 choices when the tutor asked something. */
export const NEXT_LIMITS = { steps: 3, minSteps: 2, choices: 4, text: 90, choiceText: 80 } as const;

const text = (max: number) => z.string().trim().min(1).max(max);

const stepSchema = z.object({
  kind: z.literal("reply"),
  text: text(NEXT_LIMITS.text),
  intent: z.enum(NEXT_INTENTS).catch("other"),
});
const actionStepSchema = z.object({ kind: z.literal("action"), action: tutorActionSchema });
export type NextStep = z.infer<typeof stepSchema> | z.infer<typeof actionStepSchema>;

/** Stored as the reply's last part, so it needs no column of its own. Never sent to a prompt. */
export type NextPart = {
  kind: "next";
  steps: NextStep[];
  /** Answers to the tutor's own question. Empty when it asked none. */
  choices: string[];
  /** Where the steps came from: the model, or the local fallback when it sent none. */
  source: "model" | "fallback";
};

export const nextPartSchema = z.object({
  kind: z.literal("next"),
  steps: z.array(z.union([stepSchema, actionStepSchema])).max(NEXT_LIMITS.steps),
  choices: z.array(text(NEXT_LIMITS.choiceText)).max(NEXT_LIMITS.choices),
  source: z.enum(["model", "fallback"]),
});

const tidyLine = (value: unknown) =>
  typeof value === "string"
    ? value
        .replace(/\p{Extended_Pictographic}️?/gu, "")
        .replace(/\*\*([^*]+)\*\*/gu, "« $1 »")
        .replace(/\s+/gu, " ")
        .trim()
    : value;

const actionKey = (action: TutorAction) => `${action.type}:${comparable(action.label)}`;

/** Every action the reply already shows as a button, so a step never repeats one. */
function shownActions(parts: readonly TutorPart[]) {
  const keys = new Set<string>();
  for (const part of parts) {
    if (part.kind === "actions") for (const action of part.items) keys.add(actionKey(action));
    if (part.kind === "exercise") for (const action of exerciseActions(part)) keys.add(actionKey(action));
  }
  return keys;
}

/** The tutor's last words end on a question to the learner: only then do choices make sense. */
export function asksTheLearner(parts: readonly TutorPart[]) {
  const last = [...parts].reverse().find((part) => part.kind === "text");
  return !!last && last.kind === "text" && /\?\s*(»\s*)?$/u.test(last.text.trim());
}

export type NextLimits = {
  /** Links the server offered, by ref. A step that opens any other is dropped. */
  targets?: Readonly<Record<string, string>>;
  /** The learner's message: a step that only repeats it says nothing. */
  learnerText?: string;
};

/**
 * Reads the model's `next`, keeping what holds up: steps capped at 3, no repeats of each other, of the
 * learner's message or of a button already in the reply; choices only when the reply asks something,
 * and never for a quiz, which has its own answers. Null when nothing usable came, so the fallback runs.
 */
export function readNext(value: unknown, parts: readonly TutorPart[], limits: NextLimits = {}): NextPart | null {
  const raw = (value as { next?: unknown } | null)?.next;
  if (!raw || typeof raw !== "object") return null;
  const { steps: rawSteps, choices: rawChoices } = raw as { steps?: unknown; choices?: unknown };
  const targets = limits.targets ?? {};
  const shown = shownActions(parts);
  const seen = new Set<string>(limits.learnerText ? [comparable(limits.learnerText)] : []);
  const steps: NextStep[] = [];
  for (const entry of Array.isArray(rawSteps) ? rawSteps : []) {
    if (steps.length === NEXT_LIMITS.steps) break;
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    if (item.kind === "action") {
      const parsed = actionStepSchema.safeParse({ kind: "action", action: tidyAction(item.action) });
      if (!parsed.success) continue;
      let action = parsed.data.action;
      if (action.type === "open-lesson") {
        if (!Object.hasOwn(targets, action.ref)) continue;
        action = { ...action, href: targets[action.ref] };
      }
      const key = actionKey(action);
      if (shown.has(key) || seen.has(key)) continue;
      seen.add(key);
      steps.push({ kind: "action", action });
      continue;
    }
    // Only the two kinds: anything else the model invents is left out.
    if (item.kind !== "reply") continue;
    const parsed = stepSchema.safeParse({ kind: "reply", text: tidyLine(item.text), intent: item.intent });
    if (!parsed.success) continue;
    const key = comparable(parsed.data.text);
    if (seen.has(key)) continue;
    seen.add(key);
    steps.push(parsed.data);
  }
  const hasQuiz = parts.some((part) => part.kind === "quiz");
  const choices: string[] = [];
  // A scene always waits for the learner's line; otherwise only a question to the learner does.
  if (!hasQuiz && (asksTheLearner(parts) || parts.some((part) => part.kind === "scene")))
    for (const entry of Array.isArray(rawChoices) ? rawChoices : []) {
      if (choices.length === NEXT_LIMITS.choices) break;
      const parsed = text(NEXT_LIMITS.choiceText).safeParse(tidyLine(entry));
      if (!parsed.success) continue;
      if (choices.some((other) => comparable(other) === comparable(parsed.data))) continue;
      choices.push(parsed.data);
    }
  // In a scene, models often write the learner's possible lines as steps: they are its choices.
  if (!choices.length && parts.some((part) => part.kind === "scene")) {
    const lines = steps.filter((step) => step.kind === "reply" && step.intent === "other");
    if (lines.length >= 2) {
      for (const line of lines.slice(0, NEXT_LIMITS.choices)) if (line.kind === "reply") choices.push(line.text);
      steps.splice(0, steps.length, ...steps.filter((step) => !lines.includes(step)));
    }
  }
  // One lone answer isn't a choice.
  const keptChoices = choices.length >= 2 ? choices : [];
  // A step that only repeats a choice is the same button twice.
  const answers = new Set(keptChoices.map(comparable));
  for (let index = steps.length - 1; index >= 0; index--) {
    const step = steps[index];
    if (step.kind === "reply" && answers.has(comparable(step.text))) steps.splice(index, 1);
  }
  if (!steps.length && !keptChoices.length) return null;
  return { kind: "next", steps, choices: keptChoices, source: "model" };
}

function tidyAction(value: unknown) {
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, tidyLine(item)]));
}

const STEP = {
  example: (what = "") => ({ kind: "reply", intent: "example", text: `Donnez-moi un autre exemple${what}.` }),
  quiz: (what = "") => ({ kind: "reply", intent: "quiz", text: `Testez-moi${what}.` }),
  simpler: { kind: "reply", intent: "simpler", text: "Expliquez plus simplement." },
  explain: { kind: "reply", intent: "explain", text: "Expliquez-moi la réponse." },
  deeper: { kind: "reply", intent: "deeper", text: "Allons un peu plus loin." },
  practice: { kind: "reply", intent: "practice", text: "Proposez-moi une phrase à écrire avec ça." },
} as const satisfies Record<string, NextStep | ((what?: string) => NextStep)>;

/**
 * When the model sends no steps: two or three drawn from what the reply holds, then from the plan.
 * No AI call. Choices are never made up here: only the tutor knows what it asked.
 */
export function fallbackNext(
  parts: readonly TutorPart[],
  sections: readonly SnapshotSection[] = [],
  model: NextPart | null = null,
): NextPart {
  const has = (kind: TutorPart["kind"]) => parts.some((part) => part.kind === kind);
  const wanted: NextStep[] = [];
  if (has("quiz")) wanted.push({ kind: "reply", intent: "quiz", text: "Encore une question." }, STEP.explain);
  if (has("correction")) wanted.push(STEP.quiz(" sur cette faute"));
  if (has("rule")) wanted.push(STEP.quiz(" sur cette règle"), STEP.example());
  if (has("word")) wanted.push(STEP.example(" avec ce mot"), STEP.quiz(" sur ce mot"));
  if (has("trap")) wanted.push(STEP.quiz(" sur ce piège"));
  if (has("example") && !has("word")) wanted.push(STEP.practice);
  if (has("order") || has("match")) wanted.push({ kind: "reply", intent: "practice", text: "Encore un exercice comme celui-ci." });
  if (has("conjugation")) wanted.push(STEP.quiz(" sur ce verbe"), STEP.example(" avec ce verbe"));
  if (has("formula")) wanted.push(STEP.quiz(" sur cette structure"), { kind: "reply", intent: "practice", text: "Donnez-moi une phrase à construire." });
  if (has("outline")) wanted.push({ kind: "reply", intent: "example", text: "Montrez-moi un exemple complet." }, { kind: "reply", intent: "practice", text: "Corrigez mon brouillon." });
  if (has("spot") || has("dictation")) wanted.push({ kind: "reply", intent: "practice", text: "Encore un comme celui-ci." });
  if (has("register") || has("family")) wanted.push(STEP.quiz(" sur ces mots"));
  if (has("rephrase")) wanted.push({ kind: "reply", intent: "example", text: "Donnez-moi une autre façon de le dire." });
  if (has("scene")) wanted.push({ kind: "reply", intent: "other", text: "Changeons de scène." }, { kind: "reply", intent: "explain", text: "Sortons du jeu : un bilan." });
  wanted.push(STEP.example(), STEP.simpler, STEP.deeper);
  const plan = sections.find((section) => section.key === "plan")?.starter;
  const planStep: NextStep | null = plan ? { kind: "reply", intent: "plan", text: plan.text } : null;

  const steps: NextStep[] = [...(model?.steps ?? [])];
  const seen = new Set(steps.map((step) => (step.kind === "reply" ? comparable(step.text) : actionKey(step.action))));
  const add = (step: NextStep) => {
    if (steps.length >= NEXT_LIMITS.steps) return;
    const key = step.kind === "reply" ? comparable(step.text) : actionKey(step.action);
    if (seen.has(key)) return;
    seen.add(key);
    steps.push(step);
  };
  // The reply's own next steps lead, then the plan keeps a place, then the general ones.
  for (const step of wanted.slice(0, 2)) add(step);
  if (planStep) add(planStep);
  for (const step of wanted.slice(2)) add(step);
  return { kind: "next", steps, choices: model?.choices ?? [], source: model?.steps.length ? "model" : "fallback" };
}

/** The model's steps, or the fallback, topped up to at least two. */
export function nextFor(
  value: unknown,
  parts: readonly TutorPart[],
  sections: readonly SnapshotSection[] = [],
  limits: NextLimits = {},
): NextPart {
  const model = readNext(value, parts, limits);
  if (model && model.steps.length >= NEXT_LIMITS.minSteps) return model;
  return fallbackNext(parts, sections, model);
}

/** The reply's parts without its next steps, and the steps on their own. */
export function splitNext(parts: readonly (TutorPart | NextPart)[]): { parts: TutorPart[]; next: NextPart | null } {
  let next: NextPart | null = null;
  const rest: TutorPart[] = [];
  for (const part of parts) {
    if (part.kind === "next") next = part;
    else rest.push(part);
  }
  return { parts: rest, next };
}

/** What a step or a choice sends: always the learner's own message, never an action run for them. */
export function stepMessage(step: NextStep) {
  return step.kind === "reply" ? step.text : null;
}
