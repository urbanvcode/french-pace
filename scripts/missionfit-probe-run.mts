// Started by `FRENCHPREP_LIVE_EVAL=1 node scripts/missionfit-measure.mjs --probe`, which prepares the
// isolated database copy and a temp folder for the replies (FRENCHPREP_PROBE_DIR, outside the checkout).
//
// A small diagnostic, run once to find out why 23 of 61 reviewer replies were unreadable in the live
// measure of 5 Nov, and what shape the chronology questions of the drafts had (typed_gap or not).
// Real calls, codex-cli on gpt-6-luna only. One plan batch (the first seven days), then up to
// --activities listening activities, --at-once at a time, with a hard stop at --max-reviews review
// calls. No retries of its own, no audio. Reply text goes to FRENCHPREP_PROBE_DIR only: this
// script prints counts and causes, never reply text, and writes nothing to the repo.
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";
import {
  ActivityLedger,
  classifyFailure,
  liveGuard,
  reviewSchema,
} from "./missionfit-measure-lib";

const argv = process.argv.slice(2);
const numberArg = (name: string, fallback: number) => {
  const at = argv.indexOf(name);
  const value = at >= 0 ? Number(argv[at + 1]) : NaN;
  return Number.isFinite(value) && value > 0 ? value : fallback;
};
const MAX_REVIEWS = Math.min(12, numberArg("--max-reviews", 12));
const ACTIVITIES = Math.min(4, numberArg("--activities", 3));
const AT_ONCE = Math.min(3, numberArg("--at-once", 3));
const PROVIDER = "codex-cli" as const;
if (process.env.FRENCHPREP_LIVE_EVAL !== "1") {
  console.error("This spends AI quota. Set FRENCHPREP_LIVE_EVAL=1 to run it.");
  process.exit(2);
}
isolatedTestEnvironment();
const probeDirEnv = process.env.FRENCHPREP_PROBE_DIR;
if (!probeDirEnv) throw new Error("FRENCHPREP_PROBE_DIR is required.");
const probeDir: string = probeDirEnv;

const [
  { db },
  { generate },
  { codexModelFor },
  { classifyGenerationError },
  { createGeneration, advanceGeneration },
  { plannerPreview, localDate, activitiesFor },
  { generateFullCurriculum },
  { generateActivityAttempt },
  { supportsScheduledPractice },
  { parseGeneratedJson },
] = await Promise.all([
  import("../src/lib/db"),
  import("../src/lib/ai/client"),
  import("../src/lib/ai/generation-policy"),
  import("../src/lib/ai/telemetry"),
  import("../src/lib/schedule/generation"),
  import("../src/lib/schedule/planner"),
  import("../src/lib/ai/curriculum-generator"),
  import("../src/lib/server/scheduled-activities"),
  import("../src/lib/schedule/activity-launch"),
  import("../src/lib/ai/parse-generated-json"),
]);
type Meta = Parameters<typeof createGeneration>[0];

const TASKS = ["activity-content", "assessment", "schedule-content", "general"] as const;
const models = Object.fromEntries(TASKS.map((task) => [task, codexModelFor(task as never)]));
const refusal = liveGuard({ dry: false, liveEval: "1", provider: PROVIDER, models });
if (refusal) {
  console.error(refusal);
  process.exit(2);
}
process.env.FRENCHPREP_BLOCK_AI = "0";
const startedAt = Date.now();
const log = (message: string) =>
  console.log(`[${((Date.now() - startedAt) / 1000).toFixed(0)}s] ${message}`);
console.log(JSON.stringify({ mode: "probe", provider: PROVIDER, models, maxReviews: MAX_REVIEWS, activities: ACTIVITIES, atOnce: AT_ONCE, replyFolder: probeDir }));

