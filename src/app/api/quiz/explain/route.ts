// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";

export const runtime = "nodejs";

const explainSchema = z.object({
  distractorTrap: z.string(),
  keySignal: z.string(),
  examTip: z.string(),
  detailedExplanation: z.string(),
});

async function queuedPOST(req: Request) {
  try {
    const body = z
      .object({
        questionFrench: z.string(),
        chosenOption: z.enum(["A", "B", "C", "D"]),
        chosenText: z.string(),
        correctOption: z.enum(["A", "B", "C", "D"]),
        correctText: z.string(),
        evidence: z.string().default(""),
        explanation: z.string().default(""),
        provider: z.enum(providers).default("manual"),
      })
      .parse(await jsonBody(req));

    // Fallback heuristic explanation if manual or LLM fails
    const buildFallback = () => {
      const trap = `L'option ${body.chosenOption} (« ${body.chosenText} ») est un distractor classique de compréhension. Elle repose souvent sur une surinterprétation, une inversion chronologique ou l'emploi d'un mot présent dans le passage mais avec un sens ou un sujet différent.`;
      const signal = body.evidence
        ? `Le texte source indique précisément : « ${body.evidence} », ce qui valide directement l'option ${body.correctOption}.`
        : `L'indice déterminant se trouve dans la formulation exacte du passage qui ne permet pas d'extrapoler au-delà des faits énoncés.`;
      const tip = `Au TCF / TEF Canada, bannissez les extrapolations : si une affirmation n'est pas explicitement confirmée par les mots ou les connecteurs du document, elle est considérée comme fausse même si elle semble logique dans la vie réelle.`;
      const detailed = `${trap}\n\n${signal}\n\n${tip}`;
      return {
        distractorTrap: trap,
        keySignal: signal,
        examTip: tip,
        detailedExplanation: detailed,
      };
    };

    if (body.provider === "manual") {
      return Response.json(buildFallback());
    }

    const prompt = `Tu es un professeur de français examinateur expert pour le TCF Canada et le TEF Canada.
Un candidat s'entraîne sur un QCM de compréhension et a commis une erreur.

Question : "${body.questionFrench}"
Choix du candidat (erroné) : Option ${body.chosenOption} : "${body.chosenText}"
Bonne réponse : Option ${body.correctOption} : "${body.correctText}"
Preuve textuelle : "${body.evidence}"
Raison fondamentale : "${body.explanation}"

Analyse avec pédagogie pourquoi l'option choisie était un piège et pourquoi la bonne réponse est incontestable.
Réponds UNIQUEMENT sous forme d'un objet JSON strict respectant ce format :
{
  "distractorTrap": "Pourquoi l'option choisie est trompeuse (1 à 2 phrases)",
  "keySignal": "L'indice textuel, connecteur ou repère clé à repérer (1 à 2 phrases)",
  "examTip": "Conseil réflexe TCF/TEF pour éviter ce type de piège à l'avenir (1 phrase)",
  "detailedExplanation": "Synthèse pédagogique claire et concise (3 à 4 phrases)"
}`;

    try {
      const response = await generate(body.provider, prompt, { feature: "quiz-explain" });
      const parsed = explainSchema.safeParse(parseJson(response));
      if (parsed.success) {
        return Response.json(parsed.data);
      }
    } catch {
      // LLM failure, fallback gracefully
    }

    return Response.json(buildFallback());
  } catch (e) {
    return failure(e);
  }
}

export const POST = withAIQueue("Quiz", queuedPOST);
