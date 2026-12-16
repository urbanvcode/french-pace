// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";

const oralErrorSchema = z.object({
  original: z.string().trim(),
  corrected: z.string().trim(),
  type: z.enum([
    "conjugaison",
    "grammaire",
    "accord",
    "preposition",
    "vocabulaire",
    "syntaxe",
    "registre",
    "liaison_oral",
  ]),
  explanation: z.string().trim(),
  tip: z.string().trim().optional(),
});

const oralEvaluationSchema = z.object({
  cefrEstimated: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  score: z.number().min(1).max(10), // Note sur 10
  verdict: z.string().trim(),
  strengths: z.array(z.string().trim()),
  weaknesses: z.array(z.string().trim()),
  connectorsUsed: z.array(z.string().trim()),
  suggestedConnectors: z.array(z.string().trim()),
  errors: z.array(oralErrorSchema).default([]),
  nativeModelResponse: z.string().trim(),
  pedagogicalAdvice: z.string().trim(),
});

import { db } from "@/lib/db";
import { recordLinkedSubmission } from "@/lib/server/schedule-links";

async function queuedPOST(req: Request) {
  try {
    const body = z
      .object({
        promptId: z.string().optional(),
        taskTitle: z.string().trim().default("Expression libre"),
        taskPrompt: z.string().trim().default(""),
        transcript: z.string().trim().min(5),
        durationSec: z.number().optional().default(0),
        targetLevel: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]).default("B2"),
        provider: z.enum(providers).default("gemini"),
      })
      .parse(await jsonBody(req));

    const prompt = `Tu fournis une évaluation pédagogique du contenu linguistique d'un entraînement TCF ou TEF Canada, jamais une notation officielle.
Tu évalues la prestation orale d'un candidat à partir de sa transcription audio exacte générée par reconnaissance vocale (Nemotron 3.5 ASR).

Contexte de l'épreuve :
- Titre de la tâche : ${JSON.stringify(body.taskTitle)}
- Consigne : ${JSON.stringify(body.taskPrompt)}
- Niveau visé : ${body.targetLevel}
- Durée de parole : ${body.durationSec} secondes

Transcription de la réponse orale du candidat :
"""
${body.transcript}
"""

La transcription et la durée ne permettent pas de juger la prononciation, les pauses, l'aisance réelle, la spontanéité ou la réactivité. N'invente aucune preuve pour ces critères. Le niveau estimé concerne uniquement le langage et le contenu présents dans le texte, pas un niveau oral global certifié.
Fournis un retour formatif, constructif et rigoureux en JSON :
1. cefrEstimated : Niveau réel démontré ("A1", "A2", "B1", "B2", "C1", "C2") selon les critères CECRL (aisance, étendue du vocabulaire, correction grammaticale, cohérence).
2. score : Note globale de 1 à 10.
3. verdict : Bref bilan synthétique de 2 phrases sur la prestation.
4. strengths : 2 à 3 points forts observés dans le texte (arguments, organisation, lexique).
5. weaknesses : 2 à 3 axes d'amélioration prioritaires pour les examens.
6. connectorsUsed : Liste des connecteurs logiques effectivement employés (ex: "en effet", "cependant", "de plus").
7. suggestedConnectors : 3 connecteurs de niveau ${body.targetLevel} qui auraient enrichi l'argumentation.
8. errors : Liste précise des maladresses ou erreurs grammaticales/syntaxiques typiques de l'oral avec leur correction et explication.
9. nativeModelResponse : Un exemple de réponse orale modèle d'environ 4 à 6 phrases, fluide et naturelle, qu'un locuteur natif donnerait pour ce sujet.
10. pedagogicalAdvice : Un conseil stratégique clé pour réussir l'oral du TCF/TEF (gestion du temps, structuration, persuasion).

Réponds UNIQUEMENT par un objet JSON valide conforme aux critères.`;

    const raw = await generate(body.provider, prompt, {
      feature: "speaking-evaluation",
      json: true,
      task: "answer-grading",
    });
    const parsed = oralEvaluationSchema.parse(parseJson(raw));

    const wordCount = body.transcript
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    const wpm =
      body.durationSec > 0
        ? Math.round((wordCount / body.durationSec) * 60)
        : 0;

    let submissionId: string | undefined;
    try {
      const sub = await db.speakingSubmission.create({
        data: {
          promptId: body.promptId || null,
          kind: "guided_lesson",
          transcript: body.transcript,
          durationSec: Math.round(body.durationSec),
          score: parsed.score,
          estimatedCefr: parsed.cefrEstimated,
          wpm,
          feedbackJson: JSON.stringify(parsed),
        },
      });
      submissionId = sub.id;
    } catch (err) {
      console.warn("[Save Speaking Submission Warning]", err);
    }
    const scheduled =
      submissionId && body.promptId
        ? await recordLinkedSubmission("speaking", body.promptId, submissionId)
        : null;

    return Response.json({ success: true, evaluation: parsed, submissionId, scheduled });
  } catch (error) {
    console.error("[Oral Evaluation Error]", error);
    return failure(error);
  }
}

export const POST = withAIQueue("Expression orale", queuedPOST);
