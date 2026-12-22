// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { db } from "@/lib/db";
import { audioDir } from "@/lib/ingestion/audio-uploader";
import { labBackupTables, upgradeLabBackup } from "@/lib/grammar-lab/backup";
import { dataPath } from "@/lib/runtime-paths";
import { DECK_MOVES } from "@/lib/deck-move";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const tables = ["lesson","sentence","vocabularyItem","lessonConnector","quizQuestion","writingPrompt","grammarLesson","grammarExerciseSet","dailyConversation","dailyConversationAttempt","writingSubmission","speakingPrompt","speakingSubmission","quizAttempt","reviewLog","dailyWordSet","vocabularyPack","practiceSession","practiceAnswer","vocabularyEssentialProgress","studySchedule","scheduleDay","studyStreak","writingDraft","writingAssistVersion","writingAIRequest","textAnalysis","textAnalysisChunk","scheduledActivityAttempt","scheduledActivityResource","tutorConversation","tutorMessage","tutorNote","weakPoint","revancheSession","atelierPlay", ...labBackupTables] as const;
const prefsSchema = z.object({
  "frenchprep:appearance": z.string().max(1000).optional(),
  "frenchprep:learning-preferences": z.string().max(1000).optional(),
  "frenchprep:settings-language": z.enum(["fr","en"]).optional(),
  "frenchprep_audio_settings": z.string().max(5000).optional(),
  "frenchprep_asr_settings": z.string().max(3000).optional(),
}).strict();
const appearancePreference = z.object({ theme: z.enum(["light","dark","system"]).optional(), accent: z.enum(["green","blue","violet","terracotta"]).optional(), frost: z.number().min(0).max(1).optional(), pageGlass: z.boolean().optional(), liquidBend: z.boolean().optional(), washStrength: z.number().min(0).max(1).optional(), shelfSide: z.enum(["left","center","right"]).optional(), iconLook: z.enum(["white","tinted"]).optional(), deckMove: z.enum(DECK_MOVES).optional() }).strict();
const learningPreference = z.object({ textSize:z.enum(["default","large","largest"]).optional(), reducedMotion:z.boolean().optional(), defaultLevel:z.enum(["A1","A2","B1","B2","C1","C2"]).optional(), translationHints:z.boolean().optional(), audioAutoplay:z.boolean().optional() }).strict();
const audioPreference = z.object({ engine:z.enum(["chatterbox","kokoro","piper","edge","google","qwen-0.6b","qwen-1.7b"]).optional(), voice:z.string().max(100).optional(), speed:z.number().min(.5).max(2).optional(), device:z.enum(["auto","gpu","cpu"]).optional(), exaggeration:z.number().min(0).max(1).optional(), cfgWeight:z.number().min(0).max(1).optional(), showFloatingStatus:z.boolean().optional(), showModelBadge:z.boolean().optional(), karaokeEnabled:z.boolean().optional() }).strict();
const asrPreference = z.object({ engine:z.enum(["nemotron","whisper","browser"]).optional(), model:z.string().max(200).optional(), locale:z.enum(["fr-FR","fr-CA","auto"]).optional(), latencyMode:z.enum(["realtime","balanced","accurate"]).optional(), punctuation:z.boolean().optional(), device:z.enum(["auto","gpu","cpu"]).optional() }).strict();
const envelopeSchema = z.object({ format: z.literal("frenchprep-portable-backup"), version: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]), createdAt: z.string().datetime(), database: z.record(z.string(), z.array(z.unknown())), media: z.array(z.object({ name: z.string(), contentType: z.string().optional(), data: z.string() })), preferences: prefsSchema }).strict();

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body) return Response.json({ error: "Invalid backup archive." }, { status: 400 });
  const parsed = envelopeSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "This backup is invalid or uses an unsupported version. No data was changed." }, { status: 400 });
  const archive = parsed.data;
  upgradeLabBackup(archive.version, archive.database);
  // Archives made before La Revanche don't have its tables.
  for (const name of ["weakPoint", "revancheSession", "atelierPlay"]) archive.database[name] ??= [];
  if (archive.version < 6) for (const name of ["tutorConversation", "tutorMessage", "tutorNote"]) archive.database[name] = [];
  if (archive.version < 4) for (const name of ["scheduledActivityAttempt", "scheduledActivityResource"]) archive.database[name] = [];
  if (archive.version < 3) for (const name of ["textAnalysis", "textAnalysisChunk"]) archive.database[name] = [];
  if (archive.version === 1) for (const name of ["writingDraft", "writingAssistVersion", "writingAIRequest"]) archive.database[name] = [];
  if (Object.keys(archive.database).length !== tables.length || tables.some((name) => !Array.isArray(archive.database[name]))) return Response.json({ error: "The archive is incomplete. No data was changed." }, { status: 400 });
  const tableAllowlist = new Set<string>(tables);
  if (Object.keys(archive.database).some((name) => !tableAllowlist.has(name))) return Response.json({ error: "The archive contains unsupported data. No data was changed." }, { status: 400 });

  let mediaBytes = 0;
  const media: { name: string; bytes: Buffer }[] = [];
  try {
    for (const file of archive.media) {
      if (!/^[a-f0-9-]{20,50}\.(mp3|wav|m4a|webm|ogg)$/i.test(file.name) || file.data.length > 36_000_000) throw new Error("Invalid media entry.");
      const bytes = Buffer.from(file.data, "base64");
      if (!bytes.length || bytes.toString("base64") !== file.data) throw new Error("Invalid media encoding.");
      mediaBytes += bytes.length;
      if (mediaBytes > 90 * 1024 * 1024) throw new Error("The archive media is too large.");
      media.push({ name: file.name, bytes });
    }
    for (const [key, value] of Object.entries(archive.preferences)) if (typeof value === "string") {
      if (key === "frenchprep:settings-language") continue;
      const json = JSON.parse(value);
      const valid = key === "frenchprep:appearance" ? appearancePreference.safeParse(json).success : key === "frenchprep:learning-preferences" ? learningPreference.safeParse(json).success : key === "frenchprep_audio_settings" ? audioPreference.safeParse(json).success : asrPreference.safeParse(json).success;
      if (!valid) throw new Error("The archive contains invalid preferences.");
    }
    for (const name of tables) {
      if (archive.database[name].length > 200_000) throw new Error("The archive contains too many records.");
      for (const row of archive.database[name]) if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("The archive contains an invalid record.");
    }
  } catch (error) { return Response.json({ error: `${error instanceof Error ? error.message : "Invalid archive"} No data was changed.` }, { status: 400 }); }

  const delegates: Record<string, string> = { weakPoint:"weakPoint",revancheSession:"revancheSession",atelierPlay:"atelierPlay",tutorConversation:"tutorConversation",tutorMessage:"tutorMessage",tutorNote:"tutorNote",lesson:"lesson",sentence:"sentence",vocabularyItem:"vocabularyItem",lessonConnector:"lessonConnector",quizQuestion:"quizQuestion",writingPrompt:"writingPrompt",grammarLesson:"grammarLesson",grammarExerciseSet:"grammarExerciseSet",dailyConversation:"dailyConversation",dailyConversationAttempt:"dailyConversationAttempt",writingSubmission:"writingSubmission",speakingPrompt:"speakingPrompt",speakingSubmission:"speakingSubmission",quizAttempt:"quizAttempt",reviewLog:"reviewLog",dailyWordSet:"dailyWordSet",vocabularyPack:"vocabularyPack",practiceSession:"practiceSession",practiceAnswer:"practiceAnswer",vocabularyEssentialProgress:"vocabularyEssentialProgress",studySchedule:"studySchedule",scheduleDay:"scheduleDay",studyStreak:"studyStreak",writingDraft:"writingDraft",writingAssistVersion:"writingAssistVersion",writingAIRequest:"writingAIRequest",textAnalysis:"textAnalysis",textAnalysisChunk:"textAnalysisChunk",scheduledActivityAttempt:"scheduledActivityAttempt",scheduledActivityResource:"scheduledActivityResource" };
  const deleteOrder = ["weakPoint","revancheSession","atelierPlay","tutorNote","tutorMessage","tutorConversation","scheduledActivityAttempt","scheduledActivityResource","textAnalysisChunk","textAnalysis","writingDraft","writingAssistVersion","writingAIRequest","practiceAnswer","practiceSession","quizAttempt","reviewLog","dailyConversationAttempt","writingSubmission","speakingSubmission","scheduleDay","studyStreak","vocabularyEssentialProgress","grammarExerciseSet","grammarLesson","speakingPrompt","writingPrompt","dailyConversation","quizQuestion","lessonConnector","sentence","vocabularyPack","dailyWordSet","vocabularyItem","lesson","studySchedule"];
  const insertOrder = ["textAnalysis","textAnalysisChunk","lesson","sentence","vocabularyItem","lessonConnector","quizQuestion","writingPrompt","speakingPrompt","grammarLesson","grammarExerciseSet","dailyConversation","dailyConversationAttempt","writingSubmission","speakingSubmission","quizAttempt","reviewLog","dailyWordSet","vocabularyPack","practiceSession","practiceAnswer","vocabularyEssentialProgress","studySchedule","scheduleDay","studyStreak","writingDraft","writingAssistVersion","writingAIRequest","scheduledActivityAttempt","scheduledActivityResource","tutorConversation","tutorMessage","tutorNote","weakPoint","revancheSession","atelierPlay"];

  const stageDir = dataPath(`.audio-restore-${randomUUID()}`);
  const priorDir = dataPath(`.audio-prior-${randomUUID()}`);
  const movedPriorNames: string[] = [];
  const installedNames: string[] = [];
  try {
    await mkdir(stageDir, { recursive: true });
    for (const file of media) await writeFile(path.join(stageDir, file.name), file.bytes, { flag: "wx" });
    await mkdir(path.dirname(audioDir), { recursive: true });
    await mkdir(audioDir, { recursive: true }); await mkdir(priorDir, { recursive: true });
    const oldManaged = (await readdir(audioDir)).filter((name) => /^[a-f0-9-]{20,50}\.(mp3|wav|m4a|webm|ogg)$/i.test(name));
    for (const name of oldManaged) { await rename(path.join(audioDir,name),path.join(priorDir,name)); movedPriorNames.push(name); }
    for (const file of media) { await rename(path.join(stageDir,file.name),path.join(audioDir,file.name)); installedNames.push(file.name); }
    await db.$transaction(async (tx: any) => {
      for (const name of [...labBackupTables].reverse()) await tx[name].deleteMany();
      for (const name of deleteOrder) await tx[delegates[name]].deleteMany();
      for (const name of insertOrder) {
        const rows = archive.database[name] as Record<string, unknown>[];
        if (rows.length) await tx[delegates[name]].createMany({ data: rows });
      }
      for (const name of labBackupTables) if (archive.database[name].length) await tx[name].createMany({data:archive.database[name]});
    }, { timeout: 120_000 });
    await rm(priorDir, { recursive: true, force: true }).catch(() => {});
    await rm(stageDir, { recursive: true, force: true }).catch(() => {});
    return Response.json({ ok: true, preferences: archive.preferences });
  } catch (error) {
    for (const name of installedNames) await rm(path.join(audioDir,name),{force:true}).catch(()=>{});
    for (const name of movedPriorNames) { try { await rename(path.join(priorDir,name),path.join(audioDir,name)); } catch {} }
    await rm(priorDir, { recursive: true, force: true }).catch(() => {});
    await rm(stageDir, { recursive: true, force: true }).catch(() => {});
    return Response.json({ error: error instanceof Error ? error.message : "Restore failed." }, { status: 400 });
  }
}

export async function GET() {
  try {
    const client = db as any;
    const database: Record<string, unknown[]> = {};
    for (const table of tables) database[table] = await client[table].findMany();
    const media: { name: string; contentType: string; data: string }[] = [];
    try {
      for (const name of await readdir(audioDir)) {
        if (!/^[a-f0-9-]{20,50}\.(mp3|wav|m4a|webm|ogg)$/i.test(name)) continue;
        const fullPath = path.join(audioDir, name); const info = await stat(fullPath); if (!info.isFile()) continue;
        media.push({ name, contentType: name.endsWith(".wav") ? "audio/wav" : name.endsWith(".mp3") ? "audio/mpeg" : "application/octet-stream", data: (await readFile(fullPath)).toString("base64") });
      }
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    return Response.json({ format: "frenchprep-portable-backup", version: 6, createdAt: new Date().toISOString(), database, media, preferences: {} }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Could not create backup." }, { status: 500 }); }
}
