// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "../db";
import { generate, type Provider } from "../ai/client";
import { parseJson } from "../schemas";
import { GRAMMAR_TOPICS } from "../grammar-topics";
import { auditProgramme, assignmentKey, assignmentOfDay, grammarLaunchLink } from "./engine";
import { type Activity, type PlannerDay, readJson } from "./planner";
import type {
  CurriculumConfig,
  GeneratedScheduleDay,
} from "../ai/curriculum-generator";
import { vocabularyDraftFor, vocabularyLaunchLink } from "./vocabulary-draft";
import { planWrittenDays, storyOf } from "./plan-days";
import type { DaysCall } from "./write-days";
import { daysCall, learningBefore, wishesOf } from "../server/plan-days";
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
  /** Only weeks added after the last day: they are written later, when their turn comes. */
  extension?: boolean;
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
/** A day's own mission, written from the engine's seed: same theme, purpose and kind of document. */
const dayMission = z.object({
  date: z.string(),
  setting: z.string().trim().min(3).max(60),
  topic: z.string().trim().min(5).max(120),
  input: z.string().trim().min(20).max(400),
  situation: z.string().trim().min(20).max(400),
  task: z.string().trim().min(20).max(600),
});
export const batchSchema = z.object({
  activities: z.array(assignment).min(1),
  missions: z.array(dayMission).optional(),
});
/** Places of daily life a mission can happen in; a setting is not reused within two weeks. */
export const MISSION_SETTINGS = [
  "maison et famille", "logement et voisinage", "école et études", "travail et bureau", "santé et soins",
  "commerces et achats", "transports et voyages", "loisirs et sport", "culture et sorties", "administration et services publics",
  "association et bénévolat", "amis et vie sociale", "nature et environnement", "restaurant et cuisine", "numérique et médias",
];
const MISSION_WINDOW_DAYS = 14;
const SETTING_WINDOW_DAYS = 7;

/** Every threaded day has its own mission; a topic never returns within two weeks, a setting not within one. */
export function checkDayMissions(
  dates: string[],
  missions: { date: string; setting: string; topic: string }[],
  earlier: { date: string; topic: string; setting?: string }[],
) {
  if (!dates.length) return;
  const missing = dates.filter((date) => !missions.some((m) => m.date === date));
  if (missing.length)
    throw new Error(`Écrivez une mission propre à chaque jour dans « missions » : il manque ${missing.join(", ")}.`);
  const key = (text: string) => text.toLocaleLowerCase("fr").replace(/\s+/g, " ").trim();
  const daysBetween = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;
  const seen = [...earlier];
  for (const mission of [...missions].sort((a, b) => a.date.localeCompare(b.date))) {
    if (!dates.includes(mission.date)) continue;
    const near = (window: number) => seen.filter((m) => daysBetween(m.date, mission.date) < window);
    const sameTopic = near(MISSION_WINDOW_DAYS).find((m) => key(m.topic) === key(mission.topic));
    if (sameTopic) throw new Error(`Mission répétée le ${mission.date} : ${mission.topic} (déjà le ${sameTopic.date}). Choisissez une autre situation.`);
    const sameSetting = near(SETTING_WINDOW_DAYS).find((m) => m.setting && key(m.setting) === key(mission.setting));
    if (sameSetting)
      throw new Error(`Cadre « ${mission.setting} » déjà utilisé le ${sameSetting.date}. Choisissez un cadre différent pour le ${mission.date}.`);
    seen.push(mission);
  }
}