// ---- The first plan batch, through the real planning path (same profile as the measure) -------
const input = {
  track: "exam" as const,
  currentLevel: "B1" as const,
  targetLevel: "B2" as const,
  currentSubLevel: "mid" as const,
  targetSubLevel: "full" as const,
  planMode: "pace" as const,
  hoursPerDay: 3.5,
  startDate: localDate(),
  examType: "tcf" as const,
  priorityFocus: "balanced" as const,
  weeklyRhythm: 5,
  selectedWeekdays: [1, 2, 3, 4, 5],
  thematicFocus: [] as string[],
  title: "Sonde des réponses du contrôle (copie isolée)",
};
const timeline = plannerPreview({ ...input });
const meta: Meta = {
  version: 4,
  config: {
    ...input,
    hoursPerDay: timeline.requiredHoursPerDay,
    totalDays: timeline.calendarDays,
    selectedWeekdays: timeline.selectedWeekdays,
    weeklyRhythm: timeline.selectedWeekdays.length,
    sessionMinutes: Object.fromEntries(timeline.sessions.map((s) => [s.dateKey, s.minutes])),
  },
  title: input.title,
  summary: {
    totalHours: timeline.totalHours,
    benchmarkHours: timeline.totalHours,
    requiredHoursPerDay: timeline.requiredHoursPerDay,
    scheduledHoursPerDay: timeline.scheduledHoursPerDay,
    warning: timeline.warning,
    actualEndDate: timeline.actualEndDate,
    estimatedEndDate: timeline.actualEndDate!,
    scheduledMinutes: timeline.scheduledMinutes,
    uncoveredMinutes: timeline.uncoveredMinutes,
  },
  profile: {
    ...input,
    version: 4,
    selectedWeekdays: timeline.selectedWeekdays,
    weeklyRhythm: timeline.selectedWeekdays.length,
    requiredHoursPerDay: timeline.requiredHoursPerDay,
    scheduledHoursPerDay: timeline.scheduledHoursPerDay,
    benchmarkHours: timeline.totalHours,
    endDate: timeline.actualEndDate!,
  },
  cursor: 0,
  today: localDate(),
  preservedDates: [],
};
const draft = await createGeneration(meta, generateFullCurriculum(meta.config as never));
const first = await advanceGeneration(draft.id, PROVIDER);
log(`plan batch: ${first.completedDays}/${first.totalDays} days`);
if (!first.days || !first.meta) throw new Error("No plan batch came back.");
const schedule = await db.studySchedule.create({
  data: {
    title: first.meta.title,
    track: input.track,
    currentLevel: input.currentLevel,
    targetLevel: input.targetLevel,
    planMode: "pace",
    hoursPerDay: input.hoursPerDay,
    startDate: input.startDate,
    endDate: String(first.meta.profile.endDate),
    examType: input.examType,
    profileJson: JSON.stringify(first.meta.profile),
    summaryJson: JSON.stringify(first.meta.summary),
    active: false,
    days: { create: first.days.slice(0, first.meta.cursor).map((d) => ({ ...d })) },
  },
  include: { days: true },
});
const queue = schedule.days
  .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
  .flatMap((day) => activitiesFor(day))
  .filter(
    (a) =>
      a.skill === "listening" &&
      !a.checked &&
      supportsScheduledPractice(a) &&
      a.listeningPresentation !== "news" &&
      !(a.listeningPresentation && a.listeningPresentation !== "dialogue" && !a.brief),
  )
  .slice(0, ACTIVITIES);
log(`${queue.length} listening activities to probe`);

