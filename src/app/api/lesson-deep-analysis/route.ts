// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { parseJson } from "@/lib/schemas";
import { failure, jsonBody } from "@/lib/http";
import { COMMON_FRENCH_CONNECTORS, normalizeForSearch } from "@/lib/connectors";

export const runtime = "nodejs";

const deepAnalysisSchema = z.object({
  theme: z.string(),
  summary: z.string(),
  targetCefr: z.string().default("B2"),
  progression: z.array(
    z.object({
      step: z.string(),
      title: z.string(),
      explanation: z.string(),
      quote: z.string().optional(),
    }),
  ),
  connectors: z.array(
    z.object({
      connector: z.string(),
      category: z.string(),
      role: z.string(),
      quote: z.string(),
    }),
  ),
  grammarPoints: z.array(
    z.object({
      structure: z.string(),
      formula: z.string().optional(),
      explanation: z.string(),
      exampleFromText: z.string(),
    }),
  ),
  keyVocabulary: z.array(
    z.object({
      word: z.string(),
      pos: z.string().optional(),
      definition: z.string(),
      context: z.string(),
      cefrLevel: z.string().optional(),
    }),
  ),
  trapsAndNuances: z.array(
    z.object({
      type: z.enum(["acoustic", "lexical", "grammar", "distractor"]),
      title: z.string(),
      warning: z.string(),
      remedy: z.string(),
    }),
  ),
  examTip: z.string(),
});

export type DeepAnalysisResult = z.infer<typeof deepAnalysisSchema>;

/**
 * Builds a heuristic, rule-based fallback analysis in French if LLM is unavailable.
 */
function buildHeuristicAnalysis(
  rawText: string,
  level: string,
  skill: "listening" | "reading",
  title?: string,
): DeepAnalysisResult {
  const sentences = rawText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);

  // Find connectors in text
  const matchedConnectors: DeepAnalysisResult["connectors"] = [];
  for (const def of COMMON_FRENCH_CONNECTORS) {
    const norm = normalizeForSearch(def.connector);
    for (const sent of sentences) {
      if (normalizeForSearch(sent).includes(norm)) {
        matchedConnectors.push({
          connector: def.connector,
          category: def.category,
          role: def.explanation,
          quote: sent.length > 120 ? sent.slice(0, 117) + "…" : sent,
        });
        break;
      }
    }
    if (matchedConnectors.length >= 5) break;
  }

  // Segment text into logical progression
  const total = sentences.length;
  const progression: DeepAnalysisResult["progression"] = [];
  if (total > 0) {
    progression.push({
      step: "1. Introduction",
      title: "Accroche & Contexte",
      explanation:
        "Présente le sujet général et pose le cadre thématique du document.",
      quote: sentences[0] || "",
    });
  }
  if (total > 2) {
    progression.push({
      step: "2. Développement",
      title: "Faits & Enjeux",
      explanation:
        "Apporte des données factuelles, des témoignages ou des perspectives d'analyse.",
      quote: sentences[Math.floor(total / 2)] || "",
    });
  }
  if (total > 3) {
    progression.push({
      step: "3. Conclusion / Perspectives",
      title: "Aboutissement & Ouverture",
      explanation:
        "Résume les conséquences ou ouvre vers l'évolution future de la situation.",
      quote: sentences[total - 1] || "",
    });
  }

  return {
    theme: title || "Actualité et société francophone",
    summary:
      sentences.slice(0, 2).join(" ") ||
      "Document informatif traitant d'un sujet de société avec des enjeux contemporains.",
    targetCefr: level || "B2",
    progression,
    connectors:
      matchedConnectors.length > 0
        ? matchedConnectors
        : [
            {
              connector: "en effet",
              category: "cause",
              role: "Confirme et développe l'argument énoncé.",
              quote: sentences[0] || "",
            },
          ],
    grammarPoints: [
      {
        structure: "Passé composé vs Imparfait",
        formula:
          "Auxiliaire + Participe passé / Radical + terminaisons imparfait",
        explanation:
          "Le texte articule les actions ponctuelles terminées (faits marquants) et les descriptions de fond ou situations continues.",
        exampleFromText: sentences[0] || "Exemple tiré du texte",
      },
      {
        structure: "Pronoms relatifs et subordonnées",
        formula: "qui / que / dont / où + verbe conjugué",
        explanation:
          "Permet d'enchâsser des précisions descriptives sans alourdir le rythme de la phrase.",
        exampleFromText:
          sentences.find((s) => /\b(qui|que|dont|où)\b/i.test(s)) ||
          sentences[1] ||
          "",
      },
    ],
    keyVocabulary: [
      {
        word: "enjeu",
        pos: "nom masculin",
        definition:
          "Ce que l'on peut gagner ou perdre dans une action entreprise.",
        context: "Crucial pour comprendre la portée des débats.",
        cefrLevel: level || "B2",
      },
      {
        word: "mesure",
        pos: "nom féminin",
        definition: "Disposition prise pour atteindre un objectif déterminé.",
        context: "Fréquent dans les contextes politiques et sociaux.",
        cefrLevel: "B1",
      },
      {
        word: "souligner",
        pos: "verbe",
        definition: "Mettre en évidence ou insister sur un point particulier.",
        context: "Verbe introducteur de discours analytique.",
        cefrLevel: "B2",
      },
    ],
    trapsAndNuances: [
      {
        type: skill === "listening" ? "acoustic" : "lexical",
        title:
          skill === "listening"
            ? "Liaisons et enchaînements rapides à l'oral"
            : "Nuances de registre et faux-amis",
        warning:
          skill === "listening"
            ? "Attention aux liaisons obligatoires (ex: 'les_hommes', 'un_accord') et aux élisions familières qui peuvent masquer la racine des mots."
            : "Attention aux termes polysémiques dont le sens dépend étroitement du champ lexical environnant.",
        remedy:
          "Prenez appui sur les connecteurs logiques pour anticiper si l'interlocuteur ajoute un argument, s'oppose ou conclut.",
      },
      {
        type: "distractor",
        title: "Piège fréquent des questions de compréhension TCF/TEF",
        warning:
          "Ne confondez pas une information mentionnée en passant comme contre-exemple avec la thèse soutenue par l'auteur.",
        remedy:
          "Vérifiez toujours le verbe d'opinion (démentir, soutenir, regretter, saluer) pour identifier la véritable intention.",
      },
    ],
    examTip:
      skill === "listening"
        ? "En compréhension orale TCF/TEF, focalisez-vous d'abord sur le 'qui', 'quoi', 'pourquoi' dès la première écoute. Utilisez les connecteurs logiques pour cartographier le plan du discours sans chercher à traduire mot à mot."
        : "En compréhension écrite TCF/TEF, repérez les connecteurs d'opposition (en revanche, toutefois) et de cause : ils désignent presque systématiquement les réponses aux questions d'inférence et d'opinion.",
  };
}

