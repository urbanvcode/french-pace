import { cleanLexicalText } from "@/lib/french-expression-text";
import {
  findSavedLexicalMatches,
  vocabularyStorageKey,
} from "@/lib/lexical-lookup";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";
import {
  normalizeWord,
  wordDetailsSchema,
  tenses,
  pronouns,
} from "@/lib/vocabulary";
import { FRENCH_CORPUS } from "@/lib/corpus";
import {
  addFrenchInflections,
  analyzeFrenchForm,
  frenchFormLabel,
} from "@/lib/french-morphology";
import { addVocabularyThemeTags } from "@/lib/vocabulary-themes";
const resultSchema = z.object({
  didYouMean: z.string().trim().max(100).nullable(),
  word: wordDetailsSchema,
});
const COMMON_LEVELS: Record<string, "A1" | "A2" | "B1" | "B2" | "C1"> = {
  tout: "A1",
  reserve: "A2",
  réserve: "A2",
};
async function correctKnownLevel<
  T extends {
    id: string;
    french: string;
    cefrLevel: string;
    detailsJson: string | null;
  },
>(word: T) {
  const key = normalizeWord(word.french);
  const known = FRENCH_CORPUS.find(
    (item) => normalizeWord(item.french) === key,
  );
  const level = known?.cefrLevel || COMMON_LEVELS[key];
  if (!level || level === word.cefrLevel) return word;
  let detailsJson = word.detailsJson;
  try {
    if (detailsJson) {
      const details = JSON.parse(detailsJson);
      details.cefrLevel = level;
      detailsJson = JSON.stringify(details);
    }
  } catch {}
  await db.vocabularyItem.update({
    where: { id: word.id },
    data: { cefrLevel: level, detailsJson },
  });
  return { ...word, cefrLevel: level, detailsJson };
}
function addLearningContext<
  T extends { tags: string[]; examples: { french: string; english: string }[] },
>(
  details: T,
  contextSentence?: string,
  contextSentenceEnglish?: string,
  tags: string[] = [],
) {
  const examples = details.examples;
  return addVocabularyThemeTags(
    {
      ...details,
      tags: Array.from(new Set([...details.tags, ...tags].filter(Boolean))),
      examples,
    },
    [contextSentence || "", contextSentenceEnglish || ""],
  );
}
function withLookupForm<T extends { french: string }>(
  details: T,
  form: string,
) {
  if (normalizeWord(details.french) === normalizeWord(form)) return details;
  const current = (details as T & { lookupForms?: unknown }).lookupForms;
  const lookupForms = Array.isArray(current)
    ? current.filter((item): item is string => typeof item === "string")
    : [];
  if (lookupForms.some((item) => normalizeWord(item) === normalizeWord(form)))
    return details;
  return { ...details, lookupForms: [...lookupForms, form.trim()] };
}
async function rememberSavedLookupForm<
  T extends { id: string; french: string; detailsJson: string | null },
