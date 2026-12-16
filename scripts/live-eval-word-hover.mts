// Chunk H.1: measures word hover as the app has it, on a fixed sentence set. A measure only: it changes nothing.
// Run it through scripts/live-eval.mjs with --word-hover. Codex on gpt-6-luna only. See private/docs/overhaul/PROGRESS.md, H.1.
//
//   --set file          sentence-set.json (items: id, target, sentence, block, ...)
//   --out dir           results: one JSON line per record in <dir>/records.jsonl, plus run.json
//   --vocab file        optional: a SQLite database whose VocabularyItem rows are copied into the throwaway
//                       database for the "learner" state (read-only on the source)
//   --phases list       hover-new,hover-learner,model,hover-after (default: all)
//   --only id,id        only these items (the smoke test)
//   --jobs N  --max-calls N  --max-minutes N   (model phase; required when it runs)
//   --asks N            asks per item in the model phase, 1 to 3 (default 3)
//   phases also: profile (the GET step by step, no model)
//
// Hover goes through the real GET /api/vocabulary/search handler, with the browser's own steps around it
// (tokens, elision, sentence choice, built-ins, the popup's choice of line) copied from InteractiveText.tsx.
// The model goes through the real POST /api/vocabulary/context handler, as « Vérifier le sens » calls it:
// ask 1 as the click does, asks 2 and 3 with force. It stops at the call budget, the time limit, a usage-limit
// error, or any call on a model other than gpt-6-luna.
import Module from "node:module";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import { LIVE_MODEL } from "./missionfit-measure-lib";

const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const setFile = arg("--set");
const outDir = arg("--out");
const vocabFile = arg("--vocab");
const phases = new Set((arg("--phases") ?? "hover-new,hover-learner,model,hover-after").split(","));
const only = new Set((arg("--only") ?? "").split(",").filter(Boolean));
const parallel = Number(arg("--jobs") ?? 6);
const askCount = Math.min(3, Math.max(1, Number(arg("--asks") ?? 3))); // 1: only the first click, for single-call timing
const maxCalls = Number(arg("--max-calls") ?? 0);
const deadline = Date.now() + Number(arg("--max-minutes") ?? 0) * 60_000;
if (!setFile || !outDir) throw new Error("--set and --out are required.");
if (phases.has("model")) {
  if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
    console.error("The model phase spends AI quota: run it through scripts/live-eval.mjs with FRENCHPREP_LIVE_EVAL=1.");
    process.exit(2);
  }
  if (!maxCalls || deadline <= Date.now()) throw new Error("--max-calls and --max-minutes are required for the model phase.");
}
isolatedTestEnvironment();
process.env.FRENCHPREP_BLOCK_AI = phases.has("model") ? "0" : "1";
mkdirSync(outDir, { recursive: true });
const recordsFile = path.join(outDir, "records.jsonl");

const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const load = loader._load;
loader._load = (request, ...rest) => (request === "server-only" ? {} : load(request, ...rest));

type Item = { id: string; category: string; target: string; sentence: string; block: string };
const items = (JSON.parse(readFileSync(setFile, "utf8")) as Item[]).filter((item) => !only.size || only.has(item.id));

// The learner state: copy saved cards into the throwaway database before the app opens it.
function copyVocabulary(source: string) {
  const target = (process.env.FRENCHPREP_TEST_DATABASE_URL || "").replace(/^file:/, "");
  if (!target) throw new Error("No throwaway database.");
  const from = new DatabaseSync(source, { readOnly: true });
  const to = new DatabaseSync(target);
  const columns = (db: DatabaseSync) => (db.prepare("pragma table_info(VocabularyItem)").all() as { name: string }[]).map((row) => row.name);
  const shared = columns(from).filter((name) => columns(to).includes(name));
  const rows = from.prepare(`select ${shared.map((c) => `"${c}"`).join(",")} from VocabularyItem`).all() as Record<string, unknown>[];
  const insert = to.prepare(`insert into VocabularyItem (${shared.map((c) => `"${c}"`).join(",")}) values (${shared.map(() => "?").join(",")})`);
  to.exec("pragma foreign_keys = off"); // cards may point at lessons that are not copied
  to.exec("begin");
  for (const row of rows) insert.run(...shared.map((c) => row[c] as never));
  to.exec("commit");
  from.close();
  to.close();
  return { rows: rows.length, saved: rows.filter((row) => Number(row.saved) === 1).length };
}

