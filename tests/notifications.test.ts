import base from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { jobEventsBetween, type JobEvent } from "../src/lib/job-events";
import type { JobListItem } from "../src/lib/job-list";
import {
  addJobEvents,
  allNotices,
  jobNotice,
  latestUpdate,
  markRead,
  unreadOf,
  withoutJob,
  type NoticeStore,
} from "../src/lib/notifications";
import { addDays, localDate } from "../src/lib/schedule/planner";
import { loadServerNotices } from "../src/lib/server/notifications";
import { learnerProfileSchema, savedLearnerProfile, saveLearnerProfile } from "../src/lib/server/learner-profile";

const test = (name: string, run: () => Promise<void> | void) => base(name, { concurrency: false }, run);
const EMPTY: NoticeStore = { read: [], jobs: [], known: null };

const event = (id: string, kind: JobEvent["kind"], extra: Partial<JobEvent> = {}): JobEvent => ({
  id,
  kind,
  title: "Le subjonctif",
  target: "ai",
  status: kind === "ready" ? "completed" : "failed",
  at: 1,
  elapsedMs: 60_000,
  ...extra,
});

test("the same rule as the small notice: a job over 15 s or any failure", () => {
  const short = addJobEvents(EMPTY, [event("a", "ready", { elapsedMs: 2_000 })]);
  assert.equal(short.jobs.length, 0);
  assert.equal(addJobEvents(EMPTY, [event("a", "ready", { elapsedMs: 16_000 })]).jobs.length, 1);
  assert.equal(addJobEvents(EMPTY, [event("a", "failed", { elapsedMs: 2_000 })]).jobs.length, 1);
});

test("a job has one notification: after a Retry it says only the latest, and as new", () => {
  const failed = addJobEvents(EMPTY, [event("a", "failed", { error: "boom" })]);
  const read = markRead(failed, allNotices(failed, []));
  assert.equal(unreadOf(allNotices(read, []), read.read).length, 0);
  const ready = addJobEvents(read, [event("a", "ready", { href: "/grammar" })]);
  assert.deepEqual(ready.jobs.map((notice) => notice.kind), ["ready"]);
  assert.equal(unreadOf(allNotices(ready, []), ready.read).length, 1);
  assert.equal(withoutJob(ready, "a").jobs.length, 0);
});

test("a failure reads plainly, never the provider's own words", () => {
  const notice = jobNotice(event("a", "failed", { error: '{"error":"HTTP 500 Gemini"}' }));
  assert.match(notice.title, /n’a pas abouti/);
  assert.doesNotMatch(notice.line, /Gemini|HTTP/);
});

test("what ended while away is announced from the saved list, and only once", () => {
  const item = (status: string): JobListItem => ({ id: "a", target: "ai", title: "T", status, startedAt: 1, endedAt: 60_000 });
  const first = jobEventsBetween(null, [item("running")], 100);
  assert.equal(first.events.length, 0);
  const saved = new Map([...first.known]);
  const back = jobEventsBetween(saved, [item("completed")], 100);
  assert.deepEqual(back.events.map((one) => one.kind), ["ready"]);
  assert.equal(jobEventsBetween(back.known, [item("completed")], 100).events.length, 0);
});

test("the newest update a learner would care about, with internal lines left out", () => {
  const log = `# Changelog\n\n## 1.2.3+4 — 2026-11-07\n\n- Internal: tests.\n\n## 1.2.3+3 — 2026-11-07\n\n- Internal: more.\n- A new button.\n- Another.\n\n## 1.2.3+2 — 2026-11-06\n\n- Older.\n`;
  assert.deepEqual(latestUpdate(log), { version: "1.2.3+3", bullets: ["A new button.", "Another."] });
  assert.equal(latestUpdate("# Changelog\n\n## 1.0.0\n\n- Internal: only.\n"), null);
  assert.equal(latestUpdate(""), null);
});

