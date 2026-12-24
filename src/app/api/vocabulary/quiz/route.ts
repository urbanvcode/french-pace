// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { PLAIN_LANGUAGE_QUESTIONS } from "@/lib/quiz/plain-questions";
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";
import { wordQuizFrom } from "@/lib/quiz/generator-adapters";
import { practiceOnEngine, quizEngineOn, wordReferenceFor } from "@/lib/server/quiz-engine";

const quizSchema = z.object({
  questionType: z.enum([
    "phrase_completion",
    "collocation",
    "preposition_choice",
    "best_reply",
    "register_choice",
    "paraphrase_choice",
    "error_detection",
  ]),
  question: z.string().trim().min(5),
  options: z.array(z.string().trim()).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().trim().min(5),
});

async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        word: z.string().trim().min(1).max(100),
        level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]).default("B1"),
        provider: z.enum(providers).default("gemini"),
        previousQuestion: z.string().max(300).optional(),
      })
      .parse(await jsonBody(req));

    // On the engine the question is checked and read by the AI review (6.8).
    if (quizEngineOn(b.provider)) {
      const made = await practiceOnEngine(
        {
          flavor: "word-quiz",
          level: b.level,
          count: 1,
          targets: [{ id: "word", kind: "word", title: b.word, reference: await wordReferenceFor(b.word) }],
          avoid: b.previousQuestion ? [b.previousQuestion] : [],
        },
        b.provider,
      );
      return Response.json({ quiz: wordQuizFrom(made.items[0]) });
    }

    const prompt = `Tu es un professeur de français niveau CECR ${b.level}.
Génère une question de quiz contextuel dynamique et originale pour évaluer l'usage du mot ou de l'expression : ${JSON.stringify(b.word)}. Choisis un questionType parmi phrase_completion, collocation, preposition_choice, best_reply, register_choice, paraphrase_choice et error_detection. Fais varier le type par rapport à cette question précédente : ${JSON.stringify(b.previousQuestion ?? "aucune")}.
${b.previousQuestion ? `Évite de répéter cette question précédente : ${JSON.stringify(b.previousQuestion)}.` : ""}

Règles :
1. Le français reste au centre : utilise une situation réaliste où l'apprenant choisit la phrase, la réponse ou la préposition qui convient. N'écris pas une question de traduction directe du type « Que signifie ce mot ? ».
2. Fournis exactement 4 options de réponse plausibles et distinctes.
3. Une seule réponse est correcte (correctIndex entre 0 et 3).
4. Fournis une explication claire et bienveillante en français expliquant pourquoi la bonne réponse convient et pourquoi les distracteurs sont des pièges.
5. Tout le contenu (question, options, explication) doit être en français.
6. ${PLAIN_LANGUAGE_QUESTIONS}

Retourne UNIQUEMENT du JSON valide au format :
{
  "questionType": "phrase_completion|collocation|preposition_choice|best_reply|register_choice|paraphrase_choice|error_detection",
  "question": "string",
  "options": ["choix A", "choix B", "choix C", "choix D"],
  "correctIndex": 0,
  "explanation": "string"
}`;

    const raw = await generate(b.provider, prompt, { feature: "vocabulary-quiz", task: "study-content" });
    const parsed = quizSchema.parse(parseJson(raw));
    return Response.json({ quiz: parsed });
  } catch (err) {
    return failure(err);
  }
}

export const POST = withAIQueue("Quiz de vocabulaire", queuedPOST);
