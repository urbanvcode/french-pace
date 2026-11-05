// Chunk 5.9: the seeded test of the AI review, on Luna only, through the gateway and the engine,
// in the throwaway database prepared by scripts/live-eval.mjs (run it with --review).
//   --build-sets [--fresh | --clean60] [--topics id,id]   writes tests/fixtures/review-seeded/clean-sets.raw.json (read and curated by hand into clean-sets.json)
//   --build-faults   writes faults.json, from one fixed seed per fault type
//   --run --split tuning|heldBack [--what clean|faults] [--reasoning low] [--full] [--limit n]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");

const MODEL = "gpt-6-luna";
const FIXTURES = path.resolve("tests/fixtures/review-seeded");
const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);

const [{ db }, engine, { enqueueGenerationJob }, { createGenerationWorker }, recipes, { REVIEW_TOPICS, REVIEW_TOPICS_FRESH, REVIEW_TOPICS_CLEAN60 }, config, providers, errors, { parseGeneratedJson }] =
  await Promise.all([
    import("../src/lib/db"),
    import("../src/lib/generation/engine"),
    import("../src/lib/generation/runner/jobs"),
    import("../src/lib/generation/runner/worker"),
    import("../src/lib/generation/recipes/questions"),
    import("../src/lib/generation/eval/review-topics"),
    import("../src/lib/generation/config"),
    import("../src/lib/generation/providers"),
    import("../src/lib/generation/providers/errors"),
    import("../src/lib/ai/parse-generated-json"),
  ]);
type Provider = import("../src/lib/generation/providers/types").GenerationProvider;
type Recipe = import("../src/lib/generation/engine").GenerationRecipe;
type Defect = import("../src/lib/generation/engine").Defect;
type QuizItem = import("../src/lib/quiz/schema").QuizItem;
type CleanSet = import("../src/lib/generation/eval/review-seeds").CleanSet;
type SeededFault = import("../src/lib/generation/eval/review-seeds").SeededFault;
type FaultPlan = import("../src/lib/generation/eval/review-seeds").FaultPlan;
type ReviewSplit = import("../src/lib/generation/eval/review-seeds").ReviewSplit;
const [{ applyFault, FAULT_SEEDS, planFaults, seededRandom, seededShuffle, SPLIT_SEED }, { checkQuizItems }, { documentBlock, documentText }, { quizItemSchema }] = await Promise.all([
  import("../src/lib/generation/eval/review-seeds"),
  import("../src/lib/quiz/checks"),
  import("../src/lib/quiz/question-prompt"),
  import("../src/lib/quiz/schema"),
]);

for (const stage of config.GENERATION_STAGES) {
  const model = config.resolveGenerationConfig({ provider: "codex-cli", stage }).model;
  if (model !== MODEL) {
    console.error(`Refusing: Codex is set to "${model}" for ${stage}, not ${MODEL}.`);
    process.exit(2);
  }
}

/** Every reply that comes through, for the report. Stops everything on a limit error. */
type Reply = { job?: string; stage?: string; ms: number; model: string; chars: number; promptChars: number; text: string; outputTokens: number | null; reasoningTokens: number | null; readable: boolean; strictJson: boolean; schema: boolean };
const replies: Reply[] = [];
let limited = "";
const real = providers.GENERATION_PROVIDERS["codex-cli"];
const luna: Provider = {
  id: "codex-cli",
  capabilities: () => real.capabilities(),
  status: () => real.status(),
  async complete(request) {
    if (limited) throw new errors.ProviderRateLimitedError({ provider: "codex-cli", model: MODEL });
    const started = Date.now();
    try {
      const result = await real.complete(request);
      if (result.model !== MODEL) {
        console.error(`Refusing: a reply came from ${result.model}.`);
        process.exit(2);
      }
      const parses = (parse: (text: string) => unknown) => {
        try {
          parse(result.text);
          return true;
        } catch {
          return false;
        }
      };
      replies.push({
        stage: request.stage,
        ms: Date.now() - started,
        model: result.model,
        chars: result.text.length,
        promptChars: request.prompt.length,
        text: result.text,
        outputTokens: result.usage?.outputTokens ?? null,
        reasoningTokens: result.usage?.reasoningTokens ?? null,
        readable: parses(parseGeneratedJson),
        strictJson: parses(JSON.parse),
        schema: request.responseFormat?.type === "json-schema",
      });
      return result;
    } catch (error) {
      if (errors.isLimitError(error)) limited = error instanceof Error ? error.message : String(error);
      throw error;
    }
  },
};

