// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { fairProgress } from "@/lib/atelier/fair-gaps";
import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client-frenchprep-v4";
import { db } from "@/lib/db";
import { answerText, givenText, moveKey, publicStep, readProgress, scoredSteps, stepDone, type AtelierProgress } from "@/lib/atelier/engine";
import type { AtelierStep } from "@/lib/atelier/schema";
import {
  afterReview,
  MISTAKE_SKILLS,
  ROUND_SIZE,
  shuffleStep,
  type MistakeContext,
  type MistakeMeta,
  type MistakeSkill,
  type MistakeStatus,
} from "@/lib/mistakes";
import { dateKeyAfter } from "@/lib/revanche";
import { scheduledActivityLink } from "@/lib/schedule/activity-launch";
import { answerKeyErrors } from "@/lib/schedule/grammar-sections";
import { localDate, type Activity } from "@/lib/schedule/planner";
import { readExercise } from "@/lib/schedule/read-exercise";
import { applyMove } from "./ateliers";
import { readExamples, weakKey } from "./weak-points";

/**
 * Every wrong answer of a finished activity, kept whole (question, choices, key, and the text or
 * lines it is about) so it can be asked again at once, even after its activity is deleted.
 *
 * Kept as `PracticeSession` rows, like the app's other small records: `mistake` is one question,
 * its status « active », « beaten », « understood » or « unfair »; `mistake_round` is one review of
 * a few of them. Backups and restores carry them already.
 */
export const MISTAKE_KIND = "mistake";
export const MISTAKE_ROUND_KIND = "mistake_round";
export const MISTAKE_SEED_KIND = "mistake_seed";
export const mistakeKinds = [MISTAKE_KIND, MISTAKE_ROUND_KIND, MISTAKE_SEED_KIND];

type Client = Prisma.TransactionClient | typeof db;
type AttemptRow = { scheduleId: string; generatedJson: string; schemaVersion?: number; responseJson: string; feedbackJson: string; activityJson: string };
type Found = { key: string; meta: MistakeMeta; step: AtelierStep | null };

const bare = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").replace(/\s+/gu, " ").trim();
const keyOf = (...parts: string[]) => createHash("sha1").update(parts.map(bare).join("|")).digest("hex");
const BLANK = /_{2,}/u;

/** What an attempt got wrong. Questions whose own key is doubtful are left out. */
export function mistakesIn(row: AttemptRow, today = localDate()): Found[] {
  const reading = readExercise(row as Parameters<typeof readExercise>[0]);
  if (reading.status !== "readable") return [];
  const activity: Activity = JSON.parse(row.activityJson);
  if (!MISTAKE_SKILLS.includes(activity.skill as MistakeSkill)) return [];
  const exercise = reading.exercise;
  const base = {
    skill: activity.skill as MistakeSkill,
    title: activity.title,
    link: scheduledActivityLink(activity, row.scheduleId),
    dateKey: today,
    misses: 1,
    wins: 0,
    lastWinKey: "",
    lastMissKey: today,
    dueKey: dateKeyAfter(today, 1),
  };
  if (exercise.format === "atelier") {
    const progress = fairProgress(exercise, readProgress(row.responseJson));
    return scoredSteps(exercise, progress).flatMap((step) => {
      const missed = step.moves.flatMap((move, index) => {
        const given = progress.answers[moveKey(step.id, index)];
        return given && !given.right ? [{ move, given: givenText(move, given.answer) }] : [];
      });
      if (!missed.length) return [];
      const [{ move, given }] = missed;
      const answer = answerText(move);
      return [
        {
          key: keyOf(base.skill, move.ask, step.text, answer),
          step: { ...step, moves: missed.map((item) => item.move) },
          meta: { ...base, ask: move.ask, sentence: step.result, given, answer, why: move.why, point: exercise.points.find((point) => point.id === step.point)?.label ?? "", context: [] },
        },
      ];
    });
  }
  if (exercise.format !== "interactive" && exercise.format !== "reading" && exercise.format !== "listening") return [];
  const responses: Record<string, string> = JSON.parse(row.responseJson || "{}");
  let marked: { questionId: string; verdict: string; correction: string; explanation: string }[] = [];
  try {
    marked = JSON.parse(row.feedbackJson || "{}").answers || [];
  } catch {}
  return exercise.questions.flatMap((question): Found[] => {
    const verdict = marked.find((item) => item.questionId === question.id);
    if (verdict?.verdict !== "incorrect") return [];
    const choice = (question.responseType === "choice" || !question.responseType) && question.options.length >= 2;
    if (exercise.format === "interactive" && answerKeyErrors([question as Parameters<typeof answerKeyErrors>[0][number]]).length) return [];
    const given = responses[question.id] || "";
    const answer = choice ? question.options[question.correctIndex] : verdict.correction;
    if (!answer || (choice && given === answer)) return [];
    const source = ("sourceText" in question && question.sourceText) || "";
    const sentence = source ? source.replace(BLANK, answer) : BLANK.test(question.question) ? question.question.replace(BLANK, answer) : "";
    const context: MistakeContext[] = [];
    if (exercise.format === "reading") for (const [index, passage] of exercise.passages.entries()) if (!("passage" in question) || question.passage === undefined || question.passage === index) context.push({ kind: "text", title: passage.title, text: passage.text });
    if (exercise.format === "listening") {
      const at = "evidenceTurnIndex" in question ? question.evidenceTurnIndex : undefined;
      // The line that answers and the ones around it: enough to hear why.
      const turns = at === undefined ? exercise.turns.slice(0, 6) : exercise.turns.slice(Math.max(0, at - 1), at + 2);
      const name = (id: string) => exercise.speakers.find((speaker) => speaker.id === id)?.name ?? "";
      for (const turn of turns) context.push({ kind: "audio", title: name(turn.speakerId), text: turn.text });
    }
    const why = question.explanation || verdict.explanation;
    return [
      {
        key: keyOf(base.skill, question.question, source, answer),
        step: choice ? { id: "q", point: "q", text: source, result: sentence, moves: [{ kind: "choice", ask: question.question, options: question.options, correct: question.correctIndex, why }] } : null,
        meta: { ...base, ask: question.question, sentence, given: given.startsWith("[") || given.startsWith("{") ? "" : given, answer, why, point: base.skill === "grammar" ? activity.focusItems?.[0] || "" : "", context },
      },
    ];
  });
}

