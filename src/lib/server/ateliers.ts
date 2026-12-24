// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { fairProgress } from "@/lib/atelier/fair-gaps";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, turnDeadline, type Provider } from "@/lib/ai/client";
import { describeActivityJob, reportPreparation } from "./activity-job";
import { generateValidatedJson, NonRetryableValidationError } from "@/lib/ai/validated-json";
import {
  answerText,
  atelierFinished,
  currentExample,
  moveOrder,
  atelierResults,
  findMove,
  gradeMove,
  MAX_EXAMPLES,
  moveKey,
  productionReviewSchema,
  publicAtelier,
  readProgress,
  scoredSteps,
  validAnswer,
  type AtelierProgress,
} from "@/lib/atelier/engine";
import { pickGame, secondGame, type AtelierGame } from "@/lib/atelier/games";
import { anotherExamplePrompt, reviewProductionPrompt } from "@/lib/atelier/prompt";
import { allSteps } from "@/lib/atelier/schema";
import { assistResultSchema } from "@/lib/writing/assistance";
import { writeAtelier, writeLongAtelier, type AtelierCall } from "@/lib/atelier/write";
import { answerKeyErrors } from "@/lib/schedule/grammar-sections";
import { GRAMMAR_TOPICS } from "@/lib/grammar-topics";
import { activitiesFor, type Activity } from "@/lib/schedule/planner";
import { grammarStage, plannedWords, setWords, troubleWords, vocabularyStage } from "@/lib/atelier/planned-words";
import { readExercise } from "@/lib/schedule/read-exercise";
import { usesWord, wordStem } from "@/lib/schedule/vocabulary-ladder";
import { saveGeneratedExercise } from "./activity-attempt-save";
import { readExamples, recordWeakPoints, rememberWords, stillToLearn, wordsForAtelier, type NewWeakPoint } from "./weak-points";

/** Grammar and vocabulary made by the app itself are ateliers; a pasted reply keeps the old quiz. */
export const atelierOn = (activity: Pick<Activity, "skill" | "requestedFormat">, provider: string, response?: string, generator?: unknown) =>
  ["grammar", "vocabulary"].includes(activity.skill) &&
  (!activity.requestedFormat || activity.requestedFormat === "interactive") &&
  provider !== "manual" &&
  !response &&
  !generator;

const TOTAL_MS = 14 * 60_000;
export function atelierCall(provider: Provider, writing: "atelier-writing" | "revanche-writing", onPhase?: (phase: Parameters<AtelierCall>[1]) => void | Promise<void>): AtelierCall {
  const total = turnDeadline(TOTAL_MS);
  return async (prompt, phase) => {
    await onPhase?.(phase);
    return generate(provider, prompt, {
      feature: phase === "solving" || phase === "guessing" ? "atelier-check" : writing,
      task: phase === "solving" || phase === "guessing" ? "atelier-check" : "atelier-writing",
      deadlines: [total, turnDeadline(5 * 60_000)],
    });
  };
}

/** Planned minutes from which a set plays two games. */
const LONG = 28;
const topicOf = (activity: Activity) => {
  const topic = GRAMMAR_TOPICS.find((item) => item.id === activity.grammarTopicId);
  return [topic?.title, topic?.concept, ...(activity.focusItems || []), activity.customTopic].filter((item, index, all) => item && all.indexOf(item) === index).join(" · ") || activity.title;
};
const topicKey = (activity: Activity) => (activity.skill === "grammar" ? activity.grammarTopicId || activity.conceptId || "" : "");
const levelOf = (activity: Activity) => activity.cefrLevel || "B1";

/**
 * As long as the plan's slot (the user, 24 Dec 2026: « very short for 34 mins »): short for a review, a
 * full session up to 27 minutes, then a second half with another game (`moreFor`).
 */
export function atelierSize(activity: Pick<Activity, "minutes" | "skill"> & Partial<Pick<Activity, "brief" | "learningStage">>, game: Pick<AtelierGame, "steps">) {
  const short = activity.minutes <= 12;
  // A written day brings six expressions: they are all taught, and two of the learner's cards still come.
  const own = activity.skill === "vocabulary" && activity.learningStage === "discovery" ? (activity.brief?.targets.words.length ?? 0) : 0;
  const words = short ? 4 : own >= 5 && activity.minutes >= 25 ? own + 2 : 6;
  return activity.skill === "vocabulary"
    ? { words, size: { discover: words, play: Math.max(words, game.steps[short ? "short" : "full"]), use: words } }
    : { words: 0, size: { discover: short ? 2 : 3, play: game.steps[short ? "short" : "full"], use: short ? 3 : 6 } };
}

