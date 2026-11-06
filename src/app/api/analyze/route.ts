import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { analysisPrompt } from "@/lib/ai/prompts";
import { parseJson } from "@/lib/schemas";
import {
  alignAnalysisToSource,
  alignQuizEvidence,
  analysisSchema,
  normalizeAnalysisInput,
} from "@/lib/schemas";
import { saveAnalysis, saveAnalysisByParts } from "@/lib/lessons";
import { engineFor } from "@/lib/generation/flags";
import { failure, jsonBody } from "@/lib/http";
export const runtime = "nodejs";
async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        lessonId: z.string(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(1_500_000).optional(),
        targetQuestionCount: z.number().int().min(3).max(30).optional(),
        exam: z.enum(["tcf", "tef", "general"]).default("general"),
      })
      .parse(await jsonBody(req));
    const lesson = await db.lesson.findUniqueOrThrow({
      where: { id: b.lessonId },
      include: { sentences: { orderBy: { orderIndex: "asc" } } },
    });
    if (!lesson.rawText)
      throw new Error("Add or transcribe the audio transcript first.");
    let prompt = analysisPrompt(
      lesson.rawText,
      lesson.cefrLevel,
      lesson.timingSource,
      lesson.primarySkill as "listening" | "reading" | "writing",
      b.targetQuestionCount,
      b.exam,
    );
    if (lesson.sentences.length)
      prompt +=
        "\nPreserve these segment boundaries exactly: " +
        JSON.stringify(
          lesson.sentences.map((s) => ({
            frenchText: s.frenchText,
            startTimeMs: s.startTimeMs,
            endTimeMs: s.endTimeMs,
          })),
        );
    if (b.provider === "manual" && !b.response)
      return Response.json({ prompt });
    const response =
      b.response ??
      (await generate(b.provider, prompt, { feature: "link-analysis", task: "study-content" }));
    let candidate: unknown;
    let jsonError: unknown;
    try {
      candidate = normalizeAnalysisInput(parseJson(response));
    } catch (error) {
      jsonError = error;
      if (b.provider === "manual")
        throw new Error(
          "La réponse fournie n’est pas un JSON valide. Copiez la réponse JSON complète générée à partir de la consigne.",
        );
    }
    // With link-lesson on v2 a bad part fails alone; on legacy the whole analysis does.
    const byParts = engineFor("link-lesson") === "v2";
    let parsed = analysisSchema.safeParse(candidate);
    if (!parsed.success && b.provider !== "manual") {
      const repairPrompt = `Répare cette analyse de leçon. Retourne uniquement le JSON complet conforme au schéma. Ne change jamais le texte source ni les limites des segments. Chaque question exige quatre options, un targetSkill parmi main_idea, detail, inference, tone_opinion, author_purpose, paraphrase, reference, sequence ou claim_evidence, une citation exacte dans evidence et quatre distractorNotes. Erreur JSON éventuelle : ${String(jsonError ?? "aucune")}. Erreurs de schéma : ${JSON.stringify(parsed.error.issues)}\nConsigne initiale (y compris le format d’examen) : ${prompt}\nSchéma : ${JSON.stringify(z.toJSONSchema(analysisSchema))}\nTexte source : ${JSON.stringify(lesson.rawText)}\nRéponse à réparer : ${JSON.stringify(candidate ?? response)}`;
      try {
        candidate = normalizeAnalysisInput(
          parseJson(
            await generate(b.provider, repairPrompt, { feature: "link-analysis", task: "study-content" }),
          ),
        );
        parsed = analysisSchema.safeParse(candidate);
      } catch {
        if (!byParts || !candidate)
          throw new Error(
            "La réponse de l’IA n’était pas exploitable, même après une tentative de réparation. Relancez la création ; la source importée est conservée.",
          );
      }
    }
    if (byParts) {
      const saved = await saveAnalysisByParts(b.lessonId, parsed.success ? parsed.data : candidate);
      if (saved.status === "pending")
        throw new Error(
          "L’analyse générée était incomplète. Relancez la création ; la source importée est conservée.",
        );
      return Response.json(saved);
    }
    if (!parsed.success)
      throw new Error(
        "L’analyse générée était incomplète. Relancez la création ; la source importée est conservée.",
      );
    const sourceSegments = lesson.sentences.length
      ? lesson.sentences.map((sentence) => ({
          frenchText: sentence.frenchText,
          startTimeMs: sentence.startTimeMs,
          endTimeMs: sentence.endTimeMs,
        }))
      : lesson.rawText
          .split(/\n\s*\n+/)
          .filter(Boolean)
          .map((frenchText) => ({ frenchText }));
    const aligned = analysisSchema.parse(
      alignQuizEvidence(
        alignAnalysisToSource(parsed.data, sourceSegments),
        lesson.rawText,
      ),
    );
    return Response.json(await saveAnalysis(b.lessonId, aligned));
  } catch (e) {
    return failure(e);
  }
}

export const POST = withAIQueue("Analyse de leçon", queuedPOST);