const [{ GET: searchRoute }, { POST: contextRoute }, text, { frenchHoverParts, reflexiveVerbLookup, isLexicalizedElision }, { hoveredSentence, sentenceContext, findWord }, { frenchFunctionGloss }, { frenchQuantity, splitFrenchQuantities }, { englishFormGloss }, { normalizeWord }, { onGenerationCall }, { isLimitError }, { db }] =
  await Promise.all([
    import("../src/app/api/vocabulary/search/route"),
    import("../src/app/api/vocabulary/context/route"),
    import("../src/lib/french-expression-text"),
    import("../src/lib/french-elision"),
    import("../src/lib/hover-sentence"),
    import("../src/lib/french-function-gloss"),
    import("../src/lib/french-quantities"),
    import("../src/lib/english-form-gloss"),
    import("../src/lib/vocabulary"),
    import("../src/lib/ai/telemetry"),
    import("../src/lib/generation/providers/errors"),
    import("../src/lib/db"),
  ]);
const { cleanLexicalText, commonFrenchExpressions, createExpressionTokenizer, expressionGloss } = text;
const { aroundOf, expressionKind, properNounLabel } = await import("../src/lib/french-local-grammar");

// --- Copied from InteractiveText.tsx (H.1 part 2). Keep in step if the component changes.
// The first run (part 1) used the copy at commit fc327c98, with the old first-match sentence. ---
const HOVER_WAIT_MS = 180;
const tokenize = createExpressionTokenizer(commonFrenchExpressions);
/** The word the popup sends for each hoverable part of a sentence (renderPlainTokens). */
function hoverWords(sentence: string) {
  const tokens = splitFrenchQuantities(sentence).flatMap((part) => (part.quantity ? [part.text] : tokenize(part.text)));
  const parts = tokens.flatMap((token) => frenchHoverParts(token));
  let offset = 0;
  return parts
    .map(({ text: token, lookup }, index) => {
      const at = offset;
      offset += token.length;
      const quantity = frenchQuantity(token);
      const isWord = !!lookup || !!quantity || /^[\p{L}\p{M}\p{N}]+(?:(?:[-'’]|\s+)[\p{L}\p{M}\p{N}]+)*(?:\s+qu['’])?$/iu.test(token);
      if (!isWord) return null;
      const cleaned = lookup || (quantity ? token.trim() : cleanLexicalText(token).toLocaleLowerCase("fr").replace(isLexicalizedElision(token) ? /^$/ : /^(?:l|d)['’]/, "").replace(/\s/u.test(token) ? /^$/ : /['’]$/, "").trim());
      return { token, offset: at, word: reflexiveVerbLookup(parts, index) || cleaned };
    })
    .filter((part): part is { token: string; offset: number; word: string } => !!part);
}
type Shown = { translation?: string; contextLabel?: string; formLabel?: string; canonical?: string; partOfSpeech?: string; source: string };
/** handleMouseEnterWord after its wait: built-ins, then the GET, then the popup's choice of line. */
type Nearby = { token: string; around: ReturnType<typeof aroundOf>; atSentenceStart: boolean };
async function hover(word: string, sentence: string, nearby?: Nearby): Promise<{ shown: Shown; getMs: number | null; localMs: number; status?: number; raw?: unknown; error?: string }> {
  const started = performance.now();
  const lexicalContext = sentence; // wordSentence(): the hovered token's own sentence
  const staticGloss = expressionGloss(word);
  const key = cleanLexicalText(word).toLocaleLowerCase("fr");
  const kind = staticGloss || commonFrenchExpressions.some((phrase) => cleanLexicalText(phrase).toLocaleLowerCase("fr") === key) ? expressionKind(word) : undefined;
  const number = frenchQuantity(word);
  if (number) return { shown: { canonical: number.text, translation: number.spoken, contextLabel: number.label, source: "number" }, getMs: null, localMs: performance.now() - started };
  const builtIn = frenchFunctionGloss(word, lexicalContext, nearby?.around);
  if (builtIn) return { shown: { canonical: builtIn.canonical, translation: builtIn.english, formLabel: builtIn.label, contextLabel: builtIn.note, source: "function-word" }, getMs: null, localMs: performance.now() - started };
  const localMs = performance.now() - started;
  // lookupWord: the same cut again, then the GET.
  const context = sentenceContext(lexicalContext, word).slice(0, 1200);
  const getStarted = performance.now();
  let data: Record<string, any>;
  let status = 0;
  try {
    const response = await searchRoute(new Request(`http://127.0.0.1/api/vocabulary/search?${new URLSearchParams({ query: word, context: context.slice(0, 1200) })}`));
    status = response.status;
    data = await response.json();
    if (!response.ok) throw new Error(`GET ${status}: ${JSON.stringify(data).slice(0, 200)}`);
  } catch (error) {
    return { shown: { translation: staticGloss, source: "error" }, getMs: performance.now() - getStarted, localMs, status, error: error instanceof Error ? error.message : String(error) };
  }
  const getMs = performance.now() - getStarted;
  const tr =
    data.contextHelp?.meaning ||
    data.contextualWord?.english ||
    data.word?.english ||
    data.word?.definitionFrench ||
    [...new Set((data.matches || []).filter((item: any) => !data.formAnalysis || (normalizeWord(item.french) === normalizeWord(data.formAnalysis.canonical) && item.partOfSpeech === data.formAnalysis.partOfSpeech)).map((item: any) => item.english).filter(Boolean))].join(" / ") ||
    "";
  const formLabel = data.formAnalysis ? data.formAnalysis.label : undefined;
  const baseMeaning = data.contextualWord?.english || data.word?.english || undefined;
  const formMeaning = !data.contextHelp?.meaning && data.formAnalysis?.kind === "inflection" && data.formAnalysis.partOfSpeech === "verbe" && (!data.contextualWord || normalizeWord(data.contextualWord.french) === normalizeWord(data.formAnalysis.canonical)) ? englishFormGloss(baseMeaning, formLabel) : undefined;
  const source = data.contextHelp?.meaning ? "context-help" : data.contextualWord ? "card-by-sentence" : data.word ? "card" : data.matches?.length ? "cards" : staticGloss ? "expression" : "none";
  return {
    shown: {
      translation: (formMeaning ? `${formMeaning} (${baseMeaning})` : tr) || staticGloss || "Pas encore dans votre dictionnaire",
      contextLabel: data.contextHelp?.explanation || data.formAnalysis?.note || (data.contextualWord ? "Sens probable dans cette phrase" : staticGloss ? "Sens de l'expression" : data.matches?.length > 1 ? "Sens du dictionnaire ; vérification de la phrase disponible dans les options du mot." : undefined),
      formLabel: kind ? undefined : formLabel,
      partOfSpeech: kind || data.formAnalysis?.partOfSpeech || data.contextualWord?.partOfSpeech || data.word?.partOfSpeech || (nearby ? properNounLabel(nearby.token, nearby.atSentenceStart) : undefined),
      canonical: data.formAnalysis?.canonical || data.contextualWord?.french || data.word?.french,
      source,
    },
    getMs,
    localMs,
    status,
    raw: { contextHelp: data.contextHelp, formAnalysis: data.formAnalysis, word: data.word ? { french: data.word.french, english: data.word.english, partOfSpeech: data.word.partOfSpeech } : null, matches: (data.matches || []).map((m: any) => ({ french: m.french, english: m.english, partOfSpeech: m.partOfSpeech })), contextualWord: data.contextualWord },
  };
}
// --- end of the copy ---

const norm = (value: string) => cleanLexicalText(value).toLocaleLowerCase("fr");
/** The hovered word for an item: the part equal to the target, else the part (or expression) holding it. */
function hoveredWord(item: Item) {
  const parts = hoverWords(item.sentence);
  const target = norm(item.target).replace(/^(?:l|d)'/, "");
  return (
    parts.find((part) => part.word === target || norm(part.token) === target) ||
    parts.find((part) => norm(part.token).includes(target)) ||
    // « c'est-à-dire » is split by elision: the learner points at « est-à-dire ».
    parts.filter((part) => part.word.length > 2 && target.includes(part.word)).sort((a, b) => b.word.length - a.word.length)[0] || { token: item.target, offset: Math.max(0, findWord(item.sentence, target)), word: target, unmatched: true }
  );
}
const record = (line: object) => appendFileSync(recordsFile, JSON.stringify({ at: new Date().toISOString(), ...line }) + "\n");
const plan = items.map((item) => {
  const hovered = hoveredWord(item);
  // Where the learner points: the token's place in its sentence, and the sentence's in the block.
  const block = item.block || item.sentence;
  const inBlock = Math.max(0, block.indexOf(item.sentence));
  const chosen = hoveredSentence({ rendered: block, offset: inBlock + hovered.offset, token: hovered.token });
  // wordNeighbours(): what sits right before and after the token, as shown.
  const at = inBlock + hovered.offset;
  const nearby = { token: hovered.token, around: aroundOf(block.slice(0, at), block.slice(at + hovered.token.length)), atSentenceStart: /(?:^|[.!?…\n])\s*[«"(]?\s*$/u.test(block.slice(0, at)) };
  // The app cuts at the next mark and drops it, so "the right sentence" means a part of it.
  return { item, word: hovered.word, token: hovered.token, unmatched: "unmatched" in hovered, chosen, nearby, sentenceOk: norm(item.sentence).includes(norm(chosen)) };
});

async function hoverPass(phase: string, pass: number) {
  for (const entry of plan) {
    const result = await hover(entry.word, entry.chosen, entry.nearby);
    record({ phase, pass, id: entry.item.id, word: entry.word, token: entry.token, unmatched: entry.unmatched, sentenceOk: entry.sentenceOk, chosen: entry.chosen, waitMs: HOVER_WAIT_MS, ...result, renderReadyMs: HOVER_WAIT_MS + result.localMs + (result.getMs ?? 0) });
  }
}

const run: Record<string, unknown> = { started: new Date().toISOString(), items: items.length, phases: [...phases], parallel, maxCalls };
if (phases.has("hover-new")) {
  await hoverPass("hover-new", 1);
  await hoverPass("hover-new", 2);
}
if (phases.has("hover-learner") || phases.has("model") || phases.has("hover-after")) {
  if (vocabFile) {
    run.vocabulary = copyVocabulary(vocabFile);
    await new Promise((resolve) => setTimeout(resolve, 2500)); // the saved-words snapshot lasts 2 s
  }
}
if (phases.has("hover-learner")) {
  await hoverPass("hover-learner", 1);
  await hoverPass("hover-learner", 2);
}

let sent = 0;
let stopReason = "";
const calls: { model?: string; reasoning?: unknown; feature?: unknown; ms?: unknown }[] = [];
onGenerationCall((call) => {
  const value = call as { model?: string; reasoning?: unknown; feature?: unknown; durationMs?: unknown };
  calls.push({ model: value.model, reasoning: value.reasoning, feature: value.feature, ms: value.durationMs });
  if (value.model && value.model !== LIVE_MODEL) stopReason = `A call used ${value.model}, not ${LIVE_MODEL}.`;
});
const stopped = () => {
  if (!stopReason && Math.max(sent, calls.length) >= maxCalls) stopReason = `Call budget reached (${Math.max(sent, calls.length)}/${maxCalls}).`;
  if (!stopReason && Date.now() >= deadline) stopReason = "Time limit reached.";
  return stopReason;
};
async function ask(entry: (typeof plan)[number], askNumber: number) {
  const sentence = entry.chosen.slice(0, 1200);
  const started = performance.now();
  sent++;
  try {
    const response = await contextRoute(
      new Request("http://127.0.0.1/api/vocabulary/context", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ word: entry.word, sentence, provider: "codex-cli", ...(askNumber > 1 ? { force: true } : {}) }),
      }),
    );
    const body = (await response.json()) as Record<string, unknown>;
    const ms = performance.now() - started;
    record({ phase: "model", ask: askNumber, id: entry.item.id, word: entry.word, sentence, sentenceOk: entry.sentenceOk, status: response.status, ms, help: body.help ?? null, cached: body.cached ?? null, recheck: body.recheck ?? null, error: response.ok ? undefined : String(body.error ?? response.status) });
    if (!response.ok && /limit|quota|usage/i.test(String(body.error))) stopReason = `Usage limit: ${String(body.error).slice(0, 160)}`;
  } catch (error) {
    record({ phase: "model", ask: askNumber, id: entry.item.id, word: entry.word, sentence, status: 0, ms: performance.now() - started, error: error instanceof Error ? error.message : String(error) });
    if (isLimitError(error)) stopReason = "Usage limit.";
  }
}
if (phases.has("model")) {
  // Asks go item by item: ask 1, then 2 and 3 with force, so each item's asks don't overlap.
  const queue = [...plan];
  const worker = async () => {
    while (queue.length && !stopped()) {
      const entry = queue.shift()!;
      for (const askNumber of [1, 2, 3].slice(0, askCount)) {
        if (stopped()) break;
        await ask(entry, askNumber);
      }
    }
  };
  await Promise.all(Array.from({ length: parallel }, worker));
  run.modelCalls = calls.length;
  run.models = [...new Set(calls.map((call) => call.model))];
  run.reasoning = [...new Set(calls.map((call) => call.reasoning))];
  run.stopReason = stopReason || null;
}
if (phases.has("profile")) {
  // Where the GET's time goes, step by step, on the same items (no model).
  const [{ analyzeFrenchForm }, { contextualPartOfSpeech }, { findSavedLexicalMatches }, { vocabularyCatalog }, { cachedContextHelp }] = await Promise.all([
    import("../src/lib/french-morphology"),
    import("../src/lib/lexical-context"),
    import("../src/lib/lexical-lookup"),
    import("../src/lib/vocabulary-catalog"),
    import("../src/lib/server/word-context-help"),
  ]);
  const time = async <T,>(work: () => Promise<T> | T) => {
    const started = performance.now();
    await work();
    return performance.now() - started;
  };
  for (const entry of plan) {
    const context = entry.chosen.slice(0, 1200);
    let words: Awaited<ReturnType<typeof db.vocabularyItem.findMany>> = [];
    record({
      phase: "profile",
      id: entry.item.id,
      word: entry.word,
      morphologyMs: await time(() => analyzeFrenchForm(entry.word)),
      partOfSpeechMs: await time(() => contextualPartOfSpeech(entry.word, context)),
      readCardsMs: await time(async () => (words = await db.vocabularyItem.findMany({ where: { saved: true } }))),
      catalogMs: await time(() => vocabularyCatalog(words)),
      savedMatchesMs: await time(() => findSavedLexicalMatches(entry.word, undefined, false, false, context)),
      contextHelpMs: await time(() => cachedContextHelp(entry.word, context)),
    });
  }
}
if (phases.has("hover-after")) {
  await hoverPass("hover-after", 1);
  await hoverPass("hover-after", 2);
}
run.finished = new Date().toISOString();
run.sentenceChoiceWrong = plan.filter((entry) => !entry.sentenceOk).map((entry) => entry.item.id);
run.unmatchedTargets = plan.filter((entry) => entry.unmatched).map((entry) => entry.item.id);
writeFileSync(path.join(outDir, "run.json"), JSON.stringify(run, null, 1));
console.log(JSON.stringify(run));
await db.$disconnect();
process.exit(0);
