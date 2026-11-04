// Started by scripts/live-eval.mjs, which prepares the throwaway database.
import { requireExercise } from "../src/lib/schedule/read-exercise";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import {
  buildEvalCells,
  parseEvalArgs,
  selectEvalCells,
  type EvalCell,
} from "../src/lib/generation/eval/matrix";
import {
  renderEvalReport,
  summarizeEval,
  type EvalCellResult,
} from "../src/lib/generation/eval/report";

// Original texts written for the eval, so link cells need no network.
const linkSource = [
  "Depuis le début du mois, la ville de Nantes teste une nouvelle organisation de ses bibliothèques de quartier.",
  "Trois d’entre elles restent ouvertes jusqu’à vingt-deux heures, deux soirs par semaine.",
  "La mairie explique que cette décision répond à une demande des étudiants, qui manquent de lieux calmes pour travailler.",
  "Pourtant, le personnel s’inquiète : les équipes n’ont pas été renforcées et certains agents craignent de travailler seuls le soir.",
  "Une bibliothécaire reconnaît que les premières soirées ont attiré du monde, mais elle demande davantage de moyens avant de poursuivre.",
  "Du côté des usagers, l’accueil est plutôt favorable. Un lycéen raconte qu’il peut enfin réviser au calme après son travail à temps partiel.",
  "En revanche, une retraitée regrette que les animations du samedi matin aient été réduites pour financer ces nouveaux horaires.",
  "La mairie promet un bilan public au mois de juin. Si la fréquentation reste élevée, l’expérience pourrait s’étendre à d’autres quartiers.",
];
const topics = [
  "Le télétravail dans une petite entreprise",
  "Un marché local qui change d’horaires",
  "Partager un logement entre étudiants",
  "Une association de quartier qui cherche des bénévoles",
];

const evalOptions = parseEvalArgs(process.argv.slice(2));
const cells = selectEvalCells(buildEvalCells(evalOptions), evalOptions.maxCells);

if (evalOptions.dryRun) {
  console.log(`${buildEvalCells(evalOptions).length} cells in the matrix; ${cells.length} selected:`);
  for (const cell of cells) console.log(`  ${cell.id}`);
  process.exit(0);
}
if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("Run this through scripts/live-eval.mjs with FRENCHPREP_LIVE_EVAL=1.");
  process.exit(2);
}
// Fail before anything can reach learner data.
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");

const [
  { db },
  { providerStatus },
  { cancelLocalGeneration },
  { runAIJob },
  { onGenerationCall },
  { generateActivityAttempt, activityAttemptView },
  { activityPreparationSnapshot },
  { validateActivityExercise },
  { validateQuizQuality },
  { activitiesFor },
  onDemandRoute,
  analyzeRoute,
] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/ai/client"),
  import("../src/lib/ai/local-cli"),
  import("../src/lib/ai/request-queue"),
  import("../src/lib/ai/telemetry"),
  import("../src/lib/server/scheduled-activities"),
  import("../src/lib/server/activity-preparation"),
  import("../src/lib/schedule/activity-content"),
  import("../src/lib/quiz-quality"),
  import("../src/lib/schedule/planner"),
  import("../src/app/api/scheduled-activities/on-demand/route"),
  import("../src/app/api/analyze/route"),
]);
type Provider = Parameters<typeof generateActivityAttempt>[0]["provider"];
type Calls = EvalCellResult["calls"];

let currentCalls: Calls = [];
let totalCalls = 0;
onGenerationCall((call) => {
  currentCalls.push(call);
  totalCalls++;
});