/** What one vocabulary set showed, asked and got wrong, finished or not; nothing when it was never opened. */
function wordsOf(row: StoredAttempt & { status: string }) {
  if (!row.generatedJson || (row.status !== "completed" && row.responseJson === "{}")) return [];
  const reading = readExercise(row);
  if (reading.status !== "readable" || reading.exercise.format !== "atelier" || reading.exercise.skill !== "vocabulary") return [];
  const atelier = reading.exercise, progress = fairProgress(atelier, readProgress(row.responseJson));
  // The first round of a first meeting is for finding out; in the other sets it already counts.
  const results = atelierResults(atelier, atelier.stage ? allSteps(atelier) : scoredSteps(atelier, progress), progress);
  return [{ shown: atelier.points.map((point) => point.label), asked: results.map((item) => item.point.label), missed: results.filter((item) => item.missed.length).map((item) => item.point.label) }];
}
/** Sets that were erased keep their words here, beside the games played; no game is ever picked from it. */
const ERASED = "words";
/** Earlier vocabulary sets, newest first, with those erased since. */
async function setsDone(attemptId: string) {
  const [rows, erased] = await Promise.all([
    db.scheduledActivityAttempt.findMany({ where: { format: "atelier", id: { not: attemptId }, generatedJson: { not: "" }, OR: [{ status: "completed" }, { responseJson: { not: "{}" } }] }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.atelierPlay.findMany({ where: { skill: ERASED }, orderBy: { createdAt: "desc" }, take: 200 }),
  ]);
  return [
    ...rows.flatMap((row) => wordsOf(row).map((words) => ({ ...words, at: row.createdAt }))),
    ...erased.map((row) => {
      const asked = JSON.parse(row.missedJson) as { label: string; missed: boolean }[];
      return { shown: JSON.parse(row.usedJson) as string[], asked: asked.map(({ label }) => label), missed: asked.filter(({ missed }) => missed).map(({ label }) => label), at: row.createdAt };
    }),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
}
/** Before a set is erased: its words still count for the balance, and its mistakes still come back. */
export async function keepWords(rows: (StoredAttempt & { status: string; scheduleId: string; activityId: string; createdAt: Date })[]) {
  const data = rows.flatMap((row) =>
    wordsOf(row).map(({ shown, asked, missed }) => ({ scheduleId: row.scheduleId, activityId: row.activityId, skill: ERASED, game: ERASED, createdAt: row.createdAt, usedJson: JSON.stringify(shown), missedJson: JSON.stringify(asked.map((label) => ({ label, missed: missed.includes(label) }))) })),
  );
  if (data.length) await db.atelierPlay.createMany({ data });
}

/** The second half of a long set, none for a shorter slot. */
export function moreFor(activity: Pick<Activity, "minutes">, game?: AtelierGame) {
  if (!game || activity.minutes < LONG) return undefined;
  return { game, play: activity.minutes >= 38 ? 9 : 6, use: 6 };
}

/** The words around a plan's vocabulary set: the day's other sets, and earlier days. */
async function wordsAround(scheduleId: string, activityId: string) {
  const days = (await db.scheduleDay.findMany({ where: { scheduleId }, orderBy: { dateKey: "desc" } })).map((day) => ({ key: day.dateKey, sets: activitiesFor(day).filter((item) => item.skill === "vocabulary") }));
  const day = days.find(({ sets }) => sets.some((item) => item.id === activityId));
  if (!day) return { today: [], shown: [], made: [], earlier: [] };
  const others = day.sets.filter((item) => item.id !== activityId);
  // What the other sets teach, and every word they really showed, saved ones included.
  const rows = await db.scheduledActivityAttempt.findMany({ where: { scheduleId, activityId: { in: others.map((item) => item.id) }, generatedJson: { not: "" } } });
  const shown = rows.flatMap((row) => {
    const reading = readExercise(row);
    return reading.status === "readable" && reading.exercise.format === "atelier" ? reading.exercise.points.map((point) => point.label) : [];
  });
  return {
    today: others.filter((item) => vocabularyStage(item) !== "recall").flatMap(plannedWords),
    shown: [...others.flatMap(plannedWords), ...shown],
    /** What the day's other set really holds, once it is written. */
    made: shown,
    // The first set of a day introduces its words; a recall only repeats older ones.
    earlier: days.filter(({ key }) => key < day.key).slice(0, 14).flatMap(({ sets }) => sets.filter((item) => vocabularyStage(item) !== "recall").flatMap(plannedWords)),
  };
}

export async function generateAtelier(input: {
  attempt: { id: string; requestId: string; scheduleId: string; activityId: string };
  activity: Activity;
  token: string;
  cast: string;
  previous: { generatedJson: string; responseJson: string; feedbackJson: string; activityJson: string }[];
  call: AtelierCall;
}) {
  const { attempt, activity } = input;
  const skill = activity.skill as "grammar" | "vocabulary";
  const played = await db.atelierPlay.findMany({ where: { skill }, orderBy: { createdAt: "desc" }, take: 40 });
  const topic = skill === "grammar" ? topicOf(activity) : activity.brief?.theme || activity.title;
  const stage = vocabularyStage(activity) ?? grammarStage(activity);
  const game = pickGame({ skill, topic, played, activityId: attempt.activityId, stage });
  const mine = played.filter((row) => row.scheduleId === attempt.scheduleId && row.activityId === attempt.activityId);
  // What this activity's last version missed, then what is open in La Revanche on the same topic.
  const last: { label: string; sentence?: string; given?: string; answer?: string }[] = mine[0] ? JSON.parse(mine[0].missedJson) : [];
  const legacy = last.length ? [] : input.previous.slice(0, 1).flatMap((row) => missedIn(row)).flatMap(({ label, examples }) => examples.map((item) => ({ label, ...item })));
  const open =
    skill === "grammar" && topicKey(activity)
      ? await db.weakPoint.findMany({ where: { skill, topic: topicKey(activity), status: "active" }, orderBy: { misses: "desc" }, take: 3 })
      : [];
  const weak = [...last, ...legacy, ...open.map((point) => ({ label: point.label, ...readExamples(point.examplesJson)[0] }))]
    .filter((item, index, all) => all.findIndex((other) => other.label === item.label && other.sentence === item.sentence) === index)
    .map(({ label, sentence, given, answer }) => ({ label, sentence, given, answer }))
    .slice(0, 6);
  const other = secondGame({ first: game, stage, played });
  const { words, size } = atelierSize(activity, game), more = moreFor(activity, other);
  // A game told as one story keeps its own length.
  if (more && !["grow", "locks", "case"].includes(game.board)) size.play = Math.max(size.play, more.play);
  const around = stage && skill === "vocabulary" ? await wordsAround(attempt.scheduleId, attempt.activityId) : undefined;
  const done = skill === "vocabulary" ? await setsDone(attempt.id) : [];
  const seen = done.flatMap((set) => set.shown);
  const own = skill === "vocabulary" ? await stillToLearn(plannedWords(activity)) : [];
  const planned = around && stage
    ? setWords({ stage, planned: own, today: await stillToLearn([...around.today, ...(stage === "recall" ? around.made : [])]), earlier: await stillToLearn(around.earlier), trouble: troubleWords(done), seen, count: words })
    : own;
  const request = {
    skill,
    game,
    level: levelOf(activity),
    title: activity.title,
    guidance: activity.guidance || activity.objective || "",
    theme: activity.customTopic || activity.brief?.theme || "",
    ...(activity.brief?.mission?.document ? { day: { topic: activity.brief.mission.topic, situation: activity.brief.mission.situation } } : {}),
    topic,
    words: skill === "vocabulary" ? await wordsForAtelier(planned, words, { elsewhere: around?.shown, seen, exact: !!stage }) : { theme: [], saved: [], pick: 0, invent: 0 },
    size,
    recall: activity.learningStage === "recall" || ["review", "exit"].includes(activity.brief?.dayRole || ""),
    ...(stage && stage !== "discovery" ? { stage } : {}),
    weak,
    used: [...mine, ...played.filter((row) => !mine.includes(row)).slice(0, 4)].flatMap((row) => JSON.parse(row.usedJson) as string[]),
    cast: input.cast,
  };
  let used = { game, more };
  const write = () => (used.more ? writeLongAtelier({ ...request, game: used.game }, used.more, input.call, attempt.id) : writeAtelier({ ...request, game: used.game }, input.call, attempt.id));
  const atelier = await write().catch((error) => {
    // A game told as one story falls with a single unfair turn (live runs, 24 Dec 2026): one whose turns stand alone takes its place.
    if (!(error instanceof NonRetryableValidationError) || !other || !["case", "grow", "locks"].includes(game.board)) throw error;
    const next = more && secondGame({ first: other, stage, played });
    used = { game: other, more: next && next.id !== game.id ? { ...more, game: next } : undefined };
    return write();
  });
  const second = atelier.play.steps.find((step) => step.game)?.game;
  if (activity.customTopic !== undefined) atelier.activityMission = atelier.instructions.slice(0, 400);
  await reportPreparation(attempt.requestId, { stage: "saving" });
  await saveGeneratedExercise({ attemptId: attempt.id, claim: { leaseToken: input.token }, activity, exercise: atelier });
  // Its turn has come too; noted just before, so the set's own game stays its last one.
  if (second) await db.atelierPlay.create({ data: { scheduleId: attempt.scheduleId, activityId: attempt.activityId, skill, game: second, createdAt: new Date(Date.now() - 1000) } });
  await db.atelierPlay.create({
    data: { scheduleId: attempt.scheduleId, activityId: attempt.activityId, skill, game: used.game.id, usedJson: JSON.stringify(allSteps(atelier).map((step) => step.result)) },
  });
}

async function openAtelier(id: string) {
  const row = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } });
  const reading = readExercise(row);
  if (reading.status !== "readable" || reading.exercise.format !== "atelier") throw new Error("Cet atelier ne peut pas être ouvert.");
  return { row, atelier: reading.exercise, progress: fairProgress(reading.exercise, readProgress(row.responseJson)) };
}

