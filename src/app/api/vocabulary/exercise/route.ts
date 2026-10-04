import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { parseJson } from "@/lib/schemas";
import { failure, jsonBody } from "@/lib/http";
import { FRENCH_CORPUS } from "@/lib/corpus";
import { expressionCategory } from "@/lib/expressions";
import { USEFUL_EXPRESSIONS } from "@/lib/expression-packs";

const choice = z.object({ french: z.string(), english: z.string() });
const exercise = z.object({
  type: z.enum(["blank", "typed", "order", "collocation", "dialogue", "repair", "sentence", "listen", "connector", "paraphrase", "register", "dialogue_choice"]),
  title: z.string(),
  question: z.string(),
  questionEnglish: z.string(),
  choices: z.array(choice).max(4).default([]),
  answer: z.string(),
  answerEnglish: z.string(),
  explanation: z.string(),
  explanationEnglish: z.string(),
  targetWord: z.string(),
  hint: z.string().default(""),
  audioText: z.string().default(""),
});
const correction = z.object({
  verdict: z.enum(["correct", "partial", "incorrect"]),
  corrected: z.string(),
  correctedEnglish: z.string(),
  explanation: z.string(),
  explanationEnglish: z.string(),
  mistakes: z.array(z.object({ original: z.string(), corrected: z.string(), reason: z.string(), reasonEnglish: z.string() })).max(5),
  naturalAlternative: z.string().default(""),
  naturalAlternativeEnglish: z.string().default(""),
});
const request = z.discriminatedUnion("action", [
  z.object({ action: z.literal("generate"), provider: z.enum(providers), type: exercise.shape.type, source: z.enum(["saved", "due", "theme", "expression", "set"]), reference: z.string().optional(), expressionCategory: z.string().max(40).optional(), theme: z.string().max(100).default(""), level: z.string().max(5).default("B1"), targetWord: z.string().max(100).optional(), previous: z.array(z.string()).max(15).default([]), response: z.string().max(30000).optional() }),
  z.object({ action: z.literal("correct"), provider: z.enum(providers), exercise, answer: z.string().trim().min(1).max(700), response: z.string().max(30000).optional() }),
]);

