// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { parseGeneratedJson } from "@/lib/ai/parse-generated-json";
import { lessonThemeInstruction } from "@/lib/lesson-theme";
import {
  dailyWordFocus,
  findDuplicateVocabularyWords,
  rawWordDetailsSchema,
  vocabularyFocusInstruction,
  type WordDetails,
} from "@/lib/vocabulary";
import {
  CARD_CONTENT_VERSION,
  contentMetadata,
  coreUpgradePlan,
  refreshSavedCard,
  validateComplete,
  validateCore,
} from "@/lib/vocabulary-cards";
import { findCatalogEntry, matchingCatalogEntry, readVocabularyCatalog } from "@/lib/vocabulary-catalog";
import { lexicalMatches } from "@/lib/lexical-match";
import { db } from "@/lib/db";
import { compileGenerationRecipe } from "../engine";
import { PartDefectError } from "../engine/defects";
import { ASSEMBLE_KEY, type GenerationRecipe, type RecipePart } from "../engine/recipe";
import { isLimitError } from "../providers/errors";
import type { GenerationProvider } from "../providers/types";
import { RunnerInterrupt, sharedQueueSettings } from "../runner/jobs";
import { PartFailedError, type GenerationJobContext, type GenerationRecipeRun, type GenerationRecipes } from "../runner/worker";
import { CARD_SECTIONS, WORD_CARD_RECIPE, wordCardRecipeOf, type SectionId, type WordCardInput, type WordCardResult } from "./word-card";

/**
 * Jobs made of word cards (V.2). A series, an update or an added word is one `GenerationJob`, so
 * it has one status and one Stop, Pause and Retry. Each word runs the word card recipe under its
 * own row prefix (`w3.core`), so a finished word replays on Retry with no call. A word that fails
 * is recorded in `w3.outcome` and the job carries on; only a usage limit or a Stop ends the job.
 *
 * Nothing registers these while `word-card` is on `legacy`: see `word-engine-jobs.ts`.
 */
export const WORD_SERIES_RECIPE = "word-series";
export const WORD_UPDATE_RECIPE = "word-update";
export const WORD_ADD_RECIPE = "word-add";

/** How many words of one job run side by side, at most, within the queue's own limit. */
export const WORDS_AT_ONCE = 3;
/** A series looks for replacements this many times after its first pick. */
export const REPLACEMENT_ROUNDS = 2;

export type WordOutcome = {
  state: "done" | "failed" | "skipped";
  word: string;
  families: number;
  error?: string;
  /** Only in a series: what its preview shows. */
  card?: WordDetails;
  /** The update's saved row. */
  id?: string;
};

const seriesInputSchema = z.object({
  count: z.number().int().min(1).max(20),
  theme: z.string(),
  focus: z.string().nullable().optional(),
  requiredWords: z.array(z.string()).default([]),
  /** Words chosen by the caller or kept from an earlier try: they aren't picked again. */
  words: z.array(z.record(z.string(), z.unknown())).default([]),
  carried: z.array(z.record(z.string(), z.unknown())).default([]),
});
export type WordSeriesInput = z.input<typeof seriesInputSchema>;
export type WordSeriesResult = { words: WordDetails[]; failures: { word: string; error: string }[] };

const updateInputSchema = z.object({
  items: z.array(z.object({ id: z.string(), label: z.string() })),
  force: z.boolean().default(false),
  scopeKey: z.string().optional(),
});
export type WordUpdateInput = z.input<typeof updateInputSchema>;

const addInputSchema = z.object({
  query: z.string().min(1),
  contextSentence: z.string().default(""),
  provider: z.string(),
  reference: z.string().optional(),
});
export type WordAddResult = { saved: { id: string; french: string } | null };

type Saved = { value: { result: unknown } };

/** The same job, seen by a recipe that runs as one word of it. */
function scoped(job: GenerationJobContext, prefix: string, input: unknown) {
  let assembled: Saved | null = null;
  const context: GenerationJobContext = {
    ...job,
    input,
    part: async <T,>(key: string, hashed: unknown, run: Parameters<GenerationJobContext["part"]>[2]) => {
      const saved = await job.part(`${prefix}${key}`, hashed, run);
      if (key === ASSEMBLE_KEY) assembled = saved as Saved;
      return saved as T;
    },
    failPart: (key, defects) => job.failPart(`${prefix}${key}`, defects),
  };
  return { context, result: () => assembled?.value.result };
}

/** Control flow and a used-up account end the job. Anything else is this word's own problem. */
const endsTheJob = (job: GenerationJobContext, error: unknown) =>
  job.signal.aborted || error instanceof RunnerInterrupt || isLimitError(error) || (error instanceof PartFailedError && isLimitError(error.cause));