/** Grades one move on the atelier or the revanche it belongs to. The first answer is the one that counts. */
export function applyMove(found: NonNullable<ReturnType<typeof findMove>>, progress: AtelierProgress, input: { key: string; answer?: string; help?: boolean }) {
  if (progress.answers[input.key]) return progress;
  if (input.help) {
    if (found.move.kind !== "type") throw new Error("Cette question montre déjà ses choix.");
    return progress.helped.includes(input.key) ? progress : { ...progress, helped: [...progress.helped, input.key] };
  }
  const answer = input.answer?.trim() ?? "";
  if (!validAnswer(found.move, answer)) throw new Error("Répondez avant de vérifier.");
  const order = moveOrder(found.step);
  for (const index of order.slice(0, order.indexOf(found.index)))
    if (!progress.answers[moveKey(found.step.id, index)]) throw new Error("Répondez d’abord à la première question.");
  return {
    ...progress,
    answers: { ...progress.answers, [input.key]: { answer, ...gradeMove(found.move, answer), helped: progress.helped.includes(input.key) } },
  };
}

async function store(row: { id: string; revision: number }, progress: AtelierProgress, extra: { helpUsed?: boolean } = {}) {
  const saved = await db.scheduledActivityAttempt.updateMany({
    where: { id: row.id, revision: row.revision },
    data: { responseJson: JSON.stringify(progress), revision: { increment: 1 }, ...extra },
  });
  if (!saved.count) throw new Error("Vos réponses ont changé dans un autre onglet. Rechargez cette pratique.");
}