async function queuedPOST(req: Request) {
  try {
    const body = z
      .object({
        lessonId: z.string().optional(),
        rawText: z.string().min(10, "Le texte à analyser est trop court."),
        title: z.string().optional(),
        level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]).default("B2"),
        skill: z.enum(["listening", "reading"]).default("reading"),
        provider: z.enum(providers).optional().default("manual"),
      })
      .parse(await jsonBody(req));

    const skillLabel =
      body.skill === "listening"
        ? "Compréhension orale"
        : "Compréhension écrite";

    // If manual or no external keys configured, return fast high-quality heuristic analysis
    if (body.provider === "manual") {
      const fallback = buildHeuristicAnalysis(
        body.rawText,
        body.level,
        body.skill,
        body.title,
      );
      return Response.json(fallback);
    }

    const prompt = `Tu es un examinateur expert et professeur de français préparant des candidats au TCF Canada et TEF Canada.
Produis une analyse pédagogique complète et approfondie du document suivant pour une activité de ${skillLabel} au niveau ${body.level}.
Réponds UNIQUEMENT par un objet JSON valide conforme au schéma ci-dessous, sans texte avant ou après.

Schéma attendu :
{
  "theme": "Thème central précis en français",
  "summary": "Synthèse globale claire en 2-3 phrases sur le message fondamental du document.",
  "targetCefr": "${body.level}",
  "progression": [
    {
      "step": "1. Étape",
      "title": "Titre synthétique",
      "explanation": "Ce que cette partie apporte au développement",
      "quote": "Extrait exact du texte"
    }
  ],
  "connectors": [
    {
      "connector": "Connecteur repéré dans le texte",
      "category": "cause | consequence | opposition | concession | condition | addition | but | temps",
      "role": "Rôle précis dans l'argumentation de ce document",
      "quote": "Courte phrase du texte illustrant son emploi"
    }
  ],
  "grammarPoints": [
    {
      "structure": "Nom de la règle / construction",
      "formula": "Formule syntaxique claire",
      "explanation": "Pourquoi cette structure est utilisée ici",
      "exampleFromText": "Extrait exact du texte"
    }
  ],
  "keyVocabulary": [
    {
      "word": "Terme clé",
      "pos": "Nature grammaticale",
      "definition": "Définition en français en contexte",
      "context": "Nuance d'usage dans le document",
      "cefrLevel": "${body.level}"
    }
  ],
  "trapsAndNuances": [
    {
      "type": "acoustic" | "lexical" | "grammar" | "distractor",
      "title": "Nom du piège ou de la nuance",
      "warning": "Ce qui trompe souvent les apprenants",
      "remedy": "Le réflexe méthodologique pour ne pas tomber dans le piège"
    }
  ],
  "examTip": "Conseil méthodologique d'or pour réussir ce type de document au TCF/TEF Canada."
}

TEXTE À ANALYSER :
${body.rawText}
`;

    try {
      const rawAiResponse = await generate(body.provider, prompt, {
        feature: "lesson-deep-analysis",
        task: "lesson-analysis",
      });
      const parsedAiJson = parseJson(rawAiResponse);
      const validated = deepAnalysisSchema.parse(parsedAiJson);
      return Response.json(validated);
    } catch {
      // Graceful fallback to heuristic analysis on AI generation or schema failure
      const fallback = buildHeuristicAnalysis(
        body.rawText,
        body.level,
        body.skill,
        body.title,
      );
      return Response.json(fallback);
    }
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Analyse approfondie de leçon", queuedPOST);
