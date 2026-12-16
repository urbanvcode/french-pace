// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";

// Chunk 7.1: the lesson creator's import path, through the real screen and the real route.
// No network: a pasted text needs none, and the private address is refused before any fetch.

// The creator's one field is covered by link-lesson-flow.spec.ts; this file keeps the import route's answers.
const lessonIds: string[] = [];
test.afterAll(async () => {
  await db.lesson.deleteMany({ where: { id: { in: lessonIds } } });
});

test("the import route keeps its answers: bad RFI and YouTube links are refused in words, text needs text", async ({ request }) => {
  const rfi = await request.post("/api/ingest", { data: { type: "rfi", url: "https://example.com/x" } });
  expect(rfi.status()).toBe(400);
  expect((await rfi.json()).error).toBe("Use an HTTPS RFI article or rfi.my link.");
  const youtube = await request.post("/api/ingest", { data: { type: "youtube", url: "http://www.youtube.com/watch?v=abcdefghijk" } });
  expect((await youtube.json()).error).toBe("Use an HTTPS YouTube link.");
  const empty = await request.post("/api/ingest", { data: { type: "text", rawText: "   " } });
  expect(empty.status()).toBe(400);
  expect((await empty.json()).error).toBe("Paste a French text to continue.");
  const ok = await request.post("/api/ingest", { data: { type: "text", title: "API 7.1", rawText: "Un.\n\nDeux.", level: "A2" } });
  expect(ok.status()).toBe(200);
  const { id } = await ok.json();
  lessonIds.push(id);
  expect(await db.sentence.count({ where: { lessonId: id } })).toBe(2);
});
