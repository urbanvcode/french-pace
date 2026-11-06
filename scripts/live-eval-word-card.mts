// Chunk V.1 live run: the word card recipe (or, with --legacy, the same cells through today's
// route) on real queue requests. Started by scripts/live-eval-word-card.mjs. Codex only.
// --max-calls is a hard stop on the recipe path; the first usage-limit error stops both.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const arg = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const legacy = flag("--legacy");
const sets = (arg("--set") ?? "tune").split(",");
const only = arg("--only");
const limit = Number(arg("--cells") ?? 1000);
const maxCalls = Number(arg("--max-calls") ?? 40);
const jobs = legacy ? 1 : Number(arg("--jobs") ?? 1);
const reasoning = arg("--reasoning") as "low" | "medium" | "high" | undefined;
/** V.2: without the quiz review, for the "before" figures. */
const review = !flag("--no-review");
/** V.2: whole jobs. --series runs the series cells; --update runs saved words again. */
const seriesMode = flag("--series");
const updateMode = flag("--update");

const { root } = isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");

const [{ db }, engine, { enqueueGenerationJob }, { createGenerationWorker }, recipes, { onGenerationCall }, cellsModule, { percentile }, providers, { isLimitError }, cards, vocabulary, catalog, { analyzeFrenchForm }, { findSavedLexicalMatches }, { runAIJob }] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/generation/engine"),
  import("../src/lib/generation/runner/jobs"),
  import("../src/lib/generation/runner/worker"),
  import("../src/lib/generation/recipes/word-card"),
  import("../src/lib/ai/telemetry"),
  import("../src/lib/generation/eval/word-card-cells"),
  import("../src/lib/generation/eval/report"),
  import("../src/lib/generation/providers"),
  import("../src/lib/generation/providers/errors"),
  import("../src/lib/vocabulary-cards"),
  import("../src/lib/vocabulary"),
  import("../src/lib/vocabulary-catalog"),
  import("../src/lib/french-morphology"),
  import("../src/lib/lexical-lookup"),
  import("../src/lib/ai/request-queue"),
]);
const { normalizeWord } = vocabulary;

const history = JSON.parse(readFileSync(path.join(root, "word-history.json"), "utf8")) as string[];
const all = cellsModule.wordCardCells(history);
const cells = seriesMode || updateMode ? [] : all.filter((cell) => sets.includes(cell.set) && (!only || cell.id.includes(only))).slice(0, limit);

/** A real word was new when the learner first asked. So each cell's word, and the family saved
 * with it, leave the throwaway catalogue. Other saved words stay and can be reused. */
