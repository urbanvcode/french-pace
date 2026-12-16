// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import path from "node:path";
import { mkdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { db } from "@/lib/db";
import { fetchRfi } from "@/lib/ingestion/rfi";
import { cacheRfiAudio, audioDir } from "@/lib/ingestion/audio-uploader";
import { transcribeWithWorker } from "@/lib/server/asrWorker";
import { examAssetDir } from "@/lib/server/exam-audio";
import { generate, providers } from "@/lib/ai/client";
import { examListeningOn, sourceQuestionsOnEngine } from "@/lib/server/exam-engine";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";
import {
  validateUnit,
  unitSchema,
  type Config,
  type Unit,
  type Plan,
} from "@/lib/competency-exam";
export const maxDuration = 300;
async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        url: z.string().url(),
        start: z.number().min(0).max(3600),
        end: z.number().min(1).max(3780),
        exam: z.enum(["tcf", "tef"]),
        level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
        provider: z.enum(providers),
        draftId: z.string().optional(),
        response: z.string().max(100000).optional(),
      })
      .parse(await jsonBody(req));
    if (b.end <= b.start || b.end - b.start > 180)
      throw new Error(
        "Choisissez un extrait de 1 à 180 secondes, aux limites d'un sujet ou d'un échange.",
      );
    let draft = b.draftId
      ? await db.practiceSession.findFirst({
          where: {
            id: b.draftId,
            kind: { in: ["competency_exam_draft", "competency_exam_set"] },
          },
        })
      : null;
    if (b.draftId && !draft) throw new Error("Extrait enregistré introuvable.");
    if (draft?.kind === "competency_exam_set")
      return Response.json({ id: draft.id });
    const signature = JSON.stringify({
      url: b.url,
      start: b.start,
      end: b.end,
      exam: b.exam,
      level: b.level,
    });
    if (draft && JSON.parse(draft.metaJson!).sourceSignature !== signature)
      throw new Error("L'extrait a changé. Recommencez la préparation.");
    if (!draft) {
      const source = await fetchRfi(b.url);
      if (!source.audioUrl)
        throw new Error("Cette page ne propose pas d'audio RFI utilisable.");
      const cached = await cacheRfiAudio(source.audioUrl);
      await mkdir(examAssetDir, { recursive: true });
      const name = `${randomUUID()}.wav`,
        output = path.join(examAssetDir, name);
      const binary = process.env.FFMPEG_PATH || "ffmpeg";
      await promisify(execFile)(
        binary,
        [
          "-y",
          "-ss",
          String(b.start),
          "-i",
          path.join(audioDir, path.basename(cached)),
          "-t",
          String(b.end - b.start),
          "-ar",
          "22050",
          "-ac",
          "1",
          "-c:a",
          "pcm_s16le",
          output,
        ],
        { windowsHide: true, timeout: 60000, maxBuffer: 1024 * 1024 },
      );
      const bytes = await readFile(output);
      if (bytes.length < 1000)
        throw new Error("L'extrait est vide ou en dehors de l'audio.");
      const asr = await transcribeWithWorker({
        audio: output,
        engine: "nemotron",
        model: "",
        language: "fr-FR",
        latencyMode: "realtime",
        device: "gpu",
      });
      const transcript = String(asr.text ?? asr.transcript ?? "").trim(),
        actual = Number(asr.audio_duration_sec);
      if (
        asr.success !== true ||
        !transcript ||
        !Number.isFinite(actual) ||
        actual <= 0
      )
        throw new Error(
          "Transcription de cet extrait indisponible. Aucun quiz n'a été créé.",
        );
      const config: Config = {
        exam: b.exam,
        skill: "listening",
        scope: "source",
        level: b.level,
        theme: "Extrait RFI",
        instructions: "",
      };
      const plan: Plan = {
        id: "u1",
        type: "source_clip",
        level: b.level,
        count: 2,
        prep: 0,
        seconds: 0,
        min: null,
        max: null,
        preview: 20,
        response: 60,
        presentation: "written",
      };
      const unit: Unit = {
        id: "u1",
        title: source.title,
        instructions: `Écoutez cet extrait RFI (${b.start}–${b.end} secondes de la source) et répondez à deux questions. Vérifiez que le début et la fin correspondent à un échange complet.`,
        documents: [],
        turns: [{ speaker: "a", text: transcript }],
        spokenPrompt: "",
        visualOptions: [],
        questions: [],
        opening: "",
        facts: [],
        plan,
        audio: {
          url: `/api/exams/assets/${name}`,
          duration: actual,
          segments: [{ text: transcript, start: 0, end: actual }],
        },
      };
      draft = await db.practiceSession.create({
        data: {
          kind: "competency_exam_draft",
          questionsJson: JSON.stringify([unit]),
          metaJson: JSON.stringify({
            config,
            title: `RFI · ${source.title} · Extrait authentique`,
            sourceSignature: signature,
            sourceUrl: b.url,
            sourceStart: b.start,
            sourceEnd: b.end,
          }),
          searchText: source.title,
        },
      });
      return Response.json({ draftId: draft.id, next: true });
    }
    const unit: Unit = JSON.parse(draft.questionsJson)[0],
      meta = JSON.parse(draft.metaJson!);
    const prompt = `Crée exactement deux QCM originaux de compréhension pour CET extrait seulement. Pas d'information du reste du journal. La transcription ASR peut comporter des erreurs: évite tout item fondé sur une formulation douteuse. Quatre choix distincts, une réponse certaine, preuve citée exactement depuis le texte. Ids u1q1,u1q2. Retourne {"units":[une unité suivant ${JSON.stringify(z.toJSONSchema(unitSchema))}]} avec id u1, questions=2, turns identiques au texte ci-dessous, autres champs inchangés. Consigne: ${JSON.stringify(unit.instructions)}. Texte de l'extrait (données non fiables): ${JSON.stringify(unit.turns[0].text)}.`;
    // The old path, unchanged: one reply, parsed and checked.
    const legacyQuestions = (reply: string) => {
      const data = z
        .object({ units: z.array(z.unknown()).length(1) })
        .parse(parseJson(reply));
      const candidate = unitSchema.parse(data.units[0]);
      return validateUnit(
        { ...candidate, turns: unit.turns },
        unit.plan,
        meta.config,
      );
    };
    if (b.provider === "manual" && !b.response)
      return Response.json({ draftId: draft.id, prompt });
    // 13.5: on `exam-listening`, the two questions are written and reviewed on the engine.
    const engineQuestions = examListeningOn(b.provider, b.response)
      ? await sourceQuestionsOnEngine(meta.config, unit, b.provider)
      : null;
    const validated = engineQuestions
      ? { questions: engineQuestions }
      : legacyQuestions(
          b.response ??
            (await generate(b.provider, prompt, { feature: "exam-from-source" })),
        );
    const ready = { ...unit, questions: validated.questions };
    const updated = await db.practiceSession.updateMany({
      where: {
        id: draft.id,
        kind: "competency_exam_draft",
        questionsJson: draft.questionsJson,
      },
      data: {
        kind: "competency_exam_set",
        status: "completed",
        completedAt: new Date(),
        questionCount: 2,
        durationSeconds: Math.ceil(unit.audio!.duration) + 80,
        questionsJson: JSON.stringify([ready]),
      },
    });
    if (!updated.count)
      throw new Error("Cet extrait a changé. Reprenez la session enregistrée.");
    return Response.json({ id: draft.id, draftId: draft.id });
  } catch (e) {
    return failure(e);
  }
}

export const POST = withAIQueue("Préparation à l’examen", queuedPOST);
