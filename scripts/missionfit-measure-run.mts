// Started by scripts/missionfit-measure.mjs, which prepares the isolated database copy.
// Measures how often the listening quality check rejects, with the real planning and
// generation code after chunk 5.8. See private/docs/overhaul/MISSIONFIT-MEASURE.md.
//
//   --dry              no AI of any kind: the plan batches and the reviewer replies are scripted,
//                      everything else is the app's own code. Proves the counting.
//   (no flag)          real calls, codex-cli on gpt-6-luna only, needs FRENCHPREP_LIVE_EVAL=1.
//   --at-once N        listening generations at once (1 to 4, default 4)
//   --target-checks N  stop starting activities once this many checks ran (default 34)
//   --max-activities N, --max-calls N, --max-minutes N   budgets (defaults 45, 220, 120)
//   --start-date YYYY-MM-DD, --weekdays 1,2,4,5   another calendar for the same learner, so a new
//                      plan puts other activities on other days (6.5c: cells nobody tuned on)
//
// Never retries an activity: one generateActivityAttempt per planned listening activity, with
// only the retries the app does itself. No audio: prepareAudio is a no-op, and the function
// never calls it (see the docs). Replies are not stored; only counts and the reviewers' issue text.
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import {
  ActivityLedger,
  CHECK_KEYS,
  classifyFailure,
  findStalls,
  liveGuard,
  missionFitRejections,
  tally,
  verdictFor,
} from "./missionfit-measure-lib";

const argv = process.argv.slice(2);
const dry = argv.includes("--dry");
// Dry only: "ok" is the counting scenario; "limit" and "provider" script provider errors to prove the stops.
const scenario = argv.includes("--scenario")
  ? argv[argv.indexOf("--scenario") + 1]
  : "ok";
const numberArg = (name: string, fallback: number) => {
  const at = argv.indexOf(name);
  const value = at >= 0 ? Number(argv[at + 1]) : NaN;
  return Number.isFinite(value) && value > 0 ? value : fallback;
};
const AT_ONCE = Math.min(4, Math.max(1, Math.floor(numberArg("--at-once", 4))));
const TARGET_CHECKS = numberArg("--target-checks", 34);
const MAX_ACTIVITIES = numberArg("--max-activities", 45);
const MAX_CALLS = numberArg("--max-calls", 220);
const MAX_MINUTES = numberArg("--max-minutes", 120);
const PROVIDER = "codex-cli" as const;

if (!dry && process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error(
    "This spends AI quota. Set FRENCHPREP_LIVE_EVAL=1 to run it, or pass --dry (no AI).",
  );
  process.exit(2);
}
// Fail before anything can reach learner data.
isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory)
  throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");

const [
  { db },
  { generate },
  { codexModelFor, codexReasoningFor },
  { onGenerationCall, classifyGenerationError },
  { callLimit },
  { sharedQueueSettings },
  { createGeneration, advanceGeneration, batchDays },
  { plannerPreview, localDate, activitiesFor },
  { generateFullCurriculum },
  { generateActivityAttempt },
  { supportsScheduledPractice },
  { ProviderRateLimitedError, ProviderTransientError },
] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/ai/client"),
  import("../src/lib/ai/generation-policy"),
  import("../src/lib/ai/telemetry"),
  import("../src/lib/generation/providers/call-limits"),
  import("../src/lib/generation/runner/jobs"),
  import("../src/lib/schedule/generation"),
  import("../src/lib/schedule/planner"),
  import("../src/lib/ai/curriculum-generator"),
  import("../src/lib/server/scheduled-activities"),
  import("../src/lib/schedule/activity-launch"),
  import("../src/lib/generation/providers/errors"),
]);
type Meta = Parameters<typeof createGeneration>[0];
type Activity = ReturnType<typeof activitiesFor>[number];

