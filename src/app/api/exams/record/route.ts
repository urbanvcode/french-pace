// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { failure } from "@/lib/http";
import { transcribeWithWorker } from "@/lib/server/asrWorker";
import { examAssetDir } from "@/lib/server/exam-audio";
import type { AttemptState } from "@/lib/exam-attempt";
import { configSchema, type Unit } from "@/lib/competency-exam";
export const maxDuration = 300;
export async function POST(req: Request) {
  const serviceStart = Date.now();
  try {
    const f = await req.formData(),
      id = String(f.get("sessionId") || ""),
      unitId = String(f.get("unitId") || ""),
      file = f.get("file");
    if (
      !(file instanceof File) ||
      !file.size ||
      file.size > 30 * 1024 * 1024 ||
      !file.type.startsWith("audio/webm")
    )
      throw new Error("Enregistrement WebM requis (30 Mo maximum).");
    const attempt = await db.practiceSession.findFirst({
      where: { id, kind: "competency_exam_attempt", status: "in_progress" },
    });
    if (!attempt) throw new Error("La tentative est terminée.");
    const set = await db.practiceSession.findUniqueOrThrow({
        where: { id: attempt.reference! },
      }),
      c = configSchema.parse(JSON.parse(set.metaJson!).config),
      units: Unit[] = JSON.parse(set.questionsJson),
      state: AttemptState = JSON.parse(attempt.metaJson!);
    if (
      c.skill !== "speaking" ||
      units[state.index].id !== unitId ||
      state.phase !== "speaking"
    )
      throw new Error("Ce n'est pas la tâche orale active.");
    if (state.phaseDeadline && serviceStart > state.phaseDeadline + 5000)
      throw new Error("Le temps de cette tâche est écoulé.");
    await mkdir(examAssetDir, { recursive: true });
    const name = `${randomUUID()}.webm`,
      location = path.join(examAssetDir, name),
      url = `/api/exams/assets/${name}`;
    await writeFile(location, Buffer.from(await file.arrayBuffer()));
    state.recordings[unitId] = [
      ...(state.recordings[unitId] ?? []),
      { url, transcript: "", status: "pending" },
    ];
    const saved = await db.practiceSession.updateMany({
      where: { id, metaJson: attempt.metaJson, status: "in_progress" },
      data: { metaJson: JSON.stringify(state) },
    });
    if (!saved.count)
      throw new Error(
        "La tâche a changé pendant l'envoi. Reprenez la session.",
      );
    let transcript = "",
      error = "";
    try {
      const output = await transcribeWithWorker({
        audio: location,
        engine: "nemotron",
        model: "",
        language: "fr-FR",
        latencyMode: "realtime",
        device: "gpu",
      });
      transcript = String(output.transcript ?? output.text ?? "").trim();
      if (output.success === false || !transcript)
        throw new Error(String(output.error || "Transcription vide."));
    } catch (e) {
      error = String(e);
    }
    for (let retry = 0; retry < 4; retry++) {
      const current = await db.practiceSession.findUniqueOrThrow({
          where: { id },
        }),
        latest: AttemptState = JSON.parse(current.metaJson!);
      const recording = latest.recordings[unitId]?.find((r) => r.url === url);
      if (!recording) throw new Error("Enregistrement introuvable.");
      recording.transcript = transcript;
      recording.status = error ? "failed" : "ready";
      const serviceWait = Date.now() - serviceStart;
      latest.serviceWaitMs = (latest.serviceWaitMs ?? 0) + serviceWait;
      if (
        serviceWait > 10000 &&
        latest.mode === "simulation" &&
        latest.index < units.length - 1
      )
        latest.interrupted = true;
      if (transcript)
        latest.turns[unitId] = [
          ...(latest.turns[unitId] ?? [
            {
              role: "examiner",
              text: units.find((u) => u.id === unitId)!.opening,
              at: latest.startedAt,
            },
          ]),
          {
            role: "candidate",
            text: transcript,
            audioUrl: url,
            at: Date.now(),
          },
        ];
      const done = await db.practiceSession.updateMany({
        where: { id, metaJson: current.metaJson },
        data: { metaJson: JSON.stringify(latest) },
      });
      if (done.count)
        return Response.json({ transcript, url, error: error || undefined });
    }
    throw new Error(
      "Audio enregistré, transcription non synchronisée. Rechargez.",
    );
  } catch (e) {
    return failure(e);
  }
}
