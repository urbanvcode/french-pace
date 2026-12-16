// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { cleanLexicalText } from "@/lib/french-expression-text";
import { z } from "zod";
import { db } from "@/lib/db";
import { reuseVocabularyCard, linkVocabularyFamilies } from "@/lib/vocabulary-catalog";
import { failure, jsonBody } from "@/lib/http";
import { normalizeWord } from "@/lib/vocabulary";
import { addFrenchInflections } from "@/lib/french-morphology";
import { addVocabularyThemeTags } from "@/lib/vocabulary-themes";

const quickAddSchema = z.object({
  french: z
    .string()
    .transform(cleanLexicalText)
    .pipe(z.string().min(1).max(100)),
  english: z.string().trim().min(1).max(2500),
  definitionFrench: z.string().max(2000).optional(),
  partOfSpeech: z.string().max(50).default("mot"),
  pronunciation: z.string().max(120).default(""),
  cefrLevel: z.string().max(10).default("B1"),
  contextSentence: z.string().max(2000).optional(),
  contextSentenceEnglish: z.string().max(2000).optional(),
  tags: z.array(z.string().max(50)).default([]),
  collocations: z.array(z.string()).default([]),
  commonMistake: z.string().max(1000).optional(),
});

export async function POST(req: Request) {
  try {
    const body = quickAddSchema.parse(await jsonBody(req));
    const existing = await reuseVocabularyCard(body.french, body.partOfSpeech === "mot" ? undefined : body.partOfSpeech, true);
    if (existing) return Response.json({ success: true, existing: true, details: existing.detailsJson ? JSON.parse(existing.detailsJson) : null, item: { id: existing.id, french: existing.french, english: existing.english, status: existing.status, saved: existing.saved } });
    const normalizedKey = normalizeWord(body.french);

    const details = await addFrenchInflections(
      addVocabularyThemeTags(
        {
          french: body.french,
          english: body.english,
          definitionFrench: body.definitionFrench || "",
          grammarFrench: `${body.partOfSpeech} (${body.cefrLevel})`,
          partOfSpeech: body.partOfSpeech,
          cefrLevel: body.cefrLevel,
          pronunciation: body.pronunciation,
          gender: "sans objet",
          plural: "",
          register: "courant",
          notes: "Ajouté depuis le répertoire de mots fréquents.",
          examples: body.contextSentence
            ? [
                {
                  french: body.contextSentence,
                  english: body.contextSentenceEnglish || "",
                },
              ]
            : [
                {
                  french: `Voici un exemple avec ${body.french}.`,
                  english: "",
                },
              ],
          collocations: body.collocations,
          wordFamily: [],
          commonMistake: body.commonMistake || "",
          commonMistakeEnglish: "",
          tags: Array.from(new Set([...body.tags, body.partOfSpeech])),
          conjugations: [],
          exercise: {
            question: `Quel est le sens de « ${body.french} » ?`,
            options: [
              body.english,
              "Sens contraire ou impropre",
              "Faux ami contextuel",
              "Terme non lié",
            ],
            correctIndex: 0,
            explanation: `« ${body.french} » signifie : ${body.english}.`,
          },
        },
        [body.contextSentence || ""],
      ),
    );

    const item = await db.vocabularyItem.upsert({
      where: { normalizedKey },
      create: {
        french: body.french,
        english: body.english,
        definitionFrench: body.definitionFrench,
        grammarFrench: `${body.partOfSpeech} (${body.cefrLevel})`,
        partOfSpeech: body.partOfSpeech,
        cefrLevel: body.cefrLevel,
        contextSentence: body.contextSentence,
        notes: "Ajouté depuis Daily French.",
        saved: true,
        status: "to_learn",
        difficulty: "medium",
        favorite: false,
        normalizedKey,
        detailsJson: JSON.stringify(details),
      },
      update: {
        saved: true,
      },
    });
    await linkVocabularyFamilies(db, item.id);

    return Response.json({
      success: true,
      details: item.detailsJson ? JSON.parse(item.detailsJson) : details,
      item: {
        id: item.id,
        french: item.french,
        english: item.english,
        status: item.status,
        saved: item.saved,
      },
    });
  } catch (e) {
    return failure(e);
  }
}
