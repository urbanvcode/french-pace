// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { readVocabularyCatalog } from "@/lib/vocabulary-catalog";
import { providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { FREQUENCY_WORDS, normalizeCatalogueWord } from "@/lib/frequency";
import {
  cardPrompt,
  generatedCore,
  validateComplete,
} from "@/lib/vocabulary-cards";
import { advanceCardJob, createCardJob } from "@/lib/vocabulary-jobs";

async function availableWords() {
  const entries = await readVocabularyCatalog();
  const existing = new Set(
    entries.map((entry) => normalizeCatalogueWord(entry.french)),
  );
  return [
    ...new Map(
      FREQUENCY_WORDS.filter(
        (entry) =>
          entry.partOfSpeech !== "autre" &&
          !existing.has(normalizeCatalogueWord(entry.french)),
      ).map((entry) => [normalizeCatalogueWord(entry.french), entry]),
    ).values(),
  ];
}

export async function GET() {
  try {
    const entries = await db.vocabularyItem.findMany({
      where: { saved: true },
      select: { id: true },
    });
    if (!entries.length)
      throw new Error(
        "Enregistrez un premier mot pour ouvrir une fiche au hasard.",
      );
    const word = await db.vocabularyItem.findUniqueOrThrow({
      where: { id: entries[randomInt(entries.length)].id },
    });
    return Response.json({ word });
  } catch (error) {
    return failure(error);
  }
}

async function queuedPOST(req: Request) {
  try {
    const body = z
      .object({
        provider: z.enum(providers).default("manual"),
        candidate: z.string().max(100).optional(),
        draftId: z.string().optional(),
        response: z.string().max(250000).optional(),
      })
      .parse(await jsonBody(req));
    if (!body.draftId) {
      const pool = await availableWords();
      if (!pool.length)
        throw new Error(
          "Tous les mots du répertoire sont déjà dans votre dictionnaire.",
        );
      const candidate = body.candidate
        ? pool.find((entry) => entry.french === body.candidate)
        : pool[randomInt(pool.length)];
      if (!candidate)
        throw new Error(
          "Ce mot a déjà été ajouté. Choisissez un nouveau mot au hasard.",
        );
      if (body.provider === "manual" && !body.response)
        return Response.json({
          candidate: candidate.french,
          prompt: cardPrompt(candidate.french),
          total: 1,
          completed: 0,
        });
      const core = await generatedCore(
        candidate.french,
        undefined,
        body.provider,
        body.response,
      );
      const draft = await createCardJob("series", body.provider, [core]);
      await db.practiceSession.update({
        where: { id: draft.id },
        data: { kind: "random_word_draft" },
      });
      return Response.json({
        draftId: draft.id,
        currentWord: core.french,
        total: 1,
        completed: 0,
        preparedWords: 1,
        ready: false,
      });
    }
    const draft = await db.practiceSession.findUniqueOrThrow({
      where: { id: body.draftId },
    });
    if (draft.kind !== "random_word_draft")
      throw new Error("Aperçu incompatible.");
    const result = await advanceCardJob(draft.id, body.provider, body.response);
    if (result.ready) {
      const preview = validateComplete(result.words?.[0]);
      const existing = await db.vocabularyItem.findMany({
        select: { french: true },
      });
      if (
        existing.some(
          (entry) =>
            normalizeCatalogueWord(entry.french) ===
            normalizeCatalogueWord(preview.french),
        )
      )
        throw new Error(
          "Ce mot vient d’être ajouté au dictionnaire. Choisissez un nouveau mot au hasard.",
        );
      return Response.json({ ...result, draftId: draft.id, preview });
    }
    return Response.json({ ...result, draftId: draft.id });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Vocabulaire", queuedPOST);