async function forgetCellWords() {
  const rows = await db.vocabularyItem.findMany({ select: { id: true, french: true, detailsJson: true } });
  const gone = new Set<string>();
  const familyOf = (details: { familyCards?: { french?: string }[]; wordFamilyRelations?: { form?: string }[]; familyPreviews?: { french?: string }[] }) =>
    [...(details.familyCards ?? []).map((item) => item.french), ...(details.wordFamilyRelations ?? []).map((item) => item.form), ...(details.familyPreviews ?? []).map((item) => item.french)].filter((form): form is string => !!form);
  for (const { input } of cells) {
    const lemmas = (await analyzeFrenchForm(input.query)).map((analysis) => analysis.lemma);
    for (const form of [input.query, ...lemmas]) {
      const key = normalizeWord(form);
      gone.add(key);
      for (const row of rows) {
        const details = JSON.parse(row.detailsJson || "{}");
        const reflexive = normalizeWord(row.french).replace(/^(?:se |s['’])/u, "");
        if (normalizeWord(row.french) === key || reflexive === key || (details.lookupForms ?? []).some((item: string) => normalizeWord(item) === key)) {
          gone.add(normalizeWord(row.french));
          for (const family of familyOf(details)) gone.add(normalizeWord(family));
        }
      }
    }
  }
  let removed = 0;
  let scrubbed = 0;
  const lost = (item: { french?: string }) => gone.has(normalizeWord(item.french ?? ""));
  for (const row of rows) {
    if (gone.has(normalizeWord(row.french))) {
      await db.vocabularyItem.delete({ where: { id: row.id } });
      removed++;
      continue;
    }
    if (!row.detailsJson) continue;
    const details = JSON.parse(row.detailsJson);
    if ((details.familyPreviews ?? []).some(lost) || (details.familyCards ?? []).some(lost)) {
      const keep = (list?: { french?: string }[]) => (list ?? []).filter((item) => !lost(item));
      await db.vocabularyItem.update({ where: { id: row.id }, data: { detailsJson: JSON.stringify({ ...details, familyPreviews: keep(details.familyPreviews), familyCards: keep(details.familyCards) }) } });
      scrubbed++;
    }
  }
  return { removed, scrubbed, left: await db.vocabularyItem.count() };
}
const seeded = await forgetCellWords();
const usable: typeof cells = [];
const stillSaved: string[] = [];
for (const cell of cells) {
  const found = await findSavedLexicalMatches(cell.input.query, cell.input.partOfSpeech, true, false, cell.input.contextSentence);
  const entry = await catalog.findCatalogEntry(cell.input.query, cell.input.partOfSpeech);
  if (found.length || entry) stillSaved.push(cell.id);
  else usable.push(cell);
}
console.log(`Catalogue: ${JSON.stringify(seeded)}. ${usable.length} cell(s) to run${stillSaved.length ? `; left out because a saved card still answers them: ${stillSaved.join(", ")}` : ""}.`);
if (flag("--dry-run")) {
  for (const cell of usable) console.log(`  ${cell.id}  ${JSON.stringify(cell.input)}`);
  process.exit(0);
}

type Call = { queueWaitMs?: number; job?: string | null; part?: string; stage?: string | null; reasoning?: string | null; durationMs: number; outcome: string; promptChars: number; outputChars?: number; model?: string | null };
const calls: Call[] = [];
onGenerationCall((call) => void calls.push(call as Call));

const realProvider = providers.GENERATION_PROVIDERS["codex-cli"];
let sent = 0;
let stopReason = "";
const budgeted: import("../src/lib/generation/providers/types").GenerationProvider = {
  ...realProvider,
  capabilities: (...input) => realProvider.capabilities(...input),
  status: (...input) => realProvider.status(...input),
  async complete(request) {
    if (stopReason) throw new Error(stopReason);
    if (sent >= maxCalls) {
      stopReason = `Call budget reached (${sent}/${maxCalls}).`;
      throw new Error(stopReason);
    }
    sent += 1;
    try {
      return await realProvider.complete(request);
    } catch (error) {
      if (isLimitError(error)) stopReason = `Usage-limit error: ${(error as Error).message}`;
      throw error;
    }
  },
};

type Entry = { french: string; partOfSpeech: string };
type CellResult = {
  id: string;
  input: unknown;
  status: "usable" | "failed" | "existing";
  completeMs: number;
  /** Until the main card alone is ready, on the recipe. */
  coreMs: number | null;
  calls: Call[];
  repairCalls: number;
  repairRows: string[];
  /** What each repair was asked to fix. */
  defects: string[];
  notes: string[];
  error?: string;
  word?: Record<string, any>;
  family?: Record<string, any>[];
  reused?: string[];
};

const completeRule = (word: unknown, family: Entry[]) =>
  cards.validateComplete({ ...(word as object), familyPreviews: family.map((details) => ({ french: details.french, partOfSpeech: details.partOfSpeech, details })) });

async function runRecipe(cell: (typeof cells)[number], recipeName: string): Promise<CellResult> {
  const startedAt = Date.now();
  const id = await enqueueGenerationJob({ owner: "eval", recipe: recipeName, provider: "codex-cli", input: cell.input, deadlineMs: 5 * 60_000 });
  let status = "";
  while (!["completed", "failed"].includes(status)) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    status = (await db.generationJob.findUniqueOrThrow({ where: { id } })).status;
  }
  const completeMs = Date.now() - startedAt;
  const job = await db.generationJob.findUniqueOrThrow({ where: { id } });
  const rows = await db.generationPart.findMany({ where: { jobId: id } });
  const mine = calls.filter((call) => call.job === id);
  const repairRows = rows.filter((row) => /~(r|a)\d/u.test(row.key)).map((row) => row.key);
  const coreRows = rows.filter((row) => row.key.startsWith("core") && row.status === "completed");
  const coreMs = coreRows.length ? Math.max(...coreRows.map((row) => row.updatedAt.getTime())) - job.createdAt.getTime() : null;
  const repairCalls = mine.filter((call) => /~(r|a)\d/u.test(call.part ?? "")).length;
  const defects = rows.flatMap((row) => (JSON.parse(row.defectsJson || "[]") as { code: string; severity: string; path: string; message: string }[]).filter((defect) => defect.severity !== "note").map((defect) => `${row.key} ${defect.code}[${defect.path}]: ${defect.message.slice(0, 200)}`));
  const base = { id: cell.id, input: cell.input, completeMs, coreMs, calls: mine, repairCalls, repairRows, defects };
  const result = await engine.readGenerationResult(id);
  if (!result) return { ...base, status: "failed", notes: [], error: JSON.stringify(JSON.parse(job.telemetryJson || "{}").error ?? "no result").slice(0, 400) };
  const value = result.value as import("../src/lib/generation/recipes/word-card").WordCardResult;
  try {
    completeRule(value.word, value.familyEntries);
  } catch (error) {
    return { ...base, status: "failed", notes: [], error: `validateComplete: ${(error as Error).message}`, word: value.word, family: value.familyEntries };
  }
  return { ...base, status: "usable", notes: value.notes.map((note) => `${note.code}${note.path ? `[${note.path}]` : ""}: ${note.message}`), word: value.word, family: value.familyEntries, reused: value.reused };
}

async function runLegacy(cell: (typeof cells)[number]): Promise<CellResult> {
  const { POST } = await import("../src/app/api/vocabulary/search/route");
  const before = calls.length;
  const startedAt = Date.now();
  const { response, body } = await runAIJob(`Live eval ${cell.id}`, async () => {
    const reply = await POST(new Request("http://live-eval.invalid/api/vocabulary/search", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...cell.input, provider: "codex-cli", requireFullDetails: true, previewOnly: true }) }));
    return { response: reply, body: (await reply.json()) as { preview?: Record<string, any>; word?: unknown; familyEntries?: Record<string, any>[]; existing?: boolean; error?: unknown } };
  });
  const completeMs = Date.now() - startedAt;
  const mine = calls.slice(before);
  // The old path doesn't name its calls. A repair resends the prompt and the reply, so it is
  // longer than the first; the family batch has no catalogue, so it is shorter.
  const first = mine[0]?.promptChars ?? 0;
  const repairCalls = mine.slice(1).filter((call) => call.promptChars > first).length;
  const base = { id: cell.id, input: cell.input, completeMs, coreMs: null, calls: mine, repairCalls, repairRows: [], defects: [], notes: [] };
  if (!response.ok) {
    const error = typeof body.error === "string" ? body.error : JSON.stringify(body.error ?? body).slice(0, 400);
    if (isLimitError(new Error(error))) stopReason = `Usage-limit error: ${error}`;
    return { ...base, status: "failed", error };
  }
  if (!body.preview) return { ...base, status: "existing", error: "the old path answered from a saved card" };
  const family = body.familyEntries ?? [];
  try {
    completeRule(body.preview, family as Entry[]);
  } catch (error) {
    return { ...base, status: "failed", error: `validateComplete: ${(error as Error).message}`, word: body.preview, family };
  }
  return { ...base, status: "usable", word: body.preview, family };
}