>(word: T, form: string): Promise<T> {
  if (normalizeWord(word.french) === normalizeWord(form)) return word;
  let details: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(word.detailsJson || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      details = parsed as Record<string, unknown>;
  } catch {}
  const baseDetails = { ...details, french: word.french };
  const updatedDetails = withLookupForm(baseDetails, form);
  if (updatedDetails === baseDetails) return word;
  const detailsJson = JSON.stringify(updatedDetails);
  await db.vocabularyItem.update({
    where: { id: word.id },
    data: { detailsJson },
  });
  return { ...word, detailsJson };
}
export async function GET(request: Request) {
  try {
    const query = cleanLexicalText(
      new URL(request.url).searchParams.get("query") || "",
    );
    const context =
      new URL(request.url).searchParams.get("context")?.trim() || "";
    if (!query) return Response.json({ word: null });
    const matches = await findSavedLexicalMatches(
      query,
      new URL(request.url).searchParams.get("partOfSpeech") || undefined,
    );
    const found = matches.length === 1 ? matches[0] : null;
    const word = found ? await correctKnownLevel(found) : null;
    // Analyze the verb inside a grammar phrase as one unit: « que j'aie »
    // becomes the surface form « aie », while the full phrase remains its context.
    const formQuery = query.replace(
      /^(?:que\s+(?:(?:je|tu|il|elle|on|nous|vous|ils|elles)\s+|j['’])?|qu['’](?:il|elle|on|ils|elles)\s+)/iu,
      "",
    );
    const analyses = await analyzeFrenchForm(formQuery);
    const hasSubjunctiveCue =
      /^(?:que\s|qu['’])/iu.test(query) ||
      /\bsubjonctif(?: présent)?\b/iu.test(context) ||
      /\b(?:il faut|il est nécessaire|je veux|je souhaite|bien)\s+que\b/iu.test(
        context,
      );
    let formAnalysis: {
      form: string;
      canonical: string;
      partOfSpeech: string;
      label: string;
      kind: "inflection" | "dérivation";
    } | null = null;
    const candidates = analyses.filter(
      (analysis) =>
        (!word ||
          normalizeWord(analysis.lemma) === normalizeWord(word.french)) &&
        (!word || analysis.partOfSpeech === word.partOfSpeech),
    );
    const lexicalAnalysis =
      candidates.find(
        (analysis) =>
          hasSubjunctiveCue && analysis.features.includes("subjonctif"),
      ) || candidates[0];
    if (lexicalAnalysis) {
      const labelContext = /^(?:que\s|qu['’])/iu.test(query) ? query : context;
      formAnalysis = {
        form: query,
        canonical: word?.french || lexicalAnalysis.lemma,
        partOfSpeech: lexicalAnalysis.partOfSpeech,
        label: frenchFormLabel(lexicalAnalysis.features, labelContext),
        kind: "inflection",
      };
    } else if (word && normalizeWord(word.french) !== normalizeWord(query)) {
      try {
        const details = JSON.parse(word.detailsJson || "{}");
        const relation = Array.isArray(details.wordFamilyRelations)
          ? details.wordFamilyRelations.find(
              (entry: { form?: unknown }) =>
                typeof entry?.form === "string" &&
                normalizeWord(entry.form) === normalizeWord(query),
            )
          : null;
        formAnalysis = {
          form: query,
          canonical: word.french,
          partOfSpeech: relation?.partOfSpeech || "mot",
          label: relation?.relationType
            ? (
                {
                  nominalisation: "nominalisation",
                  adjectif_derive: "adjectif dérivé",
                  adverbe_derive: "adverbe dérivé",
                  forme_feminine: "forme féminine",
                  forme_masculine: "forme masculine",
                  related: "mot lié",
                } as Record<string, string>
              )[String(relation.relationType)] || "mot apparenté"
            : "mot apparenté",
          kind: "dérivation",
        };
      } catch {}
    }
    return Response.json({
      matches: matches.length > 1 ? matches : [],
      formAnalysis,
      word: word
        ? {
            id: word.id,
            french: word.french,
            english: word.english,
            definitionFrench: word.definitionFrench,
            grammarFrench: word.grammarFrench,
            partOfSpeech: word.partOfSpeech,
            cefrLevel: word.cefrLevel,
            notes: word.notes,
            contextSentence: word.contextSentence,
            learned: Boolean(word.learnedAt) || word.status === "mastered",
            status: word.status,
            difficulty: word.difficulty,
            favorite: word.favorite,
            repetitions: word.repetitions,
            detailsJson: word.detailsJson,
          }
        : null,
    });
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    const body = z
      .object({
        query: z
          .string()
          .transform(cleanLexicalText)
          .pipe(z.string().min(1).max(100)),
        provider: z.enum(providers),
        partOfSpeech: z.string().max(40).optional(),
        response: z.string().max(50000).optional(),
        previewOnly: z.boolean().default(false),
        saveWord: wordDetailsSchema.optional(),
        requireFullDetails: z.boolean().default(false),
        contextSentence: z.string().trim().max(2000).optional(),
        contextSentenceEnglish: z.string().trim().max(2000).optional(),
        tags: z.array(z.string().trim().max(50)).max(12).default([]),
      })
      .parse(await jsonBody(request));

    if (body.saveWord) {
      const w = await addFrenchInflections(
        addLearningContext(
          body.saveWord,
          body.contextSentence,
          body.contextSentenceEnglish,
          body.tags,
        ),
      );
      const savedMatches = await findSavedLexicalMatches(
        w.french,
        w.partOfSpeech,
      );
      if (savedMatches.length === 1)
        return Response.json({
          word: await rememberSavedLookupForm(savedMatches[0], body.query),
          existing: true,
        });
      const storageKey = await vocabularyStorageKey(w.french, w.partOfSpeech);
      const word = await db.vocabularyItem.upsert({
        where: { normalizedKey: storageKey },
        create: {
          french: w.french,
          english: w.english,
          definitionFrench: w.definitionFrench,
          grammarFrench: w.grammarFrench,
          partOfSpeech: w.partOfSpeech,
          cefrLevel: w.cefrLevel,
          contextSentence: w.examples[0].french,
          notes: w.notes,
          detailsJson: JSON.stringify(withLookupForm(w, body.query)),
          normalizedKey: storageKey,
          saved: true,
        },
        update: {
          saved: true,
          ...(body.contextSentence
            ? {
                contextSentence: w.examples[0].french,
                detailsJson: JSON.stringify(withLookupForm(w, body.query)),
              }
            : {}),
        },
      });
      return Response.json({ word });
    }

    const matches = await findSavedLexicalMatches(
      body.query,
      body.partOfSpeech,
    );
    const existing = matches.length === 1 ? matches[0] : null;

    if (existing && !body.requireFullDetails) {
      return Response.json({
        word: await correctKnownLevel(existing),
        existing: true,
        didYouMean: null,
      });
    }
    if (existing && body.requireFullDetails) {
      let details: unknown = null;
      try {
        details = JSON.parse(existing.detailsJson || "null");
      } catch {}
      const parsed = wordDetailsSchema.safeParse(details);
      if (parsed.success) {
        const enriched = withLookupForm(
          await addFrenchInflections(
            addLearningContext(
              parsed.data,
              body.contextSentence,
              body.contextSentenceEnglish,
              body.tags,
            ),
          ),
          body.query,
        );
        const updated = await db.vocabularyItem.update({
          where: { id: existing.id },
          data: {
            detailsJson: JSON.stringify(enriched),
            ...(body.contextSentence
              ? { contextSentence: parsed.data.examples[0].french }
              : {}),
          },
        });
        return Response.json({
          word: await correctKnownLevel(updated),
          existing: true,
          didYouMean: null,
        });
      }
    }

    const prompt = `Tu es lexicographe français. Une locution de plusieurs mots (par exemple grâce à, à cause de, si bien que) est une entrée complète : conserve tous ses mots et explique son sens global, sa construction, son registre et sa nuance. Ne la réduis jamais à un mot isolé et ne confonds pas grâce (nom) avec grâce à (locution). L'apprenant a saisi ${JSON.stringify(body.query)} et peut avoir fait une faute, utilisé une forme conjuguée ou décrit phonétiquement un mot. Identifie le mot français canonique le plus probable (infinitif pour un verbe, singulier pour un nom). Crée des exemples courts et autonomes (une phrase chacun), sans reprendre de passage source. Catégorie demandée : ${JSON.stringify(body.partOfSpeech || "à déterminer")}. Si tu corriges réellement la saisie, mets cette forme dans didYouMean, sinon null. Explique le mot dans un français clair, avec des phrases courtes et utiles, et une traduction anglaise concise. Attribue cefrLevel selon la fréquence et la difficulté intrinsèques réelles du mot, indépendamment du niveau de l'apprenant : un mot courant A1/A2 ne devient jamais C2 parce que la personne qui le consulte est avancée. La définition definitionFrench doit être une explication simple et précise d'une seule phrase courte (20 mots maximum), jamais un résumé vague; grammarFrench tient en une ligne utile. Les notes et l'erreur fréquente sont en français; l'anglais est secondaire mais indispensable pour english, les traductions des exemples (examples[].english) et la traduction de l'erreur fréquente (commonMistakeEnglish). Donne pronunciation en IPA et pronunciationSimple comme approximation de lecture destinée à un anglophone : lettres ordinaires, minuscules, aucun symbole IPA, tirets entre syllabes quand utile, chaque son conservé et aucun son ajouté (exemples : « non » → « non », « dire » → « deer », « oui » → « wee », « bonjour » → « bon-zhoor »). Ajoute aussi genre/pluriel si nom, registre, exemples naturels avec traduction, collocations, famille de mots, une erreur fréquente en français (commonMistake) ET sa traduction/explication en anglais (commonMistakeEnglish), 2 à 4 tags pertinents et six tableaux complets si verbe. Dans wordFamilyRelations, indique seulement les dérivés lexicaux réellement apparentés (par exemple verbe → nom en -ment) avec leur type, catégorie grammaticale et une courte nuance; ne mets jamais de temps, participes ou pluriels dans cette liste. L'application calcule les formes fléchies à partir d'un lexique morphologique; retourne "inflections": []. Retourne uniquement JSON conforme à ${JSON.stringify(z.toJSONSchema(resultSchema))}.`;

    const verbInstructions = `Pour un verbe, conjugations contient exactement les six temps ${JSON.stringify(tenses)}. Chaque tableau contient exactement les six pronoms ${JSON.stringify(pronouns)}, avec des formes correctes, y compris le bon auxiliaire au passé composé. Une forme conjuguée comme « doit » donne une fiche pour l'infinitif « devoir ». Contexte du mot : ${JSON.stringify(body.contextSentence || "")}.`;
    if (body.provider === "manual" && !body.response) {
      return Response.json({ prompt: `${prompt}\n${verbInstructions}` });
    }
    let raw =
      body.response ??
      (await generate(body.provider, `${prompt}\n${verbInstructions}`));
    let parsed = resultSchema.safeParse(parseJson(raw));
    // Repair incomplete model output before saving; never relax verb validation.
    for (
      let attempt = 0;
      !parsed.success &&
      attempt < 2 &&
      body.provider !== "manual" &&
      !body.response;
      attempt++
    ) {
      raw = await generate(
        body.provider,
        `${prompt}\n${verbInstructions}\nCorrige cette fiche incomplète et retourne le JSON complet. Erreurs de validation : ${JSON.stringify(parsed.error.issues)}. Fiche à corriger : ${raw}`,
      );
      parsed = resultSchema.safeParse(parseJson(raw));
    }
    if (!parsed.success) throw parsed.error;
    const result = parsed.data;
    const w = withLookupForm(
      await addFrenchInflections(
        addLearningContext(
          result.word,
          body.contextSentence,
          body.contextSentenceEnglish,
          body.tags,
        ),
      ),
      body.query,
    );
    const canonicalMatches = await findSavedLexicalMatches(
      w.french,
      w.partOfSpeech,
    );
    const canonical =
      canonicalMatches.length === 1 ? canonicalMatches[0] : null;
    if (canonical && canonical.id !== existing?.id)
      return Response.json({
        word: await rememberSavedLookupForm(canonical, body.query),
        existing: true,
        didYouMean: result.didYouMean,
      });
    if (body.previewOnly)
      return Response.json({ preview: w, didYouMean: result.didYouMean });
    const storageKey =
      existing?.partOfSpeech === w.partOfSpeech && existing.normalizedKey
        ? existing.normalizedKey
        : await vocabularyStorageKey(w.french, w.partOfSpeech);
    const word = await db.vocabularyItem.upsert({
      where: { normalizedKey: storageKey },
      create: {
        french: w.french,
        english: w.english,
        definitionFrench: w.definitionFrench,
        grammarFrench: w.grammarFrench,
        partOfSpeech: w.partOfSpeech,
        cefrLevel: w.cefrLevel,
        contextSentence: w.examples[0].french,
        notes: w.notes,
        detailsJson: JSON.stringify(w),
        normalizedKey: storageKey,
        saved: true,
      },
      update: {
        english: w.english,
        definitionFrench: w.definitionFrench,
        grammarFrench: w.grammarFrench,
        partOfSpeech: w.partOfSpeech,
        cefrLevel: w.cefrLevel,
        contextSentence: w.examples[0].french,
        notes: w.notes,
        detailsJson: JSON.stringify(w),
        saved: true,
      },
    });

    return Response.json({ word, didYouMean: result.didYouMean });
  } catch (error) {
    return failure(error);
  }
}