/** A defect's sentence is written for the learner. A provider's isn't. */
const wordError = (error: unknown) =>
  error instanceof PartFailedError && !error.cause ? error.message : "La fiche n’a pas pu être préparée. Réessayez.";

async function inTurn<T>(items: T[], work: (item: T, at: number) => Promise<void>) {
  const { maxConcurrent } = await sharedQueueSettings();
  const queue = items.map((item, at) => ({ item, at }));
  const failures: unknown[] = [];
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(WORDS_AT_ONCE, maxConcurrent, items.length)) }, async () => {
      for (;;) {
        const next = failures.length ? undefined : queue.shift();
        if (!next) return;
        await work(next.item, next.at).catch((error: unknown) => void failures.push(error));
      }
    }),
  );
  if (failures.length) throw failures[0];
}

/** Ships this job's result where `readGenerationResult` finds a recipe's. */
const finishJob = (job: GenerationJobContext, result: unknown) =>
  job.part(ASSEMBLE_KEY, { result }, async () => ({ ok: true, value: { result, defects: [] }, defects: [] }));

const previewsOf = ({ word, familyEntries }: WordCardResult): WordDetails =>
  validateComplete({
    ...word,
    familyCards: [
      { french: word.french, partOfSpeech: word.partOfSpeech },
      ...familyEntries.map(({ french, partOfSpeech }) => ({ french, partOfSpeech })),
    ],
    familyPreviews: familyEntries.map((details) => ({ french: details.french, partOfSpeech: details.partOfSpeech, details: rawWordDetailsSchema.parse(details) })),
  });

export type WordRuns = { card: GenerationRecipeRun };

/** One word through the recipe, then `after`. Its outcome is saved, so the job can read it live. */
async function oneWord(
  job: GenerationJobContext,
  runs: WordRuns,
  at: number,
  input: WordCardInput | Record<string, unknown>,
  after: (made: WordCardResult) => Promise<Pick<WordOutcome, "card" | "id">>,
): Promise<WordOutcome> {
  const prefix = `w${at}.`;
  const label = String(input.query);
  await job.part(`${prefix}seed`, { label }, async () => ({ word: label }));
  const { context, result } = scoped(job, prefix, input);
  let outcome: WordOutcome;
  try {
    await runs.card(context);
    const made = result() as WordCardResult;
    // Its sentence is the learner's, so it isn't lost the way a provider's is.
    const extra = await job.part(`${prefix}finish`, { made }, async () => {
      try {
        return await after(made);
      } catch (error) {
        return { refused: error instanceof Error ? error.message : "Fiche invalide." };
      }
    });
    outcome =
      "refused" in extra
        ? { state: "failed", word: made.word.french, families: 0, error: extra.refused }
        : { state: "done", word: made.word.french, families: made.familyEntries.length, ...extra };
  } catch (error) {
    if (endsTheJob(job, error)) throw error;
    outcome = { state: "failed", word: label, families: 0, error: wordError(error) };
  }
  return job.part(`${prefix}outcome`, { outcome }, async () => outcome);
}

// ---------- series ----------

const pickReplySchema = {
  type: "object",
  additionalProperties: false,
  required: ["words"],
  properties: {
    words: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["french", "partOfSpeech"],
        properties: { french: { type: "string" }, partOfSpeech: { type: "string", enum: ["nom", "verbe", "adjectif", "adverbe", "locution", "préposition"] } },
      },
    },
  },
};
const pickedSchema = z.object({ words: z.array(z.object({ french: z.string().trim().min(1).max(100), partOfSpeech: z.string() })) });
export type PickedWord = z.infer<typeof pickedSchema>["words"][number];

export function pickPrompt(input: { theme: string; focus?: string | null }, count: number, excluded: string[]) {
  return `Tu es lexicographe et professeur de français. Choisis exactement ${count} mots ou expressions français NOUVEAUX et directement utiles dans une conversation réelle. ${lessonThemeInstruction(input.theme)} ${vocabularyFocusInstruction(dailyWordFocus(input.focus))} Priorité au français oral courant et aux mots fréquents qu’un apprenant peut réutiliser tout de suite. Évite le vocabulaire rare, littéraire, administratif ou technique sauf si le thème le demande. Varie naturellement les niveaux. Forme canonique uniquement (infinitif pour un verbe, article avec un nom), sans explication : l’application écrit les fiches ensuite.
Évite tous ces mots déjà connus, y compris leurs variantes d’article et de casse (données) : ${JSON.stringify(excluded)}.
Retourne uniquement l’objet JSON {"words":[{"french":"…","partOfSpeech":"…"}]}.`;
}