/** The missions of days before `date` (most recent first), with the setting each used. */
export function recentMissions(days: GeneratedScheduleDay[], beforeDate: string) {
  const since = new Date(`${beforeDate}T00:00:00Z`);
  since.setUTCDate(since.getUTCDate() - MISSION_WINDOW_DAYS);
  const from = since.toISOString().slice(0, 10);
  return days
    .filter((d) => d.dateKey < beforeDate && d.dateKey >= from)
    .flatMap((d) => {
      const mission = readJson<Activity[]>(d.activitiesJson, []).find((a) => a.brief?.mission)?.brief?.mission;
      return mission ? [{ date: d.dateKey, topic: mission.topic, setting: mission.setting }] : [];
    });
}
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
  // Each threaded day gets its own mission; the engine's mission is only a seed.
  const seeds = batch.flatMap((d) => {
    const seed = readJson<Activity[]>(d.activitiesJson, []).find((a) => a.brief?.mission)?.brief?.mission;
    return seed ? [{ date: d.dateKey, theme: readJson<Activity[]>(d.activitiesJson, []).find((a) => a.brief)?.brief?.theme, purpose: seed.purpose, seed: { topic: seed.topic, input: seed.input, situation: seed.situation, task: seed.task } }] : [];
  });
  const earlierMissions = batch.length ? recentMissions(days.filter((d) => !batch.includes(d)), batch[0].dateKey) : [];
  const missionRules = seeds.length
    ? `
DAY MISSIONS. Days: ${JSON.stringify(seeds)}. Missions of the previous ${MISSION_WINDOW_DAYS} days (never repeat their topic): ${JSON.stringify(earlierMissions)}.
For each of these dates, first write a NEW mission in "missions": same theme and same purpose (request, inform, recount or argue) as its seed, and the same kind of input document (a dialogue stays a dialogue, an announcement an announcement, two short texts stay two short texts), but a different concrete situation. Pick "setting" from ${JSON.stringify(MISSION_SETTINGS)}: never a setting used in the ${SETTING_WINDOW_DAYS} days before that date (earlier missions or other days of this batch), and spread the settings widely. "topic" is a short French label; "input" describes the document the day reads or hears; "situation" says who the learner is, to whom and why; "task" is the single thing the learner produces. Real everyday life of a French-speaking adult, varied (not always work or the town hall), credible and exam-like. Then write every slot of that date about its NEW mission: the "mission" inside slots is only the seed. Never reuse the seed's people, facts or wording.`
    : "";
  return `You are a French learning architect. Supply distinct concrete French-only assignments for EVERY slot below, across at most two curriculum weeks. No emojis. This is ${meta.config.track === "exam" ? `exam preparation for ${meta.config.examType}` : "general communication and cultural immersion"}.
The schedule engine owns IDs, competencies, dates, durations, CEFR levels, concepts, prerequisites, stages, exam tasks and launch settings. Do not change them. A discovery introduces a concept once; recognition, application, correction and recall must have different operations. Recall tests the referenced material without notes. Respect available minutes and the provided level. For grammar use the supplied concept, never introduce another topic. Vocabulary: preserve exactly the supplied word subset in focusItems; vary the exercise and situation. Recall tests those same words without notes. Input: describe the actual document situation and what to identify, rather than repeating the weekly theme. Production: specify role, audience, purpose, required content and the supplied exam task. DELF uses contextual practice, not a TCF simulator. Slots with the same date and a dayRole form ONE connected study day around its mission: one theme, one set of words and one grammar point. The input slot describes the document (mission.input) and must not complete the output task. Vocabulary and grammar slots practise the same words and structure in their OWN short situation on the day's theme (other people, place or facts), never by retelling the input document; their titles must not name the input document's story. The output slot carries out mission.situation and mission.task, reusing the day's words. The exit and review slots test retrieval without showing the target words. Each slot has a formatContract that fixes what its answers can be. In a "click" slot (listening, reading, grammar, vocabulary) the learner only chooses, matches, orders or classifies: its title, guidance, steps and deliverable must never ask to write, summarise, take notes, reformulate, compose a message or list anything, and the deliverable names a corrected quiz or recognised answers. The written task of the day belongs only to the writing slot and the oral task only to the speaking slot. Speaking activities run in the app's oral workshop: the learner learns what to say, repeats aloud, plays the scene and simulates the exam; nothing is recorded, so never ask for a recording, re-listening or a second take. Provide 3–4 actionable steps and one observable deliverable. Keep guidance concise (120–300 characters), steps under 80 characters and deliverables under 100 characters. Avoid instructions identical to earlier assignments even when titles differ.
Grammar catalog for this batch: ${JSON.stringify(GRAMMAR_TOPICS.filter((t) => activities.some((a) => a.grammarTopicId === t.id)))}
Earlier assignments (avoid duplicates): ${JSON.stringify(history)}
Slots: ${JSON.stringify(activities)}${missionRules}
Return ONLY JSON: {${seeds.length ? '"missions":[{"date":"YYYY-MM-DD","setting":"one of the settings","topic":"...","input":"...","situation":"...","task":"..."}],' : ""}"activities":[{"id":"exact slot ID","skill":"exact competency","title":"specific assignment","guidance":"complete assignment","steps":["action 1","action 2","action 3"],"deliverable":"observable result","focusItems":["precise words or structures"]}]}. Return every slot exactly once.`;
}
/** Providers sometimes return the requested assignments as a bare JSON array or grouped by day.
 * Only these envelopes are normalized; IDs and coverage remain strictly validated. */