// ---- Guards: Luna on Codex only, for every task this run can use -------------------------
const TASKS = [
  "activity-content",
  "assessment",
  "schedule-content",
  "general",
] as const;
const models = Object.fromEntries(
  TASKS.map((task) => [task, codexModelFor(task as never)]),
);
const reasoning = Object.fromEntries(
  TASKS.map((task) => [task, codexReasoningFor(task as never)]),
);
const refusal = liveGuard({
  dry,
  liveEval: process.env.FRENCHPREP_LIVE_EVAL,
  provider: PROVIDER,
  models,
});
if (refusal) {
  console.error(refusal);
  process.exit(2);
}
// For this process only: the block flag is read per call, and this process exits when done.
if (!dry) process.env.FRENCHPREP_BLOCK_AI = "0";
else process.env.FRENCHPREP_BLOCK_AI = "1";

const records: Parameters<Parameters<typeof onGenerationCall>[0]>[0][] = [];
onGenerationCall((record) => records.push(record));
const acceptedWarnings: string[] = [];
const nativeWarn = console.warn.bind(console);
console.warn = (...args: unknown[]) => {
  const line = args.map(String).join(" ");
  if (line.startsWith("[activity] version acceptée"))
    acceptedWarnings.push(line.slice(0, 400));
  else nativeWarn(...args);
};

const startedAt = Date.now();
const log = (message: string) =>
  console.log(`[${((Date.now() - startedAt) / 1000).toFixed(0)}s] ${message}`);

// ---- 1. The plan, through the real planning path (as src/app/api/schedule/generate/route.ts) ----
// The learner's real profile (TCF, B1 mid to B2 full, five weekdays, 3.5 h a day), starting today.
const stringArg = (name: string) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
const weekdays = stringArg("--weekdays")?.split(",").map(Number) ?? [1, 2, 3, 4, 5];
const input = {
  track: "exam" as const,
  currentLevel: "B1" as const,
  targetLevel: "B2" as const,
  currentSubLevel: "mid" as const,
  targetSubLevel: "full" as const,
  planMode: "pace" as const,
  hoursPerDay: 3.5,
  startDate: stringArg("--start-date") ?? localDate(),
  examType: "tcf" as const,
  priorityFocus: "balanced" as const,
  weeklyRhythm: weekdays.length,
  selectedWeekdays: weekdays,
  thematicFocus: [] as string[],
  title: "Mesure missionFit (copie isolée)",
};
function newMeta(): Meta {
  const b = input;
  const timeline = plannerPreview({ ...b, hoursPerDay: b.hoursPerDay });
  const endDate = timeline.actualEndDate!;
  const config = {
    ...b,
    hoursPerDay: timeline.requiredHoursPerDay,
    totalDays: timeline.calendarDays,
    selectedWeekdays: timeline.selectedWeekdays,
    weeklyRhythm: timeline.selectedWeekdays.length,
    sessionMinutes: Object.fromEntries(
      timeline.sessions.map((s) => [s.dateKey, s.minutes]),
    ),
  };
  return {
    version: 4,
    config,
    title: b.title,
    summary: {
      totalHours: timeline.totalHours,
      benchmarkHours: timeline.totalHours,
      requiredHoursPerDay: timeline.requiredHoursPerDay,
      scheduledHoursPerDay: timeline.scheduledHoursPerDay,
      warning: timeline.warning,
      actualEndDate: timeline.actualEndDate,
      estimatedEndDate: endDate,
      scheduledMinutes: timeline.scheduledMinutes,
      uncoveredMinutes: timeline.uncoveredMinutes,
    },
    profile: {
      ...b,
      version: 4,
      selectedWeekdays: timeline.selectedWeekdays,
      weeklyRhythm: timeline.selectedWeekdays.length,
      requiredHoursPerDay: timeline.requiredHoursPerDay,
      scheduledHoursPerDay: timeline.scheduledHoursPerDay,
      benchmarkHours: timeline.totalHours,
      endDate,
    },
    cursor: 0,
    today: localDate(),
    preservedDates: [],
  };
}

/** Dry run only: a plan batch the AI would have written, with a few written deliverables on click
 * slots, so the repair counting has something to count. Slot text stays unique per slot. */