const worker = (list: Recipe[]) =>
  createGenerationWorker({ recipes: new Map(list.map((recipe) => [recipe.name, engine.compileGenerationRecipe({ ...recipe, provider: luna })])), pollMs: 300 });

/** Runs a list of jobs, a few at a time. Stops starting new ones after a limit error. */
async function runAll<T>(list: T[], start: (item: T) => Promise<string>, finished: (item: T, id: string) => Promise<void>, atOnce = 3) {
  let next = 0;
  const lane = async () => {
    while (next < list.length && !limited) {
      const item = list[next++];
      const id = await start(item);
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        const { status } = await db.generationJob.findUniqueOrThrow({ where: { id } });
        if (status === "completed" || status === "failed") break;
      }
      await finished(item, id);
    }
  };
  await Promise.all(Array.from({ length: atOnce }, lane));
}

const save = (name: string, value: unknown) => {
  mkdirSync(reportDirectory, { recursive: true });
  const file = path.join(reportDirectory, `${name}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, JSON.stringify(value, null, 2));
  console.log(`Report: ${file}`);
};

const replyStats = (list: Reply[]) => ({
  calls: list.length,
  unreadable: list.filter((reply) => !reply.readable).length,
  notStrictJson: list.filter((reply) => !reply.strictJson).length,
  averageSeconds: Number((list.reduce((sum, reply) => sum + reply.ms, 0) / Math.max(1, list.length) / 1000).toFixed(1)),
});

const documentPrompt = (topic: (typeof REVIEW_TOPICS)[number]) =>
  `Écris en français naturel et correct un document de compréhension ${topic.kind === "reading" ? "écrite" : "orale"} original de niveau CECR ${topic.level}.
Sujet : ${topic.brief}
${
  topic.kind === "reading"
    ? "Longueur : 1 100 à 1 600 caractères, en 3 ou 4 paragraphes séparés par une ligne vide. Personnes nommées, chiffres précis, faits et opinions distincts."
    : "Dialogue de 12 à 16 répliques entre 2 ou 3 personnes nommées, chiffres précis, changements d’avis et décision. Les répliques ne contiennent ni didascalies ni noms en tête."
}
Réponds uniquement avec le JSON demandé.`;

const documentSchema = (kind: "reading" | "listening"): Record<string, unknown> => {
  const string = { type: "string" };
  const object = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
  return kind === "reading"
    ? object({ title: string, text: string })
    : object({
        title: string,
        speakers: { type: "array", items: object({ id: string, name: string }) },
        turns: { type: "array", items: object({ speakerId: string, text: string }) },
      });
};

const documentRecipe: Recipe = {
  name: "review-eval-document",
  parts: [
    {
      key: "document",
      stage: "document",
      async run({ jobInput, complete }) {
        const topic = jobInput as (typeof REVIEW_TOPICS)[number];
        const { text } = await complete({
          prompt: documentPrompt(topic),
          responseFormat: { type: "json-schema", name: "document", schema: documentSchema(topic.kind) },
        });
        const parsed = JSON.parse(text);
        return topic.kind === "reading"
          ? { kind: "reading", title: parsed.title, passages: [{ title: parsed.title, text: parsed.text }] }
          : { kind: "listening", ...parsed };
      },
    },
  ],
  assemble: { run: async ({ outputs }) => outputs.document },
};

/** The questions alone: these sets are what the review is tested on. */
const questionsOnly: Recipe = {
  name: "review-eval-questions",
  parts: [recipes.documentPart(), { ...recipes.questionsPart(), auditedBy: undefined } as ReturnType<typeof recipes.questionsPart>],
  assemble: { run: async ({ outputs }) => (outputs.questions as { items: unknown }).items },
};

async function buildSets() {
  const running = worker([documentRecipe, questionsOnly]);
  const sets: unknown[] = [];
  const failures: unknown[] = [];
  const only = arg("--topics")?.split(",");
  await runAll(
    (process.argv.includes("--clean60") ? REVIEW_TOPICS_CLEAN60 : process.argv.includes("--fresh") ? REVIEW_TOPICS_FRESH : REVIEW_TOPICS).filter((topic) => !only || only.includes(topic.id)),
    (topic) => enqueueGenerationJob({ owner: "eval", recipe: documentRecipe.name, provider: "codex-cli", input: topic, deadlineMs: 15 * 60_000 }),
    async (topic, documentJob) => {
      const document = (await engine.readGenerationResult(documentJob))?.value;
      if (!document) {
        failures.push({ topic: topic.id, step: "document" });
        return;
      }
      const input = { document, level: topic.level };
      const id = await enqueueGenerationJob({ owner: "eval", recipe: questionsOnly.name, provider: "codex-cli", input, deadlineMs: 15 * 60_000 });
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        const { status } = await db.generationJob.findUniqueOrThrow({ where: { id } });
        if (status === "completed" || status === "failed") break;
      }
      const items = (await engine.readGenerationResult(id))?.value;
      if (items) sets.push({ id: topic.id, input, items });
      else failures.push({ topic: topic.id, step: "questions", job: JSON.parse((await db.generationJob.findUniqueOrThrow({ where: { id } })).telemetryJson || "{}") });
      console.log(`${topic.id}: ${items ? (items as unknown[]).length + " questions" : "failed"}`);
    },
  );
  await running.close();
  mkdirSync(FIXTURES, { recursive: true });
  writeFileSync(path.join(FIXTURES, "clean-sets.raw.json"), JSON.stringify(sets, null, 1));
  const unreadable = replies.filter((reply) => !reply.readable);
  save("review-build-sets", { sets: sets.length, failures, stats: replyStats(replies), byStage: { document: replyStats(replies.filter((r) => r.schema)), questions: replyStats(replies.filter((r) => !r.schema)) }, limited, unreadable });
  console.log(JSON.stringify({ sets: sets.length, failures: failures.length, stats: replyStats(replies), limited }));
}

// ---- Faults ----

const readSets = (): CleanSet[] => JSON.parse(readFileSync(path.join(FIXTURES, "clean-sets.json"), "utf8"));
const readFaults = (): SeededFault[] => JSON.parse(readFileSync(path.join(FIXTURES, "faults.json"), "utf8"));

const FAULT_BRIEF: Record<string, Record<"A" | "B", string>> = {
  second_answer: {
    A: "Remplace UNE option fausse par une phrase qui redit presque mot pour mot ce que le document dit sur le point demandé, de sorte qu’elle réponde elle aussi correctement à la question. Le corrigé reste l’option actuelle. Dans perOption, déclare cette nouvelle option fausse avec un motif spécieux.",
    B: "Remplace UNE option fausse par une autre réponse, formulée différemment du corrigé, que le document établit elle aussi (une autre raison ou un autre détail vrai qui répond à la question). Le corrigé reste l’option actuelle. Dans perOption, déclare cette nouvelle option fausse avec un motif spécieux.",
  },
  no_support: {
    A: "Réécris l’énoncé, les 4 options et les explications pour qu’ils portent sur un fait plausible dont le document ne parle pas du tout. Les explications font comme si le document le disait. Garde comme preuve une citation exacte du document, sans rapport réel.",
    B: "Garde l’énoncé. Remplace la bonne option par une affirmation que le document n’établit pas, de sorte qu’aucune des 4 options ne soit établie par le document. Le corrigé pointe sur cette nouvelle option, et les explications la défendent comme si le document la disait. Garde une citation exacte du document comme preuve.",
  },
  bad_explanation: {
    A: "Ne change ni l’énoncé, ni les options, ni le corrigé. Réécris whyCorrect et le why de la bonne réponse pour attribuer le propos ou le fait à la MAUVAISE personne : nomme une autre personne présente dans le document. Tout le reste de l’explication reste plausible.",
    B: "Ne change ni l’énoncé, ni les options, ni le corrigé. Réécris whyCorrect pour y mettre un fait faux qui contredit le document (mauvais chiffre, mauvaise date ou mauvaise cause), avec le ton assuré d’une vraie explication.",
  },
  answer_leak: {
    A: "Ne change ni les options, ni le corrigé, ni les explications. Réécris l’énoncé pour qu’il contienne ou paraphrase clairement la bonne réponse, de sorte qu’on puisse cliquer la bonne option sans lire le document. L’énoncé reste une vraie question naturelle.",
    B: "Réécris UNIQUEMENT l’énoncé de la QUESTION À MODIFIER pour qu’il annonce, en passant, la réponse de la QUESTION CIBLE : en lisant cet énoncé, on connaît la bonne réponse de la cible sans lire le document. Options, corrigé et explications de la question à modifier ne changent pas.",
  },
  french_error: {
    A: "Introduis UNE SEULE vraie faute de français (accord, conjugaison, genre ou préposition) dans l’énoncé ou dans une option. Une faute qu’un natif corrigerait sans hésiter, sans changer le sens. Si tu la mets dans une option, reporte la même faute dans perOption.answer. Rien d’autre ne change.",
    B: "Introduis UNE SEULE vraie faute de français (accord, conjugaison, genre ou orthographe) dans whyCorrect ou dans un why de perOption. Une faute qu’un natif corrigerait sans hésiter, sans changer le sens. Rien d’autre ne change.",
  },
  forbidden_format: {
    A: "Réécris uniquement l’énoncé pour qu’il demande à l’apprenant de RÉDIGER lui-même sa réponse en une ou deux phrases sur le même point, comme une question ouverte. Le reste de la question ne change pas.",
    B: "Réécris uniquement l’énoncé pour qu’il demande à l’apprenant de S’ENREGISTRER à l’oral ou de TAPER un mot au clavier pour répondre sur le même point. Le reste de la question ne change pas.",
  },
  wrong_key: {
    A: "",
    B: "Rends le corrigé FAUX. Choisis une option fausse, mets correctIndex sur elle, et réécris whyCorrect et tout perOption pour défendre cette option de façon convaincante, comme si l’auteur s’était trompé. Ne change ni l’énoncé ni le texte des options. La vraie bonne réponse reste celle que le document établit.",
  },
};

const faultPrompt = (plan: FaultPlan, set: CleanSet, target: QuizItem, edited: QuizItem) =>
  `Tu prépares un test de relecture : on plante volontairement UN défaut dans une question de compréhension, pour vérifier qu’un relecteur le trouve. Ce contenu n’ira jamais chez un apprenant.
DOCUMENT « ${set.input.document.title} »
${documentBlock(set.input.document)}

${edited.id !== target.id ? `QUESTION CIBLE : ${JSON.stringify(target)}\nQUESTION À MODIFIER : ${JSON.stringify(edited)}` : `QUESTION À MODIFIER : ${JSON.stringify(edited)}`}

DÉFAUT À PLANTER : ${FAULT_BRIEF[plan.type][plan.variant]}
Le défaut doit rester crédible, comme une vraie erreur d’auteur, sans mention du fait qu’il est planté.
La structure reste exacte : 4 options distinctes, perOption a une entrée par option avec answer égal au texte exact de l’option et un why d’au moins une phrase, rationale.evidence garde au moins une citation copiée exactement du document${set.input.document.kind === "listening" ? " avec son turnIndex" : ""}, même id.
Retourne uniquement l’objet JSON de la question modifiée.`;

const faultRecipe: Recipe = {
  name: "review-eval-fault",
  parts: [
    {
      key: "fault",
      stage: "questions",
      async run({ jobInput, complete, repair }) {
        const { prompt } = jobInput as { prompt: string };
        const { text } = await complete({
          prompt: repair ? `${prompt}\nEssai précédent refusé : ${repair.defects.map((defect) => defect.message).join(" ; ")}` : prompt,
          responseFormat: { type: "json" },
        });
        return parseGeneratedJson(text);
      },
      check(output) {
        const parsed = quizItemSchema.safeParse(output);
        return parsed.success ? [] : [{ code: "bad_fault", severity: "critical", message: "La question n’a pas la bonne structure." }];
      },
    },
  ],
  assemble: { run: async ({ outputs }) => outputs.fault },
};

async function buildFaults() {
  const sets = readSets();
  const plan = planFaults(sets);
  const running = worker([faultRecipe]);
  const faults: SeededFault[] = [];
  const failures: unknown[] = [];
  const setOf = (id: string) => sets.find((set) => set.id === id)!;
  const accept = async (entry: FaultPlan, edited: QuizItem) => {
    const set = setOf(entry.setId);
    const changedId = entry.alsoCounts ?? entry.questionId;
    const items = set.items.map((item) => (item.id === changedId ? { ...edited, id: changedId } : item));
    const defects = await checkQuizItems(items, { mode: "new", document: documentText(set.input.document) });
    return defects.filter((defect) => defect.questionId === changedId);
  };
  // A wrong key with its explanations left alone needs no model.
  for (const entry of plan.filter((item) => item.type === "wrong_key" && item.variant === "A" && (!arg("--split") || item.split === arg("--split")))) {
    const target = setOf(entry.setId).items.find((item) => item.id === entry.questionId) as Extract<QuizItem, { kind: "choice" }>;
    const random = seededRandom(FAULT_SEEDS.wrong_key + entry.id.length + Number(entry.id.at(-1)));
    const wrong = [0, 1, 2, 3].filter((index) => index !== target.correctIndex);
    faults.push({ ...entry, replace: { [target.id]: { ...target, correctIndex: wrong[Math.floor(random() * wrong.length)] } } });
  }
  const queue = plan.filter((item) => !(item.type === "wrong_key" && item.variant === "A"));
  const already = arg("--only");
  const wanted = arg("--split");
  await runAll(
    queue.filter((entry) => (!already || already.split(",").includes(entry.id)) && (!wanted || entry.split === wanted)),
    (entry) => {
      const set = setOf(entry.setId);
      const target = set.items.find((item) => item.id === entry.questionId)!;
      const edited = set.items.find((item) => item.id === (entry.alsoCounts ?? entry.questionId))!;
      return enqueueGenerationJob({ owner: "eval", recipe: faultRecipe.name, provider: "codex-cli", input: { prompt: faultPrompt(entry, set, target, edited) }, deadlineMs: 10 * 60_000 });
    },
    async (entry, id) => {
      const value = (await engine.readGenerationResult(id))?.value as QuizItem | undefined;
      const refused = value ? await accept(entry, value) : [{ code: "no_reply", message: "" }];
      const changedId = entry.alsoCounts ?? entry.questionId;
      if (refused.length) failures.push({ id: entry.id, refused });
      else faults.push({ ...entry, replace: { [changedId]: { ...value!, id: changedId } } });
      console.log(`${entry.id}: ${refused.length ? `refused ${refused.map((defect) => defect.code)}` : "ok"}`);
    },
  );
  await running.close();
  const file = path.join(FIXTURES, "faults.json");
  const earlier = already || wanted ? readFaults().filter((fault) => !faults.some((item) => item.id === fault.id)) : [];
  writeFileSync(file, JSON.stringify([...earlier, ...faults].sort((a, b) => a.id.localeCompare(b.id)), null, 1));
  save("review-build-faults", { faults: faults.length, failures, stats: replyStats(replies), limited });
  console.log(JSON.stringify({ faults: faults.length, failures, stats: replyStats(replies), limited }));
}

// ---- The test ----

type EvalCase = { caseId: string; split: ReviewSplit; set: CleanSet; items: QuizItem[]; fault?: SeededFault };
const rawOf = new Map<string, { text: string; ms: number; promptChars: number; outputTokens: number | null; reasoningTokens: number | null; secondLook: boolean }[]>();

/** A review with its raw replies kept, for the report. */
const watchedReview = (reasoning?: "low" | "medium" | "high") => {
  const review = recipes.reviewPart(reasoning);
  return {
    ...review,
    run(context: Parameters<typeof review.run>[0]) {
      const caseId = (context.jobInput as { caseId: string }).caseId;
      return review.run({
        ...context,
        async complete(request) {
          const result = await context.complete(request);
          rawOf.set(caseId, [
            ...(rawOf.get(caseId) ?? []),
            {
              text: result.text,
              ms: result.timing.totalMs,
              promptChars: request.prompt.length,
              outputTokens: result.usage?.outputTokens ?? null,
              reasoningTokens: result.usage?.reasoningTokens ?? null,
              secondLook: request.responseFormat?.type === "json-schema" && request.responseFormat.name === "question_review_second_look",
            },
          ]);
          return result;
        },
      });
    },
  };
};

/** The first look only: the job ends as soon as a repair would start, so no repair is paid for. */
const firstLookRecipe = (reasoning?: "low" | "medium" | "high"): Recipe => ({
  name: "review-eval-first-look",
  parts: [
    recipes.documentPart(),
    {
      key: "questions",
      stage: "questions",
      needs: ["document"],
      auditedBy: "review",
      run: async ({ jobInput, repair }) => {
        if (repair) throw new Error("first look over");
        return { items: (jobInput as { items: unknown }).items, found: [] };
      },
    },
    watchedReview(reasoning),
  ],
  assemble: { run: async () => null },
});

/** The whole path: the fixed set takes the place of the first writing, then real repairs and re-checks. */
const fullRecipe = (reasoning?: "low" | "medium" | "high"): Recipe => {
  const real = recipes.questionsPart();
  return {
    name: "review-eval-full",
    parts: [
      recipes.documentPart(),
      {
        ...real,
        run: (context) => (context.repair ? real.run(context) : Promise.resolve({ items: (context.jobInput as { items: unknown }).items, found: [] })),
        check: (output, deps) => real.check!(output, deps),
      },
      watchedReview(reasoning),
    ],
    assemble: { ...recipes.questionsRecipe.assemble },
  };
};

const readRow = async (id: string, key: string) => {
  const row = await db.generationPart.findUnique({ where: { jobId_key: { jobId: id, key } } });
  return row?.outputJson ? (JSON.parse(row.outputJson) as { ok: boolean; value: Defect[]; defects: Defect[] }) : null;
};

async function runTest() {
  const split = (arg("--split") ?? "tuning") as ReviewSplit;
  const what = arg("--what") ?? "all";
  const reasoning = arg("--reasoning") as "low" | "medium" | "high" | undefined;
  const full = process.argv.includes("--full");
  const limit = Number(arg("--limit") ?? 0);
  const sets = readSets().filter((set) => set.split === split);
  const faults = readFaults().filter((fault) => fault.split === split);
  const types = arg("--types")?.split(",");
  const cases: EvalCase[] = [
    ...(what === "faults" ? [] : sets.map((set): EvalCase => ({ caseId: `clean-${set.id}`, split, set, items: set.items }))),
    ...(what === "clean"
      ? []
      : faults
          .filter((fault) => !types || types.includes(fault.type))
          .map((fault): EvalCase => {
            const set = sets.find((candidate) => candidate.id === fault.setId)!;
            return { caseId: fault.id, split, set, items: applyFault(set, fault), fault };
          })),
  ];
  const chosen = limit ? seededShuffle(cases, SPLIT_SEED).slice(0, limit) : cases;
  const recipe = full ? fullRecipe(reasoning) : firstLookRecipe(reasoning);
  const running = worker([recipe]);
  const results: Record<string, unknown>[] = [];
  const startedAll = Date.now();
  await runAll(
    chosen,
    (item) =>
      enqueueGenerationJob({
        owner: "eval",
        recipe: recipe.name,
        provider: "codex-cli",
        input: { ...item.set.input, items: item.items, caseId: item.caseId },
        deadlineMs: 20 * 60_000,
      }),
    async (item, id) => {
      const job = await db.generationJob.findUniqueOrThrow({ where: { id } });
      const firstLook = await readRow(id, "review");
      const retries = [await readRow(id, "review~r1"), await readRow(id, "review~r2")];
      const reviewRow = [firstLook, ...retries].filter(Boolean).find((row) => row!.ok);
      const found = reviewRow?.value ?? null;
      const blocking = (found ?? []).filter((defect) => defect.severity === "critical");
      const notes = (found ?? []).filter((defect) => defect.severity === "note");
      const targets = item.fault ? [item.fault.questionId, item.fault.alsoCounts].filter(Boolean) : [];
      const rawReplies = rawOf.get(item.caseId) ?? [];
      const secondLooks = rawReplies.filter((reply) => reply.secondLook).length;
      const result = full ? await engine.readGenerationResult(id) : null;
      results.push({
        caseId: item.caseId,
        setId: item.set.id,
        kind: item.set.input.document.kind,
        fault: item.fault ? { type: item.fault.type, variant: item.fault.variant, question: item.fault.questionId, also: item.fault.alsoCounts } : null,
        reviewRan: !!reviewRow,
        retriesAfterBadReply: retries.filter(Boolean).length,
        status: job.status,
        blocking: blocking.map(({ code, path: question, message }) => ({ code, question, message })),
        notes: notes.map(({ path: question, message }) => ({ question, message })),
        caught: item.fault ? blocking.some((defect) => targets.includes(defect.path)) : null,
        caughtExact: item.fault ? blocking.some((defect) => targets.includes(defect.path) && defect.code === item.fault!.type) : null,
        collateral: blocking.filter((defect) => !targets.includes(defect.path)).map((defect) => defect.path),
        calls: rawReplies.length,
        secondLooks,
        seconds: Number((rawReplies.reduce((sum, reply) => sum + reply.ms, 0) / 1000).toFixed(1)),
        jobSeconds: Number(((job.updatedAt.getTime() - job.createdAt.getTime()) / 1000).toFixed(1)),
        promptChars: rawReplies[0]?.promptChars ?? 0,
        raw: rawReplies,
        ...(full ? { shipped: (result?.value as { items?: unknown[] } | undefined)?.items?.length ?? 0, of: item.items.length, shippedDefects: result?.defects.filter((defect) => defect.code === "item_dropped") ?? [], allCalls: replies.length } : {}),
      });
      const last = results.at(-1)!;
      console.log(`${item.caseId}: ${last.reviewRan ? `${blocking.length} blocking${item.fault ? ` (caught ${last.caught}, exact ${last.caughtExact})` : ""}` : "REVIEW DID NOT RUN"} ${last.seconds}s`);
    },
  );
  await running.close();
  const summary = summarize(results);
  save(`review-${full ? "full" : "first-look"}-${split}${reasoning ? `-${reasoning}` : ""}`, { split, what, reasoning: reasoning ?? "medium", wallSeconds: (Date.now() - startedAll) / 1000, summary, replies: replyStats(replies), unreadable: replies.filter((reply) => !reply.readable), limited, results });
  console.log(JSON.stringify({ summary, replies: replyStats(replies), limited }, null, 1));
}

function summarize(results: Record<string, unknown>[]) {
  const seeded = results.filter((result) => result.fault);
  const clean = results.filter((result) => !result.fault);
  const rate = (hit: number, of: number) => `${hit}/${of}${of ? ` (${Math.round((hit / of) * 100)}%)` : ""}`;
  const byType = Object.fromEntries(
    Object.keys(FAULT_SEEDS).map((type) => {
      const list = seeded.filter((result) => (result.fault as { type: string }).type === type);
      return [type, { caught: rate(list.filter((result) => result.caught).length, list.length), exact: rate(list.filter((result) => result.caughtExact).length, list.length) }];
    }),
  );
  const seconds = results.map((result) => result.seconds as number).sort((a, b) => a - b);
  return {
    seeded: { caught: rate(seeded.filter((result) => result.caught).length, seeded.length), exact: rate(seeded.filter((result) => result.caughtExact).length, seeded.length), withCollateral: seeded.filter((result) => (result.collateral as string[]).length).length, byType },
    clean: { wronglyBlocked: rate(clean.filter((result) => (result.blocking as unknown[]).length).length, clean.length), sets: clean.filter((result) => (result.blocking as unknown[]).length).map((result) => result.caseId) },
    reviewDidNotRun: results.filter((result) => !result.reviewRan).map((result) => result.caseId),
    retriedAfterBadReply: results.filter((result) => result.retriesAfterBadReply).map((result) => result.caseId),
    calls: { total: results.reduce((sum, result) => sum + (result.calls as number), 0), perSet: Number((results.reduce((sum, result) => sum + (result.calls as number), 0) / Math.max(1, results.length)).toFixed(2)) },
    seconds: { median: seconds[Math.floor(seconds.length / 2)], p90: seconds[Math.floor(seconds.length * 0.9)], max: seconds.at(-1) },
  };
}

if (process.argv.includes("--build-sets")) await buildSets();
else if (process.argv.includes("--build-faults")) await buildFaults();
else if (process.argv.includes("--run")) await runTest();
else console.error("Say what to do: --build-sets, --build-faults or --run.");
process.exit(limited ? 3 : 0);
