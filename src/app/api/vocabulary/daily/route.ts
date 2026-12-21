// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { vocabularySeriesView } from "@/lib/server/vocabulary-series";
import { cefr, parseJson } from "@/lib/schemas";
import { generate, providers } from "@/lib/ai/client";
import {
  dateKeySchema,
  dailyWordsSchema,
  findDuplicateVocabularyWords,
  saveDailyWords,
  vocabularyPrompt,
  normalizeWord,
} from "@/lib/vocabulary";
import { failure, jsonBody } from "@/lib/http";
import { addFrenchInflections } from "@/lib/french-morphology";
import { createCardJob, advanceCardJob, jobView } from "@/lib/vocabulary-jobs";
import {
  advanceEngineJob,
  continueShortSeries,
  engineJobView,
  isEngineJob,
  readEngineJob,
  resumableSeriesJob,
  startSeriesJob,
  wordEngineOn,
} from "@/lib/server/word-engine-jobs";
import { validateComplete } from "@/lib/vocabulary-cards";
import { lexicalMatches } from "@/lib/lexical-match";

async function queuedPATCH(req: Request) {
  try {
    const { id, title } = z
      .object({
        id: z.string().min(1),
        title: z.string().trim().min(1).max(120),
      })
      .parse(await jsonBody(req));
    const changed =
      await db.$executeRaw`UPDATE DailyWordSet SET title=${title} WHERE id=${id}`;
    if (!changed)
      return Response.json({ error: "Série introuvable." }, { status: 404 });
    return Response.json({ id, title });
  } catch (error) {
    return failure(error);
  }
}

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    // A saved series and its words, for its window over an activity.
    if (params.has("id")) return Response.json(await vocabularySeriesView(z.string().min(1).parse(params.get("id"))));
    const id = z.string().min(1).parse(params.get("draftId"));
    if (isEngineJob(id)) {
      const result = await engineJobView(await readEngineJob(id));
      return Response.json({ ...result, draftId: id, words: result.ready ? result.words : undefined });
    }
    const draft = await db.practiceSession.findUniqueOrThrow({ where: { id } });
    if (draft.kind !== "vocabulary_series_draft")
      throw new Error("Aperçu incompatible.");
    const result = jobView(draft);
    return Response.json({
      ...result,
      draftId: id,
      words: result.ready ? result.words : undefined,
    });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const id = z.string().min(1).parse(new URL(req.url).searchParams.get("id"));
    await db.dailyWordSet.delete({ where: { id } });
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}

const bodySchema = z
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
        requiredWords: z
          .array(z.string().trim().min(1).max(150))
          .max(20)
          .default([])
          .transform((words) => [
            ...new Map(
              words.map((word) => [normalizeWord(word), word]),
            ).values(),
          ]),
      });
/** A series job runs on its own, so these calls only read it and never enter the AI queue. */
async function enginePOST(b: z.infer<typeof bodySchema>) {
  const reply = async (draftId: string, result: Awaited<ReturnType<typeof engineJobView>>) =>
    Response.json({ ...result, draftId, words: result.ready ? result.words : undefined });
  if (b.draftId) {
    const row = await readEngineJob(b.draftId);
    if (row.recipe !== "word-series") throw new Error("Aperçu incompatible.");
    // A screen stops asking when a series is ready, so a new ask on a short one is a new try.
    const view = await engineJobView(row);
    if (view.ready && (view.words?.length ?? 0) < view.total) {
      const next = await continueShortSeries(b.draftId, b.provider);
      return reply(next.id, await engineJobView(next));
    }
    return reply(b.draftId, await advanceEngineJob(b.draftId));
  }
  const seed = {
    count: b.count,
    theme: b.instructions ? `${b.theme}. Mots et objectif du programme : ${b.instructions}` : b.theme,
    focus: b.focus,
    requiredWords: b.requiredWords,
  };
  const row = (await resumableSeriesJob(seed)) ?? (await startSeriesJob({ ...seed, words: (b.words?.words ?? []) as unknown as Record<string, unknown>[] }, b.provider));
  return reply(row.id, await engineJobView(row));
}
async function queuedPOST(req: Request) {
  try {
    const b = bodySchema.parse(await jsonBody(req));
    if (b.requiredWords.length > b.count)
      throw new Error("Incluez tous les mots de l’activité dans la série.");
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
      const recent = await db.practiceSession.findMany({
        where: {
          kind: "vocabulary_series_draft",
          status: { in: ["paused", "processing"] },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      });
      const resumable = recent.find((job) => {
        try {
          const meta = JSON.parse(job.metaJson || "{}");
          return (
            meta.seed?.count === b.count &&
            meta.seed?.theme === studyTheme &&
            (meta.seed?.focus || null) === (b.focus || null) &&
            JSON.stringify(meta.seed?.requiredWords || []) ===
              JSON.stringify(b.requiredWords)
          );
        } catch {
          return false;
        }
      });
      const draft =
        resumable ||
        (await createCardJob("series", b.provider, [], {
          count: b.count,
          theme: studyTheme,
          requiredWords: b.requiredWords,
          focus: b.focus,
        }));
      const result =
        b.provider === "manual" || b.response
          ? await advanceCardJob(draft.id, b.provider, b.response)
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
              parseJson(
                await generate(b.provider, prompt, {
                  feature: "word-series",
                  task: "vocabulary-series",
                }),
              ),
            ));
    let duplicates = findDuplicateVocabularyWords(
      generated.words.map((word) => word.french),
      known.map((word) => word.french),
    );
    if (b.requiredWords.length) {
      const candidates = generated.words.map((word) => ({
        ...word,
        detailsJson: JSON.stringify(word),
      }));
      const missing = b.requiredWords.filter(
        (required) => !lexicalMatches(required, candidates).length,
      );
      if (missing.length)
        throw new Error(
          `Mots de l’activité manquants : ${missing.join(", ")}.`,
        );
      duplicates = findDuplicateVocabularyWords(
        generated.words.map((word) => word.french),
      );
    }
    if (
      duplicates.length &&
      !b.words &&
      !b.response &&
      b.provider !== "manual"
    ) {
      prompt += `\n\nREMPLACEMENT OBLIGATOIRE : les termes suivants sont déjà dans le dictionnaire ou répétés dans une proposition précédente : ${JSON.stringify(duplicates)}. Remplace chacun par un terme différent, courant et directement utile pour le même thème. Ne retourne aucun terme de cette liste.`;
      generated = dailyWordsSchema.parse(
        parseJson(
          await generate(b.provider, prompt, { feature: "word-series", task: "vocabulary-series" }),
        ),
      );
      duplicates = findDuplicateVocabularyWords(
        generated.words.map((word) => word.french),
        known.map((word) => word.french),
      );
    }
    if (duplicates.length && !b.words)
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
      b.requiredWords.length > 0,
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

    const rawBatch = await generate(provider, batchPrompt, {
      feature: "word-series",
      task: "vocabulary-series",
    });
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

export const PATCH = withAIQueue("Série de vocabulaire", queuedPATCH);

const queued = withAIQueue("Série de vocabulaire", queuedPOST);
export async function POST(req: Request) {
  try {
    const b = bodySchema.parse(await jsonBody(req.clone()));
    if (b.requiredWords.length > b.count) throw new Error("Incluez tous les mots de l’activité dans la série.");
    if (isEngineJob(b.draftId) || (!b.draftId && b.previewOnly && wordEngineOn(b.provider, b.response))) return await enginePOST(b);
  } catch (error) {
    return failure(error);
  }
  return queued(req);
}
