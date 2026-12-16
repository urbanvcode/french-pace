// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { emptyQuery, filterLibrary, lessonStanding, resumeList } from "../src/lib/landing-library";
import type { LandingItem } from "../src/lib/server/skill-landing";

const facts = (over: Partial<Parameters<typeof lessonStanding>[0]> = {}) => ({
  analysisStatus: "ready",
  hasText: true,
  building: false,
  parts: [] as Array<{ part: string; status: string }>,
  ...over,
});

test("a lesson's standing on its landing: built, building, stopped, older", () => {
  // Older lessons have no build rows: pending means analysed on opening, so it is simply to do.
  assert.deepEqual(lessonStanding(facts({ analysisStatus: "pending" }), false), { status: "new", retry: false });
  assert.deepEqual(lessonStanding(facts({ analysisStatus: "partial" }), false), { status: "partial", retry: false });
  assert.deepEqual(lessonStanding(facts(), true), { status: "done", retry: false });
  // Running now.
  const running = facts({ building: true, parts: [{ part: "source", status: "done" }, { part: "questions", status: "pending" }] });
  assert.deepEqual(lessonStanding(running, false), { status: "preparing", retry: false });
  // Stopped before its questions, or with no text: it can't be studied.
  assert.deepEqual(
    lessonStanding(facts({ parts: [{ part: "source", status: "done" }, { part: "questions", status: "failed" }] }), false),
    { status: "failed", retry: true },
  );
  assert.deepEqual(lessonStanding(facts({ hasText: false, parts: [{ part: "source", status: "failed" }] }), false), {
    status: "failed",
    retry: true,
  });
  // Stopped later: ready in part, and still offered a retry, even once its quiz is done.
  const later = facts({ parts: [{ part: "source", status: "done" }, { part: "questions", status: "done" }, { part: "vocabulary", status: "pending" }] });
  assert.deepEqual(lessonStanding(later, false), { status: "partial", retry: true });
  assert.deepEqual(lessonStanding(later, true), { status: "done", retry: true });
  // Everything done, « too short » included.
  const whole = facts({ parts: [{ part: "source", status: "done" }, { part: "questions", status: "done" }, { part: "connectors", status: "too_short" }] });
  assert.deepEqual(lessonStanding(whole, false), { status: "new", retry: false });
});

const item = (id: string, over: Partial<LandingItem> = {}): LandingItem => ({
  id,
  title: id,
  href: `/${id}`,
  kind: "RFI",
  format: "lesson",
  level: "B1",
  detail: "",
  status: "new",
  createdAt: "2026-11-01T00:00:00.000Z",
  touchedAt: "2026-11-01T00:00:00.000Z",
  searchText: "",
  ...over,
});

test("what leads: a draft, then the newest not done; never one being prepared or stopped", () => {
  const items = [
    item("old", { createdAt: "2026-11-01T00:00:00.000Z" }),
    item("newest", { createdAt: "2026-11-09T00:00:00.000Z" }),
    item("stopped", { status: "failed", createdAt: "2026-11-10T00:00:00.000Z" }),
    item("running", { status: "preparing", createdAt: "2026-11-10T00:00:00.000Z" }),
    item("done", { status: "done", createdAt: "2026-11-10T00:00:00.000Z" }),
  ];
  assert.deepEqual(resumeList(items, 3).map((x) => x.id), ["newest", "old"]);
  assert.deepEqual(resumeList([...items, item("draft", { status: "started", touchedAt: "2026-11-02T00:00:00.000Z" })], 1)[0].id, "draft");
});

test("the scope filter keeps complete exams or series, never lessons", () => {
  const items = [item("lesson"), item("full", { format: "exam", scope: "full" }), item("series", { format: "exam", scope: "series" })];
  assert.deepEqual(filterLibrary(items, { ...emptyQuery, scope: "full" }).map((x) => x.id), ["full"]);
  assert.deepEqual(filterLibrary(items, { ...emptyQuery, scope: "series" }).map((x) => x.id), ["series"]);
});
