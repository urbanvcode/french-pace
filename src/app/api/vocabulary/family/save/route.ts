import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { normalizeWord, wordDetailsSchema } from "@/lib/vocabulary";
import {
  validateCore,
  validateComplete,
  CARD_CONTENT_VERSION,
} from "@/lib/vocabulary-cards";
async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({ details: wordDetailsSchema, parentId: z.string().optional() })
      .parse(await jsonBody(req));
    const details = validateCore(b.details),
      key = normalizeWord(details.french);
    const word = await db.$transaction(async (tx) => {
      const candidates = await tx.vocabularyItem.findMany({
        where: {
          OR: [
            { normalizedKey: key },
            { normalizedKey: null },
            { normalizedKey: { startsWith: `${key}::` } },
          ],
        },
      });
      const matches = candidates.filter(
        (item) => normalizeWord(item.french) === key,
      );
      const existing =
        matches.find((item) => item.partOfSpeech === details.partOfSpeech) ||
        matches[0];
      if (
        existing?.partOfSpeech &&
        existing.partOfSpeech !== details.partOfSpeech
      )
        throw new Error(
          "Une autre catégorie existe déjà pour ce mot. Aucun doublon n’a été créé.",
        );
      if (
        existing &&
        existing.english.trim().toLocaleLowerCase("en") !==
          details.english.trim().toLocaleLowerCase("en")
      )
        throw new Error(
          "Une fiche de ce mot existe avec un autre sens. Vérifiez-la avant de l’associer; elle est conservée.",
        );
      const word = existing
        ? await tx.vocabularyItem.update({
            where: { id: existing.id },
            data: { saved: true },
          })
        : await tx.vocabularyItem.upsert({
            where: { normalizedKey: key },
            update: { saved: true },
            create: {
              normalizedKey: key,
              french: details.french,
              english: details.english,
              definitionFrench: details.definitionFrench,
              grammarFrench: details.grammarFrench,
              partOfSpeech: details.partOfSpeech,
              cefrLevel: details.cefrLevel,
              contextSentence: details.examples[0].french,
              notes: details.notes,
              detailsJson: JSON.stringify(details),
              saved: true,
            },
          });
      if (!existing) {
        let version = 0;
        try {
          validateComplete(details);
          version = CARD_CONTENT_VERSION;
        } catch {}
        await tx.$executeRaw`UPDATE VocabularyItem SET cardContentVersion=${version}, contentRevision=1, contentUpdatedAt=${new Date()} WHERE id=${word.id}`;
      }
      if (b.parentId) {
        const parent = await tx.vocabularyItem.findUniqueOrThrow({
          where: { id: b.parentId },
        });
        const parsed = wordDetailsSchema.parse(
          JSON.parse(parent.detailsJson || "null"),
        );
        const preview = parsed.familyPreviews.find(
          (item) =>
            normalizeWord(item.french) === key &&
            item.partOfSpeech === details.partOfSpeech,
        );
        if (!preview)
          throw new Error(
            "Ce mot ne fait pas partie des aperçus de cette fiche.",
          );
        preview.entryId = word.id;
        await tx.$executeRaw`UPDATE VocabularyItem SET detailsJson=${JSON.stringify(parsed)}, contentRevision=contentRevision+1 WHERE id=${parent.id}`;
      }
      return word;
    });
    return Response.json({ word });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Vocabulaire", queuedPOST);