export async function playAtelierMove(id: string, input: { key: string; answer?: string; help?: boolean }) {
  const { row, atelier, progress } = await openAtelier(id);
  const found = findMove(atelier, input.key);
  if (!found) throw new Error("Question inconnue.");
  if (row.status !== "in_progress") throw new Error("Cette pratique ne peut plus être modifiée.");
  const next = applyMove(found, progress, input);
  if (next !== progress) await store(row, next, input.help ? { helpUsed: true } : {});
  return { progress: next, exercise: publicAtelier(atelier, next) };
}

/** A missed question asked again. Only a right answer is kept: the first one stays the score's. */
export async function retryAtelierMove(id: string, input: { key: string; answer: string }) {
  const { row, atelier, progress } = await openAtelier(id);
  const found = findMove(atelier, input.key);
  if (!found || progress.answers[input.key]?.right !== false) throw new Error("Cette question n’est pas à reprendre.");
  if (row.status !== "in_progress") throw new Error("Cette pratique ne peut plus être modifiée.");
  const answer = input.answer.trim();
  if (!validAnswer(found.move, answer)) throw new Error("Répondez avant de vérifier.");
  const { right } = gradeMove(found.move, answer);
  if (!right || progress.fixed?.includes(input.key)) return { right, progress };
  const next = { ...progress, fixed: [...(progress.fixed ?? []), input.key] };
  await store(row, next);
  return { right, progress: next };
}