const recipe = { ...recipes.wordCardRecipeOf({ review, ...(reasoning ? { reasoning } : {}) }), provider: budgeted };
const { wordJobRecipes, WORD_SERIES_RECIPE, WORD_UPDATE_RECIPE } = await import("../src/lib/generation/recipes/word-batch");
const jobRecipes = wordJobRecipes({ provider: budgeted, review });
const worker = legacy
  ? null
  : createGenerationWorker({ recipes: seriesMode || updateMode ? jobRecipes : new Map([[recipe.name, engine.compileGenerationRecipe(recipe)]]), pollMs: 100 });


/** V.2: series and update jobs, on the engine or (--legacy) through the old tracker. */
async function runBatches() {
  const { createCardJob, advanceCardJob } = await import("../src/lib/vocabulary-jobs");
  const { generate } = await import("../src/lib/ai/client");
  const { seriesCells } = cellsModule;
  const saved = await db.vocabularyItem.findMany({ where: { saved: true, detailsJson: { not: null } }, orderBy: { id: "asc" }, select: { id: true, french: true } });
  const pickSaved = (at: number, size: number) => {
    const ordered = [...saved].sort((a, b) => cellsModule.hashOf(normalizeWord(a.french)).localeCompare(cellsModule.hashOf(normalizeWord(b.french))));
    return ordered.slice(at * size, (at + 1) * size);
  };
  const updateCells = Array.from({ length: Math.ceil(Number(arg("--cells") ?? 12) / 4) }, (_, at) => ({ id: `update/${at}`, items: pickSaved(at, 4).map((item) => ({ id: item.id, label: item.french })) }));
  const batch: { id: string; input: unknown }[] = seriesMode ? seriesCells.slice(0, limit) : updateCells.map((cell) => ({ id: cell.id, input: { items: cell.items, force: true } }));
  const outcomes: Record<string, unknown>[] = [];
  const counted = () => calls.length;
  const seconds2 = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
  const originals = updateMode ? new Map((await db.vocabularyItem.findMany({ select: { id: true, detailsJson: true } })).map((item) => [item.id, item.detailsJson])) : new Map<string, string | null>();
  /** What an update changed, to read side by side. */
  const updatedCards = async (cell: { input: unknown }) => {
    if (!updateMode) return [];
    const { items } = cell.input as { items: { id: string }[] };
    const rows = await db.vocabularyItem.findMany({ where: { id: { in: items.map((item) => item.id) } }, select: { id: true, detailsJson: true } });
    return rows.flatMap((row) => {
      if (row.detailsJson === originals.get(row.id) || !row.detailsJson) return [];
      const before = JSON.parse(originals.get(row.id) || "{}");
      return [{ ...JSON.parse(row.detailsJson), notes: `AVANT : ${before.english} — ${before.definitionFrench}` }];
    });
  };
  for (const cell of batch) {
    if (stopReason) break;
    const before = counted();
    const startedAt = Date.now();
    let row: Record<string, unknown>;
    if (legacy) {
      const job = seriesMode
        ? await createCardJob("series", "codex-cli", [], cell.input as never)
        : await db.practiceSession.create({
            data: {
              kind: "vocabulary_update_job",
              status: "paused",
              questionsJson: JSON.stringify((cell.input as { items: { id: string; label: string }[] }).items.map((item) => ({ id: item.id, label: item.label, state: "pending" }))),
              metaJson: JSON.stringify({ mode: "update", cursor: 0, provider: "codex-cli", force: true }),
            },
          });
      const generateCounted = (provider: never, prompt: string) => generate(provider, prompt, { feature: "word-series", task: "live-eval" });
      let view: { ready: boolean; completed: number; failed: number; words?: unknown[]; failures?: unknown[] } = { ready: false, completed: 0, failed: 0 };
      let error = "";
      let stuck = 0;
      await runAIJob(`Live eval ${cell.id}`, async () => {
        while (!view.ready && stuck < 3 && !stopReason) {
          try {
            view = await advanceCardJob(job.id, "codex-cli", undefined, generateCounted as never);
            stuck = 0;
          } catch (cause) {
            error = (cause as Error).message.slice(0, 300);
            if (isLimitError(cause)) stopReason = error;
            stuck += 1;
          }
          if (calls.length - before >= maxCalls) stopReason = "Call budget reached.";
        }
      });
      row = { id: cell.id, path: "legacy", status: view.ready ? "completed" : "unfinished", completeMs: Date.now() - startedAt, words: view.words?.length ?? view.completed, failed: view.failed, failures: view.failures, error, cards: view.words ?? [] };
    } else {
      const id = await enqueueGenerationJob({ owner: "eval", recipe: seriesMode ? WORD_SERIES_RECIPE : WORD_UPDATE_RECIPE, provider: "codex-cli", input: cell.input, background: true, deadlineMs: 30 * 60_000 });
      for (let status = ""; !["completed", "failed", "stopped"].includes(status); status = (await db.generationJob.findUniqueOrThrow({ where: { id } })).status) await new Promise((resolve) => setTimeout(resolve, 200));
      const job = await db.generationJob.findUniqueOrThrow({ where: { id } });
      const parts = await db.generationPart.findMany({ where: { jobId: id } });
      const value = (await engine.readGenerationResult(id))?.value as { words?: Record<string, unknown>[]; failures?: unknown[]; outcomes?: { state: string; word: string; error?: string }[] } | undefined;
      const defects = parts.flatMap((part) => (JSON.parse(part.defectsJson || "[]") as { code: string; severity: string; path: string; message: string }[]).filter((defect) => defect.severity !== "note").map((defect) => `${part.key} ${defect.code}[${defect.path}]: ${defect.message.slice(0, 300)}`));
      row = {
        id: cell.id,
        path: "engine",
        status: job.status,
        completeMs: Date.now() - startedAt,
        words: value?.words?.length ?? value?.outcomes?.filter((entry) => entry.state === "done").length ?? 0,
        failures: value?.failures ?? value?.outcomes?.filter((entry) => entry.state === "failed"),
        error: JSON.parse(job.telemetryJson || "{}").error ?? "",
        cards: value?.words ?? (await updatedCards(cell)),
        defects,
      };
    }
    const mine = calls.slice(before);
    const repairs = mine.filter((call) => /~(r|a)\d/u.test(call.part ?? "")).length;
    outcomes.push({ ...row, calls: mine, callCount: mine.length, repairs });
    console.log(`${cell.id}: ${row.status}, ${row.words} word(s), ${mine.length} call(s), ${repairs} repair(s), ${seconds2(row.completeMs as number)}${row.error ? ` — ${JSON.stringify(row.error).slice(0, 240)}` : ""}`);
  }
  const allBatchCalls = outcomes.flatMap((row) => row.calls as Call[]);
  const reviews = allBatchCalls.filter((call) => call.stage === "review");
  const nice = (list: number[]) => ({ p50: percentile(list, 0.5), p90: percentile(list, 0.9), max: list.length ? Math.max(...list) : null });
  const failedCalls = allBatchCalls.filter((call) => call.outcome !== "ok").length;
  const repairTotal = outcomes.reduce((sum, row) => sum + (row.repairs as number), 0);
  const wordTotal = outcomes.reduce((sum, row) => sum + (row.words as number), 0);
  const summaryOut = {
    mode: seriesMode ? "series" : "update",
    path: legacy ? "legacy" : "engine",
    review,
    jobsRun: outcomes.length,
    jobsFinished: outcomes.filter((row) => row.status === "completed").length,
    words: wordTotal,
    failedWords: outcomes.flatMap((row) => (row.failures as unknown[]) ?? []),
    calls: allBatchCalls.length,
    callsPerWord: wordTotal ? allBatchCalls.length / wordTotal : 0,
    callsFailed: failedCalls,
    repairs: repairTotal,
    repairShare: allBatchCalls.length ? repairTotal / allBatchCalls.length : 0,
    reviewCalls: reviews.length,
    callMs: nice(allBatchCalls.map((call) => call.durationMs)),
    reviewMs: nice(reviews.map((call) => call.durationMs)),
    jobMs: nice(outcomes.map((row) => row.completeMs as number)),
    secondsPerWord: wordTotal ? outcomes.reduce((sum, row) => sum + (row.completeMs as number), 0) / wordTotal / 1000 : 0,
    promptChars: allBatchCalls.reduce((sum, call) => sum + call.promptChars, 0),
    queueWaitMs: allBatchCalls.reduce((sum, call) => sum + (call.queueWaitMs ?? 0), 0),
    stopReason,
  };
  console.log(JSON.stringify(summaryOut, null, 2));
  await worker?.close();
  mkdirSync(reportDirectory!, { recursive: true });
  const stemOut = path.join(reportDirectory!, `word-${summaryOut.mode}-${summaryOut.path}-${new Date().toISOString().replace(/[:.]/g, "-")}`);
  writeFileSync(`${stemOut}.json`, JSON.stringify({ summary: summaryOut, outcomes }, null, 2));
  writeFileSync(
    `${stemOut}.md`,
    outcomes
      .map((row) => [`## ${row.id} — ${row.status} — ${row.words} word(s), ${row.callCount} call(s), ${row.repairs} repair(s)`, row.error ? `Error: ${JSON.stringify(row.error)}` : "", row.failures && (row.failures as unknown[]).length ? `Failures: ${JSON.stringify(row.failures)}` : "", ...((row.defects as string[]) ?? []).map((line) => `- ${line}`), ...((row.cards as Record<string, any>[]) ?? []).map((card) => `\n${cardText(card)}${(card.familyPreviews ?? []).map((preview: any) => `\n\n### Famille\n${cardText(preview.details)}`).join("")}`), ""].filter(Boolean).join("\n"))
      .join("\n"),
  );
  console.log(`Report: ${stemOut}.json`);
}

const cardText = (card: Record<string, any>) =>
  [
    `**${card.french}** (${card.partOfSpeech}, ${card.cefrLevel}, ${card.gender}, pl. ${card.plural || "-"}, ${card.register}) — ${card.english}`,
    `Déf : ${card.definitionFrench}`,
    `Gram : ${card.grammarFrench}`,
    `Notes : ${card.notes}`,
    `Pron : ${card.pronunciation} · ${card.pronunciationSimple}`,
    `Ex : ${card.examples.map((item: any) => `${item.french} [${item.english}]`).join(" | ")}`,
    `Coll : ${card.collocations.join(", ")}`,
    `Syn : ${card.synonyms.map((item: any) => `${item.form} (${item.distinction})`).join("; ") || `— ${card.synonymsNote}`}`,
    `Ant : ${card.antonyms.map((item: any) => `${item.form} (${item.distinction})`).join("; ") || `— ${card.antonymsNote}`}`,
    `Famille : ${card.wordFamilyRelations.map((item: any) => `${item.form}/${item.partOfSpeech}/${item.relationType}`).join(", ") || `— ${card.familyNote}`}`,
    `Erreur : ${card.commonMistake} [${card.commonMistakeEnglish}]`,
    `QCM : ${card.exercise.question} ${card.exercise.options.map((option: string, at: number) => (at === card.exercise.correctIndex ? `(${option})` : option)).join(" / ")} — ${card.exercise.explanation}`,
    card.conjugations.length ? `Passé composé : ${card.conjugations.find((table: any) => table.tense === "passé composé")?.forms.map((form: any) => form.form).join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
if (seriesMode || updateMode) {
  await runBatches();
  process.exit(0);
}

const startedAt = new Date().toISOString();
const results: CellResult[] = [];
const queue = [...usable];
const seconds = (ms: number | null | undefined) => (ms == null ? "n/a" : `${(ms / 1000).toFixed(1)}s`);
async function next() {
  for (;;) {
    const cell = queue.shift();
    if (!cell) return;
    if (stopReason || (!legacy && sent >= maxCalls)) {
      stopReason ||= `Call budget reached (${sent}/${maxCalls}).`;
      console.log(`Skipped ${cell.id}: ${stopReason}`);
      continue;
    }
    let result: CellResult;
    try {
      result = legacy ? await runLegacy(cell) : await runRecipe(cell, recipe.name);
    } catch (error) {
      result = { id: cell.id, input: cell.input, status: "failed", completeMs: 0, coreMs: null, calls: [], repairCalls: 0, repairRows: [], defects: [], notes: [], error: error instanceof Error ? error.message.slice(0, 400) : "failed" };
    }
    results.push(result);
    console.log(`[${results.length}/${usable.length}] ${result.id}: ${result.status} in ${seconds(result.completeMs)}, ${result.calls.length} call(s) (${result.repairCalls} repair), family ${result.family?.length ?? 0}${result.reused?.length ? ` (${result.reused.length} reused)` : ""}${result.error ? ` — ${result.error.slice(0, 300)}` : ""}`);
    if (legacy && calls.length >= maxCalls && !stopReason) stopReason = `Call budget reached (${calls.length}/${maxCalls}).`;
  }
}
await Promise.all(Array.from({ length: jobs }, next));
await worker?.close();

const done = results.filter((result) => result.status === "usable");
const allCalls = results.flatMap((result) => result.calls);
const spread = (list: number[]) => ({ p50: percentile(list, 0.5), p90: percentile(list, 0.9), max: list.length ? Math.max(...list) : null });
const noteCount: Record<string, number> = {};
for (const result of results)
  for (const note of result.notes) {
    const code = note.split(/[[:]/u)[0];
    noteCount[code] = (noteCount[code] ?? 0) + 1;
  }
const repairCalls = results.reduce((sum, result) => sum + result.repairCalls, 0);
const failedCalls = allCalls.filter((call) => call.outcome !== "ok").length;
const summary = {
  path: legacy ? "legacy" : "recipe",
  sets,
  reasoning: reasoning ?? "default",
  jobs,
  cellsAsked: usable.length,
  cellsRun: results.length,
  usable: done.length,
  failed: results.filter((result) => result.status === "failed").map((result) => `${result.id}: ${result.error?.slice(0, 160)}`),
  answeredFromSaved: results.filter((result) => result.status === "existing").map((result) => result.id),
  calls: allCalls.length,
  callsFailed: failedCalls,
  callErrorRate: allCalls.length ? failedCalls / allCalls.length : 0,
  repairCalls,
  repairShareOfCalls: allCalls.length ? repairCalls / allCalls.length : 0,
  /** Repairs that rewrote the whole main card (the old path's only kind). */
  wholeCoreRepairCalls: results.flatMap((result) => result.calls).filter((call) => /^core~/u.test(call.part ?? "") && call.outputChars !== undefined && call.outputChars > 2500).length,
  callsPerCard: results.length ? allCalls.length / results.length : 0,
  maxCallsOneCard: Math.max(0, ...results.map((result) => result.calls.length)),
  familyCards: results.reduce((sum, result) => sum + (result.family?.length ?? 0), 0),
  familyReused: results.reduce((sum, result) => sum + (result.reused?.length ?? 0), 0),
  callMs: spread(allCalls.map((call) => call.durationMs)),
  firstCallMs: spread(results.flatMap((result) => (result.calls[0] ? [result.calls[0].durationMs] : []))),
  cardMs: spread(done.map((result) => result.completeMs)),
  coreMs: spread(done.flatMap((result) => (result.coreMs === null ? [] : [result.coreMs]))),
  promptChars: spread(allCalls.map((call) => call.promptChars)),
  queueWaitMs: { total: allCalls.reduce((sum, call) => sum + (call.queueWaitMs ?? 0), 0), max: Math.max(0, ...allCalls.map((call) => call.queueWaitMs ?? 0)) },
  notes: noteCount,
  stopReason,
};
console.log(JSON.stringify(summary, null, 2));

mkdirSync(reportDirectory, { recursive: true });
const stem = path.join(reportDirectory, `word-card-${legacy ? "legacy" : "recipe"}-${new Date().toISOString().replace(/[:.]/g, "-")}`);
writeFileSync(`${stem}.json`, JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), seeded, stillSaved, summary, results }, null, 2));
const reading = results.map((result) =>
  [
    `## ${result.id} — ${result.status} — ${seconds(result.completeMs)}, ${result.calls.length} call(s), ${result.repairCalls} repair`,
    `Input: ${JSON.stringify(result.input)}`,
    result.error ? `Error: ${result.error}` : "",
    result.defects.length ? `Defects: ${result.defects.join(" ; ")}` : "",
    result.notes.length ? `Notes: ${result.notes.join(" ; ")}` : "",
    result.word ? cardText(result.word) : "",
    ...(result.family ?? []).map((card) => `\n### Famille${result.reused?.includes(card.french) ? " (reprise)" : ""}\n${cardText(card)}`),
    "",
  ]
    .filter(Boolean)
    .join("\n"),
);
writeFileSync(`${stem}.md`, `# Word card live run (${summary.path})\n\n${reading.join("\n")}`);
console.log(`${sent || allCalls.length} call(s). Report: ${stem}.json\nReading copy: ${stem}.md`);
process.exit(0);
