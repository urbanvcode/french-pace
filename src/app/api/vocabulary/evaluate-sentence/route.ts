// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";

const errorItemSchema = z.object({
  original: z.string().trim(),
  corrected: z.string().trim(),
  type: z.enum([
    "conjugaison",
    "grammaire",
    "orthographe",
    "accord",
    "preposition",
    "vocabulaire",
    "syntaxe",
    "registre",
  ]),
  explanation: z.string().trim(),
  rule: z.string().trim().optional(),
  example: z.string().trim().optional(),
});

const evaluationSchema = z.object({
  valid: z.boolean().default(true),
  score: z.number().min(1).max(5),
  cefrEstimated: z.string().trim().default("B1"),
  verdict: z.string().trim(),
  wordUsageStatus: z.enum(["parfait", "acceptable", "incorrect"]),
  wordUsageFeedback: z.string().trim(),
  summaryFeedback: z.string().trim(),
  breakdown: z
    .object({
      grammarScore: z.number().min(1).max(5),
      vocabularyScore: z.number().min(1).max(5),
      naturalnessScore: z.number().min(1).max(5),
    })
    .optional(),
  errors: z.array(errorItemSchema).default([]),
  correctedSentence: z.string().trim(),
  nativeAlternative: z.string().trim(),
  nativeAlternativeWhy: z.string().trim().optional(),
  grammarRuleTip: z.string().trim().optional(),
});

async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        word: z.string().trim().min(1).max(100),
        sentence: z.string().trim().min(2).max(400),
        level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]).default("B1"),
        provider: z.enum(providers).default("gemini"),
      })
      .parse(await jsonBody(req));

    const prompt = `Tu es un professeur de français langue étrangère (FLE) expert, chaleureux, bienveillant et extrêmement pédagogue.
L'apprenant s'entraîne à intégrer le mot cible suivant dans une phrase : ${JSON.stringify(b.word)}.
Son niveau visé est : ${b.level}.
Voici la phrase soumise par l'apprenant : ${JSON.stringify(b.sentence)}.

Fournis une analyse pédagogique remarquable, structurée et motivante :
1. **Emploi du mot cible** :
   - Détermine si le mot ${JSON.stringify(b.word)} a été utilisé dans le bon sens, avec les bonnes prépositions et le bon registre (wordUsageStatus: "parfait" | "acceptable" | "incorrect").
   - Explique pourquoi dans wordUsageFeedback avec encouragement.
2. **Identification minutieuse de chaque erreur** (errors) :
   - original : le fragment exact de la phrase de l'élève (ex: "je vu", "departs", "dans la gare")
   - corrected : la forme correcte correspondante (ex: "j'ai vu", "départs", "à la gare")
   - type : "conjugaison" | "grammaire" | "orthographe" | "accord" | "preposition" | "vocabulaire" | "syntaxe" | "registre"
   - explanation : explication pédagogique limpide en français accessible
   - rule : la règle clé à mémoriser (courte et percutante, ex: "Passé composé de 'voir' = auxiliaire 'avoir' + vu")
   - example : un exemple court et naturel (ex: "Hier, j'ai vu un beau film.")
3. **Version corrigée minimale** (correctedSentence) :
   - Corrige toutes les fautes en restant 100% fidèle à la structure et aux intentions de l'élève.
4. **Variante native idiomatique** (nativeAlternative) :
   - Propose la formulation naturelle, fluide et authentique qu'un locuteur natif dirait dans cette situation.
   - Explique dans nativeAlternativeWhy la nuance ou pourquoi c'est plus naturel (ex: "Les natifs disent plus spontanément 'à la gare' ou 'je me trouve dans le hall...'").
5. **Critères et note** :
   - score : note globale de 1 à 5
   - cefrEstimated : niveau estimé de la phrase ("A1", "A2", "B1", "B2", "C1")
   - verdict : phrase résumée percutante (ex: "Excellente idée ! Quelques ajustements de conjugaison.")
   - breakdown : notes de 1 à 5 pour grammarScore, vocabularyScore, naturalnessScore
   - grammarRuleTip : la leçon d'or globale à retenir de cet exercice

Retourne UNIQUEMENT du JSON valide respectant rigoureusement ce schéma :
{
  "valid": true,
  "score": 3,
  "cefrEstimated": "A2",
  "verdict": "Bonne idée de phrase ! Attention à la conjugaison.",
  "wordUsageStatus": "parfait",
  "wordUsageFeedback": "L'expression 'le hall des départs' est employée exactement dans le bon sens.",
  "summaryFeedback": "Votre phrase est parfaitement compréhensible. Il suffit d'ajuster l'auxiliaire au passé composé et l'accent.",
  "breakdown": {
    "grammarScore": 2,
    "vocabularyScore": 4,
    "naturalnessScore": 3
  },
  "errors": [
    {
      "original": "je vu",
      "corrected": "j'ai vu",
      "type": "conjugaison",
      "explanation": "Au passé composé, le verbe 'voir' a besoin de l'auxiliaire 'avoir' : j'ai vu.",
      "rule": "Passé composé de voir = avoir + participe passé 'vu'.",
      "example": "J'ai vu une belle exposition ce matin."
    }
  ],
  "correctedSentence": "J'ai vu le hall des départs dans la gare.",
  "nativeAlternative": "Je me suis rendu dans le hall des départs de la gare.",
  "nativeAlternativeWhy": "L'emploi du verbe 'se rendre' et de la préposition 'de la gare' rend la phrase plus élégante et idiomatique.",
  "grammarRuleTip": "N'oubliez pas que le participe passé seul n'indique pas le passé composé : il faut toujours l'auxiliaire 'avoir' ou 'être'."
}`;

    const raw = await generate(b.provider, prompt, {
      feature: "word-sentence-check",
      task: "writing-correction",
    });
    const parsed = evaluationSchema.parse(parseJson(raw));
    return Response.json(parsed);
  } catch (err) {
    return failure(err);
  }
}

export const POST = withAIQueue("Vocabulaire", queuedPOST);
