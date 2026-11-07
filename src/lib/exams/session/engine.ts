// One exam session request: load the attempt, step the machine, write it back if it changed, reply.
// Every step that changes an attempt is written before the reply goes out, and nothing about an
// attempt lives in this process, so a server restart loses nothing.
// Writes compare against the row as it was read, so a second window can't overwrite the first.
import { z } from "zod";
import { db } from "@/lib/db";
import {
  configSchema,
  duration,
  type Unit,
} from "@/lib/competency-exam";
import { scoringVersion } from "@/lib/exam-scoring";
import {
  examConfigSchema,
  letterSchema,
  makeBlueprint,
  publicExam,
  type ExamUnit,
} from "@/lib/reading-exam";
import {
  phaseFor,
  stepCompetency,
  stepReading,
  isExpired,
  type ReadingSession,
} from "./machine";
import { gradeExam } from "./marking";
import {
  readAnswers,
  readAttemptMeta,
  readAttemptState,
  SESSION_STATE_VERSION,
  type AttemptMeta,
  type AttemptState,
} from "./state";
import { competencyView, readingView } from "./views";

export const competencyRequest = z.object({
  setId: z.string(),
  sessionId: z.string().optional(),
  action: z.enum([
    "start",
    "sync",
    "save",
    "advance",
    "navigate",
    "listen",
    "audio-ended",
    "interrupt",
    "finish",
  ]),
  mode: z.enum(["practice", "simulation"]).default("simulation"),
  fresh: z.boolean().optional(),
  draft: z.string().max(20000).optional(),
  answers: z.record(z.string(), z.number().int().min(0).max(3)).optional(),
  flags: z.array(z.string()).max(40).optional(),
  index: z.number().int().nonnegative().optional(),
  target: z.number().int().nonnegative().optional(),
  activePracticeSeconds: z.number().int().min(0).max(31536000).optional(),
});

export const readingRequest = z.object({
  lessonId: z.string(),
  action: z.enum(["start", "save", "finish", "correct"]),
  mode: z.enum(["practice", "simulation"]).optional(),
  sessionId: z.string().optional(),
  fresh: z.boolean().optional(),
  answers: z.record(z.string(), letterSchema).optional(),
  flags: z.array(z.string()).max(40).optional(),
  index: z.number().int().nonnegative().optional(),
  questionId: z.string().optional(),
  activePracticeSeconds: z.number().int().min(0).max(31536000).optional(),
});

export async function runCompetencySession(
  b: z.infer<typeof competencyRequest>,
  now = Date.now(),
) {
  const set = await db.practiceSession.findFirst({
    where: { id: b.setId, kind: "competency_exam_set" },
  });
  if (!set) throw new Error("Examen introuvable.");
  const setMeta = JSON.parse(set.metaJson!);
  const c = configSchema.parse(setMeta.config),
    units: Unit[] = JSON.parse(set.questionsJson);
  let attempt = b.sessionId
    ? await db.practiceSession.findFirst({
        where: {
          id: b.sessionId,
          kind: "competency_exam_attempt",
          reference: set.id,
        },
      })
    : null;
  if (b.sessionId && !attempt) throw new Error("Tentative introuvable.");
  if (!attempt && b.action !== "start")
    throw new Error("Commencez une tentative.");
  if (!attempt && !b.fresh)
    attempt = await db.practiceSession.findFirst({
      where: {
        kind: "competency_exam_attempt",
        reference: set.id,
        status: "in_progress",
      },
      orderBy: { createdAt: "desc" },
    });
  if (!attempt) {
    const fresh: AttemptState = {
      stateVersion: SESSION_STATE_VERSION,
      mode: b.mode,
      startedAt: now,
      deadlineAt:
        b.mode === "simulation"
          ? now +
            (c.scope === "source"
              ? (set.durationSeconds ?? 900)
              : duration(c)) *
              1000
          : null,
      index: 0,
      ...phaseFor(c, units[0], b.mode, now),
      consumed: [],
      interrupted: false,
      flags: [],
      drafts: {},
      answers: {},
      turns: {},
      recordings: {},
    };
    attempt = await db.practiceSession.create({
      data: {
        kind: "competency_exam_attempt",
        reference: set.id,
        questionsJson: "{}",
        metaJson: JSON.stringify(fresh),
        searchText: JSON.stringify({ title: setMeta.title, config: c }),
        questionCount: set.questionCount,
      },
    });
  }
  const state = readAttemptState(attempt.metaJson);
  if (attempt.status === "completed") {
    if (
      state.completedDurationSeconds === undefined &&
      attempt.durationSeconds !== null
    )
      state.completedDurationSeconds = attempt.durationSeconds;
  } else {
    const { changed, finish } = stepCompetency(c, units, state, b, now);
    if (changed) {
      const saved = await db.practiceSession.updateMany({
        where: {
          id: attempt.id,
          status: "in_progress",
          metaJson: attempt.metaJson,
        },
        data: {
          metaJson: JSON.stringify(state),
          ...(finish
            ? {
                status: "completed",
                score: state.result?.score ?? 0,
                completedAt: new Date(now),
                durationSeconds: state.completedDurationSeconds,
              }
            : {}),
        },
      });
      if (!saved.count)
        throw new Error(
          "La session a changé dans une autre fenêtre. Rechargez.",
        );
    }
  }
  return competencyView(c, units, attempt.id, state, now);
}

