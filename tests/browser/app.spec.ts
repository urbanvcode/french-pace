// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { sampleText, sampleAnalysis } from "../../src/lib/sample";
import { db } from "../../src/lib/db";
import { unlink } from "node:fs/promises";
import { dataPath } from "../../src/lib/runtime-paths";
const created: string[] = [];
test("audio uploads validate format and support playback byte ranges", async ({
  request,
}) => {
  const bad = await request.post("/api/ingest", {
    multipart: {
      audio: {
        name: "fake.mp3",
        mimeType: "audio/mpeg",
        buffer: Buffer.from("not audio"),
      },
    },
  });
  expect(bad.status()).toBe(400);
  const wav = Buffer.alloc(16044);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVE", 8);
  wav.write("fmt ", 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(16000, 40);
  const response = await request.post("/api/ingest", {
    multipart: {
      title: "Audio route test",
      rawText: "Bonjour.",
      level: "A1",
      audio: { name: "test.wav", mimeType: "audio/wav", buffer: wav },
    },
  });
  expect(response.status()).toBe(200);
  const { id } = await response.json();
  created.push(id);
  const lesson = await db.lesson.findUniqueOrThrow({ where: { id } });
  const url = lesson.audioUrl!;
  try {
    const range = await request.get(url, { headers: { Range: "bytes=0-43" } });
    expect(range.status()).toBe(206);
    expect((await range.body()).length).toBe(44);
    expect(range.headers()["content-type"]).toBe("audio/wav");
    const invalid = await request.get(url, {
      headers: { Range: "bytes=20000-30000" },
    });
    expect(invalid.status()).toBe(416);
  } finally {
    await unlink(dataPath("audio", url.split("/").pop()!));
  }
});
test.afterAll(async () => {
  for (const id of created) {
    await db.quizAttempt.deleteMany({ where: { lessonId: id } });
    const cards = await db.vocabularyItem.findMany({
      where: { lessonId: id },
      select: { id: true },
    });
    await db.reviewLog.deleteMany({
      where: { vocabularyId: { in: cards.map((c) => c.id) } },
    });
    await db.vocabularyItem.deleteMany({ where: { lessonId: id } });
    await db.lesson.delete({ where: { id } }).catch(() => {});
  }
  await db.$disconnect();
});
test("imported lesson keeps a validated analysis, quiz and saved vocabulary", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const ingest = await request.post("/api/ingest", {
    data: { type: "text", title: "Integration test lesson", rawText: sampleText, level: "B1" },
  });
  expect(ingest.status()).toBe(200);
  const { id } = await ingest.json();
  created.push(id);
  // Analysis is generated automatically; the stored response stands in for the provider.
  const broken = await request.post("/api/analyze", {
    data: { lessonId: id, response: "{broken}" },
  });
  expect(broken.ok()).toBe(false);
  const analysed = await request.post("/api/analyze", {
    data: { lessonId: id, response: JSON.stringify(sampleAnalysis) },
  });
  expect(analysed.ok(), await analysed.text()).toBe(true);
  // Saving a word asks for its full card automatically; stand in for that AI step.
  const enriched: string[] = [];
  await page.route("**/api/vocabulary/enrich", (route) => {
    enriched.push(route.request().postDataJSON().id);
    return route.fulfill({ json: { reused: true } });
  });
  await page.goto(`/study/${id}`);
  await expect(page.getByText("la gratuité").first()).toBeVisible();
  await expect(
    page.locator('[data-lesson-quiz] [role="radio"]').filter({ hasText: "Faciliter l’accès au centre-ville" }),
  ).toBeVisible();
  // 12.4: the reading desk opens its tools from the rail beside the text.
  await page.getByRole("button", { name: "Mots de la leçon", exact: true }).click();
  await page.getByRole("button", { name: "Retenir la gratuité", exact: true }).click();
  await expect
    .poll(() => db.vocabularyItem.count({ where: { lessonId: id, saved: true } }))
    .toBe(1);
  await expect.poll(() => enriched.length).toBe(1);
  expect(errors).toEqual([]);
});
test("mobile pages fit viewport and navigation works", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const url of [
    "/",
    "/lessons",
    "/import",
    "/writing",
    "/settings",
    "/study/sample-city",
  ]) {
    await page.goto(url);
    // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
  }
  await page.screenshot({ path: "data/mobile-study.png", fullPage: true });
});
test("API rejects cross-origin writes and invalid RFI targets", async ({
  request,
}) => {
  const blocked = await request.post("/api/ingest", {
    headers: { Origin: "https://evil.example" },
    data: { type: "text", rawText: "Bonjour." },
  });
  expect(blocked.status()).toBe(403);
  const invalid = await request.post("/api/ingest", {
    data: { type: "rfi", url: "https://127.0.0.1/private" },
  });
  expect(invalid.status()).toBe(400);
});