export async function POST(req: Request) {
  try {
    const body = request.parse(await jsonBody(req));
    if (body.action === "generate") {
      let setIds: string[] | undefined;
      if (body.source === "set") {
        const [set, pack] = body.reference ? await Promise.all([
          db.dailyWordSet.findUnique({ where: { id: body.reference }, select: { wordIdsJson: true } }),
          db.vocabularyPack.findUnique({ where: { id: body.reference }, select: { wordIdsJson: true } }),
        ]) : [null, null];
        const savedIdsJson = set?.wordIdsJson ?? pack?.wordIdsJson;
        if (!savedIdsJson) throw new Error("Série introuvable.");
        try {
          const parsed: unknown = JSON.parse(savedIdsJson);
          if (!Array.isArray(parsed) || parsed.some((id) => typeof id !== "string")) throw new Error();
          setIds = parsed;
        } catch {
          throw new Error("Cette série ne peut pas être ouverte. Le contenu est incomplet.");
        }
      }
      const words = await db.vocabularyItem.findMany({
        where: { saved: true, ...(setIds ? { id: { in: setIds } } : {}), ...(body.source === "due" ? { nextReviewDate: { lte: new Date() } } : {}) },
        orderBy: { nextReviewDate: "asc" }, take: 80,
        select: { french: true, english: true, contextSentence: true, cefrLevel: true },
      });
      if (body.source === "due" && !words.length) throw new Error("Aucun mot à réviser pour le moment. Choisissez Mes mots ou Un thème.");
      if ((body.source === "saved" || body.source === "set") && !words.length) throw new Error("Aucun mot dans cette collection. Choisissez Un thème ou ajoutez des mots.");
      const examples = body.source === "expression" ? [
        ...USEFUL_EXPRESSIONS.filter(w => !body.expressionCategory || body.expressionCategory === "Tous" || w.category === body.expressionCategory).map(w => ({ phrase: w.phrase, meaning: w.english, context: w.context })),
        ...FRENCH_CORPUS.filter(w => !body.expressionCategory || body.expressionCategory === "Tous" || expressionCategory(w.tags, w.partOfSpeech) === body.expressionCategory).flatMap(w => w.collocations.map(phrase => ({ phrase, meaning: w.english, context: w.contextSentence }))),
      ].sort(() => Math.random() - 0.5).slice(0, 30) : [];
      const prompt = `Tu crées UN exercice de français niveau ${body.level}. Type ${body.type}. Source ${body.source}, thème ${JSON.stringify(body.theme)}. Mot imposé pour cet exercice similaire : ${JSON.stringify(body.targetWord ?? null)}. Mots enregistrés: ${JSON.stringify(words)}. Expressions disponibles: ${JSON.stringify(examples)}. Si la source est expression, utilise une des expressions disponibles. Si la source est thème, respecte précisément le thème. Questions récentes à éviter: ${JSON.stringify(body.previous)}. Retourne uniquement JSON conforme à ${JSON.stringify(z.toJSONSchema(exercise))}. Tous les textes français ont leur traduction anglaise pré-générée. questionEnglish conserve le trou ___ et ne révèle jamais la réponse. Pour blank et collocation, crée une phrase française en contexte avec un blanc utile; pour connector, choisis le connecteur qui exprime la relation logique; pour paraphrase, choisis une reformulation qui garde le sens; pour register, sélectionne la formulation adaptée au registre demandé; pour dialogue_choice, choisis la réponse naturelle dans la conversation. Ces cinq types fournissent exactement quatre choix français plausibles et distincts, un seul correct, avec leurs traductions anglaises dans le même ordre; answer doit correspondre exactement au choix correct. Pour order, fournis les fragments de phrase dans choices en ordre mélangé. Pour typed, dialogue, repair et sentence, choices est []. Pour listen, question est 'Écoutez et écrivez le mot manquant', audioText contient la phrase française complète et naturelle, answer est le mot manquant, et questionEnglish conserve le trou ___. Pour sentence et dialogue, demande une réponse ouverte avec le mot cible; answer est une réponse modèle, pas la seule réponse possible. Utilise une situation naturelle, évite les simples questions de traduction du mot et donne une explication précise. Le mot cible doit être utile et la question différente des précédentes.`;
      if (body.provider === "manual" && !body.response) return Response.json({ prompt });
      const item = exercise.parse(parseJson(body.response ?? await generate(body.provider, prompt)));
      if (["blank", "collocation", "connector", "paraphrase", "register", "dialogue_choice"].includes(item.type) && (item.choices.length !== 4 || new Set(item.choices.map(choice => choice.french.trim().toLocaleLowerCase("fr"))).size !== 4 || item.choices.filter(c => c.french === item.answer).length !== 1)) throw new Error("Le QCM généré est ambigu. Réessayez.");
      if (item.type === "listen" && !item.audioText.trim()) throw new Error("La phrase audio manque. Réessayez.");
      return Response.json({ exercise: item });
    }
    const prompt = `Tu es professeur de français. Analyse la réponse de l'apprenant à cet exercice: ${JSON.stringify(body.exercise)}. Réponse: ${JSON.stringify(body.answer)}. Retourne uniquement JSON conforme à ${JSON.stringify(z.toJSONSchema(correction))}. Accepte toute réponse correcte et naturelle, même différente du modèle. Pour un QCM, explique précisément pourquoi le choix ne convient pas dans cette phrase. Pour une réponse écrite, indique les segments erronés et leur correction, avec raison concrète. Si la phrase est valide, ne crée aucune erreur; une variante plus naturelle peut être suggérée séparément. Réponds en français avec traduction anglaise pré-générée de chaque explication et correction.`;
    if (body.provider === "manual" && !body.response) return Response.json({ prompt });
    return Response.json({ correction: correction.parse(parseJson(body.response ?? await generate(body.provider, prompt))) });
  } catch (error) { return failure(error); }
}