test("the plan, a missed day, words due and the update, from real rows", async () => {
  const today = localDate();
  const activity = (id: string, checked = false) => ({ id, title: id, minutes: 10, checked });
  const active = await db.studySchedule.findMany({ where: { active: true }, select: { id: true } });
  await db.studySchedule.updateMany({ data: { active: false } });
  const word = `mot-${randomUUID()}`;
  const plan = await db.studySchedule.create({
    data: {
      title: `Plan ${randomUUID()}`,
      track: "learning",
        currentLevel: "A2",
        targetLevel: "B1",
        planMode: "pace",
        hoursPerDay: 1,
        startDate: addDays(today, -6),
        endDate: addDays(today, 6),
        profileJson: "{}",
        summaryJson: "{}",
        active: true,
      createdAt: new Date(`${addDays(today, -6)}T12:00:00`),
      days: {
        create: [
          { dateKey: today, weekNumber: 1, dayLabel: "Auj.", totalMinutes: 20, isRestDay: false, activitiesJson: JSON.stringify([activity("a"), activity("b", true)]) },
          { dateKey: addDays(today, -1), weekNumber: 1, dayLabel: "Hier", totalMinutes: 20, isRestDay: false, activitiesJson: JSON.stringify([activity("c")]) },
          { dateKey: addDays(today, -2), weekNumber: 1, dayLabel: "Fini", totalMinutes: 20, isRestDay: false, completed: true, activitiesJson: JSON.stringify([activity("d")]) },
          { dateKey: addDays(today, -3), weekNumber: 1, dayLabel: "Pause", totalMinutes: 0, isRestDay: true, activitiesJson: "[]" },
          { dateKey: addDays(today, -4), weekNumber: 1, dayLabel: "Coché", totalMinutes: 10, isRestDay: false, activitiesJson: JSON.stringify([activity("e", true)]) },
        ],
      },
    },
  });
  await db.vocabularyItem.create({
    data: { french: word, english: "w", saved: true, nextReviewDate: new Date(Date.now() - 1000) },
  });
  try {
    const notices = await loadServerNotices();
    const of = (kind: string) => notices.find((notice) => notice.kind === kind);
    assert.equal(of("plan")?.id, `plan:${today}`);
    assert.match(of("plan")!.title, /^1 activité à faire/);
    assert.equal(of("plan")?.href, "/schedule");
    // Only yesterday counts: done, resting and fully ticked days ask for nothing.
    assert.equal(of("missed")?.id, `missed:${addDays(today, -1)}`);
    assert.match(of("missed")!.title, /^Un jour/);
    assert.match(of("review")!.title, /mots? à revoir/);
    assert.equal(of("review")?.href, "/flashcards?mode=vocabulary");
    assert.match(of("update")!.id, /^update:\d/);
    assert.ok(of("update")!.details!.length > 0);

    // A plan made today asks nothing of the days before it.
    await db.studySchedule.update({ where: { id: plan.id }, data: { createdAt: new Date() } });
    assert.equal((await loadServerNotices()).some((notice) => notice.kind === "missed"), false);
  } finally {
    await db.vocabularyItem.deleteMany({ where: { french: word } });
    await db.studySchedule.delete({ where: { id: plan.id } });
    await db.studySchedule.updateMany({ where: { id: { in: active.map((row) => row.id) } }, data: { active: true } });
  }
});

test("the profile is kept and only a real picture is accepted", async () => {
  const before = await savedLearnerProfile();
  try {
    await saveLearnerProfile({ name: "Aïcha", picture: "data:image/jpeg;base64,AAAA" });
    assert.deepEqual(await savedLearnerProfile(), { name: "Aïcha", picture: "data:image/jpeg;base64,AAAA" });
    for (const picture of ["https://example.com/a.png", "data:image/svg+xml;base64,AAAA", "javascript:alert(1)"])
      assert.equal(learnerProfileSchema.safeParse({ name: "", picture }).success, false, picture);
  } finally {
    await saveLearnerProfile(before);
  }
});
