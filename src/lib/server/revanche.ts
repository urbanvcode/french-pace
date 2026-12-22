// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import type { Provider } from "@/lib/ai/client";
import { generateValidatedJson } from "@/lib/ai/validated-json";
import { atelierResults, moveKey, publicStep, readProgress, stepDone } from "@/lib/atelier/engine";
import { atelierPointSchema, atelierStepSchema } from "@/lib/atelier/schema";
import { writeRevanche, type AtelierCall } from "@/lib/atelier/write";
import { dateKeyAfter, REVANCHE_POINTS } from "@/lib/revanche";
import { localDate } from "@/lib/schedule/planner";
import { normalize, wordStem } from "@/lib/schedule/vocabulary-ladder";
import { applyMove, atelierCall, missedIn } from "./ateliers";
import { afterRevanche, readExamples, recordWeakPoints, rememberWords, type NewWeakPoint } from "./weak-points";

const contentSchema = z.object({ points: z.array(atelierPointSchema), steps: z.array(atelierStepSchema).min(1) });

const view = (row: { id: string; status: string; contentJson: string; progressJson: string; resultJson: string }) => {
  const content = contentSchema.parse(JSON.parse(row.contentJson));
  const progress = readProgress(row.progressJson);
  return {
    id: row.id,
    status: row.status,
    points: content.points.map(({ id, label, rule }) => ({ id, label, rule })),
    steps: content.steps.map((step) => publicStep(step, progress)),
    progress,
    result: row.resultJson ? (JSON.parse(row.resultJson) as RevancheResult[]) : null,
  };
};
export type RevancheResult = { id: string; label: string; won: boolean; right: number; total: number; wins: number; beaten: boolean };
export type RevancheSessionView = ReturnType<typeof view>;

