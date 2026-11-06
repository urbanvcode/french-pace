// Started by scripts/activity-cutover.mjs, which prepares the throwaway copy. See its header.
//
//   read <label>     how every saved attempt reads, and what the old path would prompt
//   reopen <label>   what a live run saved, reopened, answered and corrected, with no AI
//   live             real planned activities on the engine, with the day's real thread:
//     --label x  --skills a,b  --dates d,e  --first N  --jobs N (at most 3)  --max-calls N
//     --old-check    the old listening reviewer reads what shipped, as a measure only
//   The call budget is a hard stop, and so is the first usage-limit error. No audio is made.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

isolatedTestEnvironment();
const home = process.env.FRENCHPREP_CUTOVER_HOME!;
const [mode, ...args] = process.argv.slice(2);
const sha = (value: unknown) => createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex").slice(0, 16);

const [{ db }, activities, { readExercise }, { activitiesFor }] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/server/scheduled-activities"),
  import("../src/lib/schedule/read-exercise"),
  import("../src/lib/schedule/planner"),
]);
type Activity = import("../src/lib/schedule/planner").Activity;

/** A request id that is the same on every run, so a prompt can be compared between runs. */
const fixedRequest = (seed: string) => {
  const hex = createHash("md5").update(seed).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

/** Runs a read with a repeatable Math.random, so a shuffle can't look like a change. */
async function seeded<T>(seed: string, read: () => Promise<T>) {
  const original = Math.random;
  let state = parseInt(createHash("md5").update(seed).digest("hex").slice(0, 8), 16);
  Math.random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  try {
    return await read();
  } finally {
    Math.random = original;
  }
}

/** How the app reads every saved attempt, and what it would prompt for planned activities. */
async function readAll(label: string) {
  const rows = await db.scheduledActivityAttempt.findMany({ orderBy: { id: "asc" } });
  const attempts = [];
  for (const row of rows) {
    const reading = readExercise(row);
    attempts.push({
      id: row.id,
      status: row.status,
      format: row.format,
      reads: reading.status,
      row: sha([row.generatedJson, row.responseJson, row.feedbackJson, row.activityJson, row.schemaVersion, row.writingPromptId, row.practiceSessionId]),
      view: await seeded(row.id, () => activities.activityAttemptView(row.id)).then(sha),
      // A click format shuffles its tiles on each read, on any code, so two plain reads can differ.
      shuffledOnRead: sha(await activities.activityAttemptView(row.id)) !== sha(await activities.activityAttemptView(row.id)),
    });
  }
  const pairs = [...new Set(rows.map((row) => `${row.scheduleId}\n${row.activityId}`))].sort();
  const histories: Record<string, string> = {};
  for (const pair of pairs) {
    const [scheduleId, activityId] = pair.split("\n");
    histories[activityId] = sha(await activities.activityHistory(scheduleId, activityId));
  }
  const tasks = sha(await activities.listScheduledActivities());
  // The manual prompt shows everything the old path gathers for a planned activity.
  const schedule = await db.studySchedule.findFirstOrThrow({ where: { active: true } });
  const days = await db.scheduleDay.findMany({ where: { scheduleId: schedule.id, dateKey: { gte: "2026-10-28", lte: "2026-11-13" } }, orderBy: { dateKey: "asc" } });
  const prompts: Record<string, string> = {};
  const created: string[] = [];
  for (const day of days)
    for (const activity of activitiesFor(day) as Activity[]) {
      const requestId = fixedRequest(activity.id);
      const made = await activities.generateActivityAttempt({ scheduleId: schedule.id, activityId: activity.id, requestId, provider: "manual" });
      prompts[`${day.dateKey}/${activity.skill}/${activity.id}`] = sha(("prompt" in made ? made.prompt : "") || "");
      created.push(made.attempt.id);
    }
  await db.scheduledActivityAttempt.deleteMany({ where: { id: { in: created } } });
  const report = { attempts, histories, tasks, prompts, jobs: await db.generationJob.count() };
  const file = path.join(home, `${label}.json`);
  writeFileSync(file, JSON.stringify(report, null, 1));
  const counts: Record<string, number> = {};
  for (const attempt of attempts) counts[attempt.reads] = (counts[attempt.reads] ?? 0) + 1;
  console.log(`${attempts.length} attempts: ${JSON.stringify(counts)}; ${Object.keys(prompts).length} prompts; written to ${file}`);
}

// ---------- reopen: what a live run saved, used as a learner would, with no AI ----------

/** Run on a copy of a live run's database (FRENCHPREP_CUTOVER_BASE), on the legacy flags. */
async function reopen(label: string) {
  const { modelOptionIndex, emptySpeakingProgress } = await import("../src/lib/schedule/speaking-content");
  const jobs = await db.generationJob.findMany({ where: { owner: { startsWith: "activity-attempt:" }, status: "completed" } });
  const results: Record<string, unknown>[] = [];
  for (const job of jobs) {
    const id = job.owner.slice("activity-attempt:".length);
    const row = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } });
    const exercise = JSON.parse(row.generatedJson);
    const opened = await activities.activityAttemptView(id);
    const outcome: Record<string, unknown> = { format: row.format, opened: opened.status, unreadable: opened.unreadable, side: row.writingPromptId ? "WritingPrompt" : row.practiceSessionId ? "PracticeSession" : null };
    try {
      if (row.format === "writing") {
        outcome.prompt = !!opened.writingPrompt;
        outcome.promptType = opened.writingPrompt?.promptType;
      } else if (row.format === "speaking") {
        const progress = emptySpeakingProgress(exercise);
        progress.turns = exercise.turns.map((turn: Parameters<typeof modelOptionIndex>[0], at: number) => ({ ...progress.turns[at], tried: [modelOptionIndex(turn)], tilesChecked: true }));
        await activities.saveActivityResponses(id, progress, 0);
        const again = await activities.activityAttemptView(id);
        outcome.progressKept = again.speakingProgress?.turns.every((turn) => turn.tilesChecked);
        const done = await activities.evaluateActivityAttempt(id, "manual");
        outcome.finished = done.attempt.status;
        outcome.score = done.attempt.feedback?.score;
      } else {
        const responses = Object.fromEntries(
          exercise.questions.map((q: { id: string; task?: { kind: string; correctOrder?: string[]; correctCategories?: Record<string, string> }; options: string[]; correctIndex: number }) => [
            q.id,
            q.task
              ? JSON.stringify(q.task.kind === "chronology" ? { order: q.task.correctOrder } : { categories: q.task.correctCategories })
              : q.options[q.correctIndex],
          ]),
        );
        await activities.saveActivityResponses(id, responses, 0);
        const again = await activities.activityAttemptView(id);
        outcome.answersKept = JSON.stringify(again.responses) === JSON.stringify(responses);
        const done = await activities.evaluateActivityAttempt(id, "codex-cli", undefined, async () =>
          JSON.stringify({
            summary: "Bilan complet de la séance.",
            nextStep: "Continuer la pratique demain.",
            // The reply a correct set gets. The listening path refuses any other verdict.
            answers: exercise.questions.map((q: { id: string; options?: string[]; correctIndex?: number }) => ({ questionId: q.id, verdict: "correct", correction: q.options?.[q.correctIndex ?? 0] ?? "x", explanation: "Explication suffisante pour cette réponse.", alternatives: [] })),
          }),
        );
        outcome.finished = done.attempt.status;
        const answers = done.attempt.feedback?.answers as { verdict: string }[] | undefined;
        outcome.rightAnswersCounted = answers?.filter((answer) => answer.verdict === "correct").length;
        outcome.questions = exercise.questions.length;
      }
      const copy = await activities.repeatActivityAttempt({ sourceId: id, requestId: crypto.randomUUID() });
      outcome.doneAgain = (await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: copy.attempt.id } })).generatedJson === row.generatedJson;
    } catch (error) {
      outcome.error = (error as Error).message;
    }
    results.push(outcome);
  }
  const file = path.join(home, `${label}.json`);
  writeFileSync(file, JSON.stringify(results, null, 1));
  console.log(JSON.stringify(results));
}