const readMeta = (json: string | null) => JSON.parse(json || "{}") as MistakeMeta;

/** Keeps the wrong answers of a finished activity. One missed before comes back instead of doubling. */
export async function recordMistakes(client: Client, row: AttemptRow, today = localDate()) {
  let added = 0;
  for (const { key, meta, step } of mistakesIn(row, today)) {
    const existing = await client.practiceSession.findFirst({ where: { kind: MISTAKE_KIND, reference: key } });
    if (!existing) {
      await client.practiceSession.create({ data: { kind: MISTAKE_KIND, reference: key, status: "active", questionsJson: JSON.stringify(step), metaJson: JSON.stringify(meta) } });
      added++;
    } else if (existing.status !== "unfair") {
      const before = readMeta(existing.metaJson);
      await client.practiceSession.update({
        where: { id: existing.id },
        data: { status: "active", questionsJson: JSON.stringify(step), metaJson: JSON.stringify({ ...meta, misses: before.misses + 1, wins: existing.status === "active" ? before.wins : 0 }) },
      });
    }
  }
  return added;
}

/**
 * The first visit: the questions behind the points already followed (the user, 22 Dec 2026: start
 * with those, then every new mistake). Ready today, once and for all.
 */
export async function seedMistakes(today = localDate()) {
  if (await db.practiceSession.findFirst({ where: { kind: MISTAKE_SEED_KIND }, select: { id: true } })) return 0;
  const points = await db.weakPoint.findMany({ where: { status: "active" } });
  const followed = new Map(points.flatMap((point) => readExamples(point.examplesJson).map((item) => [bare(item.sentence), point.label] as const)));
  const rows = followed.size
    ? await db.scheduledActivityAttempt.findMany({ where: { status: "completed", feedbackJson: { not: "" }, format: { in: ["atelier", "interactive"] } }, orderBy: { completedAt: "desc" }, take: 150 })
    : [];
  const kept = new Map<string, Found>();
  for (const row of rows)
    for (const found of mistakesIn(row, localDate(row.completedAt ?? row.createdAt))) {
      const label = followed.get(bare(found.meta.sentence.slice(0, 300))) ?? followed.get(bare(found.meta.answer));
      if (label && found.step && !kept.has(found.key)) kept.set(found.key, { ...found, meta: { ...found.meta, point: label, dueKey: today } });
    }
  await db.$transaction([
    db.practiceSession.create({ data: { kind: MISTAKE_SEED_KIND, status: "done", questionsJson: "[]" } }),
    ...[...kept.values()].map(({ key, meta, step }) =>
      db.practiceSession.create({ data: { kind: MISTAKE_KIND, reference: key, status: "active", questionsJson: JSON.stringify(step), metaJson: JSON.stringify(meta) } }),
    ),
  ]);
  return kept.size;
}