/** The writing task's example, shown when the learner asks for it (the user, 11 Dec 2026). */
export async function atelierExample(id: string) {
  const { atelier, progress } = await openAtelier(id);
  return { model: currentExample(atelier, progress) };
}

const plain = (text: string) => text.toLocaleLowerCase("fr").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Another example for the same task (the user, 21 Dec 2026): written on demand, never one already seen. */
export async function anotherAtelierExample(id: string, provider: Provider, generator?: (prompt: string) => Promise<string>) {
  const opened = await openAtelier(id);
  const activity: Activity = JSON.parse(opened.row.activityJson);
  await describeActivityJob(activity, opened.row.scheduleId, "example");
  const seen = [opened.atelier.use.production.model, ...(opened.progress.examples ?? [])];
  const { example } = await generateValidatedJson(
    anotherExamplePrompt(opened.atelier, seen, levelOf(activity)),
    generator || ((prompt) => generate(provider, prompt, { feature: "atelier-example", task: "writing-assistance" })),
    (value) => {
      const written = z.object({ example: z.string().trim().min(20).max(1200) }).parse(value);
      if (seen.some((text) => plain(text) === plain(written.example))) throw new Error("Cet exemple a déjà été donné : écris-en un autre, avec d’autres idées.");
      return written;
    },
    undefined,
    { maxAttempts: 2 },
  );
  // Read again: the learner may have gone on writing meanwhile.
  const { row, progress } = await openAtelier(id);
  await store(row, { ...progress, examples: [...(progress.examples ?? []), example].slice(-MAX_EXAMPLES) });
  return { model: example };
}

export async function saveAtelierProduction(id: string, text: string) {
  const { row, atelier, progress } = await openAtelier(id);
  const model = text.trim() ? currentExample(atelier, progress) : "";
  if (text === progress.production) return { model };
  // The correction stays while the learner rewrites (the user, 21 Dec 2026), beside the text it is about.
  await store(row, { ...progress, production: text, ...(progress.review ? { reviewed: progress.reviewed ?? progress.production } : {}) });
  return { model };
}

/** The learner's own few sentences, read once they ask for it. */
export async function reviewAtelierProduction(id: string, text: string, provider: Provider, generator?: (prompt: string) => Promise<string>) {
  if (text.trim().length < 10) throw new Error("Écrivez au moins une phrase.");
  const opened = await openAtelier(id);
  await describeActivityJob(JSON.parse(opened.row.activityJson), opened.row.scheduleId, "marking");
  const review = await generateValidatedJson(
    reviewProductionPrompt(opened.atelier, text, levelOf(JSON.parse(opened.row.activityJson))),
    generator || ((prompt) => generate(provider, prompt, { feature: "atelier-marking", task: "answer-grading" })),
    (value) => productionReviewSchema.parse(value),
    undefined,
    { maxAttempts: 2 },
  );
  const { row, atelier, progress } = await openAtelier(id);
  await store(row, { ...progress, production: text, review, reviewed: text });
  return { review, model: currentExample(atelier, progress) };
}

/** The prompt a workshop's own sentences are written for: never listed with the writing exercises. */
export const atelierPromptId = (attemptId: string) => `atelier-${attemptId}`;
/**
 * The last step in the app's own writing module (the user, 23 Dec 2026): its drafts, aids, evaluations and
 * tries belong to a prompt of the workshop's own. What was written there before comes along as the draft,
 * and the workshop's example as the first one. A finished workshop only shows what there is.
 */