/** One call: this many words the catalogue doesn't hold. Fewer is fine: the job asks again. */
const pickPart = (count: number, avoid: string[]): RecipePart => ({
  key: "pick",
  stage: "enrich",
  async run({ jobInput, complete }) {
    const input = seriesInputSchema.parse(jobInput);
    const known = await readVocabularyCatalog();
    const excluded = [...known.map((item) => item.french), ...avoid];
    const { text } = await complete({
      prompt: pickPrompt(input, count, excluded),
      responseFormat: { type: "json-schema", name: "word_series_pick", schema: pickReplySchema },
    });
    let parsed: z.infer<typeof pickedSchema> | null = null;
    try {
      parsed = pickedSchema.parse(parseGeneratedJson(text));
    } catch {
      /* Reported below. */
    }
    if (!parsed) throw new PartDefectError([{ code: "malformed_output", severity: "critical", message: "La liste de mots n’est pas un JSON valide." }]);
    const fresh: PickedWord[] = [];
    for (const word of parsed.words) {
      if (fresh.length >= count) break;
      const taken = [...excluded, ...fresh.map((item) => item.french)];
      if (findDuplicateVocabularyWords([word.french], taken).length || matchingCatalogEntry(known, word.french, word.partOfSpeech)) continue;
      fresh.push(word);
    }
    return { words: fresh };
  },
});

const pickRecipe = (count: number, avoid: string[], provider?: GenerationProvider): GenerationRecipe => ({
  name: "word-series-pick",
  provider,
  parts: [pickPart(count, avoid)],
  assemble: { run: async ({ outputs }) => outputs.pick },
});

export async function runWordSeries(job: GenerationJobContext, runs: WordRuns, provider?: GenerationProvider) {
  const input = seriesInputSchema.parse(job.input);
  const ready: WordDetails[] = input.carried.map((word) => validateComplete(word));
  const failed: { word: string; error: string }[] = [];
  let next = 0;
  /** A word the activity needs can't be swapped for another: the series stays short instead. */
  let lostRequired = 0;

  const runAll = async (inputs: Record<string, unknown>[], round: number) => {
    const firstAt = next;
    next += inputs.length;
    await inTurn(inputs, async (wordInput, offset) => {
      const outcome = await oneWord(job, runs, firstAt + offset, wordInput, async (made) => ({ card: previewsOf(made) }));
      if (outcome.state === "done" && outcome.card) ready.push(outcome.card);
      else {
        failed.push({ word: outcome.word, error: outcome.error ?? "Fiche invalide." });
        if (round === 0) lostRequired += 1;
      }
    });
  };

  // What the caller named comes first: a saved card is used as it is.
  const planned = await job.part("plan", { required: input.requiredWords, words: input.words.length }, async () => {
    const chosen: Record<string, unknown>[] = input.words.map((word) => ({ query: String(word.french), partOfSpeech: word.partOfSpeech, base: word }));
    for (const required of input.requiredWords) {
      if (lexicalMatches(required, ready.map((word) => ({ ...word, detailsJson: JSON.stringify(word) }))).length) continue;
      const saved = await findCatalogEntry(required);
      let base: WordDetails | undefined;
      try {
        if (saved?.detailsJson) base = validateCore(JSON.parse(saved.detailsJson));
      } catch {
        /* Written again. */
      }
      chosen.push(base ? { query: required, partOfSpeech: base.partOfSpeech, base } : { query: required });
    }
    return chosen;
  });
  await runAll(planned as Record<string, unknown>[], 0);

  for (let round = 0; round <= REPLACEMENT_ROUNDS && !input.words.length; round++) {
    const wanted = input.count - ready.length - lostRequired;
    if (wanted <= 0) break;
    const avoid = [...ready.map((word) => word.french), ...failed.map((entry) => entry.word)];
    const { context, result } = scoped(job, `pick${round}.`, input);
    await compileGenerationRecipe(pickRecipe(wanted, avoid, provider))(context);
    const { words } = result() as { words: PickedWord[] };
    await runAll(words.map(({ french, partOfSpeech }) => ({ query: french, partOfSpeech })), round + 1);
  }

  if (!ready.length && failed.length) throw new PartFailedError("series", failed[0].error);
  await finishJob(job, { words: ready, failures: failed } satisfies WordSeriesResult);
}

// ---------- updates ----------

const sectionOf = (field: string) => (Object.keys(CARD_SECTIONS) as SectionId[]).find((id) => (CARD_SECTIONS[id] as readonly string[]).includes(field));

/** What the old job did: skip a current card, add only what an older card lacks, or write it again
 * from its saved meaning. */
