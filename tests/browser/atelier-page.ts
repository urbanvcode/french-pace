// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";

/** A workshop (« atelier ») opened from a prepared answer: no database, no AI. */
export const ATELIER_ADDRESS = "/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission";
export const LABELS = ["un contrat", "une compétence", "une expérience professionnelle", "un accompagnement personnalisé", "l’internationalisation", "postuler"];

const move = { kind: "choice", ask: "Que veut dire ce mot ?", options: ["Un accord écrit.", "Une promenade."] };
const step = (id: string) => ({ id, point: "p0", text: "Dylan relit son contrat.", moves: [move] });
const right = { answer: "0", right: true, helped: false };
type Exercise = Record<string, unknown>;

export async function openAtelier(
  page: Page,
  { skill, resource, exercise = {}, answered = [], missed = [], onPlay, onRetry, onExample, onProduction, onReview }: {
    skill: "vocabulary" | "grammar";
    resource?: { id: string; title: string; href: string };
    /** Replaces parts of the example: another game, its turns. */
    exercise?: Exercise;
    /** The moves already answered, besides the first round's. */
    answered?: string[];
    /** The moves answered wrong the first time: their second choice. */
    missed?: string[];
    /** A missed question asked again: whether this answer, numbered as at first, is right. */
    onRetry?: (body: { key: string; answer: string }) => boolean;
    /** The writing step's correction. */
    onReview?: (text: string) => { verdict: string; corrected: string; notes: string[] };
    /** What the server marks when the learner answers. */
    onPlay?: (body: { key: string; answer: string }) => { exercise: Exercise; right: boolean };
    /** The writing step: the example there, and the next one when a provider is named. */
    onExample?: (body: { provider?: string }) => string;
    /** The writing step's own saves; false makes one fail. */
    onProduction?: (text: string) => boolean;
  },
) {
  const activity = { id: "browser-mission", skill, title: "Préparer sa candidature", minutes: 25, learningStage: "recall", cefrLevel: "B1", guidance: "Employez les mots de la candidature.", focusItems: ["un contrat", "postuler"] };
  const base = {
    format: "atelier", skill, game: skill === "vocabulary" ? "mission" : "pourquoi", title: activity.title,
    instructions: "Dylan prépare sa candidature pour une formation en gestion.",
    points: LABELS.map((label, i) => ({ id: `p${i}`, label, english: "a word", rule: "Un document officiel qui précise les accords entre deux parties.", example: `Blanche parle de ${label} pendant l’entretien.` })),
    discover: { steps: [step("d1"), step("d2")], summary: "", trap: "" },
    play: { start: "Obtenir une place dans la formation.", steps: [step("p1"), step("p2"), step("p3")] },
    use: { steps: [step("u1"), step("u2")], production: { prompt: "Présentez votre candidature.", checklist: ["Un mot.", "Un autre."], model: "" } },
  };
  const progress = {
    answers: { ...Object.fromEntries(["d1.0", "d2.0", ...answered].map((key) => [key, right])), ...Object.fromEntries(missed.map((key) => [key, { answer: "1", right: false, helped: false }])) } as Record<string, unknown>,
    helped: [], production: "", fixed: [] as string[], review: undefined as unknown, reviewed: undefined as string | undefined,
  };
  const attempt = {
    id: "attempt-1", requestId: randomUUID(), scheduleId: "browser-schedule", activityId: activity.id, activity,
    status: "in_progress", provider: "gemini", responses: {}, revision: 0, feedback: null, helpUsed: false, error: null,
    createdAt: "2026-12-21T06:00:00Z", completedAt: null, writingPrompt: null, submissions: [],
    atelierProgress: progress, exercise: { ...base, ...exercise },
  };
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "gemini", configured: true }] }));
  let remembered = "";
  await page.route("**/api/scheduled-activities**", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      if (body.action === "play" && onPlay) {
        const marked = onPlay(body);
        progress.answers[body.key] = { answer: body.answer, right: marked.right, helped: false };
        return route.fulfill({ json: { progress, exercise: { ...base, ...exercise, ...marked.exercise } } });
      }
      if (body.action === "retry" && onRetry) {
        const isRight = onRetry(body);
        if (isRight) progress.fixed.push(body.key);
        return route.fulfill({ json: { right: isRight, progress } });
      }
      if (body.action === "production" && body.provider && !body.example && onReview) {
        Object.assign(progress, { production: body.text, reviewed: body.text, review: onReview(body.text) });
        return route.fulfill({ json: { review: progress.review, model: "Un exemple." } });
      }
      // The server takes the provider's name, nothing else: anything more is refused, as it is there.
      if (body.provider !== undefined && typeof body.provider !== "string") return route.fulfill({ status: 400, json: { error: "La demande n’a pas abouti. Réessayez dans un instant." } });
      if (body.action === "production" && body.example && onExample) return route.fulfill({ json: { model: onExample(body) } });
      if (body.action === "production" && onProduction) {
        if (!onProduction(body.text)) return route.fulfill({ status: 500, json: { error: "Enregistrement impossible." } });
        progress.production = body.text;
        return route.fulfill({ json: { model: "" } });
      }
      remembered = body.resourceId ?? remembered;
      return route.fulfill({ json: { resource } });
    }
    return route.fulfill({ json: { task: { scheduleId: "browser-schedule", dateKey: "2026-12-21", activity }, resources: resource ? { candidates: [resource], selected: resource, createHref: "/" } : null, history: [], attempt } });
  });
  await page.goto(ATELIER_ADDRESS);
  return { remembered: () => remembered };
}
