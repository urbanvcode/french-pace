import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import {
  configSchema,
  duration,
  publicUnits,
  type Unit,
} from "@/lib/competency-exam";
import { markListening, phaseFor, type AttemptState } from "@/lib/exam-attempt";
export async function POST(req: Request) {
  try {
    const b = z
      .object({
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
        answers: z
          .record(z.string(), z.number().int().min(0).max(3))
          .optional(),
        flags: z.array(z.string()).max(40).optional(),
        index: z.number().int().nonnegative().optional(),
        target: z.number().int().nonnegative().optional(),
        activePracticeSeconds: z.number().int().min(0).max(31536000).optional(),
      })
      .parse(await jsonBody(req));
    const set = await db.practiceSession.findFirst({
      where: { id: b.setId, kind: "competency_exam_set" },
    });
    if (!set) throw new Error("Examen introuvable.");
    const c = configSchema.parse(JSON.parse(set.metaJson!).config),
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
    const now = Date.now();
    if (!attempt) {
      const state: AttemptState = {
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
          metaJson: JSON.stringify(state),
          searchText: JSON.stringify({
            title: JSON.parse(set.metaJson!).title,
            config: c,
          }),
          questionCount: set.questionCount,
        },
      });
    }
    const state: AttemptState = JSON.parse(attempt.metaJson!),
      u = units[state.index];
    const expired = state.deadlineAt !== null && now >= state.deadlineAt;
    if (
      attempt.status === "completed" &&
      state.completedDurationSeconds === undefined &&
      attempt.durationSeconds !== null
    )
      state.completedDurationSeconds = attempt.durationSeconds;
    let changed = false,
      finish = false;
    const advance = () => {
      if (state.index === units.length - 1) {
        finish = true;
        return;
      }
      state.index++;
      Object.assign(state, phaseFor(c, units[state.index], state.mode, now));
      if (c.skill === "listening") {
        const next = units[state.index];
        state.phase = next.plan.preview ? "preview" : "audio";
        state.phaseDeadline =
          now + (next.plan.preview || next.audio!.duration) * 1000;
        if (state.phase === "audio") state.consumed.push(next.id);
      }
    };
    if (attempt.status !== "completed") {
      if (state.mode === "practice" && b.activePracticeSeconds !== undefined) {
        state.activePracticeSeconds = b.activePracticeSeconds;
        changed = true;
      }
      if (!expired && b.action !== "sync" && b.action !== "start") {
        if (b.index !== undefined && b.index !== state.index)
          throw new Error(
            "Cette tâche a changé. Reprenez la session enregistrée.",
          );
        // An expired task is closed using the last accepted draft/answers.
        const phaseExpired =
          state.phaseDeadline !== null && now >= state.phaseDeadline;
        if (!phaseExpired) {
          if (b.draft !== undefined && c.skill === "writing")
            state.drafts[u.id] = b.draft;
          if (b.answers) {
            const allowed = new Set(u.questions.map((q) => q.id));
            if (Object.keys(b.answers).some((id) => !allowed.has(id)))
              throw new Error("Réponse hors de la tâche active.");
            state.answers = { ...state.answers, ...b.answers };
          }
          if (b.flags) {
            const ids = new Set(
              units.flatMap((u) => u.questions.map((q) => q.id)),
            );
            if (b.flags.some((id) => !ids.has(id)))
              throw new Error("Signalement invalide.");
            state.flags = b.flags;
          }
        }
        if (b.action === "interrupt") {
          state.interrupted = true;
          finish = true;
        }
        if (b.action === "finish") finish = true;
        if (
          b.action === "listen" &&
          c.skill === "listening" &&
          state.phase === "ready"
        ) {
          if (state.mode === "simulation" && state.consumed.includes(u.id))
            throw new Error("Cet audio a déjà été joué.");
          state.phase = u.plan.preview ? "preview" : "audio";
          state.phaseDeadline =
            now + (u.plan.preview || u.audio!.duration) * 1000;
          if (state.phase === "audio") state.consumed.push(u.id);
        }
        if (b.action === "audio-ended" && state.phase === "audio") {
          // Measured asset duration determines the earliest valid end.
          if (state.phaseDeadline && now < state.phaseDeadline - 1500)
            throw new Error("L'audio n'est pas encore terminé.");
          if (state.phaseDeadline && now > state.phaseDeadline + 10000) {
            state.interrupted = true;
            finish = true;
          }
          state.phase = "response";
          state.phaseDeadline =
            state.mode === "simulation" ? now + u.plan.response * 1000 : null;
        }
        if (b.action === "advance") {
          if (state.phase === "prep") {
            state.phase = "speaking";
            state.phaseDeadline =
              state.mode === "simulation" ? now + u.plan.seconds * 1000 : null;
          } else if (c.skill === "listening" && state.phase !== "response")
            throw new Error("Écoutez l'audio avant de continuer.");
          else advance();
        }
        if (b.action === "navigate") {
          if (
            c.skill !== "writing" ||
            c.exam !== "tcf" ||
            b.target === undefined ||
            b.target >= units.length
          )
            throw new Error("Navigation indisponible pour cette épreuve.");
          state.index = b.target;
          Object.assign(
            state,
            phaseFor(c, units[state.index], state.mode, now),
          );
        }
        changed = true;
      }
      if (
        state.phaseDeadline !== null &&
        now >= state.phaseDeadline &&
        !finish
      ) {
        if (state.phase === "preview") {
          state.phase = "audio";
          state.phaseDeadline = now + u.audio!.duration * 1000;
          state.consumed.push(u.id);
        } else if (state.phase === "prep") {
          state.phase = "speaking";
          state.phaseDeadline = now + u.plan.seconds * 1000;
        } else if (state.phase === "audio") {
          // Playback confirmation is required. A lost page/device cannot silently
          // become a successful once-only playback after the measured end.
          if (now > state.phaseDeadline + 10000) {
            state.interrupted = true;
            finish = true;
          }
        } else if (
          state.phase === "response" ||
          state.phase === "speaking" ||
          state.phase === "writing"
        )
          advance();
        changed = true;
      }
      if (expired) {
        finish = true;
        changed = true;
      }
      if (finish) {
        state.completedDurationSeconds =
          state.mode === "practice" && state.activePracticeSeconds !== undefined
            ? state.activePracticeSeconds
            : Math.floor(
                (Math.min(now, state.deadlineAt ?? now) - state.startedAt) /
                  1000,
              );
        state.phase = "finished";
        state.phaseDeadline = null;
        if (c.skill === "listening")
          state.result = markListening(c, units, state);
      }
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
    return Response.json({
      sessionId: attempt.id,
      state,
      serverNow: now,
      review: state.phase === "finished" ? publicUnits(units, true) : undefined,
      practiceCorrections:
        c.skill === "listening" &&
        state.mode === "practice" &&
        state.phase !== "finished"
          ? units.flatMap((unit, index) =>
              index < state.index ||
              (index === state.index && state.phase === "response")
                ? unit.questions
                    .filter(
                      (question) => state.answers[question.id] !== undefined,
                    )
                    .map((question) => ({
                      id: question.id,
                      answer: question.answer,
                      evidence: question.evidence,
                      explanation: question.explanation,
                      distractors: question.distractors,
                    }))
                : [],
            )
          : undefined,
    });
  } catch (e) {
    return failure(e);
  }
}
