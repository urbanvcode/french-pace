// Chunk 6.5b: runs the document code checks over saved reports, with no AI call.
//   npx tsx scripts/replay-document-checks.mts <listening.json> <reading.json> <speaking.json> <writing.json>
// Reads final shipped documents, so it shows what the checks would say about them, not what the
// model would have written with the new prompts. Only the live run can show that.
import { readFileSync, writeFileSync } from "node:fs";
import {
  LISTENING_CHARS,
  listeningLevelCap,
  examinerOutOfRole,
  lengthVerdict,
  missionVoices,
  readingLengthFindings,
  readingWordRange,
  settleDelivery,
  voicesAgainstMission,
} from "../src/lib/generation/recipes/document-checks";
import { flatEmotionIssues } from "../src/lib/schedule/listening-content";

const [listeningFile, readingFile, speakingFile, writingFile, outFile] = process.argv.slice(2);
const load = (file: string) => JSON.parse(readFileSync(file, "utf8"));
const out: Record<string, unknown> = {};
const words = (text: string) => text.trim().split(/\s+/u).length;

// ---------- listening ----------
const listening = load(listeningFile);
const jobs = listening.results.filter((job: { result?: unknown }) => job.result).map((job: any) => {
  const exercise = job.result.exercise;
  const spoken = exercise.turns.map((turn: { text: string }) => turn.text).join("\n");
  const presentation = job.activity.listeningPresentation || "dialogue";
  const settled = settleDelivery(exercise, presentation);
  const firings = job.tries.flatMap((attempt: any) => attempt.defects ?? []).filter((defect: any) => defect.code === "spoken_dialogue");
  return {
    case: job.case,
    level: job.level,
    presentation,
    voices: exercise.speakers.length,
    input: job.activity.brief?.mission?.input,
    chars: spoken.length,
    words: words(spoken),
    length: lengthVerdict(spoken.length, LISTENING_CHARS),
    overLevelCap: spoken.length > listeningLevelCap(job.level).chars,
    demand: missionVoices(job.activity),
    voicesFire: voicesAgainstMission(exercise.speakers.length, job.activity).length > 0,
    adjustments: settled.adjustments,
    remarks: settled.remarks.map((remark) => remark.code),
    flat: flatEmotionIssues(exercise).length,
    emotionOnlyFirings: firings.filter((defect: any) => /garde l’émotion/u.test(defect.message) && !/ne fait presque|Seulement \d/u.test(defect.message)).length,
    emotionFirings: firings.filter((defect: any) => /garde l’émotion/u.test(defect.message)).length,
    spokenFirings: firings.length,
    calls: job.calls,
    keysFalse: job.oldCheck?.keysFalse ?? [],
    notes: job.oldCheck?.issues ?? [],
  };
});
const count = (test: (job: any) => boolean) => jobs.filter(test).length;
const byLevel = (level: string) => {
  const list = jobs.filter((job: any) => job.level === level);
  const sizes = list.map((job: any) => job.words).sort((a: number, b: number) => a - b);
  return { jobs: list.length, overLevelCap: list.filter((job: any) => job.overLevelCap).length, wordsMin: sizes[0], wordsMedian: sizes[Math.floor(sizes.length / 2)], wordsMax: sizes.at(-1), outside: list.filter((job: any) => job.length !== "fits").map((job: any) => `${job.case}: ${job.chars}c ${job.length}`) };
};
out.listening = {
  jobs: jobs.length,
  length: { fits: count((job) => job.length === "fits"), remark: count((job) => job.length === "remark"), blocks: count((job) => job.length === "blocks"), B1: byLevel("B1"), B2: byLevel("B2") },
  voices: {
    demand: { exchange: count((job) => job.demand.demand === "exchange"), one: count((job) => job.demand.demand === "one"), unstated: count((job) => job.demand.demand === "unstated"), conflict: count((job) => job.demand.conflict) },
    fires: jobs.filter((job: any) => job.voicesFire).map((job: any) => `${job.case} voices=${job.voices} (${job.presentation}): ${job.input}`),
    conflicts: jobs.filter((job: any) => job.demand.conflict).map((job: any) => `${job.case}: ${job.input}`),
  },
  scene: {
    jobsAdjusted: count((job) => job.adjustments.length > 0),
    remarks: count((job) => job.remarks.length > 0),
    byJob: jobs.filter((job: any) => job.adjustments.length || job.remarks.length).map((job: any) => ({ case: job.case, presentation: job.presentation, adjustments: job.adjustments, remarks: job.remarks })),
  },
  emotion: {
    spokenFirings: jobs.reduce((sum: number, job: any) => sum + job.spokenFirings, 0),
    withEmotionClause: jobs.reduce((sum: number, job: any) => sum + job.emotionFirings, 0),
    emotionAlone: jobs.reduce((sum: number, job: any) => sum + job.emotionOnlyFirings, 0),
    callsSavedAtMost: jobs.filter((job: any) => job.emotionOnlyFirings).map((job: any) => `${job.case}: ${job.calls} → ${job.calls - job.emotionOnlyFirings}`),
    flatRemarksOnShipped: count((job) => job.flat > 0),
  },
};
out.oldNotes = jobs.flatMap((job: any) =>
  job.keysFalse.some((key: string) => key === "deliveryFit" || key === "levelFit")
    ? job.notes
        .filter((note: string) => !/^\s*(?:questions?\s*)?q\d/iu.test(note))
        .map((note: string) => ({ case: job.case, keys: job.keysFalse.filter((key: string) => key === "deliveryFit" || key === "levelFit"), chars: job.chars, length: job.length, voicesFire: job.voicesFire, adjustments: job.adjustments, remarks: job.remarks, note }))
    : [],
);
out.flaggedJobs = { deliveryFit: count((job) => job.keysFalse.includes("deliveryFit")), levelFit: count((job) => job.keysFalse.includes("levelFit")) };

