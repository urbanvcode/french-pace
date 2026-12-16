// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { verifiedContextForm } from "@/lib/word-context-result";
import { englishFormGloss } from "@/lib/english-form-gloss";
import { withAIQueue } from "@/lib/ai/request-queue";
import { cleanLexicalText } from "@/lib/french-expression-text";
import { engineFor } from "@/lib/generation/flags";
import {
  findSavedLexicalMatches,
  contextualFrenchVerb,
} from "@/lib/lexical-lookup";
import { failure, jsonBody } from "@/lib/http";
import { normalizeWord } from "@/lib/vocabulary";
import {
  analyzeFrenchForm,
  frenchFormLabel,
} from "@/lib/french-morphology";
import { vocabularySearchKey } from "@/lib/vocabulary-search";
import { withoutArticle } from "@/lib/lexical-match";
import { contextualPartOfSpeech } from "@/lib/lexical-context";
import { likelyFrenchAnalyses } from "@/lib/french-likely-reading";
import { cachedContextHelp } from "@/lib/server/word-context-help";
import {
  correctKnownLevel,
  findExistingCard,
  generateCardTheOldWay,
  saveChosenCard,
  saveGeneratedCard,
  searchBodySchema,
} from "@/lib/server/vocabulary-search";
import { generateCardInJob } from "@/lib/server/word-engine-jobs";
import {
  cliticNote,
  resolveNousVous,
  splitFrenchClitics,
} from "@/lib/french-clitics";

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
type SavedCard = Awaited<ReturnType<typeof findSavedLexicalMatches>>[number];
function cardReply(word: SavedCard) {
  return {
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
  };
}
/**
 * « s'agit », « se passe »: the pronominal verb's own card. Without one, hover shows the plain
 * verb's card as that card's meaning, with a note that the pronominal verb may mean something
 * else (« se défendre » keeps « défendre », « s'agir » doesn't), and the menu still offers to
 * save the pronominal verb. Undefined when the rest isn't a verb.
 */
async function pronominalVerb(query: string, context: string, cached: boolean) {
  const parts = query.match(/^(s'|se )(.+)$/iu);
  if (!parts) return undefined;
  const surface = parts[2];
  const readings = await likelyFrenchAnalyses(
    surface,
    (await analyzeFrenchForm(surface)).filter(
      (analysis) => analysis.partOfSpeech === "verbe",
    ),
    context,
  );
  const reading = readings[0];
  if (!reading) return undefined;
  const lemma = reading.lemma;
  const infinitive = /^[aeiouyhâàéèêëîïôûœ]/iu.test(lemma)
    ? `s'${lemma}`
    : `se ${lemma}`;
  const own = await findSavedLexicalMatches(infinitive, "verbe", false, cached, context);
  const plain = own.length
    ? []
    : await findSavedLexicalMatches(lemma, "verbe", false, cached, context);
  const card = own.length === 1 ? await correctKnownLevel(own[0]) : null;
  const contextHelp = context ? await cachedContextHelp(query, context) : null;
  const formAnalysis = verifiedContextForm(
    {
      form: query,
      canonical: infinitive,
      partOfSpeech: "verbe",
      label: frenchFormLabel(reading.features, context, surface),
      kind: "inflection" as const,
      ...(!own.length && plain[0]
        ? {
            note: `Sens de votre fiche « ${plain[0].french} ». « ${infinitive} » n’est pas encore dans votre dictionnaire et peut avoir un autre sens.`,
          }
        : {}),
    },
    contextHelp,
    query,
  );
  const related = !own.length && plain.length === 1 ? plain[0] : null;
  return Response.json({
    matches: own.length > 1 ? own : [],
    contextHelp,
    // Shown on hover as the plain verb's meaning; the menu reads `word`, so it still offers
    // to save the pronominal verb.
    contextualWord: related
      ? { french: related.french, english: related.english, partOfSpeech: related.partOfSpeech }
      : null,
    formAnalysis,
    word: card ? cardReply(card) : null,
  });
}
export async function GET(request: Request) {
  try {
    const query = cleanLexicalText(
      new URL(request.url).searchParams.get("query") || "",
    );
    const context =
      new URL(request.url).searchParams.get("context")?.trim() || "";
    if (!query) return Response.json({ word: null });
    const pronominal = await pronominalVerb(
      query,
      context,
      new URL(request.url).searchParams.get("fresh") !== "1",
    );
    if (pronominal) return pronominal;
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
      : // « agit » is present, and « plus » in « à plus de » isn't plaire.
        await likelyFrenchAnalyses(formQuery, wholeAnalyses, context);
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
    // « Décision prise »: a participle used as an adjective, with no adjective card. Its verb's
    // card gives the meaning, named as that verb's, and the label stays « adjectif ».
    let verbOfParticiple: SavedCard | null = null;
    if (requestedPartOfSpeech === "adjectif" && !matches.length && !contextualWord) {
      const participle = analyses.find(
        (analysis) =>
          analysis.partOfSpeech === "verbe" &&
          analysis.features.includes("participe") &&
          analysis.features.includes("passé"),
      );
      const cards = participle
        ? await findSavedLexicalMatches(
            participle.lemma,
            "verbe",
            false,
            new URL(request.url).searchParams.get("fresh") !== "1",
            context,
          )
        : [];
      if (cards.length === 1) {
        verbOfParticiple = cards[0];
        if (formAnalysis && !contextHelp)
          formAnalysis = {
            ...formAnalysis,
            note: `Participe passé de « ${cards[0].french} », employé ici comme adjectif.`,
          };
      }
    }
    const participleEnglish = verbOfParticiple
      ? englishFormGloss(verbOfParticiple.english, "participe passé")
      : undefined;
    const shownBeside = contextualWord || verbOfParticiple;
    return Response.json({
      matches: matches.length > 1 ? matches : [],
      contextHelp,
      contextualWord: shownBeside
        ? {
            french: shownBeside.french,
            // « taken (to take) »: the participle's meaning first, then its verb's.
            english:
              !contextualWord && participleEnglish
                ? `${participleEnglish} (${shownBeside.english})`
                : shownBeside.english,
            partOfSpeech: shownBeside.partOfSpeech,
          }
        : null,
      formAnalysis,
      word: word ? cardReply(word) : null,
    });
  } catch (error) {
    return failure(error);
  }
}
async function queuedPOST(request: Request) {
  try {
    const body = searchBodySchema.parse(await jsonBody(request));
    if (body.saveWord) return await saveChosenCard(body);
    const { reply, existing } = await findExistingCard(body);
    if (reply) return reply;
    if (engineFor("word-card") === "v2" && body.provider !== "manual" && !body.response) {
      const result = await generateCardInJob(body);
      return await saveGeneratedCard(body, result, existing, true);
    }
    const made = await generateCardTheOldWay(body);
    if ("prompt" in made) return Response.json({ prompt: made.prompt });
    return await saveGeneratedCard(body, made, existing);
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Fiche de vocabulaire", queuedPOST);
