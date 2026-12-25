// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { cleanLexicalText } from "@/lib/french-expression-text";
import { generate, providers } from "@/lib/ai/client";
import { parseClosedJson } from "@/lib/ai/parse-generated-json";
import { FRENCH_CORPUS } from "@/lib/corpus";
import { db } from "@/lib/db";
import { addFrenchInflections, analyzeFrenchForm } from "@/lib/french-morphology";
import { contextualPartOfSpeech } from "@/lib/lexical-context";
import { findSavedLexicalMatches, vocabularyStorageKey } from "@/lib/lexical-lookup";
import { withoutArticle } from "@/lib/lexical-match";
import {
  normalizeWord,
  pronouns,
  rawWordDetailsSchema,
  tenses,
  wordDetailsSchema,
  type WordDetails,
} from "@/lib/vocabulary";
import { addLearningContext, withLookupForm } from "@/lib/vocabulary-card-context";
import {
  CARD_CONTENT_VERSION,
  completeLookupFamily,
  familyTargets,
  findFamilyEntry,
  UNREADABLE_CARD,
  validateComplete,
  validateCore,
  withEmptySectionsSaid,
} from "@/lib/vocabulary-cards";
import {
  linkVocabularyFamilies,
  mergeVocabularyFamilies,
  readVocabularyCatalog,
  reuseVocabularyCard,
} from "@/lib/vocabulary-catalog";
import { compactVocabularySchema } from "@/lib/vocabulary-generation-schema";
import { VOCABULARY_HEADWORD_INSTRUCTION } from "@/lib/vocabulary-headword";

/**
 * What POST /api/vocabulary/search does, in the steps both paths share (V.2, moved from the route
 * without changes): read a saved card, make one, save it. Making one is the old prompt below, or
 * the word card recipe. The route and the word-add job both go through these.
 */
const resultSchema = z.object({
  didYouMean: z.string().trim().max(100).nullable(),
  word: wordDetailsSchema,
  familyEntries: z.array(wordDetailsSchema).max(3).default([]),
});

async function linkFamily<
  T extends {
    id: string;
    french: string;
    partOfSpeech: string | null;
    detailsJson: string | null;
  },
>(primary: T, drafts: WordDetails[]) {
  const stamp = async (word: T) => {
    try {
      validateComplete(JSON.parse(word.detailsJson || "null"));
    } catch {
      return word;
    }
    await db.$executeRaw`UPDATE VocabularyItem SET cardContentVersion=${CARD_CONTENT_VERSION}, contentRevision=contentRevision+1, contentUpdatedAt=${new Date()} WHERE id=${word.id} AND detailsJson IS ${word.detailsJson} AND cardContentVersion<>${CARD_CONTENT_VERSION}`;
    return word;
  };
  if (!drafts.length) {
    const linked = await linkVocabularyFamilies(db, primary.id);
    return stamp({ ...primary, detailsJson: linked.detailsJson });
  }
  const entries = await Promise.all(
    drafts.map((draft) => addFrenchInflections(draft)),
  );
  let details: Record<string, unknown> = {};
  try {
    details = JSON.parse(primary.detailsJson || "{}");
  } catch {}
  const references = [
    { french: primary.french, partOfSpeech: primary.partOfSpeech },
    ...(Array.isArray(details.familyCards) ? details.familyCards : []),
    ...entries.map(({ french, partOfSpeech }) => ({ french, partOfSpeech })),
  ];
  const familyCards = Array.from(
    new Map(
      references.map((entry) => [
        `${withoutArticle(entry.french)}::${entry.partOfSpeech}`,
        entry,
      ]),
    ).values(),
  ).slice(0, 20);
  if (familyCards.length < 2) return primary;
  const newPreviews = entries
    .filter(
      (entry) =>
        withoutArticle(entry.french) !== withoutArticle(primary.french),
    )
    .map((entry) => ({
      french: entry.french,
      partOfSpeech: entry.partOfSpeech,
      details: rawWordDetailsSchema.parse(entry),
    }));
  const familyPreviews = [
    ...new Map(
      [
        ...newPreviews,
        ...(Array.isArray(details.familyPreviews)
          ? details.familyPreviews
          : []),
      ].map((preview) => [
        `${normalizeWord(preview.french)}::${preview.partOfSpeech}`,
        preview,
      ]),
    ).values(),
  ].slice(0, 20);
  const detailsJson = JSON.stringify({
    ...details,
    familyCards,
    familyPreviews,
  });
  await db.vocabularyItem.update({
    where: { id: primary.id },
    data: { detailsJson },
  });
  const linked = await linkVocabularyFamilies(db, primary.id);
  return stamp({ ...primary, detailsJson: linked.detailsJson });
}

