// Run from the project folder; see private/docs/overhaul/SWITCH.md for the environment it needs.
const repo = new URL("../../src/lib/", import.meta.url).href;
const { db } = await import(repo + "db.ts");
const { readExercise } = await import(repo + "schedule/read-exercise.ts");
// Writes one throwaway job into the database it is pointed at and deletes it again,
// so only ever point it at a copy.
const out: Record<string, unknown> = {};
const tryJson = (s: string) => { try { JSON.parse(s); return true; } catch { return false; } };
out.lessons = await db.lesson.count();
const lessons = await db.lesson.findMany();
out.lessonsWithJsonOk = lessons.filter((l: any) => Object.values(l).filter((v) => typeof v === "string" && /^[\[{]/.test(v as string)).every((v) => tryJson(v as string))).length;
const attempts = await db.scheduledActivityAttempt.findMany();
const reads: Record<string, number> = {};
for (const a of attempts) { const r = readExercise(a as any); const k = r.status === "readable" ? "readable" : "unreadable:" + r.reason; reads[k] = (reads[k] || 0) + 1; }
out.activityAttempts = { total: attempts.length, reads };
const sessions = await db.practiceSession.findMany({ select: { questionsJson: true } });
out.practiceSessions = { total: sessions.length, jsonOk: sessions.filter((s: any) => !s.questionsJson || tryJson(s.questionsJson)).length };
out.vocabulary = { total: await db.vocabularyItem.count(), withDue: await db.vocabularyItem.count({ where: { nextReviewAt: { not: null } } as any }).catch(() => "n/a") };
out.grammarLessons = await db.grammarLabLesson.count();
out.schedules = { schedules: await db.studySchedule.count(), days: await db.scheduleDay.count() };
out.streak = await db.studyStreak.count();
// job tables: write, read, cascade delete on the copy
const job = await db.generationJob.create({ data: { owner: "rehearsal", recipe: "t", provider: "x", deadlineAt: new Date(Date.now() + 1000), parts: { create: [{ key: "a", inputHash: "h" }] } }, include: { parts: true } });
out.jobWriteRead = { job: !!job.id, parts: job.parts.length, readBack: await db.generationPart.count({ where: { jobId: job.id } }) };
await db.generationJob.delete({ where: { id: job.id } });
out.jobAfterDelete = { jobs: await db.generationJob.count(), parts: await db.generationPart.count() };
// a new attempt row gets schemaVersion default
console.log(JSON.stringify(out, null, 1));
await db.$disconnect();
