import { z } from "zod";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/schemas";
import { generate, providers } from "@/lib/ai/client";
import { normalizeWord, wordDetailsSchema } from "@/lib/vocabulary";
import { failure, jsonBody } from "@/lib/http";
import { addFrenchInflections } from "@/lib/french-morphology";
import { addVocabularyThemeTags } from "@/lib/vocabulary-themes";
export async function POST(req: Request) {
  try {
    const b = z
      .object({
        id: z.string(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(40000).optional(),
        onlyIfIncomplete: z.boolean().default(false),
      })
      .parse(await jsonBody(req));
    const word = await db.vocabularyItem.findUniqueOrThrow({
      where: { id: b.id },
    });
    if (b.onlyIfIncomplete) {
      try {
        const existingDetails = wordDetailsSchema.safeParse(JSON.parse(word.detailsJson || "null"));
        if (existingDetails.success) return Response.json({ ok: true, details: existingDetails.data, reused: true });
      } catch {}
    }
    const prompt = `Crée une fiche lexicale française précise pour le mot exact ${JSON.stringify(word.french)}, niveau ${word.cefrLevel}. Évalue aussi usageFrequency selon son usage réel au quotidien : very_common (très fréquent), common (courant), occasional (occasionnel) ou rare; évalue la locution dans son ensemble. Il s’agit d’une estimation qualitative, pas d’un rang de corpus. Crée de nouveaux exemples courts et autonomes, une phrase chacun, sans reprendre de passage source. Le français est la langue principale : definitionFrench, grammarFrench, notes, commonMistake, question et explication sont en français; l'anglais reste une aide secondaire mais indispensable pour english, les exemples traduits (examples[].english) et la traduction de l'erreur fréquente (commonMistakeEnglish). Retourne uniquement un JSON conforme à ${JSON.stringify(z.toJSONSchema(wordDetailsSchema))}. Donne pronunciation en IPA et pronunciationSimple comme approximation de lecture destinée à un anglophone : lettres ordinaires, minuscules, aucun symbole IPA, tirets entre syllabes quand utile, et chaque son/syllabe conservé. N'ajoute et ne supprime aucun son. Donne aussi le genre et le pluriel des noms, deux exemples traduits, les collocations, la famille, une erreur fréquente en français (commonMistake) avec sa traduction anglaise (commonMistakeEnglish), 2 à 4 tags pertinents et un QCM à quatre choix avec une seule bonne réponse. Varie le format du QCM; ne demande pas seulement la traduction. Dans wordFamilyRelations, indique uniquement des dérivés de lexique (par exemple une nominalisation en -ment) avec un type, une catégorie grammaticale et une note courte; ne confonds pas ces dérivés avec des formes conjuguées, participes, féminins ou pluriels. Laisse inflections vide : l'application la complète depuis le lexique morphologique français et valide les tableaux simples. Pour un verbe, fournis les six temps pédagogiques et les six personnes, dont le passé composé avec le bon auxiliaire et les pronoms réfléchis si nécessaire. Pour les autres mots, conjugations est vide. Conserve exactement le mot vedette et précise les restrictions grammaticales.`;
    if (b.provider === "manual" && !b.response)
      return Response.json({ prompt });
    const generatedDetails = await addFrenchInflections(wordDetailsSchema.parse(
      parseJson(b.response ?? (await generate(b.provider, prompt))),
    ));
    if (normalizeWord(generatedDetails.french) !== normalizeWord(word.french))
      throw new Error("The response describes a different headword.");
    let previousDetails: {
      tags?: string[];
      examples?: { french: string; english: string }[];
      lookupForms?: string[];
    } = {};
    try { previousDetails = JSON.parse(word.detailsJson || "{}"); } catch {}
    const previousTags = Array.isArray(previousDetails.tags) ? previousDetails.tags.filter((tag): tag is string => typeof tag === "string") : [];
    const examples = generatedDetails.examples;
    const details = addVocabularyThemeTags({
      ...generatedDetails,
      tags: Array.from(new Set([...generatedDetails.tags, ...previousTags])),
      examples,
      ...(Array.isArray(previousDetails.lookupForms)
        ? {
            lookupForms: previousDetails.lookupForms.filter(
              (form): form is string => typeof form === "string",
            ),
          }
        : {}),
    });
    await db.vocabularyItem.update({
      where: { id: word.id },
      data: {
        detailsJson: JSON.stringify(details),
        contextSentence: details.examples[0].french,
        english: details.english,
        definitionFrench: details.definitionFrench,
        grammarFrench: details.grammarFrench,
        partOfSpeech: details.partOfSpeech,
        notes: details.notes,
      },
    });
    return Response.json({ ok: true, details });
  } catch (e) {
    return failure(e);
  }
}
