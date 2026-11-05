import { verifiedContextForm } from "@/lib/word-context-result";
import { withAIQueue } from "@/lib/ai/request-queue";
import {
  reuseVocabularyCard,
  linkVocabularyFamilies,
  readVocabularyCatalog,
  mergeVocabularyFamilies,
} from "@/lib/vocabulary-catalog";
import { cleanLexicalText } from "@/lib/french-expression-text";
import {
  findSavedLexicalMatches,
  contextualFrenchVerb,
  vocabularyStorageKey,
} from "@/lib/lexical-lookup";
import { z } from "zod";
import { compactVocabularySchema } from "@/lib/vocabulary-generation-schema";
import {
  validateCore,
  completeLookupFamily,
  validateComplete,
  familyTargets,
  findFamilyEntry,
  CARD_CONTENT_VERSION,
} from "@/lib/vocabulary-cards";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { safeParseGeneratedJson } from "@/lib/ai/validated-json";
import {
  normalizeWord,
  wordDetailsSchema,
  rawWordDetailsSchema,
  tenses,
  pronouns,
  type WordDetails,
} from "@/lib/vocabulary";
import { FRENCH_CORPUS } from "@/lib/corpus";
import {
  addFrenchInflections,
  analyzeFrenchForm,
  frenchFormLabel,
} from "@/lib/french-morphology";
import { addVocabularyThemeTags } from "@/lib/vocabulary-themes";
import { vocabularySearchKey } from "@/lib/vocabulary-search";
import { VOCABULARY_HEADWORD_INSTRUCTION } from "@/lib/vocabulary-headword";
import { withoutArticle } from "@/lib/lexical-match";
import { contextualPartOfSpeech } from "@/lib/lexical-context";
import { cachedContextHelp } from "@/lib/server/word-context-help";
import {
  cliticNote,
  resolveNousVous,
  splitFrenchClitics,
} from "@/lib/french-clitics";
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

function bestContextualMatch<
  T extends {
    french: string;
    english: string;
    partOfSpeech: string | null;
    contextSentence: string | null;
    detailsJson: string | null;
  },