/** The clearest mistake to show for a point: short, and about the word itself. Null when none speaks for itself. */
export function shortMistake(point: { skill: string; label: string; examplesJson: string }) {
  const bare = (text: string) => text.replace(/^\p{Lu}[\p{L}’' -]{1,24} : /u, "").replace(/\.$/u, "").trim();
  return (
    readExamples(point.examplesJson)
      .map((item) => ({ given: bare(item.given), answer: bare(item.answer) }))
      .filter((item) => item.given && item.answer && item.given !== item.answer && !/^Lacune/u.test(item.answer))
      .filter((item) => item.given.length + item.answer.length <= 120)
      .filter((item) => point.skill !== "vocabulary" || normalize(item.answer).includes(wordStem(point.label)))
      .sort((a, b) => a.given.length + a.answer.length - b.given.length - b.answer.length)[0] || null
  );
}

// The page shows the very points a round will take, so both read the list in this order.
const inTurn = [{ dueKey: "asc" as const }, { misses: "desc" as const }, { createdAt: "asc" as const }, { id: "asc" as const }];
const nextOf = <T extends { status: string; dueKey: string }>(points: T[], today: string) => {
  const active = points.filter((point) => point.status === "active");
  const due = active.filter((point) => point.dueKey <= today);
  return (due.length ? due : active).slice(0, REVANCHE_POINTS);
};

export async function revancheOverview(today = localDate()) {
  const [points, session, last] = await Promise.all([
    db.weakPoint.findMany({ where: { status: { in: ["active", "beaten"] } }, orderBy: inTurn }),
    db.revancheSession.findFirst({ where: { status: "in_progress" }, orderBy: { createdAt: "desc" } }),
    db.revancheSession.findFirst({ where: { status: "completed" }, orderBy: { completedAt: "desc" }, select: { completedAt: true } }),
  ]);
  const shown = points.map((point) => ({
    id: point.id,
    skill: point.skill,
    label: point.label,
    wins: point.wins,
    dueKey: point.dueKey,
    due: point.status === "active" && point.dueKey <= today,
    status: point.status,
    mistake: shortMistake(point),
  }));
  const open = session ? view(session) : null;
  const next = open ? open.points.map((point) => point.id) : nextOf(shown, today).map((point) => point.id);
  return { points: shown, next, due: shown.filter((point) => point.due).length, doneToday: !!last?.completedAt && localDate(last.completedAt) === today, session: open };
}
export type RevancheOverview = Awaited<ReturnType<typeof revancheOverview>>;
export const revancheDueCount = (today = localDate()) => db.weakPoint.count({ where: { status: "active", dueKey: { lte: today } } });

/** Points that are due, the most missed first; when none is, the next ones, to get ahead. */
async function nextPoints(today: string) {
  return nextOf(await db.weakPoint.findMany({ where: { status: "active" }, orderBy: inTurn }), today);
}

export async function startRevanche(provider: Provider, call: AtelierCall = atelierCall(provider, "revanche-writing"), today = localDate(), pointId?: string) {
  const open = await db.revancheSession.findFirst({ where: { status: "in_progress" }, orderBy: { createdAt: "desc" } });
  if (open && (!pointId || view(open).points.some((point) => point.id === pointId))) return view(open);
  // Another point was asked for: what was prepared for the last one gives way.
  if (open) await db.revancheSession.update({ where: { id: open.id }, data: { status: "left" } });
  const points = pointId ? await db.weakPoint.findMany({ where: { id: pointId } }) : await nextPoints(today);
  if (!points.length) throw new Error("Aucun point faible pour le moment.");
  const past = await db.revancheSession.findMany({ orderBy: { createdAt: "desc" }, take: 6, select: { contentJson: true } });
  const used = [
    ...points.flatMap((point) => readExamples(point.examplesJson).map((item) => item.sentence)),
    ...past.flatMap((row) => contentSchema.parse(JSON.parse(row.contentJson)).steps.map((step) => step.result)),
  ];
  // Short ids: a model copies « a » safely, not a database id.
  const named = points.map((point, index) => ({ point, id: `p${index + 1}` }));
  const steps = await writeRevanche(
    named.map(({ point, id }) => ({
      id,
      skill: point.skill === "grammar" ? "grammaire" : "vocabulaire",
      label: point.label,
      rule: point.rule,
      examples: readExamples(point.examplesJson).slice(0, 3).map((item) => (item.given ? `${item.sentence} (répondu : ${item.given})` : item.sentence)),
    })),
    "B1, vers B2",
    used,
    call,
    `${today}${points[0].id}`,
  );
  const back = new Map(named.map(({ point, id }) => [id, point.id]));
  const content = {
    points: points
      .filter((point) => steps.some((step) => back.get(step.point) === point.id))
      .map((point) => ({ id: point.id, label: point.label.slice(0, 120), rule: (point.rule || point.label).slice(0, 400), example: (readExamples(point.examplesJson)[0]?.sentence || point.label).slice(0, 300) })),
    steps: steps.map((step) => ({ ...step, point: back.get(step.point)! })),
  };
  // A point no fair sentence could be written for steps aside, or it would cost the same wait every day.
  const skipped = points.filter((point) => !content.points.some((item) => item.id === point.id)).map((point) => point.id);
  if (skipped.length) await db.weakPoint.updateMany({ where: { id: { in: skipped } }, data: { dueKey: dateKeyAfter(today, 7) } });
  const row = await db.revancheSession.create({ data: { dateKey: today, contentJson: JSON.stringify(contentSchema.parse(content)) } });
  return view(row);
}

async function openSession(id: string) {
  const row = await db.revancheSession.findUniqueOrThrow({ where: { id } });
  return { row, content: contentSchema.parse(JSON.parse(row.contentJson)), progress: readProgress(row.progressJson) };
}

export async function playRevanche(id: string, input: { key: string; answer?: string; help?: boolean }) {
  const { row, content, progress } = await openSession(id);
  if (row.status !== "in_progress") throw new Error("Cette revanche est terminée.");
  const step = content.steps.find((item) => item.moves.some((_, index) => moveKey(item.id, index) === input.key));
  if (!step) throw new Error("Question inconnue.");
  const index = step.moves.findIndex((_, position) => moveKey(step.id, position) === input.key);
  const next = applyMove({ round: "use", step, index, move: step.moves[index] }, progress, input);
  return view(await db.revancheSession.update({ where: { id }, data: { progressJson: JSON.stringify(next) } }));
}

/** A point is won with at most one slip, and never on help alone. */
export async function finishRevanche(id: string, today = localDate()) {
  const { row, content, progress } = await openSession(id);
  if (row.status === "completed") return view(row);
  if (content.steps.some((step) => !stepDone(step, progress))) throw new Error("Répondez à toutes les phrases avant le bilan.");
  const results = atelierResults({ points: content.points }, content.steps, progress);
  return view(
    await db.$transaction(async (tx) => {
      const summary: RevancheResult[] = [];
      for (const result of results) {
        const point = await tx.weakPoint.findUnique({ where: { id: result.point.id } });
        const unaided = result.right - result.helped;
        const won = result.total > 2 ? unaided >= result.total - 1 : unaided === result.total;
        if (!point) continue;
        const saved = await tx.weakPoint.update({
          where: { id: point.id },
          data: {
            ...afterRevanche(point, won, today),
            ...(won ? {} : { misses: { increment: 1 }, examplesJson: JSON.stringify([...result.missed, ...readExamples(point.examplesJson)].slice(0, 8)) }),
          },
        });
        summary.push({ id: point.id, label: point.label, won, right: unaided, total: result.total, wins: saved.wins, beaten: saved.status === "beaten" });
      }
      const words = await tx.weakPoint.findMany({ where: { id: { in: results.map((item) => item.point.id) }, skill: "vocabulary" }, select: { id: true } });
      await rememberWords(tx, results.filter((item) => words.some((word) => word.id === item.point.id)), "B1");
      return tx.revancheSession.update({ where: { id }, data: { status: "completed", completedAt: new Date(), resultJson: JSON.stringify(summary) } });
    }),
  );
}

/** Off the list for good, for a point that was unfair or is known. */
export async function removeWeakPoint(id: string) {
  await db.weakPoint.update({ where: { id }, data: { status: "removed" } });
}