function scriptedBatch(
  meta: Meta,
  days: Parameters<typeof batchDays>[0],
  counter: { written: number },
) {
  const slots = batchDays(days, meta.cursor, meta.preservedDates).flatMap((d) =>
    activitiesFor(d as never).filter((a: Activity) => !a.checked),
  );
  return {
    activities: slots.map((slot: Activity) => {
      const broken = slot.skill === "listening" && counter.written++ < 3;
      const tag = `${slot.id}`;
      return {
        id: slot.id,
        skill: slot.skill,
        title: broken
          ? `Note de synthèse sur le document ${tag}`
          : `${slot.title} (${tag})`.slice(0, 240),
        guidance:
          `${slot.guidance} Mesure à blanc ${tag}. ${"Situation précise et vérifiable. ".repeat(4)}`.slice(
            0,
            900,
          ),
        steps: [
          `Observer le document ${tag}`,
          `Repérer les informations utiles ${tag}`,
          `Vérifier chaque réponse ${tag}`,
        ],
        deliverable: broken
          ? `Rédigez un résumé de ${tag} en cinq phrases.`
          : `Un quiz corrigé et des réponses reconnues (${tag}).`,
        focusItems: slot.focusItems?.length
          ? slot.focusItems
          : [`repère ${tag}`],
      };
    }),
  };
}

async function planPhase() {
  const meta = newMeta();
  const draft = await createGeneration(
    meta,
    generateFullCurriculum(meta.config as never),
  );
  const draftId = draft.id;
  const batchStarted: number[] = [];
  const counter = { written: 0 };
  let result: Awaited<ReturnType<typeof advanceGeneration>>;
  for (let step = 0; ; step++) {
    if (step > 40) throw new Error("The plan did not finish after 40 steps.");
    batchStarted.push(Date.now());
    if (dry) {
      const peek = await advanceGeneration(draftId, "manual");
      result = peek.ready
        ? peek
        : await advanceGeneration(
            draftId,
            "manual",
            JSON.stringify(scriptedBatch(peek.meta!, peek.days!, counter)),
          );
    } else result = await advanceGeneration(draftId, PROVIDER);
    log(
      `plan: ${result.completedDays}/${result.totalDays} days${result.ready ? " (ready)" : ""}`,
    );
    if (result.ready) break;
  }
  const { meta: finalMeta, days } = result;
  if (!finalMeta || !days || finalMeta.scheduleId)
    throw new Error("Génération incompatible.");
  // The route's own save: the draft is consumed and the schedule becomes the active one.
  const schedule = await db.$transaction(async (tx) => {
    const consumed = await tx.practiceSession.deleteMany({
      where: {
        id: draftId,
        kind: "schedule_plan_draft",
        metaJson: JSON.stringify(finalMeta),
      },
    });
    if (!consumed.count) throw new Error("Ce programme a déjà été enregistré.");
    await tx.studySchedule.updateMany({
      where: { active: true },
      data: { active: false },
    });
    const c = finalMeta.config;
    const created = await tx.studySchedule.create({
      data: {
        title: finalMeta.title,
        track: c.track,
        currentLevel: c.currentLevel,
        targetLevel: c.targetLevel,
        planMode: String(finalMeta.profile.planMode),
        hoursPerDay: c.hoursPerDay,
        startDate: c.startDate,
        endDate: String(finalMeta.profile.endDate),
        examType: c.examType || null,
        profileJson: JSON.stringify(finalMeta.profile),
        summaryJson: JSON.stringify(finalMeta.summary),
        active: true,
      },
    });
    await tx.scheduleDay.createMany({
      data: days.map((d) => ({ ...d, scheduleId: created.id })),
    });
    return created;
  });
  const saved = await db.scheduleDay.findMany({
    where: { scheduleId: schedule.id },
    orderBy: { dateKey: "asc" },
  });
  return {
    scheduleId: schedule.id,
    days: saved,
    batches: batchStarted.length - 1,
  };
}

function planStats(days: Awaited<ReturnType<typeof planPhase>>["days"]) {
  const bySkill: Record<
    string,
    {
      planned: number;
      withContract: number;
      repaired: number;
      repairedFields: Record<string, number>;
    }
  > = {};
  const examples: { skill: string; fields: string[] }[] = [];
  for (const day of days) {
    for (const activity of activitiesFor(day)) {
      const row = (bySkill[activity.skill] ??= {
        planned: 0,
        withContract: 0,
        repaired: 0,
        repairedFields: {},
      });
      row.planned++;
      if (activity.formatContract) row.withContract++;
      const repaired = activity.formatContract?.repaired ?? [];
      if (repaired.length) {
        row.repaired++;
        for (const field of repaired)
          row.repairedFields[field] = (row.repairedFields[field] ?? 0) + 1;
        if (examples.length < 12)
          examples.push({ skill: activity.skill, fields: repaired });
      }
    }
  }
  return { bySkill, examples };
}