// ---- Probe: every reply goes to the reply folder; the console gets counts and causes only ------
let reviewCalls = 0;
let halted = "";
let draftNo = 0;
const causes: Record<string, number> = {};
const unreadable: object[] = [];
const draftShapes: object[] = [];
const cause = (reply: string) => {
  if (!reply.trim()) return "empty reply";
  let value: unknown;
  try {
    value = parseGeneratedJson(reply);
  } catch (error) {
    return `not JSON (${error instanceof Error ? error.message.slice(0, 60) : "?"})`;
  }
  const parsed = reviewSchema.safeParse(value);
  if (parsed.success) return null;
  return parsed.error.issues
    .slice(0, 3)
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.code}${"maximum" in i ? ` max ${(i as { maximum: number }).maximum}` : ""}`)
    .join(" | ");
};
function shapeOf(reply: string) {
  try {
    const value = parseGeneratedJson(reply) as { questions?: Record<string, unknown>[] };
    return (value.questions ?? []).map((q) => ({
      id: q.id,
      practiceFormat: q.practiceFormat,
      responseType: q.responseType,
      taskKind: (q.task as { kind?: string } | undefined)?.kind ?? null,
      options: Array.isArray(q.options) ? q.options.length : null,
    }));
  } catch {
    return null;
  }
}

async function runActivity(activity: (typeof queue)[number]) {
  const ledger = new ActivityLedger(activity.id, activity.title);
  ledger.startedAt = Date.now();
  const generator = async (prompt: string) => {
    if (halted) throw new Error(`Sonde arrêtée : ${halted}`);
    const kind = ledger.noteCall(prompt);
    if (kind.kind === "review" && reviewCalls >= MAX_REVIEWS) {
      halted ||= `review budget (${MAX_REVIEWS}) reached`;
      throw new Error(`Sonde arrêtée : ${halted}`);
    }
    if (kind.kind === "review") reviewCalls++;
    const n = kind.kind === "review" ? reviewCalls : ++draftNo;
    let reply: string;
    try {
      reply = await generate(PROVIDER, prompt, { feature: kind.feature as never, task: kind.task as never });
    } catch (error) {
      if (classifyGenerationError(error) === "rate_limit") halted ||= "usage-limit error";
      ledger.providerErrors.push({ kind: classifyGenerationError(error), message: String(error).slice(0, 200) });
      throw error;
    }
    const file = path.join(probeDir, `${kind.kind}-${activity.id}-${n}.json`);
    if (kind.kind === "review") {
      ledger.noteReviewReply(reply);
      const why = cause(reply);
      if (why) {
        causes[why] = (causes[why] ?? 0) + 1;
        unreadable.push({ activity: activity.id, review: n, length: reply.length, why });
      }
      writeFileSync(file, JSON.stringify({ activity: activity.id, review: n, length: reply.length, unreadableBecause: why, reply }, null, 1));
    } else {
      const shape = shapeOf(reply);
      draftShapes.push({ activity: activity.id, call: n, kind: kind.kind, questions: shape });
      writeFileSync(file, JSON.stringify({ activity: activity.id, call: n, kind: kind.kind, length: reply.length, shape, reply }, null, 1));
    }
    return reply;
  };
  try {
    await generateActivityAttempt(
      { scheduleId: schedule.id, activityId: activity.id, requestId: randomUUID(), provider: PROVIDER },
      generator,
      async () => {},
    );
    ledger.finish("finished");
  } catch (error) {
    ledger.finish("failed", error instanceof Error ? error.message.slice(0, 400) : String(error));
  }
  log(`${activity.id}: ${ledger.outcome}, ${ledger.checks.length} checks, ${ledger.unreadableReplies} unreadable, calls ${JSON.stringify(ledger.calls)}`);
  return ledger;
}

let next = 0;
const ledgers: ActivityLedger[] = [];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    while (!halted && next < queue.length) ledgers.push(await runActivity(queue[next++]));
  }),
);

const summary = {
  stop: halted || "all probed activities ended",
  elapsedS: Math.round((Date.now() - startedAt) / 1000),
  reviewCalls,
  checksReadable: ledgers.reduce((n, l) => n + l.checks.length, 0),
  unreadableReplies: unreadable.length,
  unreadableCauses: causes,
  activities: ledgers.map((l) => ({
    id: l.activityId,
    outcome: l.outcome,
    failure: l.outcome === "failed" ? classifyFailure(l.providerErrors, l.finalError) : undefined,
  })),
  // Question structure of every draft or repair: practiceFormat, responseType, task kind, option count.
  draftShapes,
  unreadable,
};
writeFileSync(path.join(probeDir, "summary.json"), JSON.stringify(summary, null, 1));
console.log(JSON.stringify({ ...summary, draftShapes: `${draftShapes.length} drafts and repairs (in summary.json)`, unreadable: undefined }, null, 1));
console.log(`Replies and summary are in ${probeDir} (outside the repo). Delete that folder when done.`);
process.exit(0);
