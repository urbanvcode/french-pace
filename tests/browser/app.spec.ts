import { test, expect } from "@playwright/test";
import { sampleText, sampleAnalysis } from "../../src/lib/sample";
import { db } from "../../src/lib/db";
import { unlink } from "node:fs/promises";
import path from "node:path";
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
    await unlink(
      path.join(process.cwd(), "data", "audio", url.split("/").pop()!),
    );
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
test("manual lesson import, validated analysis, quiz, vocabulary and SRS persist", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/import");
  await page.getByRole("button", { name: "Paste text", exact: true }).click();
  await page.getByLabel("Lesson title").fill("Integration test lesson");
  await page.getByLabel("French text", { exact: true }).fill(sampleText);
  await page.getByRole("button", { name: "Create lesson" }).click();
  await expect(page).toHaveURL(/\/study\//);
  const id = page.url().split("/").pop()!;
  created.push(id);
  await page
    .getByRole("button", { name: "Prepare prompt", exact: true })
    .click();
  await expect(page.getByLabel("AI response")).toBeVisible();
  await page.getByLabel("AI response").fill("{broken}");
  await page.getByRole("button", { name: "Validate & save lesson" }).click();
  await expect(page.locator(".error")).toContainText("Invalid JSON");
  await page.getByLabel("AI response").fill(JSON.stringify(sampleAnalysis));
  await page.getByRole("button", { name: "Validate & save lesson" }).click();
  await expect(
    page.getByRole("heading", { name: "Did you catch the nuance?" }),
  ).toBeVisible();
  await expect(page.locator(".explanation")).toHaveCount(0);
  for (const [i, letter] of ["B", "D", "A", "C", "B"].entries())
    await page
      .locator(".question")
      .nth(i)
      .locator(`input[value="${letter}"]`)
      .check();
  await page.getByRole("button", { name: "Check my understanding" }).click();
  await expect(
    page.getByText("5 / 5 · Excellent attention to meaning."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Look up la gratuité", exact: true })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Add to flashcards", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Saved to flashcards" }),
  ).toBeDisabled();
  const vocab = await db.vocabularyItem.findFirstOrThrow({
    where: { lessonId: id, saved: true },
  });
  const exported = await request.get("/api/anki");
  expect(await exported.text()).toContain("la gratuité");
  await page.goto("/flashcards");
  await page.getByRole("button", { name: "Reveal meaning" }).click();
  await page.getByRole("button", { name: /good/i }).click();
  await expect(
    page.getByRole("heading", { name: "Session complete. Nicely done." }),
  ).toBeVisible();
  const reviewed = await db.vocabularyItem.findUniqueOrThrow({
    where: { id: vocab.id },
  });
  expect(reviewed.repetitions).toBe(1);
  expect(reviewed.nextReviewDate.getTime()).toBeGreaterThan(Date.now());
  expect(errors).toEqual([]);
});
test("writing manual evaluation saves feedback and draft survives reload", async ({
  page,
}) => {
  await page.goto("/writing");
  await page
    .getByLabel("Your response")
    .fill(
      "Bonjour Marie, je souhaite vous inviter dans mon quartier samedi. Nous pourrions visiter le jardin et déjeuner ensemble.",
    );
  await page.reload();
  await expect(page.getByLabel("Your response")).toHaveValue(/Bonjour Marie/);
  await page.getByRole("button", { name: "Prepare evaluation prompt" }).click();
  await page.getByLabel("AI response").fill(
    JSON.stringify({
      estimatedCefr: "B1",
      estimatedNclc: 5,
      scoreGrammar: 65,
      scoreVocabulary: 60,
      scoreCoherence: 70,
      taskAchievement: "The message is clear but too short.",
      summary: "Test feedback: develop the invitation.",
      corrections: [],
      connectorAudit: "Add a reason.",
      nextSteps: ["Expand the practical details."],
      rewrite: "Bonjour Marie, venez découvrir mon quartier samedi.",
    }),
  );
  await page.getByRole("button", { name: "Validate & save feedback" }).click();
  await expect(
    page.getByRole("heading", { name: "Estimated B1" }),
  ).toBeVisible();
  await db.writingSubmission.deleteMany({
    where: { feedbackJson: { contains: "Test feedback:" } },
  });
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
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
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