// ---- 2. Listening generation, one real generateActivityAttempt per activity ---------------
type Delegate = (
  kind: { kind: string; feature: string; task: string },
  prompt: string,
) => Promise<string>;
const realDelegate: Delegate = (kind, prompt) =>
  generate(PROVIDER, prompt, {
    feature: kind.feature as never,
    task: kind.task as never,
  });

let halted = "";
let totalCalls = 0;
const ledgers: ActivityLedger[] = [];
let audioStarts = 0;

async function runActivity(
  scheduleId: string,
  activity: Activity,
  delegateFor: (activity: Activity) => Delegate,
) {
  const ledger = new ActivityLedger(activity.id, activity.title);
  ledgers.push(ledger);
  ledger.startedAt = Date.now();
  const delegate = delegateFor(activity);
  // The app's own generator hook: every provider call of the attempt goes through here, with the
  // feature and task the app itself would have used (classifyCall), so telemetry and model
  // choice are what a normal run has. The wrapper only reads.
  const generator = async (prompt: string) => {
    if (halted) {
      ledger.providerErrors.push({ kind: "halted", message: halted });
      throw new Error(`Mesure arrêtée : ${halted}`);
    }
    const kind = ledger.noteCall(prompt);
    totalCalls++;
    let reply: string;
    try {
      reply = await delegate(kind, prompt);
    } catch (error) {
      const kindName = classifyGenerationError(error);
      ledger.providerErrors.push({
        kind: kindName,
        message:
          error instanceof Error ? error.message.slice(0, 300) : String(error),
      });
      if (kindName === "rate_limit" && !halted) halted = "usage-limit error";
      throw error;
    }
    if (kind.kind === "review") ledger.noteReviewReply(reply);
    return reply;
  };
  try {
    await generateActivityAttempt(
      {
        scheduleId,
        activityId: activity.id,
        requestId: randomUUID(),
        provider: PROVIDER,
      },
      generator,
      // Audio is never asked for: no-op, and counted in case the app ever calls it.
      async () => {
        audioStarts++;
      },
    );
    ledger.finish("finished");
  } catch (error) {
    ledger.finish(
      "failed",
      error instanceof Error ? error.message.slice(0, 1800) : String(error),
    );
  }
  return ledger;
}

async function runPool(
  scheduleId: string,
  queue: Activity[],
  delegateFor: (activity: Activity) => Delegate,
) {
  const providerFailures: number[] = [];
  let consecutiveProvider = 0;
  const checksSoFar = () => ledgers.reduce((n, l) => n + l.checks.length, 0);
  let next = 0;
  const deadline = startedAt + MAX_MINUTES * 60_000;
  async function lane(index: number) {
    for (;;) {
      if (halted) return;
      if (checksSoFar() >= TARGET_CHECKS) return;
      if (next >= queue.length || next >= MAX_ACTIVITIES) return;
      if (totalCalls >= MAX_CALLS)
        return void (halted ||= `call budget (${MAX_CALLS}) reached`);
      if (Date.now() > deadline)
        return void (halted ||= `time budget (${MAX_MINUTES} min) reached`);
      const activity = queue[next++];
      log(
        `lane ${index}: start ${activity.id} (${activity.title.slice(0, 60)})`,
      );
      const ledger = await runActivity(scheduleId, activity, delegateFor);
      const kind =
        ledger.outcome === "failed"
          ? classifyFailure(ledger.providerErrors, ledger.finalError)
          : null;
      log(
        `lane ${index}: ${ledger.outcome}${kind ? ` (${kind})` : ""}, checks ${ledger.checks.length}, rejections ${ledger.checks.filter((c) => !c.pass).length}, ${((ledger.endedAt - ledger.startedAt) / 1000).toFixed(0)}s; checks so far ${checksSoFar()}`,
      );
      if (kind === "usage-limit") halted ||= "usage-limit error";
      if (
        kind === "provider" &&
        !ledger.providerErrors.every((e) => e.kind === "halted")
      ) {
        providerFailures.push(Date.now());
        consecutiveProvider++;
        if (consecutiveProvider >= 2 || providerFailures.length >= 3)
          halted ||= "repeated provider failures";
      } else if (ledger.outcome === "finished" || kind === "content")
        consecutiveProvider = 0;
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, (_, i) => lane(i + 1)));
}