async function planUpdate(id: string, force: boolean) {
  const item = await db.vocabularyItem.findUnique({ where: { id } });
  if (!item || !item.saved) return { skip: true as const };
  const metadata = await contentMetadata(item.id);
  try {
    validateComplete(JSON.parse(item.detailsJson || "null"));
    if (metadata?.cardContentVersion === CARD_CONTENT_VERSION && !force) return { skip: true as const };
  } catch {
    /* Not complete, so it needs work. */
  }
  let upgrade: ReturnType<typeof coreUpgradePlan>;
  try {
    if (!force) upgrade = coreUpgradePlan(JSON.parse(item.detailsJson || "null"));
  } catch {
    /* Written again. */
  }
  return {
    skip: false as const,
    originalJson: item.detailsJson,
    revision: metadata?.contentRevision ?? 0,
    input: {
      query: item.french,
      ...(item.partOfSpeech ? { partOfSpeech: item.partOfSpeech } : {}),
      keep: { french: item.french, english: item.english, definitionFrench: item.definitionFrench },
      ...(upgrade ? { base: upgrade.base, fill: [...new Set(upgrade.fields.map(sectionOf).filter(Boolean))] } : {}),
    },
  };
}

export async function runWordUpdate(job: GenerationJobContext, runs: WordRuns) {
  const input = updateInputSchema.parse(job.input);
  const outcomes: WordOutcome[] = [];
  await inTurn(input.items, async ({ id, label }, at) => {
    const plan = await job.part(`w${at}.plan`, { id, force: input.force }, () => planUpdate(id, input.force));
    if (plan.skip) {
      const skipped: WordOutcome = { state: "skipped", word: label, families: 0, id };
      outcomes.push(await job.part(`w${at}.outcome`, { skipped }, async () => skipped));
      return;
    }
    outcomes.push(
      await oneWord(job, runs, at, plan.input, async (made) => {
        // A saved card changed meanwhile is refused here, and stays as the learner left it.
        await refreshSavedCard(id, previewsOf(made), plan.originalJson, plan.revision);
        return { id };
      }),
    );
  });
  await finishJob(job, { outcomes: outcomes.map(({ state, word, error, id }) => ({ state, word, error, id })) });
}

// ---------- one added word ----------

export async function runWordAdd(job: GenerationJobContext, runs: WordRuns) {
  const input = addInputSchema.parse(job.input);
  const { findExistingCard, saveGeneratedCard, searchBodySchema } = await import("@/lib/server/vocabulary-search");
  const body = searchBodySchema.parse({ query: input.query, provider: input.provider, contextSentence: input.contextSentence || undefined, requireFullDetails: true });
  const savedOf = async (reply: Response) => {
    const data = (await reply.json()) as { word?: { id: string; french: string }; error?: unknown };
    if (!reply.ok || !data.word?.id) throw new Error(typeof data.error === "string" ? data.error : "La fiche n’a pas été enregistrée.");
    return { id: data.word.id, french: data.word.french };
  };
  const found = await job.part("saved", { query: input.query, context: input.contextSentence }, async () => {
    const { reply, existing } = await findExistingCard(body);
    return { saved: reply ? await savedOf(reply) : null, existingId: existing?.id ?? null, partOfSpeech: body.partOfSpeech ?? null };
  });
  if (found.saved) {
    await finishJob(job, { saved: found.saved } satisfies WordAddResult);
    return;
  }
  const { context, result } = scoped(job, "card.", {
    query: input.query,
    ...(found.partOfSpeech ? { partOfSpeech: found.partOfSpeech } : {}),
    ...(input.contextSentence ? { contextSentence: input.contextSentence } : {}),
  });
  await runs.card(context);
  const made = result() as WordCardResult;
  const saved = await job.part("save", { made }, async () => {
    const existing = found.existingId ? await db.vocabularyItem.findUnique({ where: { id: found.existingId } }) : null;
    return savedOf(await saveGeneratedCard({ ...body, partOfSpeech: found.partOfSpeech ?? undefined }, { word: made.word, familyEntries: made.familyEntries, didYouMean: made.didYouMean }, existing, true));
  });
  await finishJob(job, { saved } satisfies WordAddResult);
}

/** The runs the worker registers. `provider` is the tests' and the live run's seam. */
export function wordJobRecipes(options: { provider?: GenerationProvider; review?: boolean } = {}): GenerationRecipes {
  const recipe = { ...wordCardRecipeOf({ review: options.review ?? true }), ...(options.provider ? { provider: options.provider } : {}) };
  const card = compileGenerationRecipe(recipe);
  const runs: WordRuns = { card };
  return new Map<string, GenerationRecipeRun>([
    [WORD_CARD_RECIPE, card],
    [WORD_SERIES_RECIPE, (job) => runWordSeries(job, runs, options.provider)],
    [WORD_UPDATE_RECIPE, (job) => runWordUpdate(job, runs)],
    [WORD_ADD_RECIPE, (job) => runWordAdd(job, runs)],
  ]);
}
