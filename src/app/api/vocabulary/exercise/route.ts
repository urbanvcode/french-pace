// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { PLAIN_LANGUAGE_QUESTIONS } from "@/lib/quiz/plain-questions";
import { withAIQueue } from "@/lib/ai/request-queue";
import { lessonThemeInstruction } from "@/lib/lesson-theme";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { parseJson } from "@/lib/schemas";
import { failure, jsonBody } from "@/lib/http";
import { vocabularyExerciseFrom } from "@/lib/quiz/generator-adapters";
import { exerciseOutcome } from "@/lib/server/exercise-outcome";
import { EXERCISE_CHOICE_TYPES } from "@/lib/generation/recipes/practice-questions";
import { practiceOnEngine, quizEngineOn, wordReferenceText } from "@/lib/server/quiz-engine";
import { FRENCH_CORPUS } from "@/lib/corpus";
import { expressionCategory } from "@/lib/expressions";
import { USEFUL_EXPRESSIONS } from "@/lib/expression-packs";
import {
  listeningBlankSchema,
  assessInteractiveAnswer,
  conversationTurnSchema,
  conversationGapSchema,
  interactivePrompt,
  validateInteractiveQuestion,
} from "@/lib/interactive-practice";

const choice = z.object({ french: z.string(), english: z.string() });
const typedExerciseTypes: string[] = ["typed", "dialogue", "repair", "sentence", "listen", "translation", "transform", "listening_gaps"];
const exercise = z.object({
  type: z.enum([
    "blank",
    "typed",
    "order",
    "collocation",
    "dialogue",
    "conversation_gaps",
    "repair",
    "sentence",
    "listen",
    "connector",
    "paraphrase",
    "register",
    "dialogue_choice",
    "translation",
    "transform",
    "matching",
    "listen_repeat",
    "listen_order",
    "listening_gaps",
  ]),
  matchLeftLanguage: z.enum(["fr", "en"]).optional(),
  matchRightLanguage: z.enum(["fr", "en"]).optional(),
  sentenceTemplate: z.string().max(1200).optional(),
  blanks: z.array(listeningBlankSchema).min(2).max(6).optional(),
  turns: z.array(conversationTurnSchema).min(3).max(12).optional(),
  gaps: z.array(conversationGapSchema).min(2).max(8).optional(),
  title: z.string(),
  question: z.string(),
  questionEnglish: z.string(),
  choices: z.array(choice).max(24).default([]),
  pairs: z
    .array(z.object({ left: z.string(), right: z.string() }))
    .max(8)
    .optional(),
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
  mistakes: z
    .array(
      z.object({
        original: z.string(),
        corrected: z.string(),
        reason: z.string(),
        reasonEnglish: z.string(),
      }),
    )
    .max(5),
  naturalAlternative: z.string().default(""),
  naturalAlternativeEnglish: z.string().default(""),
});
const request = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("generate"),
    provider: z.enum(providers),
    // Only click formats are made here. An old typed exercise can still be read and corrected below.
    type: exercise.shape.type.refine((type) => !typedExerciseTypes.includes(type), "Ce format demandait une réponse à saisir : choisissez un format par clic."),
    source: z.enum(["saved", "due", "theme", "expression", "set"]),
    reference: z.string().optional(),
    expressionCategory: z.string().max(40).optional(),
    theme: z.string().max(100).default(""),
    level: z.string().max(5).default("B1"),
    targetWord: z.string().max(100).optional(),
    focus: z.string().trim().max(600).optional(),
    previous: z.array(z.string()).max(15).default([]),
    response: z.string().max(30000).optional(),
  }),
  z.object({
    action: z.literal("correct"),
    provider: z.enum(providers),
    exercise,
    answer: z.string().trim().min(1).max(2000),
    response: z.string().max(30000).optional(),
  }),
]);

