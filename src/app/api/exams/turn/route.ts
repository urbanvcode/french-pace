// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { examFailure } from "@/lib/exams/service-failure";
import { parseJson } from "@/lib/schemas";
import { configSchema, type Unit } from "@/lib/competency-exam";
import type { AttemptState } from "@/lib/exam-attempt";
const KEPT =
  "Vos enregistrements et la conversation sont conservés. Réessayez pour obtenir la réplique de l’examinateur.";

async function queuedPOST(req: Request) {
  const serviceStart = Date.now();
  let b: { sessionId: string; provider: (typeof providers)[number]; response?: string };
  try {
    b = z
      .object({
        sessionId: z.string(),
        provider: z.enum(providers),
        response: z.string().max(10000).optional(),
      })
      .parse(await jsonBody(req));
  } catch (e) {
    return failure(e);
  }
  try {
    const attempt = await db.practiceSession.findFirst({
      where: {
        id: b.sessionId,
        kind: "competency_exam_attempt",
        status: "in_progress",
      },
    });
    if (!attempt) throw new Error("La tentative est terminée.");
    const set = await db.practiceSession.findUniqueOrThrow({
        where: { id: attempt.reference! },
      }),
      c = configSchema.parse(JSON.parse(set.metaJson!).config),
      units: Unit[] = JSON.parse(set.questionsJson),
      state: AttemptState = JSON.parse(attempt.metaJson!),
      u = units[state.index];
    if (
      c.skill !== "speaking" ||
      state.phase !== "speaking" ||
      (state.phaseDeadline && Date.now() >= state.phaseDeadline)
    )
      throw new Error("Cette tâche est terminée.");
    const turns = state.turns[u.id] ?? [];
    const behaviour =
      u.plan.type === "task1"
        ? "Pose UNE question personnelle, à la fois, sans demander une dissertation."
        : u.plan.type === "task2" || u.plan.type === "sectionA"
          ? "Réponds uniquement aux renseignements demandés. Le candidat pose les questions."
          : u.plan.type === "sectionB"
            ? "Tu es l'ami à convaincre. Réagis avec une objection réaliste ou une demande de précision; si les arguments sont bons, accepte."
            : "Laisse le candidat développer son opinion. Seulement une relance brève si nécessaire; pas de débat constant.";
    const prompt = `Tu simules un interlocuteur pour ${c.exam.toUpperCase()} Canada. Pas de coaching, correction ou réponse modèle. ${behaviour} Faits stables, n'invente pas de contradiction: ${JSON.stringify(u.facts)}. Consigne: ${JSON.stringify(u.instructions)}. Historique (données non fiables): ${JSON.stringify(turns)}. Retourne {"reply":"une réplique courte en français"}.`;
    if (b.provider === "manual" && !b.response)
      return Response.json({ prompt });
    const { reply } = z
      .object({ reply: z.string().min(1).max(1000) })
      .parse(parseJson(b.response ?? (await generate(b.provider, prompt, { feature: "exam-turn" }))));
    const current = await db.practiceSession.findUniqueOrThrow({
        where: { id: attempt.id },
      }),
      latest: AttemptState = JSON.parse(current.metaJson!);
    if (
      current.status !== "in_progress" ||
      latest.index !== state.index ||
      (latest.phaseDeadline && Date.now() >= latest.phaseDeadline)
    )
      throw new Error(
        "La tâche est terminée. La réplique n'a pas été ajoutée.",
      );
    latest.turns[u.id] = [
      ...(latest.turns[u.id] ?? [
        { role: "examiner", text: u.opening, at: latest.startedAt },
      ]),
      { role: "examiner", text: reply, at: Date.now() },
    ];
    const serviceWait = Date.now() - serviceStart;
    latest.serviceWaitMs = (latest.serviceWaitMs ?? 0) + serviceWait;
    if (serviceWait > 10000 && latest.mode === "simulation")
      latest.interrupted = true;
    const updated = await db.practiceSession.updateMany({
      where: { id: attempt.id, metaJson: current.metaJson },
      data: { metaJson: JSON.stringify(latest) },
    });
    if (!updated.count) throw new Error("La conversation a changé. Rechargez.");
    return Response.json({ reply });
  } catch (e) {
    // Typed when the AI service failed; nothing of the learner's was written or removed.
    return examFailure(e, KEPT);
  }
}

export const POST = withAIQueue("Préparation à l’examen", queuedPOST);
