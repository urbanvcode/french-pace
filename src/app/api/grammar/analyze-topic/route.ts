import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson, cefr } from "@/lib/schemas";
import { inferGrammarClassification } from "@/lib/grammar-topics";

export const analyzedTopicSchema = z.object({
  didYouMean: z.string().trim().min(2).max(300),
  cleanTitle: z.string().trim().min(2).max(180),
  concept: z.string().trim().min(2).max(300),
  level: cefr,
  levelRationale: z.string().trim().min(5).max(400),
  category: z.enum([
    "temps",
    "modes",
    "verbes",
    "pronoms",
    "accords",
    "phrases",
  ]),
  categoryTitle: z.string().trim().min(2).max(80),
  lessonType: z.enum([
    "tense",
    "mood",
    "verb",
    "pronoun",
    "structure",
    "determiner",
    "agreement",
    "preposition",
    "other",
  ]),
  scopeSummary: z.string().trim().min(5).max(400),
});

export type AnalyzedTopic = z.infer<typeof analyzedTopicSchema>;

export function topicAnalysisPrompt(
  query: string,
  context?: string,
  currentLevel?: string,
) {
  return `Tu es un didacticien expert du français langue étrangère (FLE) et du Cadre Européen Commun de Référence (CECR).
Un apprenant souhaite travailler une notion de grammaire et a saisi la requête suivante : ${JSON.stringify(query)}.
${context ? `Contexte ou difficulté exprimée par l'apprenant : ${JSON.stringify(context)}.\n` : ""}${currentLevel ? `Niveau indicatif actuel de l'utilisateur : ${JSON.stringify(currentLevel)}.\n` : ""}
Ta mission :
1. Reformuler avec clarté la notion exacte sous forme d'une question bienveillante de confirmation pour le champ "didYouMean" (ex: "Vouliez-vous dire : L'accord du participe passé avec l'auxiliaire avoir ?").
2. Proposer un titre pédagogique officiel, précis et naturel en français pour "cleanTitle" (ex: "L'accord du participe passé avec « avoir »").
3. Décrire le concept linguistique clé pour "concept" (ex: "Accorder le participe passé quand le complément d'objet direct (COD) est placé avant le verbe").
4. Déterminer avec rigueur le niveau CECR le plus approprié ("level" : "A1", "A2", "B1", "B2", "C1", ou "C2").
5. Expliquer brièvement pourquoi ce niveau s'applique pour "levelRationale" (ex: "Cette règle requiert l'identification préalable du COD et est enseignée au niveau B1.").
6. Classer obligatoirement dans l'une des 6 catégories FLE suivantes ("category") :
   - "temps" (Temps et chronologie : présent, passé composé, imparfait, futur, plus-que-parfait...)
   - "modes" (Modes et intentions : subjonctif, conditionnel, impératif, hypothèse...)
   - "verbes" (Verbes et construction : verbes pronominaux, transitifs/intransitifs, infinitif, passif...)
   - "pronoms" (Pronoms : COD, COI, y, en, relatifs qui/que/dont/où, pronoms doubles...)
   - "accords" (Accords et déterminants : pluriel, genre, adjectifs, tout/même, accord du participe...)
   - "phrases" (Construire les phrases : négation, interrogation, connecteurs, cause/conséquence, opposition...)
7. Définir "categoryTitle" (titre en français de la catégorie choisie).
8. Déterminer "lessonType" parmi : "tense", "mood", "verb", "pronoun", "structure", "determiner", "agreement", "preposition", "other".
9. Résumer brièvement ce que la leçon va enseigner pour "scopeSummary".

Retourne uniquement un objet JSON valide conforme à ce schéma : ${JSON.stringify(z.toJSONSchema(analyzedTopicSchema))}.`;
}

async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        query: z.string().trim().min(2).max(180),
        context: z.string().trim().max(1000).optional(),
        currentLevel: z.string().trim().optional(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(50000).optional(),
      })
      .parse(await jsonBody(req));

    const prompt = topicAnalysisPrompt(b.query, b.context, b.currentLevel);
    const fallback = inferGrammarClassification(b.query, b.currentLevel);

    if (b.provider === "manual" && !b.response) {
      return Response.json({
        ...fallback,
        prompt,
      });
    }

    try {
      const raw =
        b.response ??
        (await generate(b.provider, prompt, { feature: "grammar-analyze-topic", task: "grammar-analysis" }));
      const parsed = analyzedTopicSchema.safeParse(parseJson(raw));
      if (parsed.success) {
        return Response.json(parsed.data);
      }
      return Response.json(fallback);
    } catch {
      return Response.json(fallback);
    }
  } catch (e) {
    return failure(e);
  }
}

export const POST = withAIQueue("Analyse du thème", queuedPOST);
