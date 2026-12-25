// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import base from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { jobEventsBetween, type JobEvent } from "../src/lib/job-events";
import type { JobListItem } from "../src/lib/job-list";
import {
  addJobEvents,
  allNotices,
  dismissNotices,
  jobNotice,
  markOneRead,
  markRead,
  noticeHandledId,
  unreadOf,
  withoutJob,
  type NoticeStore,
} from "../src/lib/notifications";
import { readFileSync } from "node:fs";
import { APP_MESSAGES, compareVersions, messagesFor } from "../src/lib/app-messages";
import appPackage from "../package.json";
import { groupRows, KIND_GAP_MS, SESSION_GAP_MS } from "../src/lib/row-groups";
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

test("an activity has one notification: its correction takes the place of « Activité prête »", () => {
  const href = "/flashcards?tab=activities&schedule=s&activity=a";
  const made = addJobEvents(EMPTY, [event("a", "ready", { href, subject: "vocabulary", about: "Vocabulaire", ready: "Activité prête" })]);
  assert.equal(made.jobs[0].line, "Vocabulaire · Activité prête");
  assert.equal(made.jobs[0].subject, "vocabulary");
  const marked = addJobEvents(made, [event("b", "ready", { href, subject: "vocabulary", about: "Vocabulaire", ready: "Correction prête" })]);
  assert.deepEqual(marked.jobs.map((notice) => notice.line), ["Vocabulaire · Correction prête"]);
  // Two different activities keep one each, and so do two results on one ordinary page.
  assert.equal(addJobEvents(made, [event("c", "ready", { href: href + "2" })]).jobs.length, 2);
  const lesson = addJobEvents(EMPTY, [event("d", "ready", { href: "/grammar" })]);
  assert.equal(addJobEvents(lesson, [event("e", "ready", { href: "/grammar" })]).jobs.length, 2);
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

test("the message of every version: the newest first, the updates between two releases too", () => {
  const told = (version: string, ...all: string[]) => messagesFor(version, all.map((one) => ({ version: one, date: "2026-12-25", title: one, en: one, changes: [] }))).map((one) => one.version);
  const all = ["1.2.3", "1.2.4+1", "1.2.4+2", "1.2.4+10", "1.2.4"];
  assert.deepEqual(told("1.2.4+10", ...all), ["1.2.4+10", "1.2.4+2", "1.2.4+1", "1.2.3"]);
  assert.deepEqual(told("1.2.4+2", ...all), ["1.2.4+2", "1.2.4+1", "1.2.3"], "nothing newer than this copy");
  assert.deepEqual(told("1.2.4", ...all), ["1.2.4", "1.2.3"], "the release speaks for the updates that led to it");
  assert.ok(compareVersions("1.2.4", "1.2.4+10") < 0);
});

test("this version has its message", () => {
  assert.ok(APP_MESSAGES.some((one) => one.version === appPackage.version), `Write what ${appPackage.version} brings in src/lib/app-messages.ts: the learner reads it in « Messages ».`);
});

test("messages are short plain French, each change with a drawing that exists", () => {
  const drawings = readFileSync("src/components/shelf/UpdateDrawing.tsx", "utf8");
  for (const one of APP_MESSAGES) {
    assert.match(one.version, /^\d+\.\d+\.\d+(\+\d+)?$/);
    assert.ok(one.changes.length > 0 && one.changes.length <= 5, one.version);
    for (const change of one.changes) {
      assert.match(drawings, new RegExp(`^  ${change.drawing}: `, "m"), change.drawing);
      assert.ok(change.title.length <= 30 && change.text.length <= 100, change.title);
      assert.equal(change.points.length, 3, change.title);
      assert.ok(change.en.title.length <= 30 && change.en.text.length <= 100, change.en.title);
      assert.equal(change.en.points.length, 3, change.en.title);
      for (const line of [change.title, change.text, change.more, ...change.points.flat()]) assert.doesNotMatch(line, /\b(api|lottie|commit|branch|token|spec|bug|css|flag|fix|job|queue|the|internal|prisma|recipe)\b/i, line);
    }
  }
});

test("dealing with the small notice reads its notification, and only that one", () => {
  const store = addJobEvents(EMPTY, [event("a", "ready"), event("b", "ready")]);
  const id = noticeHandledId({ id: "a", kind: "ready", retried: false });
  const read = markOneRead(store, id);
  assert.deepEqual(unreadOf(allNotices(read, []), read.read).map((notice) => notice.job!.id), ["b"]);
  assert.equal(markOneRead(read, id), read);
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
    await saveLearnerProfile({ name: "Aïcha", picture: "data:image/jpeg;base64,AAAA", art: "gouache-renard-echarpe", backdrop: null });
    assert.deepEqual(await savedLearnerProfile(), { name: "Aïcha", picture: "data:image/jpeg;base64,AAAA", art: "gouache-renard-echarpe", backdrop: null });
    for (const picture of ["https://example.com/a.png", "data:image/svg+xml;base64,AAAA", "javascript:alert(1)"])
      assert.equal(learnerProfileSchema.safeParse({ name: "", picture }).success, false, picture);
  } finally {
    await saveLearnerProfile(before);
  }
});

test("dismissing takes notices off the bell only: a job's, a day's, and all at once", () => {
  const store = addJobEvents(EMPTY, [event("a", "ready"), event("b", "failed")]);
  const server = [{ id: "plan:2026-11-11", kind: "plan" as const, title: "Votre plan", line: "6 activités" }];
  const listed = allNotices(store, server);
  assert.equal(listed.length, 3);
  const one = dismissNotices(store, [listed.find((notice) => notice.job?.id === "a")!], server);
  assert.deepEqual(allNotices(one, server).map((notice) => notice.id), ["job:b:failed", "plan:2026-11-11"]);
  const day = dismissNotices(one, [listed.find((notice) => notice.kind === "plan")!], server);
  assert.deepEqual(allNotices(day, server).map((notice) => notice.id), ["job:b:failed"]);
  // A day's notice that is no longer listed is forgotten, so the list stays short.
  assert.deepEqual(dismissNotices(day, [], []).dismissed, []);
  const all = dismissNotices(store, listed, server);
  assert.deepEqual(allNotices(all, server), []);
});

test("rows fold by kind across other kinds, or by work session, and never across a day or a long gap", () => {
  const at = new Date(2026, 10, 11, 6, 30).getTime();
  const minute = 60_000;
  // Newest first, two kinds alternating, then a long gap, then a row of yesterday.
  const rows = [
    { id: "1", kind: "Correction", at },
    { id: "2", kind: "Relecture", at: at - minute },
    { id: "3", kind: "Correction", at: at - 2 * minute },
    { id: "4", kind: "Relecture", at: at - 3 * minute },
    { id: "5", kind: "Correction", at: at - 3 * minute - KIND_GAP_MS - minute },
    { id: "6", kind: "Correction", at: at - 7 * 60 * minute },
    { id: "7", kind: "Plan" },
  ];
  const rule = { keyOf: (row: (typeof rows)[number]) => row.id, kindOf: (row: (typeof rows)[number]) => row.kind, timeOf: (row: (typeof rows)[number]) => row.at };
  const byKind = groupRows(rows, { mode: "kind", ...rule }).map((group) => group.items.map((row) => row.id));
  assert.deepEqual(byKind, [["1", "3"], ["2", "4"], ["5"], ["6"], ["7"]]);
  const bySession = groupRows(rows, { mode: "session", ...rule }).map((group) => group.items.map((row) => row.id));
  assert.deepEqual(bySession, [["1", "2", "3", "4"], ["5"], ["6"], ["7"]]);
  assert.ok(SESSION_GAP_MS < KIND_GAP_MS);
});

test("a row a little out of order still joins its group", () => {
  const at = new Date(2026, 10, 11, 12).getTime();
  const rows = [at - 60_000, at, at - 120_000].map((time, index) => ({ id: String(index), at: time }));
  const groups = groupRows(rows, { mode: "kind", keyOf: (row) => row.id, kindOf: () => "x", timeOf: (row) => row.at });
  assert.equal(groups.length, 1);
  assert.deepEqual([groups[0].from, groups[0].to], [at - 120_000, at]);
});