// ---------- reading ----------
const reading = load(readingFile);
const cells = reading.results.map((row: any) => {
  const passages = row.exercise?.passages ?? [];
  const findings = readingLengthFindings(passages, row.cell.level, row.cell.passages);
  return { id: row.cell.id, level: row.cell.level, range: readingWordRange(row.cell.level, row.cell.passages), sizes: passages.map((passage: any) => words(passage.text)), blocks: findings.found.length, remarks: findings.remarks.map((remark) => remark.message) };
});
out.reading = {
  cells: cells.length,
  passages: cells.reduce((sum: number, cell: any) => sum + cell.sizes.length, 0),
  blocks: cells.filter((cell: any) => cell.blocks).map((cell: any) => cell.id),
  remarks: cells.filter((cell: any) => cell.remarks.length).map((cell: any) => `${cell.id}: ${cell.remarks.join(" ")}`),
  closest: cells.flatMap((cell: any) => cell.sizes.map((size: number) => ({ id: cell.id, size, range: `${cell.range.min}-${cell.range.max}`, margin: Math.min(size - cell.range.min, cell.range.max - size) }))).sort((a: any, b: any) => a.margin - b.margin).slice(0, 5),
};

// ---------- speaking ----------
const speaking = load(speakingFile);
const lines = speaking.results.flatMap((row: any) => (row.result?.exercise?.turns ?? []).filter((turn: any) => turn.partnerFrench).map((turn: any) => ({ cell: row.id, line: turn.partnerFrench, slip: examinerOutOfRole(turn.partnerFrench) })));
const interview = lines.filter((line: any) => line.cell.startsWith("tcf/task1"));
out.speaking = {
  cells: speaking.results.length,
  tcfTask1: {
    cells: 3,
    lines: interview.length,
    fires: interview.filter((line: any) => line.slip).map((line: any) => `${line.cell}: ${line.slip}`),
    cellsFiring: new Set(interview.filter((line: any) => line.slip).map((line: any) => line.cell)).size,
    rolesRewritten: speaking.results.filter((row: any) => row.id.startsWith("tcf/task1")).map((row: any) => row.result.exercise.partner.role),
  },
  otherPartnersWouldFire: { note: "the check doesn't run on these; how much staff talk it recognises", lines: lines.length - interview.length, fires: lines.filter((line: any) => !line.cell.startsWith("tcf/task1") && line.slip).length },
};

// ---------- writing ----------
out.writing = { cells: load(writingFile).results.length, note: "no check here applies: writing keeps 6.4's own length rule, and its French stays unchecked" };

if (outFile) writeFileSync(outFile, JSON.stringify(out, null, 2));
const { oldNotes: _notes, ...shown } = out;
console.log(JSON.stringify(shown, null, 1));