export async function atelierWriting(id: string) {
  const { row, atelier, progress } = await openAtelier(id);
  const activity: Activity = JSON.parse(row.activityJson), promptId = atelierPromptId(id);
  const { prompt, checklist } = atelier.use.production;
  if (row.status === "in_progress")
    await db.writingPrompt.upsert({
      where: { id: promptId },
      update: {},
      create: {
        id: promptId,
        promptType: "atelier",
        title: atelier.title,
        // The writing module reads the points to tick, and the words to use, from the consigne itself.
        instructions: [
          prompt,
          atelier.skill === "vocabulary" ? `Réemployez ${atelier.points.map((point) => `« ${point.label} »`).join(", ")}.` : "",
          "Votre texte doit suivre ces points :",
          ...checklist.map((item) => `- ${item}`),
        ].filter(Boolean).join("\n"),
        suggestedWords: 50,
        targetCefr: levelOf(activity),
        generated: false,
        draft: { create: { text: progress.production, revision: 1 } },
        assistance: {
          create: { action: "model_answer", provider: "manual", sourceText: "", requestId: `${promptId}:example`, resultJson: JSON.stringify(assistResultSchema.parse({ activityContextVersion: "activity-v1", title: "Un exemple possible", content: currentExample(atelier, progress) })) },
        },
      },
    });
  const [writingPrompt, draft, submissions] = await Promise.all([
    db.writingPrompt.findUnique({ where: { id: promptId } }),
    db.writingDraft.findUnique({ where: { promptId } }),
    db.writingSubmission.findMany({ where: { promptId }, orderBy: { submittedAt: "desc" } }),
  ]);
  return { prompt: writingPrompt, text: draft?.text ?? progress.production, submissions };
}

const weakFrom = (activity: Activity, results: ReturnType<typeof atelierResults>): NewWeakPoint[] =>
  results
    .filter((item) => item.weak)
    .map((item) => ({ skill: activity.skill as "grammar" | "vocabulary", label: item.point.label, rule: item.point.rule, topic: topicKey(activity), examples: item.missed }));

/** The results, worked out by the app at once: no waiting for a correction. */
export async function finishAtelier(id: string) {
  const opened = await openAtelier(id);
  if (opened.row.feedbackJson) return;
  // What was written stays with the workshop, for its results.
  const draft = await db.writingDraft.findUnique({ where: { promptId: atelierPromptId(id) } });
  if (draft && draft.text.slice(0, 2000) !== opened.progress.production) await store(opened.row, { ...opened.progress, production: draft.text.slice(0, 2000), review: undefined, reviewed: undefined });
  const { row, atelier, progress } = await openAtelier(id);
  if (!atelierFinished(atelier, progress)) throw new Error("Terminez les trois manches avant le bilan.");
  const activity: Activity = JSON.parse(row.activityJson);
  const steps = scoredSteps(atelier, progress);
  const results = atelierResults(atelier, steps, progress);
  const answers = steps.flatMap((step) =>
    step.moves.map((move, index) => {
      const key = moveKey(step.id, index);
      const given = progress.answers[key];
      return { questionId: key, verdict: given.right ? (given.helped ? "partial" : "correct") : "incorrect", correction: answerText(move), explanation: move.why, alternatives: [] as string[], given: given.answer };
    }),
  );
  const score = answers.filter((item) => item.verdict === "correct").length;
  const weak = weakFrom(activity, results);
  const feedback = {
    format: "atelier",
    summary: weak.length ? `À revoir : ${weak.map((item) => item.label).join(" ; ")}.` : "Tous les points travaillés sont acquis pour aujourd’hui.",
    nextStep: weak.length ? "Ces points vous attendent dans La Revanche, avec de nouvelles phrases." : "Ils reviendront plus tard, pour vérifier qu’ils tiennent.",
    answers,
    score,
    total: answers.length,
  };
  await db.$transaction(async (tx) => {
    const claimed = await tx.scheduledActivityAttempt.updateMany({
      where: { id, feedbackJson: "" },
      data: { status: "completed", feedbackJson: JSON.stringify(feedback), completedAt: new Date() },
    });
    if (!claimed.count) return;
    await recordWeakPoints(tx, weak);
    // Every wrong answer waits in « Mes erreurs », a weak point or not.
    await (await import("./mistakes")).recordMistakes(tx, { ...row, feedbackJson: JSON.stringify(feedback) });
    if (atelier.skill === "vocabulary") await rememberWords(tx, results, levelOf(activity));
    const play = await tx.atelierPlay.findFirst({ where: { scheduleId: row.scheduleId, activityId: row.activityId, game: atelier.game }, orderBy: { createdAt: "desc" } });
    if (play)
      await tx.atelierPlay.update({
        where: { id: play.id },
        data: { missedJson: JSON.stringify(results.flatMap((item) => item.missed.map(({ sentence, given, answer }) => ({ label: item.point.label, sentence, given, answer }))).slice(0, 8)) },
      });
    if (!row.practiceSessionId) return;
    for (const answer of answers)
      await tx.practiceAnswer.upsert({
        where: { sessionId_questionId: { sessionId: row.practiceSessionId, questionId: answer.questionId } },
        update: {},
        create: { sessionId: row.practiceSessionId, questionId: answer.questionId, answer: -1, responseText: answer.given, correct: answer.verdict === "correct" },
      });
    await tx.practiceSession.update({
      where: { id: row.practiceSessionId },
      data: { status: "completed", completedAt: new Date(), score, questionCount: answers.length, metaJson: JSON.stringify({ summary: feedback.summary, nextStep: feedback.nextStep }) },
    });
  });
}