/** Older generated batches omitted difficulty metadata. Recovered only when every unit still matches its original plan. */
async function loadReadingSet(lessonId: string) {
  const set = await db.practiceSession.findFirst({
    where: {
      kind: "reading_exam_set",
      reference: lessonId,
      status: "completed",
    },
  });
  if (!set) throw new Error("Cette série de lecture n'existe pas.");
  let units: ExamUnit[] = JSON.parse(set.questionsJson);
  const config = examConfigSchema.parse(JSON.parse(set.metaJson!).config);
  const blueprint = makeBlueprint(config);
  const matchesPlan =
    units.length === blueprint.length &&
    units.every(
      (unit, i) =>
        unit.id === blueprint[i].id &&
        unit.type === blueprint[i].type &&
        unit.questions.length === blueprint[i].count,
    );
  if (matchesPlan && units.some((unit) => !unit.difficultyLevel)) {
    units = units.map((unit, i) => ({
      ...unit,
      difficultyLevel:
        unit.difficultyLevel ??
        (blueprint[i].level as NonNullable<ExamUnit["difficultyLevel"]>),
    }));
    await db.practiceSession.update({
      where: { id: set.id },
      data: { questionsJson: JSON.stringify(units) },
    });
  }
  return { config, units, matchesPlan };
}

export async function runReadingSession(
  body: z.infer<typeof readingRequest>,
  now = Date.now(),
) {
  const { config, units, matchesPlan } = await loadReadingSet(body.lessonId);
  const grade = (answers: ReadingSession["answers"]) =>
    gradeExam(units, answers, config.exam, config.scope === "full");
  const questionCount = units.reduce((n, u) => n + u.questions.length, 0);
  let row = body.sessionId
    ? await db.practiceSession.findFirst({
        where: {
          id: body.sessionId,
          kind: "reading_exam_attempt",
          reference: body.lessonId,
        },
      })
    : null;
  if (body.sessionId && !row)
    throw new Error("Session introuvable. Démarrez une nouvelle tentative.");
  if (body.action !== "start" && !row)
    throw new Error("Démarrez une session avant de répondre.");
  if (!row && !body.fresh)
    row = await db.practiceSession.findFirst({
      where: {
        kind: "reading_exam_attempt",
        reference: body.lessonId,
        status: "in_progress",
      },
      orderBy: { createdAt: "desc" },
    });
  if (!row) {
    const mode = body.mode ?? "practice";
    const fresh: AttemptMeta = {
      stateVersion: SESSION_STATE_VERSION,
      mode,
      startedAt: now,
      deadlineAt:
        mode === "simulation"
          ? now + publicExam("", config, units).durationSeconds * 1000
          : null,
      flags: [],
      index: 0,
    };
    row = await db.practiceSession.create({
      data: {
        kind: "reading_exam_attempt",
        reference: body.lessonId,
        questionsJson: "{}",
        metaJson: JSON.stringify(fresh),
        questionCount,
      },
    });
  }
  const session = row;
  const current: ReadingSession = {
    meta: readAttemptMeta(session.metaJson),
    answers: readAnswers(session.questionsJson),
  };
  const finished = session.status === "completed";
  if (finished) {
    await refreshFinishedReading(session, current, matchesPlan, grade);
    return readingView(
      units,
      session.id,
      current.meta,
      current.answers,
      true,
      current.meta.result ?? grade(current.answers),
      body.action === "correct" ? body.questionId : undefined,
      now,
    );
  }
  const { changed, finish } = stepReading(config, units, current, body, now);
  if (changed) {
    await db.$transaction(async (tx) => {
      const { meta, answers } = current;
      const saved = await tx.practiceSession.updateMany({
        where: {
          id: session.id,
          status: "in_progress",
          questionsJson: session.questionsJson,
          metaJson: session.metaJson,
        },
        data: {
          questionsJson: JSON.stringify(answers),
          metaJson: JSON.stringify(meta),
          ...(finish
            ? {
                status: "completed",
                score: meta.result!.score,
                completedAt: new Date(now),
                durationSeconds: meta.completedDurationSeconds,
              }
            : {}),
        },
      });
      if (!saved.count)
        throw new Error(
          "La session a changé dans une autre fenêtre. Rechargez pour reprendre les réponses enregistrées.",
        );
      if (finish) {
        const quizAttempt = await tx.quizAttempt.create({
          data: {
            lessonId: body.lessonId,
            answersJson: JSON.stringify(answers),
            score: meta.result!.score,
            total: meta.result!.total,
          },
        });
        meta.quizAttemptId = quizAttempt.id;
        await tx.practiceSession.update({
          where: { id: session.id },
          data: { metaJson: JSON.stringify(meta) },
        });
      }
    });
  }
  return readingView(
    units,
    session.id,
    current.meta,
    current.answers,
    finish,
    current.meta.result ?? null,
    body.action === "correct" ? body.questionId : undefined,
    now,
  );
}

/** An old finished attempt gets its duration from its row, and a better estimate when one can now be worked out. */
async function refreshFinishedReading(
  row: { id: string; durationSeconds: number | null },
  current: ReadingSession,
  matchesPlan: boolean,
  grade: (answers: ReadingSession["answers"]) => ReturnType<typeof gradeExam>,
) {
  const { meta, answers } = current;
  if (meta.completedDurationSeconds === undefined && row.durationSeconds !== null)
    meta.completedDurationSeconds = row.durationSeconds;
  if (
    !matchesPlan ||
    (meta.result?.estimate.status !== "insufficient" &&
      meta.result?.estimate.version === scoringVersion)
  )
    return;
  const recalculated = grade(answers);
  if (recalculated.estimate.status !== "provisional") return;
  meta.result = recalculated;
  await db.practiceSession.update({
    where: { id: row.id },
    data: { metaJson: JSON.stringify(meta) },
  });
}

export { isExpired };