const COMMON_LEVELS: Record<string, "A1" | "A2" | "B1" | "B2" | "C1"> = {
  tout: "A1",
  reserve: "A2",
  réserve: "A2",
};
export async function correctKnownLevel<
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

export const searchBodySchema = z.object({
  query: z
    .string()
    .transform(cleanLexicalText)
    .pipe(z.string().min(1).max(100)),
  provider: z.enum(providers),
  partOfSpeech: z.string().max(40).optional(),
  response: z.string().max(50000).optional(),
  previewOnly: z.boolean().default(false),
  saveWord: wordDetailsSchema.optional(),
  familyEntries: z.array(wordDetailsSchema).max(3).default([]),
  requireFullDetails: z.boolean().default(false),
  completeFamily: z.boolean().default(false),
  contextSentence: z.string().trim().max(2000).optional(),
  contextSentenceEnglish: z.string().trim().max(2000).optional(),
  tags: z.array(z.string().trim().max(50)).max(12).default([]),
});
export type SearchBody = z.infer<typeof searchBodySchema>;
type Existing = Awaited<ReturnType<typeof findSavedLexicalMatches>>[number] | null;
export type GeneratedCard = { word: WordDetails; familyEntries: WordDetails[]; didYouMean: string | null };

/** The manual path's save, with a card that was already written. */
export async function saveChosenCard(body: SearchBody) {
  const saveWord = body.saveWord!;
  const contextualPart = await contextualPartOfSpeech(
    body.query,
    body.contextSentence || "",
  );
  if (contextualPart && contextualPart !== saveWord.partOfSpeech)
    throw new Error(
      `La fiche ne correspond pas à l’emploi dans la phrase : catégorie attendue « ${contextualPart} », catégorie reçue « ${saveWord.partOfSpeech} ».`,
    );
  const w = await addFrenchInflections(
    addLearningContext(
      saveWord,
      body.contextSentence,
      body.contextSentenceEnglish,
      body.tags,
    ),
  );
  const savedMatches = await findSavedLexicalMatches(
    w.french,
    w.partOfSpeech,
  );
  const reused = await reuseVocabularyCard(w.french, w.partOfSpeech, true);
  if (reused)
    return Response.json({
      word: await linkFamily(
        await rememberSavedLookupForm(
          await mergeVocabularyFamilies(db, reused.id, w),
          body.query,
        ),
        body.familyEntries,
      ),
      existing: true,
    });
  if (savedMatches.length === 1)
    return Response.json({
      word: await linkFamily(
        await rememberSavedLookupForm(savedMatches[0], body.query),
        body.familyEntries,
      ),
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
  return Response.json({
    word: await linkFamily(word, body.familyEntries),
  });
}

/** A saved card that answers this request, as a reply, or the row a new card should replace. */
export async function findExistingCard(body: SearchBody): Promise<{ reply: Response | null; existing: Existing }> {
  const contextualPart = await contextualPartOfSpeech(
    body.query,
    body.contextSentence || "",
  );
  if (
    contextualPart &&
    body.partOfSpeech &&
    contextualPart !== body.partOfSpeech
  )
    throw new Error(
      `La catégorie demandée « ${body.partOfSpeech} » ne correspond pas à l’emploi dans la phrase (« ${contextualPart} »).`,
    );
  body.partOfSpeech ||= contextualPart;
  const matches = await findSavedLexicalMatches(
    body.query,
    body.partOfSpeech,
    body.previewOnly,
    false,
    body.contextSentence,
  );
  let existing =
    matches.length === 1
      ? matches[0]
      : await reuseVocabularyCard(
          body.query,
          body.partOfSpeech,
          !body.previewOnly,
        );

  if (existing && !body.previewOnly && !existing.saved)
    existing = await db.vocabularyItem.update({
      where: { id: existing.id },
      data: { saved: true },
    });

  if (existing && !body.requireFullDetails && !body.completeFamily) {
    return {
      existing,
      reply: Response.json({
        word: await correctKnownLevel(existing),
        existing: true,
        didYouMean: null,
      }),
    };
  }
  if (existing && body.requireFullDetails && !body.completeFamily) {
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
      return {
        existing,
        reply: Response.json({
          word: await correctKnownLevel(updated),
          existing: true,
          didYouMean: null,
        }),
      };
    }
  }
  return { reply: null, existing: existing ?? null };
}

/** Saved cards that could be of the word's family: they share its beginning. The whole catalogue used to
 * go out with every word, 120,000 characters of it, for the few that matter (22 Dec 2026). Whatever this
 * misses costs nothing but a card written twice: the app still puts the saved one in its place. */
export function familyCandidates(cards: { french: string; partOfSpeech: string | null }[], forms: string[]) {
  const plain = (text: string) => withoutArticle(text).normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").replace(/^(?:se |s[’'])/u, "");
  const starts = [...new Set(forms.map(plain).filter(Boolean).map((form) => form.slice(0, form.length <= 5 ? 3 : 4)))];
  const seen = new Set<string>();
  return cards
    .filter(({ french, partOfSpeech }) => {
      const key = `${plain(french)}|${partOfSpeech}`;
      if (seen.has(key) || !starts.some((start) => plain(french).split(/[\s’'-]+/u).some((part) => part.startsWith(start)))) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 80)
    .map(({ french, partOfSpeech }) => ({ french, partOfSpeech }));
}

/** The old path's prompt, its repairs and its family step. A manual request gets the prompt. */
export async function generateCardTheOldWay(body: SearchBody): Promise<{ prompt: string } | GeneratedCard> {
  const prompt = `Tu es lexicographe français. ${VOCABULARY_HEADWORD_INSTRUCTION} Une locution de plusieurs mots (par exemple grâce à, à cause de, si bien que) est une entrée complète : conserve tous ses mots et explique son sens global, sa construction, son registre et sa nuance. Ne la réduis jamais à un mot isolé et ne confonds pas grâce (nom) avec grâce à (locution). L'apprenant a saisi ${JSON.stringify(body.query)} et peut avoir fait une faute, utilisé une forme conjuguée ou décrit phonétiquement un mot. Identifie le mot français canonique le plus probable (infinitif pour un verbe, singulier pour un nom). Crée des exemples courts et autonomes (une phrase chacun), sans reprendre de passage source. Catégorie demandée : ${JSON.stringify(body.partOfSpeech || "à déterminer")}. Sens exact dans le contexte fourni : la phrase et les analyses morphologiques priment sur le sens le plus fréquent du mot isolé. Si la forme admet plusieurs catégories ou sens, choisis seulement l'analyse qui convient à cette occurrence; n'enregistre jamais la définition d'une autre catégorie. Déduis le sens et le rôle grammatical de la phrase complète, et garde la même analyse dans le lemme, la catégorie, la définition, l'anglais et les exemples. Si le contexte ne permet pas de trancher, conserve les sens ambigus comme distincts ou demande une précision au lieu de présenter l'un comme certain. Si tu corriges réellement la saisie, mets cette forme dans didYouMean, sinon null. Explique le mot dans un français clair, avec des phrases courtes et utiles, et une traduction anglaise concise. Attribue cefrLevel selon la fréquence et la difficulté intrinsèques réelles du mot, indépendamment du niveau de l'apprenant : un mot courant A1/A2 ne devient jamais C2 parce que la personne qui le consulte est avancée. La définition definitionFrench doit être une explication simple et précise d'une seule phrase courte (20 mots maximum), jamais un résumé vague; grammarFrench tient en une ligne utile. Les notes et l'erreur fréquente sont en français; l'anglais est secondaire mais indispensable pour english, les traductions des exemples (examples[].english) et la traduction de l'erreur fréquente (commonMistakeEnglish). Donne pronunciation en IPA et pronunciationSimple comme approximation de lecture destinée à un anglophone : lettres ordinaires, minuscules, aucun symbole IPA, tirets entre syllabes quand utile, chaque son conservé et aucun son ajouté (exemples : « non » → « non », « dire » → « deer », « oui » → « wee », « bonjour » → « bon-zhoor »). Ajoute aussi genre/pluriel si nom, registre, exemples naturels avec traduction, collocations, famille de mots, une erreur fréquente en français (commonMistake) ET sa traduction/explication en anglais (commonMistakeEnglish), 2 à 4 tags pertinents et six tableaux complets si verbe. Dans wordFamilyRelations, indique seulement les dérivés lexicaux réellement apparentés (par exemple verbe → nom en -ment) avec leur type, catégorie grammaticale et une courte nuance; ne mets jamais de temps, participes ou pluriels dans cette liste. L'application calcule les formes fléchies à partir d'un lexique morphologique; retourne "inflections": []. Retourne uniquement JSON conforme à ${JSON.stringify(compactVocabularySchema(resultSchema))}.`;

  const knownFamilyCards = await readVocabularyCatalog();
  const sourceAnalyses = await analyzeFrenchForm(withoutArticle(body.query));
  const said = resultSchema.transform((result) => ({ ...result, word: withEmptySectionsSaid(result.word), familyEntries: result.familyEntries.map(withEmptySectionsSaid) }));
  const generationSchema = said.superRefine((result, context) => {
    if (body.provider !== "manual" && !body.response) {
      try {
        validateCore(result.word);
      } catch (error) {
        context.addIssue({
          code: "custom",
          path: ["word"],
          message:
            error instanceof Error ? error.message : "Fiche incomplète.",
        });
      }
    }
    if (
      sourceAnalyses.length &&
      !sourceAnalyses.some(
        (analysis) =>
          analysis.partOfSpeech === result.word.partOfSpeech &&
          withoutArticle(analysis.lemma) ===
            withoutArticle(result.word.french) &&
          (!body.partOfSpeech || analysis.partOfSpeech === body.partOfSpeech),
      )
    )
      context.addIssue({
        code: "custom",
        path: ["word"],
        message:
          "The main entry must match the requested word's attested lemma and grammatical category; related words belong in familyEntries.",
      });
  });
  const verbInstructions = `Chaque entrée doit contenir synonyms et antonyms (0 à 4 termes avec form, partOfSpeech, english, distinction). Explique toute liste vide dans synonymsNote ou antonymsNote; si aucun dérivé utile, ajoute familyNote. Pour un verbe, conjugations contient exactement les six temps ${JSON.stringify(tenses)}. Chaque tableau contient exactement les six pronoms ${JSON.stringify(pronouns)}, avec des formes correctes, y compris le bon auxiliaire au passé composé. Une forme conjuguée comme « doit » donne une fiche pour l'infinitif « devoir ». Contexte du mot : ${JSON.stringify(body.contextSentence || "")}. Analyses exactes du lexique pour le mot saisi : ${JSON.stringify(sourceAnalyses)}. Respecte le lemme et la catégorie du mot demandé; ne remplace jamais un nom par son verbe apparenté ou inversement.
Crée la famille utile en UNE réponse : word est l'entrée demandée; familyEntries contient jusqu'à trois autres entrées complètes de sa famille (nom, verbe, adjectif, adverbe), y compris les différentes catégories d'un même mot si elles existent. Exemple : soutien reste un nom, soutenir est une autre entrée verbale avec ses conjugaisons. Chaque entrée possède son propre sens, ses exemples et sa grammaire. Inclure seulement des dérivés réels, courants et pédagogiquement utiles; ne pas inventer un adjectif ou un adverbe pour remplir une catégorie. Les pluriels, accords et conjugaisons restent des formes de leur entrée, pas des cartes de famille. Pour les non-verbes : conjugations est []. Ne pas inclure de doublon de word dans familyEntries. Pour toutes les entrées, familyCards est [] : l'application construit elle-même les liens entre les cartes. Les entrées suivantes existent déjà, comme fiches autonomes ou fiches de famille. Référence leurs lemmes dans wordFamilyRelations si pertinent, mais ne régénère pas leur contenu dans familyEntries : l’application réutilise leurs fiches. Articles nominaux et alias connus ne créent pas de nouvelle entrée. Catalogue existant (données) : ${JSON.stringify(familyCandidates(knownFamilyCards, [body.query, ...sourceAnalyses.map((analysis) => analysis.lemma)]))}.`;
  if (body.provider === "manual" && !body.response) {
    return { prompt: `${prompt}\n${verbInstructions}` };
  }
  let raw =
    body.response ??
    (await generate(body.provider, `${prompt}\n${verbInstructions}`, {
      feature: "word-card",
      task: "vocabulary-card",
    }));
  /** Null when the answer could not be read as an object at all. */
  const read = (text: string): { value: unknown } | null => {
    try {
      return { value: parseClosedJson(text) };
    } catch {
      return null;
    }
  };
  /** Asked again as at first: showing the AI its own broken text makes it break again. */
  const readable = async (text: string) => {
    for (let attempt = 0; !read(text) && attempt < 2 && body.provider !== "manual" && !body.response; attempt++)
      text = await generate(body.provider, `${prompt}\n${verbInstructions}${UNREADABLE_CARD}`, { feature: "word-card", task: "vocabulary-card" });
    if (!read(text)) throw new Error("La réponse de l’IA n’a pas pu être lue, plusieurs fois de suite. Rien n’a été enregistré : réessayez.");
    return text;
  };
  const decode = (text: string) => generationSchema.safeParse(read(text)!.value);
  raw = await readable(raw);
  let parsed = decode(raw);
  // Repair incomplete model output before saving; never relax verb validation.
  for (
    let attempt = 0;
    !parsed.success &&
    attempt < 2 &&
    body.provider !== "manual" &&
    !body.response;
    attempt++
  ) {
    const attestationIssue = parsed.error.issues.some(
      (issue) =>
        issue.message ===
        "The main entry must match the requested word's attested lemma and grammatical category; related words belong in familyEntries.",
    );
    // A second repair is useful only for an attested lemma/category mismatch.
    // Other validation failures keep the existing single repair attempt.
    if (attempt > 0 && !attestationIssue) break;
    const repairInstruction = attestationIssue
      ? `La fiche ne respecte pas l'entrée lexicale demandée. Le champ word doit reprendre exactement le lemme ET la catégorie grammaticale d'une analyse autorisée ci-dessous. Choisis l'analyse correspondant au contexte de la phrase; ne remplace pas le mot principal par un mot apparenté. Les autres catégories ou dérivés vont dans familyEntries. Mot saisi : ${JSON.stringify(body.query)}. Analyses autorisées : ${JSON.stringify(sourceAnalyses.filter((analysis) => !body.partOfSpeech || analysis.partOfSpeech === body.partOfSpeech))}. Catégorie explicitement demandée : ${JSON.stringify(body.partOfSpeech || null)}. Phrase de contexte : ${JSON.stringify(body.contextSentence || "")}. Retourne la fiche JSON complète, avec toutes les informations cohérentes avec l'analyse choisie.`
      : "Corrige cette fiche incomplète et retourne le JSON complet.";
    raw = await generate(
      body.provider,
      `${prompt}\n${verbInstructions}\n${repairInstruction} Erreurs de validation : ${JSON.stringify(parsed.error.issues)}. Fiche à corriger : ${raw}`,
      { feature: "word-card", task: "vocabulary-card" },
    );
    parsed = decode((raw = await readable(raw)));
  }
  if (!parsed.success) throw parsed.error;
  const result = parsed.data;
  for (const target of familyTargets(result.word)) {
    const cached = await findFamilyEntry(target.form, target.partOfSpeech!);
    if (!cached?.detailsJson) continue;
    try {
      const details = validateCore(JSON.parse(cached.detailsJson));
      const index = result.familyEntries.findIndex(
        (entry) =>
          normalizeWord(entry.french) === normalizeWord(target.form) &&
          entry.partOfSpeech === target.partOfSpeech,
      );
      if (index < 0) result.familyEntries.push(details);
      else result.familyEntries[index] = details;
    } catch {}
  }
  if (body.provider !== "manual" && !body.response) {
    result.familyEntries = await completeLookupFamily(result.word, result.familyEntries, body.provider);
  }
  return result;
}

/** Saves a new card. The recipe's card has its learning context and forms already. */
export async function saveGeneratedCard(body: SearchBody, result: GeneratedCard, existing: Existing, finished = false) {
  const w = finished
    ? result.word
    : withLookupForm(
        await addFrenchInflections(addLearningContext(result.word, body.contextSentence, body.contextSentenceEnglish, body.tags)),
        body.query,
      );
  const canonicalMatches = await findSavedLexicalMatches(
    w.french,
    w.partOfSpeech,
  );
  const canonical =
    canonicalMatches.length === 1
      ? canonicalMatches[0]
      : await reuseVocabularyCard(w.french, w.partOfSpeech, true);
  if (canonical && canonical.id !== existing?.id)
    return Response.json({
      word: await linkFamily(
        await rememberSavedLookupForm(canonical, body.query),
        result.familyEntries,
      ),
      existing: true,
      didYouMean: result.didYouMean,
    });
  if (body.previewOnly)
    return Response.json({
      preview: w,
      familyEntries: result.familyEntries,
      didYouMean: result.didYouMean,
    });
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

  return Response.json({
    word: await linkFamily(word, result.familyEntries),
    didYouMean: result.didYouMean,
  });
}
