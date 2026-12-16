// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { copyFile, mkdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { saveAnalysis } from "@/lib/lessons";
import { appPath, dataPath } from "@/lib/runtime-paths";
import { sampleAnalysis, sampleText, sampleTitle } from "@/lib/sample";
import { localDate, type Activity } from "@/lib/schedule/planner";

/**
 * The offline starter pack: finished, checked content a new learner can open with no AI
 * connected. `scripts/starter/build_pack.py` writes `starter/pack.json` and `starter/audio/`;
 * this installs them. Installing twice adds nothing; removing takes away only the pack's own rows
 * and files, and keeps whatever the learner did elsewhere.
 */
export const STARTER_SCHEDULE_ID = "starter-pack";
const SAMPLE_LESSON_ID = "sample-city";

type Row = Record<string, unknown> & { id: string };
type Pack = {
  format: "frenchpace-starter-v1";
  schedule: { id: string; title: string; minutes: number };
  activities: Activity[];
  tables: {
    ScheduledActivityAttempt: Row[];
    PracticeSession: Row[];
    WritingPrompt: Row[];
    GrammarLabLesson: Row[];
    GrammarLabRevision: Row[];
    Lesson: Row[];
    DailyConversation: Row[];
  };
  files: string[];
  sampleLesson: boolean;
};

async function readPack(): Promise<Pack | null> {
  try {
    const pack = JSON.parse(await readFile(appPath("starter", "pack.json"), "utf8")) as Pack;
    return pack.format === "frenchpace-starter-v1" ? pack : null;
  } catch {
    return null;
  }
}

export async function starterPackState() {
  const pack = await readPack();
  const installed = !!(await db.studySchedule.findUnique({
    where: { id: STARTER_SCHEDULE_ID },
    select: { id: true },
  }));
  return {
    available: !!pack,
    installed,
    activities: pack?.activities.length ?? 0,
    premiumVoice: pack?.activities.filter((item) => item.premiumVoice).length ?? 0,
  };
}

/** True when the learner has nothing of their own yet: the first run of a new install. */
export async function isEmptyLibrary() {
  const [schedules, lessons, attempts] = await Promise.all([
    db.studySchedule.count(),
    db.lesson.count({ where: { id: { not: SAMPLE_LESSON_ID } } }),
    db.scheduledActivityAttempt.count(),
  ]);
  return schedules + lessons + attempts === 0;
}

const exists = (file: string) =>
  stat(file).then(
    () => true,
    () => false,
  );

/** Adds the pack. Rows already there (by id) are left as they are. */
export async function installStarterPack() {
  const pack = await readPack();
  if (!pack) throw new Error("Le pack de démo n’est pas inclus dans cette copie.");
  const today = localDate();
  const t = pack.tables;
  const has = async (
    find: (id: string) => Promise<unknown>,
    id: string,
  ) => !!(await find(id));

  await db.$transaction(async (tx) => {
    for (const row of t.WritingPrompt)
      if (!(await has((id) => tx.writingPrompt.findUnique({ where: { id } }), row.id)))
        await tx.writingPrompt.create({ data: row as never });
    for (const row of t.Lesson)
      if (!(await has((id) => tx.lesson.findUnique({ where: { id } }), row.id)))
        await tx.lesson.create({ data: row as never });
    for (const row of t.PracticeSession)
      if (!(await has((id) => tx.practiceSession.findUnique({ where: { id } }), row.id)))
        await tx.practiceSession.create({ data: row as never });
    for (const row of t.GrammarLabLesson) {
      if (await has((id) => tx.grammarLabLesson.findUnique({ where: { id } }), row.id)) continue;
      const { activeRevisionId, ...lesson } = row;
      await tx.grammarLabLesson.create({ data: lesson as never });
      for (const revision of t.GrammarLabRevision.filter((r) => r.lessonId === row.id))
        await tx.grammarLabRevision.create({ data: revision as never });
      await tx.grammarLabLesson.update({
        where: { id: row.id },
        data: { activeRevisionId: activeRevisionId as string },
      });
    }
    for (const row of t.DailyConversation)
      if (!(await has((id) => tx.dailyConversation.findUnique({ where: { id } }), row.id)))
        await tx.dailyConversation.create({ data: row as never });

    await tx.studySchedule.upsert({
      where: { id: STARTER_SCHEDULE_ID },
      update: {},
      create: {
        id: STARTER_SCHEDULE_ID,
        title: pack.schedule.title,
        track: "on_demand",
        active: false,
        currentLevel: "B1",
        targetLevel: "B1",
        planMode: "pace",
        hoursPerDay: 0,
        startDate: today,
        endDate: today,
        profileJson: JSON.stringify({ onDemand: true, starter: true }),
        summaryJson: "{}",
      },
    });
    const day = await tx.scheduleDay.findFirst({ where: { scheduleId: STARTER_SCHEDULE_ID } });
    if (!day)
      await tx.scheduleDay.create({
        data: {
          scheduleId: STARTER_SCHEDULE_ID,
          dateKey: today,
          weekNumber: 1,
          dayLabel: pack.schedule.title,
          totalMinutes: pack.schedule.minutes,
          activitiesJson: JSON.stringify(pack.activities),
        },
      });
    for (const row of t.ScheduledActivityAttempt)
      if (!(await has((id) => tx.scheduledActivityAttempt.findUnique({ where: { id } }), row.id)))
        await tx.scheduledActivityAttempt.create({ data: row as never });
  });

  // Premium recordings: copied beside the learner's own audio, never over a file already there.
  for (const file of pack.files) {
    const target = dataPath(...file.split("/"));
    if (await exists(target)) continue;
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(appPath("starter", "audio", ...file.split("/")), target);
  }

  if (pack.sampleLesson && !(await db.lesson.findUnique({ where: { id: SAMPLE_LESSON_ID } }))) {
    await db.lesson.create({
      data: {
        id: SAMPLE_LESSON_ID,
        title: sampleTitle,
        rawText: sampleText,
        sourceType: "text",
        cefrLevel: "B1",
        tagsJson: JSON.stringify(["Démo"]),
      },
    });
    await saveAnalysis(SAMPLE_LESSON_ID, sampleAnalysis);
  }
  return starterPackState();
}

/** Takes the pack away: its activities (with any answers given in them), lessons and recordings. */
export async function removeStarterPack() {
  const pack = await readPack();
  if (!pack) return starterPackState();
  const t = pack.tables;
  const ids = (rows: Row[]) => rows.map((row) => row.id);
  await db.$transaction(async (tx) => {
    await tx.scheduledActivityAttempt.deleteMany({ where: { scheduleId: STARTER_SCHEDULE_ID } });
    await tx.studySchedule.deleteMany({ where: { id: STARTER_SCHEDULE_ID } });
    await tx.practiceAnswer.deleteMany({ where: { sessionId: { in: ids(t.PracticeSession) } } });
    await tx.practiceSession.deleteMany({ where: { id: { in: ids(t.PracticeSession) } } });
    await tx.writingPrompt.deleteMany({ where: { id: { in: ids(t.WritingPrompt) } } });
    await tx.lesson.deleteMany({ where: { id: { in: ids(t.Lesson) } } });
    await tx.grammarLabLesson.deleteMany({ where: { id: { in: ids(t.GrammarLabLesson) } } });
    await tx.dailyConversation.deleteMany({ where: { id: { in: ids(t.DailyConversation) } } });
  });
  for (const file of pack.files)
    await rm(dataPath(...file.split("/")), { force: true });
  return starterPackState();
}
