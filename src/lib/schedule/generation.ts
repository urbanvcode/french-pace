import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "../db";
import { generate, type Provider } from "../ai/client";
import { parseJson } from "../schemas";
import { GRAMMAR_TOPICS } from "../grammar-topics";
import { auditProgramme, assignmentKey, grammarLaunchLink } from "./engine";
import { type Activity, type PlannerDay, readJson } from "./planner";
import type {
  CurriculumConfig,
  GeneratedScheduleDay,
} from "../ai/curriculum-generator";
import { vocabularyDraftFor, vocabularyLaunchLink } from "./vocabulary-draft";
import { enforceContract, formatContractFor, missionForPrompt } from "./format-contract";

export type GenerationMeta = {
  version: 4;
  config: CurriculumConfig;
  title: string;
  summary: Record<string, unknown>;
  profile: Record<string, unknown>;
  scheduleId?: string;
  snapshot?: string;
  cursor: number;
  today: string;
  preservedDates: string[];
};
const assignment = z.object({
  id: z.string(),
  skill: z.enum([
    "listening",
    "reading",
    "grammar",
    "vocabulary",
    "writing",
    "speaking",
  ]),
  title: z.string().trim().min(8).max(250),
  guidance: z.string().trim().min(60).max(3000),
  steps: z.array(z.string().trim().min(10).max(500)).min(3).max(4),
  deliverable: z.string().trim().min(20).max(500),
  focusItems: z.array(z.string().trim().min(2).max(150)).min(1).max(10),
});
export const batchSchema = z.object({ activities: z.array(assignment).min(1) });
export function scheduleSnapshot(schedule: unknown) {
  return createHash("sha256").update(JSON.stringify(schedule)).digest("hex");
}
// At most fourteen calendar days and thirty-two assignments per response, keeping
// intensive plans within provider output limits without ever skipping a slot.
export function batchEnd(
  days: GeneratedScheduleDay[],
  cursor: number,
  preservedDates: string[],
) {
  let end = cursor,
    slots = 0;
  while (end < Math.min(days.length, cursor + 14)) {
    const day = days[end];
    const count = preservedDates.includes(day.dateKey)
      ? 0
      : readJson<Activity[]>(day.activitiesJson, []).filter((a) => !a.checked)
          .length;
    if (slots && slots + count > 32) break;
    slots += count;
    end++;
  }
  return end;
}
export function batchDays(
  days: GeneratedScheduleDay[],
  cursor: number,
  preservedDates: string[],
) {
  return days
    .slice(cursor, batchEnd(days, cursor, preservedDates))
    .filter((d) => !preservedDates.includes(d.dateKey));
}
export function batchPrompt(
  meta: GenerationMeta,
  days: GeneratedScheduleDay[],
) {
  const batch = batchDays(days, meta.cursor, meta.preservedDates);
  const activities = batch.flatMap((d) =>
    readJson<Activity[]>(d.activitiesJson, [])
      .filter((a) => !a.checked)
      .map((a) => ({
        date: d.dateKey,
        id: a.id,
        skill: a.skill,
        title: a.title,
        guidance: a.guidance,
        steps: a.steps,
        deliverable: a.deliverable,
        minutes: a.minutes,
        cefrLevel: a.cefrLevel,
        objective: a.objective,
        conceptId: a.conceptId,
        grammarTopicId: a.grammarTopicId,
        learningStage: a.learningStage,
        practiceFormat: a.practiceFormat,
        reviewSourceId: a.reviewSourceId,
        focusItems: a.focusItems,
        formatContract: (({ format, accepts, forbids }) => ({ format, accepts, forbids }))(a.formatContract || formatContractFor(a)),
        task: a.lessonDraft?.task,
        scope: a.lessonDraft?.readingScope || a.lessonDraft?.listeningScope,
        ...(a.brief
          ? {
              dayRole: a.brief.dayRole,
              mission: missionForPrompt(a).brief!.mission,
              operation: a.brief.operation,
              buildsOn: a.brief.sourceActivityIds,
            }
          : {}),
      })),
  );
  const history = days
    .filter(
      (d, index) =>
        index < meta.cursor || meta.preservedDates.includes(d.dateKey),
    )
    .flatMap((d) =>
      readJson<Activity[]>(d.activitiesJson, []).map((a) => ({
        id: a.id,
        skill: a.skill,
        title: a.title,
        guidance: a.guidance?.slice(0, 300),
        concept: a.conceptId,
        stage: a.learningStage,
      })),
    )
    .slice(-100);
  return `You are a French learning architect. Supply distinct concrete French-only assignments for EVERY slot below, across at most two curriculum weeks. No emojis. This is ${meta.config.track === "exam" ? `exam preparation for ${meta.config.examType}` : "general communication and cultural immersion"}.
The schedule engine owns IDs, competencies, dates, durations, CEFR levels, concepts, prerequisites, stages, exam tasks and launch settings. Do not change them. A discovery introduces a concept once; recognition, application, correction and recall must have different operations. Recall tests the referenced material without notes. Respect available minutes and the provided level. For grammar use the supplied concept, never introduce another topic. Vocabulary: preserve exactly the supplied word subset in focusItems; vary the exercise and situation. Recall tests those same words without notes. Input: describe the actual document situation and what to identify, rather than repeating the weekly theme. Production: specify role, audience, purpose, required content and the supplied exam task. DELF uses contextual practice, not a TCF simulator. Slots with the same date and a dayRole form ONE connected study day around its mission: keep that single situation and communicative purpose in every slot of the day, and never add a second scenario or an unrelated constraint. The input slot describes the document (mission.input) and must not complete the output task. Vocabulary and grammar slots practise items as they occur in that document (buildsOn). The output slot carries out mission.situation and mission.task, reusing the day's words. The exit and review slots test retrieval without showing the target words. Each slot has a formatContract that fixes what its answers can be. In a "click" slot (listening, reading, grammar, vocabulary) the learner only chooses, matches, orders or classifies: its title, guidance, steps and deliverable must never ask to write, summarise, take notes, reformulate, compose a message or list anything, and the deliverable names a corrected quiz or recognised answers. The written task of the day belongs only to the writing slot and the oral task only to the speaking slot. Speaking activities run in the app's oral workshop: the learner learns what to say, repeats aloud, plays the scene and simulates the exam; nothing is recorded, so never ask for a recording, re-listening or a second take. Provide 3–4 actionable steps and one observable deliverable. Keep guidance concise (120–300 characters), steps under 80 characters and deliverables under 100 characters. Avoid instructions identical to earlier assignments even when titles differ.
Grammar catalog for this batch: ${JSON.stringify(GRAMMAR_TOPICS.filter((t) => activities.some((a) => a.grammarTopicId === t.id)))}
Earlier assignments (avoid duplicates): ${JSON.stringify(history)}
Slots: ${JSON.stringify(activities)}
Return ONLY JSON: {"activities":[{"id":"exact slot ID","skill":"exact competency","title":"specific assignment","guidance":"complete assignment","steps":["action 1","action 2","action 3"],"deliverable":"observable result","focusItems":["precise words or structures"]}]}. Return every slot exactly once.`;
}
export function applyBatch(
  meta: GenerationMeta,
  days: GeneratedScheduleDay[],
  raw: unknown,
) {
  // Providers sometimes return the requested assignments as a bare JSON array
  // or grouped by day. Normalize only these envelopes; IDs and coverage remain
  // strictly validated below.
  if (Array.isArray(raw)) raw = { activities: raw };
  else if (
    raw &&
    typeof raw === "object" &&
    !("activities" in raw) &&
    "days" in raw &&
    Array.isArray(raw.days)
  )
    raw = {
      activities: raw.days.flatMap((day: unknown) =>
        day &&
        typeof day === "object" &&
        "activities" in day &&
        Array.isArray(day.activities)
          ? day.activities
          : [day],
      ),
    };
  const batch = batchDays(days, meta.cursor, meta.preservedDates);
  const slots = batch.flatMap((d) =>
    readJson<Activity[]>(d.activitiesJson, []).filter((a) => !a.checked),
  );
  // A terse AI outcome should not discard a valid batch. The engine already
  // supplies a concrete outcome for each slot; reuse it rather than padding text.
  const input =
    raw &&
    typeof raw === "object" &&
    "activities" in raw &&
    Array.isArray(raw.activities)
      ? {
          ...raw,
          activities: raw.activities.map((item: unknown) => {
            if (
              !item ||
              typeof item !== "object" ||
              !("id" in item) ||
              !("skill" in item) ||
              !("deliverable" in item)
            )
              return item;
            const slot = slots.find(
              (a) => a.id === item.id && a.skill === item.skill,
            );
            const text =
              typeof item.deliverable === "string"
                ? item.deliverable.trim()
                : "";
            return text.length > 0 &&
              text.length < 20 &&
              slot?.deliverable &&
              slot.deliverable.trim().length >= 20
              ? { ...item, deliverable: slot.deliverable }
              : item;
          }),
        }
      : raw;
  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const index = typeof issue.path[1] === "number" ? issue.path[1] : undefined;
    const fields: Record<string, string> = {
      title: "Le titre doit contenir entre 8 et 250 caractères.",
      guidance: "La consigne doit contenir entre 60 et 3 000 caractères.",
      steps: "Prévoyez 3 à 4 étapes, chacune entre 10 et 500 caractères.",
      deliverable:
        "Le résultat attendu doit décrire un livrable observable en 20 à 500 caractères.",
      focusItems:
        "Prévoyez 1 à 10 éléments ciblés, chacun entre 2 et 150 caractères.",
      id: "Conservez l’identifiant exact du créneau fourni.",
      skill:
        "Utilisez listening, reading, grammar, vocabulary, writing ou speaking, comme dans le créneau fourni.",
    };
    const field = String(issue.path[2] || "");
    const detail =
      fields[field] ||
      (index !== undefined
        ? "Chaque activité doit être un objet JSON avec id, skill, title, guidance, steps, deliverable et focusItems."
        : 'La réponse doit contenir un tableau « activities » non vide : {"activities":[{...}]}.');
    throw new Error(
      `${index !== undefined ? `Activité ${index + 1} : ` : "Lot invalide : "}${detail}`,
    );
  }
  const response = parsed.data;
  if (
    slots.length !== response.activities.length ||
    new Set(response.activities.map((a) => a.id)).size !== slots.length
  )
    throw new Error("Le lot doit couvrir chaque activité exactement une fois.");
  const slotIds = new Set(slots.map((a) => a.id));
  // Compare with material already generated or preserved, never with reference
  // templates for future slots whose concrete assignments have not been written.
  const history = days.flatMap((day, index) =>
    readJson<Activity[]>(day.activitiesJson, []).filter(
      (a) =>
        !slotIds.has(a.id) &&
        (index < meta.cursor ||
          meta.preservedDates.includes(day.dateKey) ||
          a.checked),
    ),
  );
  const keys = new Set(history.map(assignmentKey));
  for (const item of response.activities) {
    const slot = slots.find((a) => a.id === item.id);
    if (!slot || slot.skill !== item.skill)
      throw new Error("Identifiant ou compétence modifié dans le lot.");
    if (
      ["writing", "speaking"].includes(item.skill) &&
      item.guidance.length < 120
    )
      throw new Error("Consigne de production incomplète.");
    if (item.skill === "vocabulary" && item.focusItems.length < 3)
      throw new Error("Indiquez au moins trois expressions précises.");
    if (
      slot.grammarTopicId &&
      !GRAMMAR_TOPICS.some(
        (t) => t.id === slot.grammarTopicId && t.level <= slot.cefrLevel!,
      )
    )
      throw new Error("Notion grammaticale invalide.");
    if (
      slot.skill === "vocabulary" &&
      (item.focusItems.length !== slot.focusItems?.length ||
        slot.focusItems.some((word) => !item.focusItems.includes(word)))
    )
      throw new Error(
        "Conservez exactement les expressions prévues pour la progression et les rappels.",
      );
    // Review titles may recur; reject repeated assignment content, not labels.
    const key = assignmentKey(item);
    if (keys.has(key)) throw new Error(`Consigne répétée : ${item.title}`);
    keys.add(key);
  }
  return days.map((day) =>
    !batch.includes(day)
      ? day
      : {
          ...day,
          activitiesJson: JSON.stringify(
            readJson<Activity[]>(day.activitiesJson, []).map((a) => {
              const content = response.activities.find(
                (item) => item.id === a.id,
              );
              if (!content) return a;
              // A click-only slot never keeps a written deliverable: broken
              // fields fall back to the engine's own format-true ones.
              const { item: fitted, repaired } = enforceContract(content, a);
              const next: Activity = {
                ...a,
                ...fitted,
                formatContract: {
                  ...(a.formatContract || formatContractFor(a)),
                  ...(repaired.length ? { repaired } : {}),
                },
              };
              if (next.skill === "grammar")
                next.appLink = grammarLaunchLink(next);
              if (next.lessonDraft)
                next.lessonDraft = {
                  ...next.lessonDraft,
                  instructions: next.guidance,
                };
              if (next.skill === "vocabulary") {
                next.vocabularyDraft = vocabularyDraftFor({
                  ...next,
                  vocabularyDraft: {
                    theme: next.lessonDraft?.theme || next.title,
                    focus: "balanced",
                    count: next.focusItems?.length ?? 0,
                  },
                });
                next.appLink = vocabularyLaunchLink(next);
              }
              return next;
            }),
          ),
        },
  );
}
export async function createGeneration(
  meta: GenerationMeta,
  days: GeneratedScheduleDay[],
) {
  return db.practiceSession.create({
    data: {
      kind: "schedule_plan_draft",
      reference: meta.scheduleId,
      metaJson: JSON.stringify(meta),
      questionsJson: JSON.stringify(days),
      searchText: meta.title,
    },
  });
}
export async function generateValidatedBatch(
  meta: GenerationMeta,
  days: GeneratedScheduleDay[],
  provider: Provider,
  response?: string,
  generateBatch: (
    provider: Provider,
    prompt: string,
  ) => Promise<string> = (provider, prompt) => generate(provider, prompt, { feature: "course-plan", task: "schedule-content" }),
) {
  const prompt = batchPrompt(meta, days);
  let request = prompt;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return applyBatch(
        meta,
        days,
        parseJson(response || (await generateBatch(provider, request))),
      );
    } catch (error) {
      if (response) throw error;
      if (attempt)
        throw new Error(
          `Le lot n’a pas pu être validé après une nouvelle tentative. ${error instanceof Error ? error.message : String(error)} Les lots déjà préparés sont conservés. Relancez la préparation pour reprendre ce lot.`,
        );
      request = `${prompt}\nCorrect these errors in a complete replacement batch: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
  throw new Error("Le lot reste incomplet. Le programme initial est conservé.");
}
export async function advanceGeneration(
  draftId: string,
  provider: Provider,
  response?: string,
) {
  const draft = await db.practiceSession.findUnique({ where: { id: draftId } });
  if (!draft || draft.kind !== "schedule_plan_draft")
    throw new Error("Génération introuvable. Préparez un nouvel aperçu.");
  const meta: GenerationMeta = JSON.parse(draft.metaJson!);
  let days: GeneratedScheduleDay[] = JSON.parse(draft.questionsJson);
  const weeks = Math.ceil(meta.config.totalDays / 7);
  const totalDays = meta.config.totalDays;
  // Skip batches containing only history or rest days.
  while (
    meta.cursor < totalDays &&
    !batchDays(days, meta.cursor, meta.preservedDates).some((d) =>
      readJson<Activity[]>(d.activitiesJson, []).some((a) => !a.checked),
    )
  )
    meta.cursor = batchEnd(days, meta.cursor, meta.preservedDates);
  if (meta.cursor < totalDays) {
    const prompt = batchPrompt(meta, days);
    if (provider === "manual" && !response)
      return {
        draftId,
        prompt,
        completedWeeks:
          meta.cursor >= totalDays ? weeks : Math.floor(meta.cursor / 7),
        completedDays: Math.min(meta.cursor, totalDays),
        totalDays,
        totalWeeks: weeks,
        ready: false,
        meta,
        days,
      };
    days = await generateValidatedBatch(meta, days, provider, response);
    meta.cursor = batchEnd(days, meta.cursor, meta.preservedDates);
    // Carry vocabulary introduced by AI into pending recalls.
    const all = days.flatMap((d) => readJson<Activity[]>(d.activitiesJson, []));
    days = days.map((d, index) =>
      index < meta.cursor
        ? d
        : {
            ...d,
            activitiesJson: JSON.stringify(
              readJson<Activity[]>(d.activitiesJson, []).map((a) => {
                const source = a.reviewSourceId
                  ? all.find((s) => s.id === a.reviewSourceId)
                  : undefined;
                return source && a.skill === "vocabulary"
                  ? { ...a, focusItems: source.focusItems }
                  : a;
              }),
            ),
          },
    );
  }
  const ready = meta.cursor >= totalDays;
  if (ready) auditProgramme(days, !!meta.scheduleId);
  if (
    JSON.stringify(meta) !== draft.metaJson ||
    JSON.stringify(days) !== draft.questionsJson
  ) {
    const update = await db.practiceSession.updateMany({
      where: {
        id: draftId,
        questionsJson: draft.questionsJson,
        metaJson: draft.metaJson,
      },
      data: {
        metaJson: JSON.stringify(meta),
        questionsJson: JSON.stringify(days),
      },
    });
    if (!update.count)
      throw new Error("Ce lot a déjà changé. Rechargez l’aperçu.");
  }
  return {
    draftId,
    completedWeeks:
      meta.cursor >= totalDays ? weeks : Math.floor(meta.cursor / 7),
    completedDays: Math.min(meta.cursor, totalDays),
    totalDays,
    totalWeeks: weeks,
    ready,
    ...(provider === "manual" && !ready
      ? { prompt: batchPrompt(meta, days) }
      : {}),
    meta,
    days,
  };
}