const jsonRequest = (url: string, body: unknown) =>
  new Request(`http://live-eval.invalid${url}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

async function createActivity(cell: EvalCell, index: number) {
  const dateKey = new Date().toISOString().slice(0, 10);
  const response = await onDemandRoute.POST(
    jsonRequest("/api/scheduled-activities/on-demand", {
      requestId: randomUUID(),
      dateKey,
      skill: cell.skill,
      format: cell.skill,
      level: cell.level,
      topic: topics[index % topics.length],
      minutes: 20,
      listeningQuestionMode: "mcq",
    }),
  );
  const body = await response.json();
  if (!response.ok) throw new Error(`Could not create the activity: ${body.error}`);
  return { ...(body as { scheduleId: string; activityId: string }), dateKey };
}

/** A planned activity carries a teaching brief and no custom topic. */
async function makePlanned(
  created: Awaited<ReturnType<typeof createActivity>>,
  cell: EvalCell,
  index: number,
) {
  const day = await db.scheduleDay.findUniqueOrThrow({
    where: {
      scheduleId_dateKey: { scheduleId: created.scheduleId, dateKey: created.dateKey },
    },
  });
  const produces = cell.skill === "writing" || cell.skill === "speaking";
  const activities = activitiesFor(day).map((activity) => {
    if (activity.id !== created.activityId) return activity;
    const { customTopic: _custom, ...planned } = activity;
    return {
      ...planned,
      brief: {
        version: "brief-v1" as const,
        threadId: `live-eval-${created.activityId}`,
        dayRole: produces ? ("output" as const) : ("input" as const),
        theme: topics[index % topics.length],
        targets: { words: [] },
        operation: produces ? ("produce" as const) : ("discover" as const),
        sourceActivityIds: [],
        successEvidence: "L’apprenant réussit la tâche à partir du contenu fourni.",
      },
    };
  });
  await db.scheduleDay.update({
    where: { id: day.id },
    data: { activitiesJson: JSON.stringify(activities) },
  });
}

async function runActivityCell(cell: EvalCell, index: number) {
  const created = await createActivity(cell, index);
  if (cell.mode === "planned") await makePlanned(created, cell, index);
  const generateVersion = async () => {
    const requestId = randomUUID();
    const { attempt } = await runAIJob(`Live eval ${cell.id}`, () =>
      generateActivityAttempt({
        scheduleId: created.scheduleId,
        activityId: created.activityId,
        requestId,
        provider: cell.provider as Provider,
      }),
    );
    return { requestId, attemptId: (attempt as { id: string }).id };
  };
  const setupCalls: Calls = [];
  if (cell.mode === "new-version") {
    await generateVersion();
    setupCalls.push(...currentCalls);
    currentCalls = [];
  }
  const startedAt = Date.now();
  const { requestId, attemptId } = await generateVersion();
  const completeMs = Date.now() - startedAt;
  const row = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: attemptId } });

  const criticalDefects: string[] = [];
  const notes: string[] = [];
  let generated: unknown = null;
  try {
    generated = requireExercise(row);
    const exercise = validateActivityExercise(generated);
    await activityAttemptView(row.id);
    if (exercise.format === "listening" || exercise.format === "reading" || exercise.format === "interactive") {
      await validateQuizQuality(exercise.questions);
      for (const question of exercise.questions)
        if (question.responseType === "choice" && !question.options[question.correctIndex])
          criticalDefects.push(`answer key outside the options: ${question.id}`);
      const typed = exercise.questions.filter((question) => question.responseType === "text").length;
      if (typed) notes.push(`${typed} typed question(s)`);
    }
  } catch (error) {
    criticalDefects.push(error instanceof Error ? error.message.slice(0, 300) : "invalid exercise");
  }
  const round = activityPreparationSnapshot(requestId)?.round;
  return {
    completeMs,
    repairs: round ? round - 1 : null,
    setupCalls,
    criticalDefects,
    notes,
    artifact: generated,
  };
}

async function runLinkCell(cell: EvalCell) {
  // FRENCHPREP_EVAL_LINK="rfi|https://..." tests a real link through /api/ingest instead of the built-in text.
  const [linkType, linkUrl] = (process.env.FRENCHPREP_EVAL_LINK || "").split("|");
  let lesson: { id: string };
  let notes: string[] = [];
  if (linkType && linkUrl) {
    const ingestRoute = await import("../src/app/api/ingest/route");
    const ingestStart = Date.now();
    const ingested = await ingestRoute.POST(
      jsonRequest("/api/ingest", { type: linkType, url: linkUrl, level: cell.level, skill: cell.skill }),
    );
    const ingestBody = await ingested.json();
    if (!ingested.ok) throw new Error(`Ingest of ${linkType} failed: ${ingestBody.error}`);
    lesson = ingestBody as { id: string };
    const sentenceCount = await db.sentence.count({ where: { lessonId: lesson.id } });
    notes = [`real ${linkType} link; ingest ${((Date.now() - ingestStart) / 1000).toFixed(1)}s; ${sentenceCount} sentences${sentenceCount > 500 ? " (over 500)" : ""}`];
  } else {
    lesson = await db.lesson.create({
      data: {
        title: "Live eval source",
        sourceType: "text",
        primarySkill: cell.skill,
        rawText: linkSource.join("\n\n"),
        cefrLevel: cell.level,
        sentences: {
          create: linkSource.map((frenchText, orderIndex) => ({
            orderIndex,
            frenchText,
            englishText: "",
          })),
        },
      },
    });
  }
  const startedAt = Date.now();
  const response = await runAIJob(`Live eval ${cell.id}`, () =>
    analyzeRoute.POST(
      jsonRequest("/api/analyze", { lessonId: lesson.id, provider: cell.provider }),
    ),
  );
  const completeMs = Date.now() - startedAt;
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `Analysis failed with status ${response.status}`);
  const saved = await db.lesson.findUniqueOrThrow({
    where: { id: lesson.id },
    include: { quizQuestions: true, sentences: true, connectors: true, vocabularies: true },
  });
  const criticalDefects: string[] = [];
  if (saved.quizQuestions.length < 3)
    criticalDefects.push(`only ${saved.quizQuestions.length} questions saved`);
  return {
    completeMs,
    repairs: Math.max(0, currentCalls.length - 1),
    setupCalls: [] as Calls,
    criticalDefects,
    notes,
    artifact: saved,
  };
}

async function runCell(cell: EvalCell, index: number): Promise<EvalCellResult> {
  const base = {
    cell,
    firstContentMs: null,
    completeMs: null,
    repairs: null,
    setupCalls: [] as Calls,
    criticalDefects: [] as string[],
    notes: [] as string[],
  };
  const configured = providerStatus().find((item) => item.id === cell.provider)?.configured;
  if (!configured)
    return { ...base, status: "skipped", calls: [], error: "Provider not configured" };
  currentCalls = [];
  let timer: NodeJS.Timeout | undefined;
  const timedOut = Symbol("timeout");
  const work = cell.mode === "link" ? runLinkCell(cell) : runActivityCell(cell, index);
  // A late failure of abandoned work must not end the whole run.
  work.catch(() => {});
  try {
    const outcome = await Promise.race([
      work,
      new Promise<typeof timedOut>((resolve) => {
        timer = setTimeout(() => resolve(timedOut), evalOptions.cellTimeoutMinutes * 60_000);
      }),
    ]);
    if (outcome === timedOut) {
      cancelLocalGeneration();
      return {
        ...base,
        status: "timeout",
        calls: currentCalls,
        error: `No result within ${evalOptions.cellTimeoutMinutes} minutes`,
      };
    }
    return {
      ...base,
      ...outcome,
      // The legacy paths show nothing until the whole result is saved.
      firstContentMs: outcome.completeMs,
      calls: currentCalls,
      status: outcome.criticalDefects.length ? "failed" : "usable",
    };
  } catch (error) {
    return {
      ...base,
      status: "failed",
      calls: currentCalls,
      error: error instanceof Error ? error.message.slice(0, 500) : "Generation failed",
    };
  } finally {
    clearTimeout(timer);
  }
}

const startedAt = new Date().toISOString();
const results: EvalCellResult[] = [];
let stoppedEarly: string | undefined;
for (const [index, cell] of cells.entries()) {
  if (totalCalls >= evalOptions.maxCalls) {
    stoppedEarly ??= `Call budget of ${evalOptions.maxCalls} reached.`;
    results.push({
      cell,
      status: "skipped",
      firstContentMs: null,
      completeMs: null,
      repairs: null,
      calls: [],
      setupCalls: [],
      criticalDefects: [],
      notes: [],
      error: "Call budget reached",
    });
    continue;
  }
  console.log(`[${index + 1}/${cells.length}] ${cell.id}`);
  const result = await runCell(cell, index);
  console.log(`  ${result.status}${result.completeMs === null ? "" : ` in ${(result.completeMs / 1000).toFixed(1)}s`}, ${result.calls.length} call(s)`);
  results.push(result);
}
const finishedAt = new Date().toISOString();

mkdirSync(reportDirectory, { recursive: true });
const stem = path.join(reportDirectory, finishedAt.replace(/[:.]/g, "-"));
writeFileSync(
  `${stem}.json`,
  JSON.stringify({ options: evalOptions, startedAt, finishedAt, stoppedEarly, summary: summarizeEval(results), results }, null, 2),
);
const report = renderEvalReport(results, { startedAt, finishedAt, stoppedEarly });
writeFileSync(`${stem}.md`, report);
console.log(`\n${report}\nReport: ${stem}.md\nDetails and generated content: ${stem}.json`);
process.exit(0);