type Row = { id: string; status: string; questionsJson: string; metaJson: string | null; createdAt: Date };
const shown = (row: Row, today: string) => {
  const meta = readMeta(row.metaJson);
  return { id: row.id, status: row.status as MistakeStatus, ...meta, due: row.status === "active" && meta.dueKey <= today, playable: row.questionsJson !== "null" };
};
export type Mistake = ReturnType<typeof shown>;

/** Due first, the most missed and the newest leading; when none is due, the next ones. */
function inTurn(rows: Mistake[]) {
  const active = rows.filter((row) => row.status === "active" && row.playable);
  const due = active.filter((row) => row.due).sort((a, b) => b.misses - a.misses || b.dateKey.localeCompare(a.dateKey));
  return due.length ? due : [...active].sort((a, b) => a.dueKey.localeCompare(b.dueKey) || b.misses - a.misses);
}

export async function mistakesOverview(today = localDate()) {
  const [rows, points, open, training] = await Promise.all([
    db.practiceSession.findMany({ where: { kind: MISTAKE_KIND, status: { not: "unfair" } }, orderBy: { createdAt: "desc" } }),
    db.weakPoint.findMany({ where: { status: "active" }, orderBy: [{ misses: "desc" }, { createdAt: "desc" }] }),
    db.practiceSession.findFirst({ where: { kind: MISTAKE_ROUND_KIND, status: "in_progress" }, orderBy: { createdAt: "desc" } }),
    db.revancheSession.findFirst({ where: { status: "in_progress" }, orderBy: { createdAt: "desc" } }),
  ]);
  const mistakes = rows.map((row) => shown(row, today)).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const next = inTurn(mistakes);
  const count = new Map<string, number>();
  for (const item of mistakes) if (item.point && item.status === "active") count.set(`${item.skill}|${weakKey(item.skill, item.point)}`, (count.get(`${item.skill}|${weakKey(item.skill, item.point)}`) ?? 0) + 1);
  const ready = training ? (JSON.parse(training.contentJson) as { points?: { id: string }[] }).points?.map((point) => point.id) ?? [] : [];
  return {
    today,
    mistakes,
    due: mistakes.filter((item) => item.due && item.playable).length,
    next: next.slice(0, ROUND_SIZE).length,
    nextKey: next[0]?.dueKey ?? null,
    round: open ? await roundView(open) : null,
    points: points
      .map((point) => ({
        id: point.id,
        skill: point.skill as "grammar" | "vocabulary",
        label: point.label,
        rule: point.rule,
        count: count.get(`${point.skill}|${weakKey(point.skill, point.label)}`) ?? 0,
        misses: point.misses,
        wins: point.wins,
        ready: ready.includes(point.id),
      }))
      .sort((a, b) => b.count - a.count || b.misses - a.misses),
  };
}
export type MistakesOverview = Awaited<ReturnType<typeof mistakesOverview>>;

/** How many wait today, for the home page. */
export async function mistakesDueCount(today = localDate()) {
  const rows = await db.practiceSession.findMany({ where: { kind: MISTAKE_KIND, status: "active" }, select: { metaJson: true, questionsJson: true } });
  return rows.filter((row) => row.questionsJson !== "null" && readMeta(row.metaJson).dueKey <= today).length;
}

// ---------- a round ----------

type RoundItem = { mistake: string; step: AtelierStep };
type RoundMeta = { dateKey: string; progress: AtelierProgress; result?: RoundResult[] };
export type RoundResult = { id: string; label: string; skill: MistakeSkill; won: boolean; wins: number; beaten: boolean; dueKey: string };
const readRound = (row: Row) => ({ items: JSON.parse(row.questionsJson) as RoundItem[], meta: JSON.parse(row.metaJson || "{}") as RoundMeta });

async function roundView(row: Row) {
  const { items, meta } = readRound(row);
  const rows = await db.practiceSession.findMany({ where: { id: { in: items.map((item) => item.mistake) } } });
  const progress = readProgress(JSON.stringify(meta.progress));
  return {
    id: row.id,
    status: row.status,
    progress,
    result: meta.result ?? null,
    items: items.flatMap(({ mistake, step }) => {
      const found = rows.find((item) => item.id === mistake);
      if (!found) return [];
      const about = readMeta(found.metaJson);
      const done = stepDone(step, progress);
      return [{ id: mistake, skill: about.skill, title: about.title, link: about.link, dateKey: about.dateKey, context: about.context, wins: about.wins, unfair: found.status === "unfair", step: publicStep(step, progress), ...(done ? { before: about.given } : {}) }];
    }),
  };
}
export type MistakeRoundView = Awaited<ReturnType<typeof roundView>>;

