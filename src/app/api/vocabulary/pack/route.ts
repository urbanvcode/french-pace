// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { lessonThemeInstruction } from "@/lib/lesson-theme";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { cefr, parseJson } from "@/lib/schemas";
import { dailyWordsSchema, normalizeWord, findDuplicateVocabularyWords } from "@/lib/vocabulary";
import { readVocabularyCatalog, reuseVocabularyCard, linkVocabularyFamilies, mergeVocabularyFamilies } from "@/lib/vocabulary-catalog";
import { failure, jsonBody } from "@/lib/http";
import { addFrenchInflections } from "@/lib/french-morphology";
import { addVocabularyThemeTags } from "@/lib/vocabulary-themes";

async function queuedPOST(request: Request) {
  try {
    const body = z
      .object({
        level: cefr,
        focus: z.enum(["essential", "verbs", "connectors", "theme"]),
        theme: z.string().trim().max(150).default(""),
        count: z.number().int().min(1).max(20).default(5),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(350000).optional(),
      })
      .parse(await jsonBody(request));
    const known = await readVocabularyCatalog();
    const focusInstruction =
      body.focus === "verbs"
        ? "Tous les éléments sont des verbes fréquents et utiles."
        : body.focus === "connectors"
          ? "Tous les éléments sont des connecteurs ou locutions qui structurent le discours."
          : body.focus === "essential"
            ? "Choisis les mots les plus fréquents et utiles qui manquent à la collection."
            : lessonThemeInstruction(body.theme);
    const prompt = `Tu construis un parcours progressif des 1000 mots et verbes français les plus utiles. Génère exactement ${body.count} nouvelles fiches de niveau ${body.level}. Pour chaque mot, estime usageFrequency selon l’usage réel quotidien : very_common, common, occasional ou rare (estimation qualitative, locution évaluée comme un tout). ${focusInstruction} Évite absolument les mots déjà enregistrés. Le français est prioritaire : définition, grammaire, notes, erreurs et quiz en français; l'anglais reste secondaire. Pour chaque verbe, donne les six temps et six personnes complets du schéma. Donne exemples naturels, collocations, famille et QCM difficile. Dans wordFamilyRelations, donne les dérivés lexicaux avec un type et leur catégorie grammaticale; ne confonds pas dérivation et flexion. Laisse inflections vide, elle sera complétée par le lexique morphologique local. Varie les QCM de la série entre phrase à compléter, collocation, préposition en contexte, réponse dans un dialogue et repérage d’erreur; évite les questions de traduction directe. Retourne uniquement un JSON conforme à ${JSON.stringify(z.toJSONSchema(dailyWordsSchema))}. Déjà connus : ${JSON.stringify(known.map((item) => item.french))}`;
    if (body.provider === "manual" && !body.response)
      return Response.json({ prompt });
    const parsed = dailyWordsSchema.parse(
      parseJson(
        body.response ??
          (await generate(body.provider, prompt, {
            feature: "vocabulary-pack",
            task: "vocabulary-series",
          })),
      ),
    );
    const words = await Promise.all(
      parsed.words.map(async (word) =>
        addFrenchInflections(
          addVocabularyThemeTags(
            word,
            body.focus === "theme" ? [body.theme] : [],
          ),
        ),
      ),
    );
    if (words.length !== body.count)
      throw new Error(
        `La série doit contenir exactement ${body.count} éléments.`,
      );
    if (findDuplicateVocabularyWords(words.map((word) => word.french)).length)
      throw new Error(
        "La réponse contient des mots répétés. Choisissez une seule entrée par mot.",
      );
    const pack = await db.$transaction(async (tx) => {
      const ids: string[] = [];
      for (const word of words) {
        const existing = await reuseVocabularyCard(word.french, word.partOfSpeech, true, tx);
        if (existing) {
          await mergeVocabularyFamilies(tx, existing.id, word);
          ids.push(existing.id);
          continue;
        }
        const normalizedKey = normalizeWord(word.french);
        const saved = await tx.vocabularyItem.upsert({
          where: { normalizedKey },
          create: {
            normalizedKey,
            french: word.french,
            english: word.english,
            definitionFrench: word.definitionFrench,
            grammarFrench: word.grammarFrench,
            partOfSpeech: word.partOfSpeech,
            cefrLevel: word.cefrLevel,
            contextSentence: word.examples[0].french,
            notes: word.notes,
            detailsJson: JSON.stringify(word),
            saved: true,
          },
          update: { saved: true },
        });
        ids.push(saved.id);
      }
      for (const id of ids) await linkVocabularyFamilies(tx, id);
      return tx.vocabularyPack.create({
        data: {
          title:
            body.focus === "verbs"
              ? "Verbes essentiels"
              : body.focus === "connectors"
                ? "Connecteurs essentiels"
                : body.focus === "essential"
                  ? "Français essentiel"
                  : body.theme || "Série surprise",
          cefrLevel: body.level,
          focus: body.focus,
          wordIdsJson: JSON.stringify(ids),
        },
      });
    });
    return Response.json({ id: pack.id });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Vocabulaire", queuedPOST);