// ---------- measure: the old listening reviewer on what a live run saved ----------

/** Only its replies are read; nothing changes. One call per saved listening set, three at once. */
async function measure(label: string) {
  const [{ reviewListeningExercise }, { generate }, { classifyCall, readReview }] = await Promise.all([
    import("../src/lib/schedule/listening-quality"),
    import("../src/lib/ai/client"),
    import("./missionfit-measure-lib"),
  ]);
  const rows = await db.scheduledActivityAttempt.findMany({ where: { format: "listening", provider: "codex-cli", generatedJson: { not: "" } } });
  const jobs = await db.generationJob.findMany({ where: { recipe: "listening", status: "completed" }, select: { owner: true } });
  const saved = rows.filter((row) => jobs.some((job) => job.owner === `activity-attempt:${row.id}`));
  const results: Record<string, unknown>[] = [];
  const queue = [...saved];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let row = queue.shift(); row; row = queue.shift()) {
        const replies: string[] = [];
        try {
          await reviewListeningExercise(JSON.parse(row.generatedJson), JSON.parse(row.activityJson), [], async (prompt: string) => {
            if (replies.length) throw new Error("One check per set.");
            const kind = classifyCall(prompt, 0);
            const reply = await generate("codex-cli", prompt, { feature: kind.feature as never, task: kind.task as never });
            replies.push(reply);
            return reply;
          });
        } catch {
          // A rejection throws. The reply is what is counted.
        }
        const verdict = replies.map(readReview)[0];
        results.push(verdict?.readable ? { activityId: row.activityId, pass: verdict.pass, keysFalse: verdict.keysFalse, issues: verdict.issues } : { activityId: row.activityId, unreadable: true });
      }
    }),
  );
  const counts: Record<string, number> = {};
  for (const result of results) for (const key of (result.keysFalse as string[] | undefined) ?? []) counts[key] = (counts[key] ?? 0) + 1;
  const file = path.join(home, `${label}.json`);
  writeFileSync(file, JSON.stringify({ counts, results }, null, 1));
  console.log(JSON.stringify({ sets: results.length, counts, pass: results.filter((result) => result.pass).length }));
}