type StoredAttempt = { generatedJson: string; responseJson: string; feedbackJson: string; activityJson: string };
/**
 * What an attempt of either kind missed, finished or not. Questions whose own key is doubtful never
 * become a weak point.
 */
export function missedIn(row: StoredAttempt): NewWeakPoint[] {
  const reading = readExercise(row);
  if (reading.status !== "readable") return [];
  const activity: Activity = JSON.parse(row.activityJson);
  const exercise = reading.exercise;
  if (exercise.format === "atelier") {
    const progress = fairProgress(exercise, readProgress(row.responseJson));
    return weakFrom(activity, atelierResults(exercise, scoredSteps(exercise, progress), progress));
  }
  if (exercise.format !== "interactive" || !["grammar", "vocabulary"].includes(activity.skill)) return [];
  const verdicts = new Map<string, { verdict: string; correction: string }>();
  try {
    for (const item of JSON.parse(row.feedbackJson || "{}").answers || []) verdicts.set(item.questionId, item);
  } catch {}
  const responses: Record<string, string> = JSON.parse(row.responseJson || "{}");
  const found = new Map<string, NewWeakPoint>();
  for (const question of exercise.questions) {
    const given = responses[question.id];
    if (!given || answerKeyErrors([question]).length) continue;
    const key = question.responseType === "choice" || !question.responseType ? question.options[question.correctIndex] : undefined;
    const judged = verdicts.get(question.id);
    if (judged ? judged.verdict === "correct" : key === undefined || given === key) continue;
    const answer = key ?? judged?.correction ?? question.expectedAnswer ?? "";
    if (!answer) continue;
    const words = activity.brief?.targets.words?.length ? activity.brief.targets.words : activity.focusItems || [];
    const spoken = `${answer} ${question.question}`.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
    const label = activity.skill === "grammar" ? activity.focusItems?.[0] || activity.title : words.find((word) => wordStem(word).length >= 3 && usesWord(spoken, word));
    if (!label) continue;
    const sentence = question.sourceText ? question.sourceText.replace(/_{2,}/u, answer) : question.responseType === "conversation" ? question.question : answer;
    const point = found.get(label) || { skill: activity.skill as "grammar" | "vocabulary", label, rule: question.explanation, topic: topicKey(activity), examples: [] };
    point.examples.push({ sentence: sentence.slice(0, 300), given: given.startsWith("[") ? "" : given.slice(0, 200), answer: answer.slice(0, 200), why: question.explanation.slice(0, 300) });
    found.set(label, point);
  }
  return [...found.values()];
}

/** « Recommencer à zéro » deletes the exercises, never what they showed. A finished atelier is already noted. */
export async function keepWeakPoints(rows: (StoredAttempt & { status: string })[]) {
  const open = rows.filter((row) => {
    const reading = row.generatedJson ? readExercise(row) : null;
    return reading?.status === "readable" && !(reading.exercise.format === "atelier" && row.status === "completed");
  });
  return recordWeakPoints(db, open.flatMap(missedIn));
}