>(matches: T[], query: string, context: string): T | null {
  if (matches.length < 2 || !context) return null;
  const stop = new Set(
    "alors après assez aucun aucune aussi autre avant avec avoir beaucoup bien car ce ces cet cette chez comme comment dans de des du elle elles en encore est et être eux faire fait fois il ils je la le les leur lui mais même mes moi mon ne nos notre nous on ou par pas peu plus pour pourquoi quand que qui sa se ses si son sous sur ta te tes toi ton tous tout très tu un une vos votre vous y".split(
      " ",
    ),
  );
  const queryWords = new Set(
    vocabularySearchKey(query).match(/[a-z0-9à-ÿœ]+/giu) || [],
  );
  const contextWords = new Set(
    (vocabularySearchKey(context).match(/[a-z0-9à-ÿœ]+/giu) || []).filter(
      (word) => word.length > 3 && !stop.has(word) && !queryWords.has(word),
    ),
  );
  if (contextWords.size < 2) return null;
  const scored = matches
    .map((word) => {
      let details: Record<string, unknown> = {};
      try {
        details = JSON.parse(word.detailsJson || "{}");
      } catch {}
      const examples = Array.isArray(details.examples) ? details.examples : [];
      const sources = [
        word.contextSentence || "",
        ...examples.map((item: { french?: unknown }) =>
          typeof item?.french === "string" ? item.french : "",
        ),
      ];
      const score = Math.max(
        0,
        ...sources.map((source) => {
          const words = new Set(
            vocabularySearchKey(source).match(/[a-z0-9à-ÿœ]+/giu) || [],
          );
          return [...contextWords].filter((token) => words.has(token)).length;
        }),
      );
      return { word, score };
    })
    .sort((a, b) => b.score - a.score);
  return scored[0].score >= 2 && scored[0].score > scored[1].score
    ? scored[0].word
    : null;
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
    const formQuery = query.replace(
      /^(?:que\s+(?:(?:je|tu|il|elle|on|nous|vous|ils|elles)\s+|j['’])?|qu['’](?:il|elle|on|ils|elles)\s+)/iu,
      "",
    );
    const wholeAnalyses = await analyzeFrenchForm(formQuery);
    // « pense-t-elle », « donne-moi »: no dictionary lists the hyphenated
    // form, so look up the verb and explain the attached pronouns.
    const splitForm = wholeAnalyses.length ? null : splitFrenchClitics(formQuery);
    const verbAnalyses = splitForm
      ? (await analyzeFrenchForm(splitForm.verb)).filter(
          (analysis) => analysis.partOfSpeech === "verbe",
        )
      : [];
    const clitics =
      splitForm && verbAnalyses.length
        ? resolveNousVous(splitForm, query, context)
        : null;
    const lookup = clitics?.verb || query;
    const analyses = clitics
      ? clitics.kind === "imperative"
        ? [
            ...verbAnalyses.filter((analysis) => analysis.features.includes("impératif")),
            ...verbAnalyses.filter((analysis) => !analysis.features.includes("impératif")),
          ]
        : // « dit-elle » is far more often present than passé simple.
          [...verbAnalyses].sort(
            (a, b) =>
              Number(b.features.includes("présent")) -
              Number(a.features.includes("présent")),
          )
      : wholeAnalyses;
    const requestedPartOfSpeech =
      new URL(request.url).searchParams.get("partOfSpeech") ||
      (clitics ? "verbe" : await contextualPartOfSpeech(query, context));
    const contextualVerb =
      !clitics && (!requestedPartOfSpeech || requestedPartOfSpeech === "verbe")
        ? await contextualFrenchVerb(query, context)
        : undefined;
    const savedMatches = await findSavedLexicalMatches(
      lookup,
      requestedPartOfSpeech,
      false,
      new URL(request.url).searchParams.get("fresh") !== "1",
      context,
    );
    const matches = contextualVerb
      ? savedMatches.filter(
          (entry) =>
            entry.partOfSpeech === "verbe" &&
            normalizeWord(entry.french) === normalizeWord(contextualVerb.lemma),
        )
      : savedMatches;
    const found = matches.length === 1 ? matches[0] : null;
    const contextualWord = found
      ? null
      : bestContextualMatch(matches, lookup, context);
    const word = found ? await correctKnownLevel(found) : null;
    const selectedWord = word || contextualWord;
    // Analyze the verb inside a grammar phrase as one unit: « que j'aie »
    // becomes the surface form « aie », while the full phrase remains its context.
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
      note?: string;
    } | null = null;
    const candidates = analyses.filter(
      (analysis) =>
        (!requestedPartOfSpeech ||
          analysis.partOfSpeech === requestedPartOfSpeech) &&
        (!selectedWord ||
          withoutArticle(analysis.lemma) ===
            withoutArticle(selectedWord.french)) &&
        (!selectedWord || analysis.partOfSpeech === selectedWord.partOfSpeech),
    );
    const lexicalAnalysis =
      candidates.find(
        (analysis) =>
          hasSubjunctiveCue && analysis.features.includes("subjonctif"),
      ) ||
      contextualVerb ||
      candidates[0];
    if (lexicalAnalysis) {
      // The attached pronoun, not the sentence, gives the person of « dit-elle ».
      const labelContext = clitics
        ? clitics.kind === "imperative"
          ? clitics.verb
          : `${clitics.pronouns[0]} ${clitics.verb}`
        : /^(?:que\s|qu['’])/iu.test(query)
          ? query
          : context;
      formAnalysis = {
        form: query,
        canonical: selectedWord?.french || lexicalAnalysis.lemma,
        partOfSpeech: lexicalAnalysis.partOfSpeech,
        label: frenchFormLabel(
          lexicalAnalysis.features,
          labelContext,
          clitics?.verb || formQuery,
        ),
        kind: "inflection",
        ...(clitics
          ? {
              note: cliticNote(
                clitics,
                query,
                selectedWord?.french || lexicalAnalysis.lemma,
                context,
              ),
            }
          : {}),
      };
    } else if (
      selectedWord &&
      normalizeWord(selectedWord.french) !== normalizeWord(lookup)
    ) {
      try {
        const details = JSON.parse(selectedWord.detailsJson || "{}");
        const relation = Array.isArray(details.wordFamilyRelations)
          ? details.wordFamilyRelations.find(
              (entry: { form?: unknown }) =>
                typeof entry?.form === "string" &&
                normalizeWord(entry.form) === normalizeWord(query),
            )
          : null;
        formAnalysis = {
          form: query,
          canonical: selectedWord.french,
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
    const contextHelp = context ? await cachedContextHelp(query, context) : null;
    formAnalysis = verifiedContextForm(formAnalysis, contextHelp, query) ?? null;
    return Response.json({
      matches: matches.length > 1 ? matches : [],
      contextHelp,
      contextualWord: contextualWord
        ? {
            french: contextualWord.french,
            english: contextualWord.english,
            partOfSpeech: contextualWord.partOfSpeech,
          }
        : null,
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
            saved: word.saved,
            detailsJson: word.detailsJson,
          }
        : null,
    });
  } catch (error) {
    return failure(error);
  }
}
async function queuedPOST(request: Request) {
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
        familyEntries: z.array(wordDetailsSchema).max(3).default([]),
        requireFullDetails: z.boolean().default(false),
        completeFamily: z.boolean().default(false),
        contextSentence: z.string().trim().max(2000).optional(),
        contextSentenceEnglish: z.string().trim().max(2000).optional(),
        tags: z.array(z.string().trim().max(50)).max(12).default([]),
      })
      .parse(await jsonBody(request));

    if (body.saveWord) {
      const contextualPart = await contextualPartOfSpeech(
        body.query,
        body.contextSentence || "",
      );
      if (contextualPart && contextualPart !== body.saveWord.partOfSpeech)
        throw new Error(
          `La fiche ne correspond pas à l’emploi dans la phrase : catégorie attendue « ${contextualPart} », catégorie reçue « ${body.saveWord.partOfSpeech} ».`,
        );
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
      return Response.json({
        word: await correctKnownLevel(existing),
        existing: true,
        didYouMean: null,
      });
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
        return Response.json({
          word: await correctKnownLevel(updated),
          existing: true,
          didYouMean: null,
        });
      }
    }

    const prompt = `Tu es lexicographe français. ${VOCABULARY_HEADWORD_INSTRUCTION} Une locution de plusieurs mots (par exemple grâce à, à cause de, si bien que) est une entrée complète : conserve tous ses mots et explique son sens global, sa construction, son registre et sa nuance. Ne la réduis jamais à un mot isolé et ne confonds pas grâce (nom) avec grâce à (locution). L'apprenant a saisi ${JSON.stringify(body.query)} et peut avoir fait une faute, utilisé une forme conjuguée ou décrit phonétiquement un mot. Identifie le mot français canonique le plus probable (infinitif pour un verbe, singulier pour un nom). Crée des exemples courts et autonomes (une phrase chacun), sans reprendre de passage source. Catégorie demandée : ${JSON.stringify(body.partOfSpeech || "à déterminer")}. Sens exact dans le contexte fourni : la phrase et les analyses morphologiques priment sur le sens le plus fréquent du mot isolé. Si la forme admet plusieurs catégories ou sens, choisis seulement l'analyse qui convient à cette occurrence; n'enregistre jamais la définition d'une autre catégorie. Déduis le sens et le rôle grammatical de la phrase complète, et garde la même analyse dans le lemme, la catégorie, la définition, l'anglais et les exemples. Si le contexte ne permet pas de trancher, conserve les sens ambigus comme distincts ou demande une précision au lieu de présenter l'un comme certain. Si tu corriges réellement la saisie, mets cette forme dans didYouMean, sinon null. Explique le mot dans un français clair, avec des phrases courtes et utiles, et une traduction anglaise concise. Attribue cefrLevel selon la fréquence et la difficulté intrinsèques réelles du mot, indépendamment du niveau de l'apprenant : un mot courant A1/A2 ne devient jamais C2 parce que la personne qui le consulte est avancée. La définition definitionFrench doit être une explication simple et précise d'une seule phrase courte (20 mots maximum), jamais un résumé vague; grammarFrench tient en une ligne utile. Les notes et l'erreur fréquente sont en français; l'anglais est secondaire mais indispensable pour english, les traductions des exemples (examples[].english) et la traduction de l'erreur fréquente (commonMistakeEnglish). Donne pronunciation en IPA et pronunciationSimple comme approximation de lecture destinée à un anglophone : lettres ordinaires, minuscules, aucun symbole IPA, tirets entre syllabes quand utile, chaque son conservé et aucun son ajouté (exemples : « non » → « non », « dire » → « deer », « oui » → « wee », « bonjour » → « bon-zhoor »). Ajoute aussi genre/pluriel si nom, registre, exemples naturels avec traduction, collocations, famille de mots, une erreur fréquente en français (commonMistake) ET sa traduction/explication en anglais (commonMistakeEnglish), 2 à 4 tags pertinents et six tableaux complets si verbe. Dans wordFamilyRelations, indique seulement les dérivés lexicaux réellement apparentés (par exemple verbe → nom en -ment) avec leur type, catégorie grammaticale et une courte nuance; ne mets jamais de temps, participes ou pluriels dans cette liste. L'application calcule les formes fléchies à partir d'un lexique morphologique; retourne "inflections": []. Retourne uniquement JSON conforme à ${JSON.stringify(compactVocabularySchema(resultSchema))}.`;

    const knownFamilyCards = await readVocabularyCatalog();
    const sourceAnalyses = await analyzeFrenchForm(withoutArticle(body.query));
    const generationSchema = resultSchema.superRefine((result, context) => {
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
Crée la famille utile en UNE réponse : word est l'entrée demandée; familyEntries contient jusqu'à trois autres entrées complètes de sa famille (nom, verbe, adjectif, adverbe), y compris les différentes catégories d'un même mot si elles existent. Exemple : soutien reste un nom, soutenir est une autre entrée verbale avec ses conjugaisons. Chaque entrée possède son propre sens, ses exemples et sa grammaire. Inclure seulement des dérivés réels, courants et pédagogiquement utiles; ne pas inventer un adjectif ou un adverbe pour remplir une catégorie. Les pluriels, accords et conjugaisons restent des formes de leur entrée, pas des cartes de famille. Pour les non-verbes : conjugations est []. Ne pas inclure de doublon de word dans familyEntries. Pour toutes les entrées, familyCards est [] : l'application construit elle-même les liens entre les cartes. Les entrées suivantes existent déjà, comme fiches autonomes ou fiches de famille. Référence leurs lemmes dans wordFamilyRelations si pertinent, mais ne régénère pas leur contenu dans familyEntries : l’application réutilise leurs fiches. Articles nominaux et alias connus ne créent pas de nouvelle entrée. Catalogue existant (données) : ${JSON.stringify(knownFamilyCards.map(({ french, partOfSpeech }) => ({ french, partOfSpeech })))}.`;
    if (body.provider === "manual" && !body.response) {
      return Response.json({ prompt: `${prompt}\n${verbInstructions}` });
    }
    let raw =
      body.response ??
      (await generate(body.provider, `${prompt}\n${verbInstructions}`, {
        feature: "word-card",
        task: "vocabulary-card",
      }));
    const decode = (text: string) => safeParseGeneratedJson(generationSchema, text);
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
      parsed = decode(raw);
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
      result.familyEntries = await completeLookupFamily(
        result.word,
        result.familyEntries,
        body.provider,
      );
    }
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
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Fiche de vocabulaire", queuedPOST);