// ---- Dry run: scripted reviewer replies on the fixture dialogue -----------------------------
async function dryGenerationScenario() {
  const { listeningActivity } =
    await import("../tests/fixtures/listening-activity");
  const { modernListeningExercise, approvedListeningReview } =
    await import("../tests/fixtures/listening-modern");
  const endings = [
    " Ben, ça te va ?",
    " Bon, tu préfères quoi ?",
    " Du coup, on y va ?",
  ];
  const exercise = {
    ...modernListeningExercise,
    turns: modernListeningExercise.turns.map((turn, i) => ({
      ...turn,
      text: turn.text + (endings[i] || ""),
    })),
  };
  const ids = ["dry-a", "dry-b", "dry-c"];
  const schedule = await db.studySchedule.create({
    data: {
      title: "Mesure à blanc",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: "2026-11-06",
      endDate: "2026-11-08",
      profileJson: "{}",
      summaryJson: "{}",
      active: false,
      days: {
        create: ids.map((id, i) => ({
          dateKey: `2026-11-0${6 + i}`,
          weekNumber: 1,
          dayLabel: "Jour",
          totalMinutes: 33,
          activitiesJson: JSON.stringify([{ ...listeningActivity, id }]),
        })),
      },
    },
  });
  const review = (patch: object) =>
    JSON.stringify({ ...approvedListeningReview, ...patch });
  const scripts: Record<string, string[]> = {
    // missionFit rejection (the old contradiction), repaired, then passes.
    "dry-a": [
      review({
        missionFit: false,
        issues: [
          "La mission demande une note de synthèse écrite, mais l’activité ne propose que des QCM.",
        ],
      }),
      review({}),
    ],
    // passes at once.
    "dry-b": [review({})],
    // an unreadable reply (not a check), then a critical answerSupport rejection, then a pass.
    "dry-c": [
      "Je ne peux pas répondre en JSON.",
      review({
        answerSupport: false,
        issues: ["q1 : deux réponses défendables."],
      }),
      review({}),
    ],
  };
  const delegateFor = (activity: Activity): Delegate => {
    const replies = [...scripts[activity.id]];
    return async (kind) => {
      if (scenario === "limit" && activity.id === "dry-b")
        throw new ProviderRateLimitedError({ provider: "codex-cli" } as never);
      if (scenario === "limit" && activity.id === "dry-c")
        await new Promise((resolve) => setTimeout(resolve, 100));
      if (scenario === "provider" && activity.id !== "dry-c")
        throw new ProviderTransientError("scripted provider failure", {
          provider: "codex-cli",
        } as never);
      if (kind.kind === "review") return replies.shift()!;
      return JSON.stringify(exercise);
    };
  };
  const queue = ids.map(
    (id) => ({ ...listeningActivity, id }) as unknown as Activity,
  );
  await runPool(schedule.id, queue, delegateFor);
  return schedule.id;
}

// ---- Run ------------------------------------------------------------------------------------
console.log(
  JSON.stringify({
    mode: dry ? "dry (no AI)" : "live",
    provider: PROVIDER,
    models,
    reasoning,
    atOnce: AT_ONCE,
    targetChecks: TARGET_CHECKS,
    budgets: {
      activities: MAX_ACTIVITIES,
      calls: MAX_CALLS,
      minutes: MAX_MINUTES,
    },
    providerCallLimit: callLimit(PROVIDER),
    queueMaxConcurrent: (await sharedQueueSettings()).maxConcurrent,
    blockAI: process.env.FRENCHPREP_BLOCK_AI,
  }),
);

const planStartedAt = Date.now();
const plan = await planPhase();
const planMs = Date.now() - planStartedAt;
const stats = planStats(plan.days);