// ---------- live: real planned activities on the engine ----------

const TARGETS = {
  reading: { firstMs: 40_000, completeMs: 100_000 },
  listening: { firstMs: 45_000, completeMs: 120_000 },
  writing: { firstMs: 30_000, completeMs: 45_000 },
  speaking: { firstMs: 40_000, completeMs: 90_000 },
} as const;
type Skill = keyof typeof TARGETS;
/** The part whose finished output is the first thing a learner could read. */
const FIRST_PART: Record<Skill, RegExp> = {
  reading: /^document/u,
  listening: /^document/u,
  writing: /^(documents|consigne)/u,
  speaking: /^situation/u,
};
const DATES: Record<Skill, string[]> = {
  reading: ["2026-10-29", "2026-11-02", "2026-11-04", "2026-11-06", "2026-11-10", "2026-11-12", "2026-11-16", "2026-11-18"],
  listening: ["2026-10-30", "2026-11-03", "2026-11-05", "2026-11-09", "2026-11-11", "2026-11-13", "2026-11-17", "2026-11-19"],
  writing: ["2026-10-29", "2026-11-02", "2026-11-04", "2026-11-06", "2026-11-10", "2026-11-12", "2026-11-16", "2026-11-18"],
  speaking: ["2026-10-30", "2026-11-03", "2026-11-05", "2026-11-09", "2026-11-11", "2026-11-13", "2026-11-17", "2026-11-19"],
};

function wilson(hits: number, total: number) {
  if (!total) return { low: 0, high: 100 };
  const z = 1.96;
  const share = hits / total;
  const scale = 1 + (z * z) / total;
  const centre = (share + (z * z) / (2 * total)) / scale;
  const spread = (z * Math.sqrt((share * (1 - share)) / total + (z * z) / (4 * total * total))) / scale;
  return { low: Math.round(100 * Math.max(0, centre - spread)), high: Math.round(100 * Math.min(1, centre + spread)) };
}
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null;
};