function unwrapReply(raw: unknown): unknown {
  if (Array.isArray(raw)) return { activities: raw };
  if (raw && typeof raw === "object" && !("activities" in raw) && "days" in raw && Array.isArray(raw.days))
    return {
      activities: raw.days.flatMap((day: unknown) =>
        day && typeof day === "object" && "activities" in day && Array.isArray(day.activities)
          ? day.activities
          : [day],
      ),
    };
  return raw;
}
export function applyBatch(
  meta: GenerationMeta,
  days: GeneratedScheduleDay[],
  raw: unknown,
  /** The AI's first try must write every day's mission; a retry or an import falls back to the seed. */
  options: { requireMissions?: boolean } = {},
) {
  raw = unwrapReply(raw);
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
            // The words of a slot are the engine's: a missing or broken list takes them back.
            const focus = (item as { focusItems?: unknown }).focusItems;
            const fixed =
              slot?.focusItems?.length &&
              (!Array.isArray(focus) ||
                !focus.length ||
                focus.some((f) => typeof f !== "string" || f.trim().length < 2 || f.length > 150))
                ? { ...item, focusItems: slot.focusItems }
                : item;
            const text =
              typeof item.deliverable === "string"
                ? item.deliverable.trim()
                : "";
            return text.length > 0 &&
              text.length < 20 &&
              slot?.deliverable &&
              slot.deliverable.trim().length >= 20
              ? { ...fixed, deliverable: slot.deliverable }
              : fixed;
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
  const missionByDate = new Map((response.missions || []).map((m) => [m.date, m]));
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
  const keys = new Set(history.map(assignmentOfDay)), texts = new Set(history.map(assignmentKey));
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
    const key = assignmentOfDay({ ...slot, ...item });
    // The engine's own sentences come back from day to day; one the AI wrote never does.
    const own = item.guidance === slot.guidance;
    if (own ? keys.has(key) && slot.learningStage !== "recall" : texts.has(assignmentKey(item))) throw new Error(`Consigne répétée : ${item.title}`);
    texts.add(assignmentKey(item));
    keys.add(key);
  }
  if (options.requireMissions) checkDayMissions(
    batch.filter((d) => readJson<Activity[]>(d.activitiesJson, []).some((x) => x.brief?.mission && !x.checked)).map((d) => d.dateKey),
    response.missions || [],
    batch.length ? recentMissions(days.filter((d) => !batch.includes(d)), batch[0].dateKey) : [],
  );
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
              const fresh = a.brief?.mission ? missionByDate.get(day.dateKey) : undefined;
              const next: Activity = {
                ...a,
                ...fitted,
                ...(fresh && a.brief?.mission
                  ? {
                      brief: {
                        ...a.brief,
                        mission: {
                          ...a.brief.mission,
                          topic: fresh.topic,
                          input: fresh.input,
                          situation: fresh.situation,
                          task: fresh.task,
                          setting: fresh.setting,
                        },
                      },
                    }
                  : {}),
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
/** Applies a reply. A later round may keep the engine's missions when only the reply's own fail. */
function applyReply(
  meta: GenerationMeta,
  days: GeneratedScheduleDay[],
  raw: unknown,
  engineMissions: boolean,
) {
  try {
    return applyBatch(meta, days, raw, { requireMissions: true });
  } catch (error) {
    if (!engineMissions) throw error;
    const withoutMissions =
      raw && typeof raw === "object" && !Array.isArray(raw) && "missions" in raw
        ? { ...raw, missions: undefined }
        : raw;
    return applyBatch(meta, days, withoutMissions);
  }
}
/** Keeps the days of a rejected reply that pass every check on their own. A day with a missing or
 * misplaced slot is dropped whole: a model that skips a slot often shifts the day's other ones. */
function keepSoundDays(
  meta: GenerationMeta,
  days: GeneratedScheduleDay[],
  raw: unknown,
  engineMissions: boolean,
) {
  const reply = unwrapReply(raw) as { activities?: unknown; missions?: unknown } | null;
  const kept: string[] = [];
  const faults: string[] = [];
  if (!reply || typeof reply !== "object" || !Array.isArray(reply.activities)) return { days, kept, faults };
  const field = (item: unknown, key: string) =>
    item && typeof item === "object" ? (item as Record<string, unknown>)[key] : undefined;
  for (const { dateKey } of batchDays(days, meta.cursor, meta.preservedDates)) {
    const index = days.findIndex((d) => d.dateKey === dateKey);
    const ids = readJson<Activity[]>(days[index].activitiesJson, []).filter((a) => !a.checked).map((a) => a.id);
    if (!ids.length) continue;
    const own = {
      activities: reply.activities.filter((item) => ids.includes(String(field(item, "id")))),
      ...(Array.isArray(reply.missions)
        ? { missions: reply.missions.filter((item) => field(item, "date") === dateKey) }
        : {}),
    };
    try {
      const applied = applyReply({ ...meta, cursor: index }, days.slice(0, index + 1), own, engineMissions);
      days = [...applied, ...days.slice(index + 1)];
      kept.push(dateKey);
    } catch (error) {
      // Asked again, with only the other days that failed.
      faults.push(`${dateKey} : ${batchIssue(error)}`);
    }
  }
  return { days, kept, faults };
}
/** What was wrong with a reply, for the model and the learner: a parser's English says nothing to either. */
const batchIssue = (error: unknown) =>
  error instanceof SyntaxError
    ? "La réponse de l’IA était illisible ou incomplète."
    : error instanceof Error
      ? error.message
      : String(error);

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
  if (response) return applyBatch(meta, days, parseJson(response));
  // Only this batch: kept days leave it, and later days must not slide in to take their place.
  const end = batchEnd(days, meta.cursor, meta.preservedDates);
  const later = days.slice(end);
  let current = days.slice(0, end);
  let scope = meta;
  let request = batchPrompt(scope, current);
  let issue = "";
  // The same, day by day, for the model alone.
  let faults = "";
  // A second try; a third only when part of the batch is sound and few days are left to ask for.
  for (let attempt = 0; attempt < (scope === meta ? 2 : 3); attempt++) {
    try {
      const raw = parseJson(await generateBatch(provider, request));
      try {
        return [...applyReply(scope, current, raw, attempt > 0), ...later];
      } catch (error) {
        issue = batchIssue(error);
      }
      const sound = keepSoundDays(scope, current, raw, attempt > 0);
      if (sound.kept.length) {
        current = sound.days;
        scope = { ...scope, preservedDates: [...scope.preservedDates, ...sound.kept] };
        const left = batchDays(current, scope.cursor, scope.preservedDates);
        if (!left.some((d) => readJson<Activity[]>(d.activitiesJson, []).some((a) => !a.checked)))
          return [...current, ...later];
        faults = sound.faults.join(" ");
      }
    } catch (error) {
      issue = batchIssue(error);
    }
    const prompt = batchPrompt(scope, current);
    const written = scope === meta
      ? []
      : current.slice(meta.cursor)
          .filter((d) => scope.preservedDates.includes(d.dateKey))
          .flatMap((d) => readJson<Activity[]>(d.activitiesJson, []).find((a) => a.brief?.mission)?.brief?.mission || [])
          .map(({ topic, setting }) => ({ topic, setting }));
    request = `${prompt}${written.length ? `\nThe days around these are already written: never reuse their topics or settings: ${JSON.stringify(written)}.` : ""}\nCorrect these errors in a complete replacement batch: ${faults || issue} Copy each slot's id and skill exactly as given and skip none. Answer with the JSON only, never an explanation.`;
  }
  throw new Error(
    `Le lot n’a pas pu être validé après une nouvelle tentative. ${issue} Les lots déjà préparés sont conservés. Relancez la préparation pour reprendre ce lot.`,
  );
}
/** « Une autre histoire »: one day of a prepared programme written again, everything else in place. */
export async function changePreparedDay(draftId: string, date: string, provider: Provider, call?: DaysCall) {
  const draft = await db.practiceSession.findUnique({ where: { id: draftId } });
  if (!draft || draft.kind !== "schedule_plan_draft") throw new Error("Préparation introuvable. Recommencez.");
  const meta: GenerationMeta = JSON.parse(draft.metaJson!), days: GeneratedScheduleDay[] = JSON.parse(draft.questionsJson);
  const old = days.find((day) => day.dateKey === date);
  if (!old || old.isRestDay || meta.preservedDates.includes(date) || meta.cursor < meta.config.totalDays) throw new Error("Ce jour ne peut pas être changé.");
  const stories = Object.fromEntries(days.flatMap((day) => { const story = day.dateKey === date ? null : storyOf(day.dateKey, day.activitiesJson); return story ? [[day.dateKey, story]] : []; }));
  const was = readJson<Activity[]>(old.activitiesJson, []).find((activity) => activity.brief?.mission)?.brief?.mission, before = await learningBefore(meta.scheduleId);
  const told = await planWrittenDays({ config: { ...meta.config, stories, creditedMinutes: Number(meta.profile.creditedMinutes) || 0, ...before }, from: date, days: 1, learner: wishesOf(JSON.stringify(meta.profile)), call: call ?? daysCall(provider), refused: was ? [{ date, topic: was.topic, situation: was.situation }] : [] });
  if (!told.written.length) { console.warn("[programme] day not rewritten:", told.faults.join(" ; ")); throw new Error("Cette journée n’a pas pu être réécrite. Elle reste comme elle était."); }
  const kept = new Map(days.filter((day) => meta.preservedDates.includes(day.dateKey)).map((day) => [day.dateKey, day]));
  const next = told.days.map((day) => kept.get(day.dateKey) ?? day);
  auditProgramme(next, true, { ids: new Map((before.earlier ?? []).flatMap(({ dateKey, activities }) => activities.map((activity) => [activity.id, dateKey] as const))), concepts: new Set() });
  const saved = await db.practiceSession.updateMany({ where: { id: draftId, questionsJson: draft.questionsJson }, data: { questionsJson: JSON.stringify(next) } });
  if (!saved.count) throw new Error("Cette préparation a changé entre-temps. Réessayez.");
  return next;
}
export async function advanceGeneration(
  draftId: string,
  provider: Provider,
  response?: string,
  /** Tests write the days with it. */
  call?: DaysCall,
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
  if (meta.extension) meta.cursor = totalDays;
  else if (meta.cursor < totalDays && provider !== "manual" && !response) {
    // The next two weeks are told as stories; the days after keep a situation of the bank until their turn comes.
    const open = days.filter((d) => !d.isRestDay && !meta.preservedDates.includes(d.dateKey));
    const before = await learningBefore(meta.scheduleId);
    const told = await planWrittenDays({
      config: { ...meta.config, creditedMinutes: Number(meta.profile.creditedMinutes) || 0, ...before },
      from: open[0].dateKey,
      learner: wishesOf(JSON.stringify(meta.profile)),
      call: call ?? daysCall(provider),
    });
    if (!told.written.length) throw new Error(`Vos journées n’ont pas pu être écrites. Rien n’a changé dans votre programme : réessayez dans un moment. ${told.faults[0] ?? ""}`.trim());
    const kept = new Map(days.filter((d) => meta.preservedDates.includes(d.dateKey)).map((d) => [d.dateKey, d]));
    days = told.days.map((d) => kept.get(d.dateKey) ?? d);
    meta.cursor = totalDays;
    auditProgramme(days, true, { ids: new Map((before.earlier ?? []).flatMap(({ dateKey, activities }) => activities.map((a) => [a.id, dateKey] as const))), concepts: new Set() });
  } else if (meta.cursor < totalDays) {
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
  if (ready && provider === "manual") auditProgramme(days, !!meta.scheduleId);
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
