import { z } from "zod";
import { db } from "@/lib/db";
import { cefr, parseJson } from "@/lib/schemas";
import { generate, providers } from "@/lib/ai/client";
import {
  dateKeySchema,
  dailyWordsSchema,
  findDuplicateVocabularyWords,
  saveDailyWords,
  vocabularyPrompt,
} from "@/lib/vocabulary";
import { failure, jsonBody } from "@/lib/http";
import { addFrenchInflections } from "@/lib/french-morphology";
import { createCardJob, advanceCardJob, jobView } from "@/lib/vocabulary-jobs";
import { validateComplete } from "@/lib/vocabulary-cards";

export async function DELETE(req: Request) {
  try {
    const id = z.string().min(1).parse(new URL(req.url).searchParams.get("id"));
    await db.dailyWordSet.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(req: Request) {
  try {
    const b = z
      .object({
        dateKey: dateKeySchema,
        level: cefr.optional(),
        focus: z
          .enum([
            "balanced",
            "nouns",
            "verbs",
            "adjectives",
            "adverbs",
            "connectors",
            "expressions",
          ])
          .nullable()
          .optional(),
        theme: z.string().trim().max(150).default(""),
        instructions: z.string().trim().max(4000).optional(),
        count: z.number().int().min(1).max(20).default(5),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(250000).optional(),
        previewOnly: z.boolean().default(false),
        words: dailyWordsSchema.optional(),
        draftId: z.string().optional(),
      })
      .parse(await jsonBody(req));
    if (b.draftId) {
      const draft = await db.practiceSession.findUniqueOrThrow({
        where: { id: b.draftId },
      });
      if (draft.kind !== "vocabulary_series_draft")
        throw new Error("Aperçu incompatible.");
      const result = await advanceCardJob(b.draftId, b.provider, b.response);
      return Response.json({
        ...result,
        draftId: b.draftId,
        words: result.ready ? result.words : undefined,
      });
    }
    const studyTheme = b.instructions
      ? `${b.theme}. Mots et objectif du programme : ${b.instructions}`
      : b.theme;
    if (b.previewOnly && !b.words) {
      const initial = b.response
        ? dailyWordsSchema.parse(parseJson(b.response)).words
        : [];
      if (initial.length && initial.length !== Math.min(4, b.count))
        throw new Error(
          `Ce premier lot doit contenir ${Math.min(4, b.count)} mots.`,
        );
      const known = await db.vocabularyItem.findMany({
        select: { french: true },
      });
      const duplicates = findDuplicateVocabularyWords(
        initial.map((word) => word.french),
        known.map((word) => word.french),
      );
      if (duplicates.length)
        throw new Error(`Mots déjà présents : ${duplicates.join(", ")}.`);
      const draft = await createCardJob("series", b.provider, initial, {
        count: b.count,
        theme: studyTheme,
        focus: b.focus,
      });
      const result =
        b.provider === "manual" && !initial.length
          ? await advanceCardJob(draft.id, b.provider)
          : jobView(draft);
      return Response.json({ ...result, words: undefined, draftId: draft.id });
    }
    if (b.words) for (const word of b.words.words) validateComplete(word);
    let targetDateKey = b.dateKey;
    const baseDate = b.dateKey.split(/[ #]/)[0];
    const existingSets = await db.dailyWordSet.findMany({
      where: { dateKey: { startsWith: baseDate } },
      select: { dateKey: true },
    });
    if (existingSets.some((s) => s.dateKey === targetDateKey)) {
      let index = existingSets.length + 1;
      while (existingSets.some((s) => s.dateKey === `${baseDate} #${index}`)) {
        index++;
      }
      targetDateKey = `${baseDate} #${index}`;
    }
    let prompt = b.words
      ? ""
      : await vocabularyPrompt(studyTheme, b.count, b.focus);
    if (b.provider === "manual" && !b.response && !b.words)
      return Response.json({ prompt, targetDateKey });
    const known = await db.vocabularyItem.findMany({
      select: { french: true },
    });
    let generated =
      b.words ??
      (b.response
        ? dailyWordsSchema.parse(parseJson(b.response))
        : b.count > 10
          ? await generateDailyWordsInBatches(
              b.provider,
              studyTheme,
              b.count,
              b.focus ?? null,
              known.map((word) => word.french),
            )
          : dailyWordsSchema.parse(
              parseJson(await generate(b.provider, prompt, { task: "vocabulary-series" })),
            ));
    let duplicates = findDuplicateVocabularyWords(
      generated.words.map((word) => word.french),
      known.map((word) => word.french),
    );
    if (
      duplicates.length &&
      !b.words &&
      !b.response &&
      b.provider !== "manual"
    ) {
      prompt += `\n\nREMPLACEMENT OBLIGATOIRE : les termes suivants sont déjà dans le dictionnaire ou répétés dans une proposition précédente : ${JSON.stringify(duplicates)}. Remplace chacun par un terme différent, courant et directement utile pour le même thème. Ne retourne aucun terme de cette liste.`;
      generated = dailyWordsSchema.parse(
        parseJson(await generate(b.provider, prompt, { task: "vocabulary-series" })),
      );
      duplicates = findDuplicateVocabularyWords(
        generated.words.map((word) => word.french),
        known.map((word) => word.french),
      );
    }
    if (duplicates.length)
      throw new Error(
        `Mots déjà présents ou répétés : ${duplicates.join(", ")}. Choisissez une nouvelle proposition.`,
      );
    generated = {
      words: await Promise.all(generated.words.map(addFrenchInflections)),
    };
    if (b.previewOnly) {
      const draft = await createCardJob("series", b.provider, generated.words);
      return Response.json({
        draftId: draft.id,
        total: generated.words.length,
        completed: 0,
        ready: false,
      });
    }
    const set = await saveDailyWords(
      targetDateKey,
      b.theme || "Série surprise",
      b.count,
      generated,
    );
    return Response.json({ id: set.id, dateKey: set.dateKey });
  } catch (e) {
    return failure(e);
  }
}

async function generateDailyWordsInBatches(
  provider: (typeof providers)[number],
  theme: string,
  count: number,
  focus:
    | "balanced"
    | "nouns"
    | "verbs"
    | "adjectives"
    | "adverbs"
    | "connectors"
    | "expressions"
    | null,
  knownWords: string[],
) {
  const words: z.infer<typeof dailyWordsSchema>["words"] = [];
  const rejectedWords: string[] = [];
  let stalledAttempts = 0;

  while (words.length < count && stalledAttempts < 3) {
    const batchCount = Math.min(4, count - words.length);
    let batchPrompt = await vocabularyPrompt(theme, batchCount, focus);
    const excludedWords = [
      ...words.map((word) => word.french),
      ...rejectedWords,
    ];
    if (excludedWords.length) {
      batchPrompt += `\n\nMots déjà proposés ou à éviter : ${JSON.stringify(excludedWords)}. Ne les répète pas.`;
    }

    const rawBatch = await generate(provider, batchPrompt, { task: "vocabulary-series" });
    let batch: z.infer<typeof dailyWordsSchema>;
    try {
      batch = dailyWordsSchema.parse(parseJson(rawBatch));
    } catch {
      stalledAttempts++;
      continue;
    }
    const duplicates = new Set(
      findDuplicateVocabularyWords(
        batch.words.map((word) => word.french),
        [...knownWords, ...words.map((word) => word.french)],
      ),
    );
    rejectedWords.push(...duplicates);
    const uniqueWords = batch.words.filter(
      (word) => !duplicates.has(word.french),
    );
    if (!uniqueWords.length) {
      stalledAttempts++;
      continue;
    }

    words.push(...uniqueWords.slice(0, count - words.length));
    stalledAttempts = 0;
  }

  if (words.length !== count) {
    throw new Error(
      `L’IA n’a pas pu compléter la série de ${count} mots. Réessayez : les mots seront générés par petits groupes.`,
    );
  }
  return { words };
}