async function live() {
  const arg = (name: string, fallback?: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
  const label = arg("--label", "live")!;
  const skills = arg("--skills", "reading,listening,writing,speaking")!.split(",") as Skill[];
  const atOnce = Math.min(3, Number(arg("--jobs", "3")));
  const maxCalls = Number(arg("--max-calls", "200"));
  const first = Number(arg("--first", "0"));
  const oldCheck = args.includes("--old-check");
  const dates = arg("--dates")?.split(",");
  for (const skill of ["reading", "listening", "writing", "speaking"]) process.env[`FRENCHPREP_ENGINE_${skill.toUpperCase()}`] = "v2";

  const [engine, { onGenerationCall }, { GENERATION_PROVIDERS }, { isLimitError }, reading, listening, speaking, writing, jobsEngine, { keyLengthCounts }, { reviewListeningExercise }, { generate }, lib] = await Promise.all([
    import("../src/lib/server/activity-engine"),
    import("../src/lib/ai/telemetry"),
    import("../src/lib/generation/providers"),
    import("../src/lib/generation/providers/errors"),
    import("../src/lib/generation/recipes/reading"),
    import("../src/lib/generation/recipes/listening"),
    import("../src/lib/generation/recipes/speaking"),
    import("../src/lib/generation/recipes/writing"),
    import("../src/lib/generation/engine"),
    import("../src/lib/generation/eval/key-length"),
    import("../src/lib/schedule/listening-quality"),
    import("../src/lib/ai/client"),
    import("./missionfit-measure-lib"),
  ]);
  const { LIVE_MODEL, classifyCall, readReview } = lib;
  const calls: { job?: string | null; durationMs: number; queueWaitMs?: number; part?: string; outcome?: string }[] = [];
  onGenerationCall((call) => calls.push(call as unknown as (typeof calls)[number]));

  // A hard stop: past the budget, or after a usage-limit error, no call leaves.
  let sent = 0;
  let stopReason = "";
  const real = GENERATION_PROVIDERS["codex-cli"];
  const spend = () => {
    if (stopReason) throw new Error(stopReason);
    if (sent >= maxCalls) {
      stopReason = `Call budget reached (${sent}/${maxCalls}).`;
      throw new Error(stopReason);
    }
    sent += 1;
  };
  const budgeted: import("../src/lib/generation/providers/types").GenerationProvider = {
    ...real,
    capabilities: (...given) => real.capabilities(...given),
    status: (...given) => real.status(...given),
    async complete(request) {
      spend();
      try {
        const result = await real.complete(request);
        if (result.model !== LIVE_MODEL) stopReason = `A call used ${result.model}, not ${LIVE_MODEL}.`;
        return result;
      } catch (error) {
        if (isLimitError(error)) stopReason = `Usage-limit error: ${(error as Error).message}`;
        throw error;
      }
    },
  };
  for (const recipe of [reading.readingRecipe, listening.listeningRecipe, speaking.speakingRecipe, writing.writingRecipe])
    engine.useActivityRecipe({ ...recipe, provider: budgeted });
  engine.ensureActivityEngine();

  const schedule = await db.studySchedule.findFirstOrThrow({ where: { active: true } });
  const days = await db.scheduleDay.findMany({ where: { scheduleId: schedule.id } });
  const cellsOf = (skill: Skill) =>
    (dates ?? DATES[skill]).flatMap((dateKey) => {
      const day = days.find((row) => row.dateKey === dateKey);
      const activity = day && (activitiesFor(day) as Activity[]).find((item) => item.skill === skill);
      return activity ? [{ id: `${skill}/${dateKey}`, skill, dateKey, activity }] : [];
    });
  // The day's input first, so what comes after it has a real document to build on, as on a real day.
  const phases = [skills.filter((skill) => skill === "reading" || skill === "listening"), skills.filter((skill) => skill === "writing" || skill === "speaking")];
  const seconds = (ms: number) => Number((ms / 1000).toFixed(1));

  type Cell = ReturnType<typeof cellsOf>[number];
  type Row = {
    id: string;
    skill: Skill;
    status: string;
    calls: number;
    repairs: number;
    firstContentS: number | null;
    completeS: number;
    contextChars: number;
    measure?: { pass?: boolean; keysFalse?: string[]; issues?: string[]; unreadable?: boolean };
    exercise: { questions?: { options?: string[]; correctIndex?: number }[] } | null;
    [key: string]: unknown;
  };
  const results: Row[] = [];

  async function run(cell: Cell) {
    if (stopReason) return;
    const requestId = crypto.randomUUID();
    const priorAttempts = await db.scheduledActivityAttempt.count({ where: { scheduleId: schedule.id, activityId: cell.activity.id, generatedJson: { not: "" } } });
    const startedAt = Date.now();
    let error: string | undefined;
    let view: Awaited<ReturnType<typeof activities.activityAttemptView>> | undefined;
    try {
      view = (await activities.generateActivityAttempt({ scheduleId: schedule.id, activityId: cell.activity.id, requestId, provider: "codex-cli" })).attempt;
    } catch (cause) {
      error = (cause as Error).message;
    }
    const completeMs = Date.now() - startedAt;
    const attempt = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { requestId } });
    const job = await db.generationJob.findFirst({ where: { owner: `activity-attempt:${attempt.id}` }, orderBy: { createdAt: "desc" } });
    const parts = job ? await db.generationPart.findMany({ where: { jobId: job.id } }) : [];
    const own = calls.filter((call) => call.job === job?.id);
    // A writing task with no document makes no call for them: its consigne is what comes first.
    const noDocuments = cell.skill === "writing" && !own.some((call) => call.part?.startsWith("documents"));
    const firstPart = noDocuments ? /^consigne/u : FIRST_PART[cell.skill];
    const firstDone = parts
      .filter((part) => firstPart.test(part.key) && part.status === "completed")
      .map((part) => part.updatedAt.getTime() - (job?.createdAt.getTime() ?? startedAt));
    const telemetry = job ? JSON.parse(job.telemetryJson) : {};
    const input = telemetry.input ?? {};
    const context: string = input.context ?? input.threadContext ?? input.sources ?? "";
    const assembled = job?.status === "completed" ? await jobsEngine.readGenerationResult(job.id) : null;
    const result = (assembled?.value ?? {}) as Record<string, unknown>;
    const exercise = attempt.generatedJson ? JSON.parse(attempt.generatedJson) : null;
    let measure: Row["measure"];
    if (oldCheck && cell.skill === "listening" && exercise) {
      const replies: string[] = [];
      try {
        await reviewListeningExercise(structuredClone(exercise), JSON.parse(attempt.activityJson), [], async (prompt: string) => {
          spend();
          const kind = classifyCall(prompt, 0);
          const reply = await generate("codex-cli", prompt, { feature: kind.feature as never, task: kind.task as never });
          replies.push(reply);
          return reply;
        });
      } catch {
        // A rejection throws. The replies are what is counted.
      }
      const verdict = replies.map(readReview).find((item) => item.readable);
      measure = verdict?.readable ? { pass: verdict.pass, keysFalse: verdict.keysFalse, issues: verdict.issues as unknown as string[] } : { unreadable: true };
    }
    const row: Row = {
      id: cell.id,
      skill: cell.skill,
      activityId: cell.activity.id,
      attemptId: attempt.id,
      level: cell.activity.cefrLevel,
      presentation: cell.activity.listeningPresentation,
      priorAttempts,
      contextChars: context.length,
      storyVersions: input.storyVersions?.length ?? 0,
      recent: input.recent?.length ?? 0,
      worked: input.practiced?.length ?? 0,
      status: job?.status ?? "no job",
      attemptStatus: attempt.status,
      error: error ?? null,
      rawError: telemetry.error?.message ?? null,
      calls: own.length,
      repairs: parts.filter((part) => /~[ra]\d/u.test(part.key)).length,
      partKeys: parts.map((part) => part.key).sort(),
      firstContentS: firstDone.length ? seconds(Math.min(...firstDone)) : null,
      completeS: seconds(completeMs),
      queueWaitS: seconds(own.reduce((sum, call) => sum + (call.queueWaitMs ?? 0), 0)),
      callSeconds: own.map((call) => [call.part, seconds(call.durationMs)]),
      reopened: !!view && (await activities.activityAttemptView(attempt.id)).status === "in_progress",
      sideRecord: attempt.writingPromptId ? "WritingPrompt" : attempt.practiceSessionId ? "PracticeSession" : null,
      reviewFindings: parts.filter((part) => part.key.startsWith("review")).map((part) => ({ key: part.key, defects: JSON.parse(part.defectsJson || "[]") })),
      remarks: result.remarks ?? result.notes ?? [],
      missionGaps: result.missionGaps ?? [],
      adjustments: result.adjustments ?? [],
      activity: JSON.parse(attempt.activityJson),
      measure,
      exercise,
    };
    results.push(row);
    console.log(`${cell.id}: ${row.status}, ${row.calls} calls, ${row.repairs} repairs, first ${row.firstContentS}, complete ${row.completeS}, context ${row.contextChars}${error ? `, ${error}` : ""}`);
  }

  for (const phase of phases) {
    const queue = phase.flatMap((skill) => (first ? cellsOf(skill).slice(0, first) : cellsOf(skill)));
    await Promise.all(
      Array.from({ length: atOnce }, async () => {
        for (let cell = queue.shift(); cell; cell = queue.shift()) await run(cell);
      }),
    );
  }

  const summary = Object.fromEntries(
    skills.map((skill) => {
      const own = results.filter((row) => row.skill === skill);
      const done = own.filter((row) => row.status === "completed");
      const firsts = own.flatMap((row) => (row.firstContentS === null ? [] : [row.firstContentS]));
      const completes = done.map((row) => row.completeS);
      return [
        skill,
        {
          jobs: own.length,
          usable: done.length,
          usableRange: wilson(done.length, own.length),
          calls: { total: own.reduce((sum, row) => sum + row.calls, 0), median: median(own.map((row) => row.calls)), most: Math.max(0, ...own.map((row) => row.calls)), over4: own.filter((row) => row.calls > 4).length },
          repairs: { total: own.reduce((sum, row) => sum + row.repairs, 0), most: Math.max(0, ...own.map((row) => row.repairs)), over2: own.filter((row) => row.repairs > 2).length },
          firstContent: { median: median(firsts), most: Math.max(0, ...firsts), overTarget: firsts.filter((value) => value * 1000 > TARGETS[skill].firstMs).length, targetS: TARGETS[skill].firstMs / 1000 },
          complete: { median: median(completes), most: Math.max(0, ...completes), overTarget: completes.filter((value) => value * 1000 > TARGETS[skill].completeMs).length, targetS: TARGETS[skill].completeMs / 1000 },
          contextChars: { median: median(own.map((row) => row.contextChars)), empty: own.filter((row) => !row.contextChars).length },
          keyLength: keyLengthCounts(done.flatMap((row) => (row.exercise?.questions ?? []).flatMap((question) => (question.options?.length === 4 && question.correctIndex !== undefined ? [{ options: question.options, correctIndex: question.correctIndex }] : [])))),
          ...(skill === "listening" ? { missionFitRejected: done.filter((row) => row.measure?.keysFalse?.includes("missionFit")).length, measured: done.filter((row) => row.measure).length } : {}),
        },
      ];
    }),
  );
  const file = path.join(home, `${label}.json`);
  writeFileSync(file, JSON.stringify({ summary, sent, stopReason, results }, null, 1));
  console.log(JSON.stringify({ summary, sent, stopReason }, null, 1));
  console.log(`Report: ${file}`);
  await engine.closeActivityEngine();
}

if (mode === "read") await readAll(args[0] || "read");
else if (mode === "reopen") await reopen(args[0] || "reopen");
else if (mode === "measure") await measure(args[0] || "measure");
else if (mode === "live") await live();
else throw new Error(`Unknown mode ${mode}.`);
await db.$disconnect();