const eligible: Activity[] = [];
const excluded = { news: 0, unsupported: 0, needsSource: 0 };
for (const day of plan.days)
  for (const activity of activitiesFor(day)) {
    if (activity.skill !== "listening" || activity.checked) continue;
    if (!supportsScheduledPractice(activity)) excluded.unsupported++;
    // A news piece needs a real web source (a fetch, then its own factual audit); left out.
    else if (activity.listeningPresentation === "news") excluded.news++;
    // The app also looks up a source for any one-voice format with no brief: same reason.
    else if (
      activity.listeningPresentation &&
      activity.listeningPresentation !== "dialogue" &&
      !activity.brief
    )
      excluded.needsSource++;
    else eligible.push(activity);
  }
log(
  `plan saved: ${plan.days.length} days, ${plan.batches} batches, ${eligible.length} listening activities eligible (left out: ${excluded.news} news, ${excluded.needsSource} needing a web source, ${excluded.unsupported} unsupported)`,
);

// --plan-only (chunk 6.3): keep the plan's listening activities for the listening gate, and stop.
// News is kept here: the new recipe handles it, with its own source and audit.
if (argv.includes("--plan-only")) {
  const activities = plan.days.flatMap((day) =>
    activitiesFor(day).filter((activity: Activity) => activity.skill === "listening" && !activity.checked && supportsScheduledPractice(activity)),
  );
  mkdirSync(reportDirectory, { recursive: true });
  const planFile = path.join(reportDirectory, `listening-plan-${new Date(startedAt).toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(planFile, JSON.stringify({ batches: plan.batches, planMs, activities }, null, 2));
  log(`${activities.length} listening activities saved to ${planFile}`);
  process.exit(0);
}

// Estimate, not a measurement. From the usage report before 5.8 (private/docs/overhaul/USAGE-BEFORE.md): plan batch
// median 51 s (P90 155 s); an activity request median 93 to 157 s with P90 306 s. A round is a draft or
// repair plus one review, taken as 60 s with queue and tails, and checks per activity equals rounds.
const estimates = [1.2, 2, 3.5].map((r) => {
  const activities = Math.min(eligible.length, Math.ceil(TARGET_CHECKS / r));
  const secondsPerActivity = 60 * r;
  const waves = Math.ceil(activities / AT_ONCE);
  return {
    checksPerActivity: r,
    activities,
    reachesTarget: activities * r >= TARGET_CHECKS,
    planCalls: plan.batches,
    activityCalls: Math.round(activities * 2 * r),
    planMinutes: [
      +((plan.batches * 51) / 60).toFixed(0),
      +((plan.batches * 155) / 60).toFixed(0),
    ],
    activityMinutes: +((waves * secondsPerActivity) / 60).toFixed(0),
  };
});
console.log(JSON.stringify({ estimates }));
const genStartedAt = Date.now();
let dryScheduleId = "";
if (dry) dryScheduleId = await dryGenerationScenario();
else await runPool(plan.scheduleId, eligible, () => realDelegate);
const genMs = Date.now() - genStartedAt;

// ---- Report ---------------------------------------------------------------------------------
const t = tally(ledgers);
const verdict = verdictFor(t.perKey.missionFit.rejections, t.checks);
const reviewTelemetry = records.filter((r) => r.feature === "activity-review");
const byFeature: Record<
  string,
  { calls: number; errors: number; p50s: number; maxS: number }
> = {};
for (const feature of new Set(records.map((r) => r.feature ?? "?"))) {
  const rows = records.filter((r) => (r.feature ?? "?") === feature);
  const times = rows.map((r) => r.durationMs).sort((a, b) => a - b);
  byFeature[feature] = {
    calls: rows.length,
    errors: rows.filter((r) => r.outcome === "error").length,
    p50s: +((times[Math.floor(times.length / 2)] ?? 0) / 1000).toFixed(1),
    maxS: +((times[times.length - 1] ?? 0) / 1000).toFixed(1),
  };
}
const stalls = findStalls(
  records
    .filter((r) => r.outcome === "ok")
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((r) => r.durationMs),
);
const report = {
  mode: dry ? "dry" : "live",
  startedAt: new Date(startedAt).toISOString(),
  stopReason:
    halted ||
    (t.checks >= TARGET_CHECKS
      ? "target checks reached"
      : "no more eligible activities"),
  elapsedMs: Date.now() - startedAt,
  planMs,
  generationMs: genMs,
  models,
  estimates,
  plan: {
    days: plan.days.length,
    batches: plan.batches,
    stats: stats.bySkill,
    repairedExamples: stats.examples,
    listeningEligible: eligible.length,
    excluded,
  },
  checks: t,
  target: {
    ...verdict,
    auditRejections: 25,
    auditChecks: 34,
    note: "target: under 5 of 34; scaled by checks/34 for other sample sizes",
  },
  counting: {
    sideA_reviewerReplies: {
      checks: t.checks,
      unreadableReplies: t.unreadableReplies,
    },
    sideB_appRejectionMessages: t.reconciled,
    telemetryActivityReviewCalls: reviewTelemetry.length,
    wrapperReviewCalls: t.calls.review,
    acceptedWithRemarks: acceptedWarnings.length,
  },
  calls: { wrapper: t.calls, telemetryTotal: records.length, byFeature },
  stalls: {
    count: stalls.length,
    durationsS: stalls.map((ms) => +(ms / 1000).toFixed(1)),
  },
  audioStarts,
  halted,
  activities: ledgers.map((l) => ({
    id: l.activityId,
    title: l.title,
    outcome: l.outcome,
    seconds: +((l.endedAt - l.startedAt) / 1000).toFixed(0),
    calls: l.calls,
    checks: l.checks.map((c) => ({ pass: c.pass, keysFalse: c.keysFalse })),
    unreadableReplies: l.unreadableReplies,
    reconcile: l.reconcile(),
    failure:
      l.outcome === "failed"
        ? {
            kind: classifyFailure(l.providerErrors, l.finalError),
            error: l.finalError.slice(0, 600),
          }
        : undefined,
  })),
  missionFitRejections: missionFitRejections(ledgers),
};
mkdirSync(reportDirectory, { recursive: true });
const file = path.join(
  reportDirectory,
  `missionfit-measure-${dry ? "dry-" : ""}${new Date(startedAt).toISOString().replace(/[:.]/g, "-")}.json`,
);
writeFileSync(file, JSON.stringify(report, null, 2));
console.log(
  JSON.stringify(
    {
      stopReason: report.stopReason,
      elapsedS: Math.round(report.elapsedMs / 1000),
      checks: t.checks,
      passes: t.passes,
      rejectedChecks: t.rejectedChecks,
      perKey: Object.fromEntries(
        CHECK_KEYS.map((k) => [
          k,
          `${t.perKey[k].rejections}/${t.perKey[k].checks}`,
        ]),
      ),
      finished: t.finished,
      failed: t.failed,
      target: verdict,
      reconcile: t.reconciled,
      telemetryReviewCalls: reviewTelemetry.length,
      audioStarts,
      file,
    },
    null,
    2,
  ),
);
if (dry) {
  // Each scripted scenario has a known answer.
  const expected =
    scenario === "limit"
      ? // b hits a usage limit; c, still waiting, must not reach the provider; the run stops at once.
        halted === "usage-limit error" &&
        t.failed >= 2 &&
        ledgers
          .find((l) => l.activityId === "dry-c")!
          .providerErrors.every((e) => e.kind === "halted") &&
        audioStarts === 0
      : scenario === "provider"
        ? // a and b fail on the provider: two in a row stop the run, so c never starts (one lane).
          halted === "repeated provider failures" &&
          ledgers.length === 2 &&
          t.failed === 2 &&
          audioStarts === 0
        : t.activities === 3 &&
          t.finished === 3 &&
          t.checks === 5 &&
          t.passes === 3 &&
          t.rejectedChecks === 2 &&
          t.unreadableReplies === 1 &&
          t.perKey.missionFit.rejections === 1 &&
          t.perKey.answerSupport.rejections === 1 &&
          t.reconciled.inconsistent === 0 &&
          audioStarts === 0 &&
          reviewTelemetry.length === 0;
  console.log(
    expected
      ? `DRY RUN OK (${scenario}): matches the scripted answer.`
      : `DRY RUN FAILED (${scenario}): does not match the scripted answer.`,
  );
  void dryScheduleId;
  process.exitCode = expected ? 0 : 1;
} else process.exitCode = 0;
// Providers keep handles open; the report is written, so leave.
process.exit(process.exitCode ?? 0);