async function queuedPOST(req: Request) {
  try {
    const body = request.parse(await jsonBody(req));
    if (body.action === "generate") {
      let setIds: string[] | undefined;
      if (body.source === "set") {
        const [set, pack] = body.reference
          ? await Promise.all([
              db.dailyWordSet.findUnique({
                where: { id: body.reference },
                select: { wordIdsJson: true },
              }),
              db.vocabularyPack.findUnique({
                where: { id: body.reference },
                select: { wordIdsJson: true },
              }),
            ])
          : [null, null];
        const savedIdsJson = set?.wordIdsJson ?? pack?.wordIdsJson;
        if (!savedIdsJson) throw new Error("Série introuvable.");
        try {
          const parsed: unknown = JSON.parse(savedIdsJson);
          if (
            !Array.isArray(parsed) ||
            parsed.some((id) => typeof id !== "string")
          )
            throw new Error();
          setIds = parsed;
        } catch {
          throw new Error(
            "Cette série ne peut pas être ouverte. Le contenu est incomplet.",
          );
        }
      }
      const words = await db.vocabularyItem.findMany({
        where: {
          saved: true,
          ...(setIds ? { id: { in: setIds } } : {}),
          ...(body.source === "due"
            ? { nextReviewDate: { lte: new Date() } }
            : {}),
        },
        orderBy: { nextReviewDate: "asc" },
        take: 80,
        select: {
          french: true,
          english: true,
          contextSentence: true,
          cefrLevel: true,
        },
      });
      if (body.source === "due" && !words.length && !body.targetWord)
        throw new Error(
          "Aucun mot à réviser pour le moment. Choisissez Mes mots ou Un thème.",
        );
      if ((body.source === "saved" || body.source === "set") && !words.length)
        throw new Error(
          "Aucun mot dans cette collection. Choisissez Un thème ou ajoutez des mots.",
        );
      const examples =
        body.source === "expression"
          ? [
              ...USEFUL_EXPRESSIONS.filter(
                (w) =>
                  !body.expressionCategory ||
                  body.expressionCategory === "Tous" ||
                  w.category === body.expressionCategory,
              ).map((w) => ({
                phrase: w.phrase,
                meaning: w.english,
                context: w.context,
              })),
              ...FRENCH_CORPUS.filter(
                (w) =>
                  !body.expressionCategory ||
                  body.expressionCategory === "Tous" ||
                  expressionCategory(w.tags, w.partOfSpeech) ===
                    body.expressionCategory,
              ).flatMap((w) =>
                w.collocations.map((phrase) => ({
                  phrase,
                  meaning: w.english,
                  context: w.contextSentence,
                })),
              ),
            ]
              .sort(() => Math.random() - 0.5)
              .slice(0, 30)
          : [];
      // On the engine the six one-of-four types are checked and read by the AI review (6.8). The
      // other types need tiles, pairs, gaps or an answer to type, so they keep the old generator.
      if (quizEngineOn(body.provider, body.response) && (EXERCISE_CHOICE_TYPES as readonly string[]).includes(body.type)) {
        const targets = body.targetWord
          ? [{ id: "required", kind: "word", title: body.targetWord, reference: words.find((word) => word.french === body.targetWord) ? wordReferenceText(words.find((word) => word.french === body.targetWord)!) : body.targetWord }]
          : body.source === "expression"
            ? examples.slice(0, 20).map((example, at) => ({ id: `e${at}`, kind: "expression", title: example.phrase, reference: `${example.phrase} : ${example.meaning}. Contexte : ${example.context}` }))
            : words.length
              ? words.slice(0, 30).map((word, at) => ({ id: `w${at}`, kind: "word", title: word.french, reference: wordReferenceText(word) }))
              : [{ id: "theme", kind: "theme", title: body.theme || "thème libre", reference: body.theme ? `Thème : ${body.theme}` : "Thème libre : vie quotidienne." }];
        const made = await practiceOnEngine(
          {
            flavor: "exercise",
            level: body.level,
            count: 1,
            targets,
            exerciseType: body.type,
            requiredWord: body.targetWord,
            focus: body.focus || undefined,
            sourceNote: body.source === "theme" && body.theme ? lessonThemeInstruction(body.theme) : undefined,
            avoid: body.previous,
          },
          body.provider,
        );
        const item = made.items[0];
        const target = targets.find((entry) => entry.id === made.targetOf[item.id]) ?? targets[0];
        return Response.json({ exercise: vocabularyExerciseFrom(item, body.type, { title: body.targetWord ?? target.title }) });
      }
      const prompt = `Tu crées UN exercice de français niveau ${body.level}. Type ${body.type}. Focus ciblé: ${JSON.stringify(body.focus || "")}. Source ${body.source}. ${body.source === "theme" ? lessonThemeInstruction(body.theme) : ""} Mot ou expression imposé à pratiquer : ${JSON.stringify(body.targetWord ?? null)}. Mots enregistrés: ${JSON.stringify(words)}. Expressions disponibles: ${JSON.stringify(examples)}. Si la source est expression, utilise une des expressions disponibles. Si un thème est choisi, respecte-le. Questions récentes à éviter: ${JSON.stringify(body.previous)}. Retourne uniquement JSON conforme à ${JSON.stringify(z.toJSONSchema(exercise))}. Tous les textes français ont leur traduction anglaise pré-générée. questionEnglish conserve le trou ___ et ne révèle jamais la réponse. Pour blank et collocation, crée une phrase française en contexte avec un blanc utile; pour connector, choisis le connecteur qui exprime la relation logique; pour paraphrase, choisis une reformulation qui garde le sens; pour register, sélectionne la formulation adaptée au registre demandé; pour dialogue_choice, choisis la réponse naturelle dans la conversation. Ces six types fournissent exactement quatre choix français plausibles et distincts, un seul correct, avec leurs traductions anglaises dans le même ordre; answer doit correspondre exactement au choix correct. Pour order et listen_order, fournis 4 à 18 fragments de phrase dans choices en ordre mélangé (aucun distracteur, tous les fragments forment answer). questionEnglish donne le sens anglais à reconstruire; pour listen_order, audioText contient la phrase française complète. Pour matching, fournis pairs de 3 à 5 paires gauche/droite uniques, choices=[], answer indique les associations. Pour translation, question donne le sens anglais à traduire en français; choices=[]. Pour transform, demande une transformation précise de la phrase et choices=[]. Pour typed, dialogue, repair et sentence, choices est []. Pour listen, question est 'Écoutez et écrivez le mot manquant', audioText contient la phrase française complète et naturelle, answer est le mot manquant, et questionEnglish conserve le trou ___. Pour sentence et dialogue, demande une réponse ouverte avec le mot cible; answer est une réponse modèle, pas la seule réponse possible. Utilise une situation naturelle, évite les simples questions de traduction du mot et donne une explication précise. Le mot cible doit être utile et la question différente des précédentes.\n${PLAIN_LANGUAGE_QUESTIONS}`;
      const fullPrompt = [
        "listen_repeat",
        "matching",
        "conversation_gaps",
      ].includes(body.type)
        ? prompt + "\n" + interactivePrompt(body.type, body.focus)
        : prompt;
      if (body.provider === "manual" && !body.response)
        return Response.json({ prompt: fullPrompt });
      const item = exercise.parse(
        parseJson(
          body.response ??
            (await generate(body.provider, fullPrompt, {
              feature: "vocabulary-exercise",
              task: "study-content",
            })),
        ),
      );
      if (
        [
          "blank",
          "collocation",
          "connector",
          "paraphrase",
          "register",
          "dialogue_choice",
        ].includes(item.type) &&
        (item.choices.length !== 4 ||
          new Set(
            item.choices.map((choice) =>
              choice.french.trim().toLocaleLowerCase("fr"),
            ),
          ).size !== 4 ||
          item.choices.filter((c) => c.french === item.answer).length !== 1)
      )
        throw new Error("Le QCM généré est ambigu. Réessayez.");
      if (
        (item.type === "listen" || item.type === "listen_order") &&
        !item.audioText.trim()
      )
        throw new Error("La phrase audio manque. Réessayez.");
      if (
        item.type === "conversation_gaps" &&
        !validateInteractiveQuestion({
          responseType: "conversation",
          options: [],
          turns: item.turns,
          gaps: item.gaps,
        })
      )
        throw new Error(
          "La conversation générée est incomplète ou ambiguë. Réessayez.",
        );
      if (
        item.type === "listening_gaps" &&
        !validateInteractiveQuestion({
          responseType: "listening_gaps",
          options: [],
          sentenceTemplate: item.sentenceTemplate,
          blanks: item.blanks,
          audioText: item.audioText,
        })
      )
        throw new Error(
          "Les lacunes ne correspondent pas à la phrase audio. Réessayez.",
        );
      if (item.type === "listen_repeat" && !item.audioText.trim())
        throw new Error("La phrase à répéter manque.");
      if (item.type !== body.type)
        throw new Error(
          "Le format généré ne correspond pas au format demandé.",
        );
      if (
        ["order", "listen_order"].includes(item.type) &&
        !validateInteractiveQuestion({
          responseType: "tiles",
          options: [],
          tokens: item.choices.map((c) => c.french),
          expectedAnswer: item.answer,
        })
      )
        throw new Error(
          "Les fragments ne permettent pas de construire la réponse. Relancez la génération.",
        );
      if (
        ["order", "listen_order"].includes(item.type) &&
        item.choices.length < 2
      )
        throw new Error("Les fragments de phrase manquent.");
      if (
        item.type === "matching" &&
        (!item.pairs ||
          item.pairs.length < 2 ||
          new Set(item.pairs.map((p) => p.left)).size !== item.pairs.length ||
          new Set(item.pairs.map((p) => p.right)).size !== item.pairs.length)
      )
        throw new Error("Les associations sont incomplètes ou ambiguës.");
      return Response.json({ exercise: item });
    }
    if (body.exercise.type === "listen_repeat") {
      if (body.answer !== "repeated")
        throw new Error("Confirmez que vous avez répété la phrase.");
      const repeated = {
        verdict: "correct" as const,
        corrected: body.exercise.audioText,
        correctedEnglish: body.exercise.questionEnglish,
        explanation:
          "Pratique terminée : vous avez confirmé avoir répété la phrase. La prononciation n’a pas été évaluée.",
        explanationEnglish:
          "Practice completed: you confirmed repeating the phrase. Pronunciation was not assessed.",
        mistakes: [],
        naturalAlternative: "",
        naturalAlternativeEnglish: "",
      };
      return Response.json({
        correction: repeated,
        outcome: exerciseOutcome(body.exercise, body.answer, repeated),
      });
    }
    if (body.exercise.type === "listening_gaps") {
      const assessment = assessInteractiveAnswer(
        {
          responseType: "listening_gaps",
          options: [],
          blanks: body.exercise.blanks,
        },
        undefined,
        body.answer,
      );
      const gaps = {
        verdict: assessment.verdict,
        corrected: body.exercise.audioText,
        correctedEnglish: body.exercise.questionEnglish,
        explanation: assessment.correctionNote || body.exercise.explanation,
        explanationEnglish: body.exercise.explanationEnglish,
        mistakes: [],
        naturalAlternative: "",
        naturalAlternativeEnglish: "",
      };
      return Response.json({
        correction: gaps,
        outcome: exerciseOutcome(body.exercise, body.answer, gaps),
      });
    }
    const prompt = `Tu es professeur de français. Analyse la réponse de l'apprenant à cet exercice: ${JSON.stringify(body.exercise)}. Réponse: ${JSON.stringify(body.answer)}. Retourne uniquement JSON conforme à ${JSON.stringify(z.toJSONSchema(correction))}. Accepte toute réponse correcte et naturelle, même différente du modèle. Si le sens et la grammaire sont corrects mais qu’il reste seulement une petite faute de frappe ou un accent manquant/erroné, verdict=partial (tous les points sont accordés pour cette faute mineure) : donne la correction exacte et distingue cette réponse d’une réponse entièrement correcte. Une erreur de mot, de sens, de négation, de conjugaison ou d’accord doit avoir verdict=incorrect, jamais partial. Pour un QCM, explique précisément pourquoi le choix ne convient pas dans cette phrase. Pour une réponse écrite, indique les segments erronés et leur correction, avec raison concrète. Si la phrase est valide, ne crée aucune erreur; une variante plus naturelle peut être suggérée séparément. Réponds en français avec traduction anglaise pré-générée de chaque explication et correction.`;
    if (body.provider === "manual" && !body.response)
      return Response.json({ prompt });
    const corrected = correction.parse(
      parseJson(
        body.response ??
          (await generate(body.provider, prompt, { feature: "vocabulary-exercise", task: "study-content" })),
      ),
    );
    // The grade with its key and the review line for the shared results, now that the answer is read.
    return Response.json({ correction: corrected, outcome: exerciseOutcome(body.exercise, body.answer, corrected) });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Vocabulaire", queuedPOST);