/** Starts at once: these are the learner's own questions, nothing is written. */
export async function startRound(ids?: string[], today = localDate()) {
  const open = await db.practiceSession.findFirst({ where: { kind: MISTAKE_ROUND_KIND, status: "in_progress" }, orderBy: { createdAt: "desc" } });
  if (open && !ids) return roundView(open);
  // Asked for some mistakes in particular: a round left halfway gives way, its answers don't count.
  if (open) await db.practiceSession.update({ where: { id: open.id }, data: { status: "left" } });
  const rows = await db.practiceSession.findMany({ where: { kind: MISTAKE_KIND, status: { not: "unfair" }, ...(ids ? { id: { in: ids } } : {}) } });
  const mistakes = rows.map((row) => shown(row, today));
  const picked = (ids ? mistakes.filter((item) => item.playable) : inTurn(mistakes)).slice(0, ROUND_SIZE);
  if (!picked.length) throw new Error("Aucune erreur à revoir pour le moment.");
  const items: RoundItem[] = picked.map((item, index) => ({
    mistake: item.id,
    // With no sentence of its own, a question has nothing more to show once answered.
    step: shuffleStep({ ...(JSON.parse(rows.find((row) => row.id === item.id)!.questionsJson) as AtelierStep), result: item.sentence, id: `m${index + 1}` }, `${today}${item.id}${item.wins}${item.misses}`),
  }));
  const meta: RoundMeta = { dateKey: today, progress: readProgress("{}") };
  return roundView(await db.practiceSession.create({ data: { kind: MISTAKE_ROUND_KIND, status: "in_progress", questionsJson: JSON.stringify(items), metaJson: JSON.stringify(meta), questionCount: items.length } }));
}

const openRound = (id: string) => db.practiceSession.findFirstOrThrow({ where: { id, kind: MISTAKE_ROUND_KIND } });

export async function playRound(id: string, input: { key: string; answer?: string; help?: boolean }) {
  const row = await openRound(id);
  if (row.status !== "in_progress") throw new Error("Cette révision est terminée.");
  const { items, meta } = readRound(row);
  const step = items.map((item) => item.step).find((item) => item.moves.some((_, index) => moveKey(item.id, index) === input.key));
  if (!step) throw new Error("Question inconnue.");
  const index = step.moves.findIndex((_, position) => moveKey(step.id, position) === input.key);
  const progress = applyMove({ round: "use", step, index, move: step.moves[index] }, readProgress(JSON.stringify(meta.progress)), input);
  return roundView(await db.practiceSession.update({ where: { id }, data: { metaJson: JSON.stringify({ ...meta, progress }) } }));
}

export async function finishRound(id: string, today = localDate()) {
  const row = await openRound(id);
  if (row.status === "completed") return roundView(row);
  const { items, meta } = readRound(row);
  const progress = readProgress(JSON.stringify(meta.progress));
  const done = await db.$transaction(async (tx) => {
    const result: RoundResult[] = [];
    for (const { mistake, step } of items) {
      const found = await tx.practiceSession.findUnique({ where: { id: mistake } });
      // A question put aside as unfair during the round no longer counts.
      if (!found || found.status === "unfair") continue;
      if (!stepDone(step, progress)) throw new Error("Répondez à toutes les questions avant le bilan.");
      const won = step.moves.every((_, index) => progress.answers[moveKey(step.id, index)].right);
      const after = afterReview(readMeta(found.metaJson), won, today);
      const beaten = after.beaten || (won && found.status === "beaten");
      await tx.practiceSession.update({ where: { id: mistake }, data: { metaJson: JSON.stringify(after.meta), status: beaten ? "beaten" : won && found.status !== "active" ? found.status : "active" } });
      result.push({ id: mistake, label: after.meta.answer, skill: after.meta.skill, won, wins: after.meta.wins, beaten, dueKey: after.meta.dueKey });
    }
    return tx.practiceSession.update({
      where: { id },
      data: { status: "completed", completedAt: new Date(), score: result.filter((item) => item.won).length, questionCount: result.length, metaJson: JSON.stringify({ ...meta, result }) },
    });
  });
  return roundView(done);
}

/** « Je l’ai compris », « Question injuste », or back on the list. */
export async function markMistake(id: string, status: "active" | "understood" | "unfair", today = localDate()) {
  const row = await db.practiceSession.findFirstOrThrow({ where: { id, kind: MISTAKE_KIND } });
  const meta = readMeta(row.metaJson);
  await db.practiceSession.update({ where: { id }, data: { status, ...(status === "active" ? { metaJson: JSON.stringify({ ...meta, wins: 0, lastWinKey: "", dueKey: today }) } : {}) } });
}
