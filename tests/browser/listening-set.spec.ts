// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { db } from "../../src/lib/db";
import type { Activity } from "../../src/lib/schedule/planner";
import { listeningPieces } from "../../src/lib/listening-set/shape";
import type { WrittenSet } from "../../src/lib/listening-set/write";
import { listeningSetExercise } from "../../src/lib/server/listening-scripts";
import samples from "../fixtures/listening-set.json";
import { test, expect, type Page } from "./fixtures";

/** A long listening on its real page and database, with a recording made of silence. */
const SECONDS = 4;
function wav(seconds: number) {
  const size = 24000 * 2 * seconds, file = Buffer.alloc(44 + size);
  file.write("RIFF", 0); file.writeUInt32LE(36 + size, 4); file.write("WAVEfmt ", 8); file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22); file.writeUInt32LE(24000, 24); file.writeUInt32LE(48000, 28); file.writeUInt16LE(2, 32); file.writeUInt16LE(16, 34); file.write("data", 36); file.writeUInt32LE(size, 40);
  return file;
}
async function seed() {
  const pieces = listeningPieces("talk"), activity = { id: "long-listening", skill: "listening", category: "listening", title: "Le marché", minutes: 50, cefrLevel: "B1", learningStage: "recognition", guidance: "Écoutez.", focusItems: [], checked: false } as unknown as Activity;
  const written = { title: "Un marché en plein hiver", mission: "Vous allez écouter sept personnes autour d’un marché.", audios: samples.map((one, index) => ({
    piece: pieces[index], played: one.turns.map(() => ({ emotion: "neutral", intent: "narrate" })),
    script: { title: one.title, situation: one.place, place: "studio", placeNote: one.place, mode: "in_person", key: "", speakers: one.speakers.map((person) => ({ ...person, role: "Une personne.", wants: "Se faire comprendre.", channel: "direct" })), turns: one.turns },
    questions: one.questions.map((item) => ({ question: item.question, english: "x", options: item.options, correct: item.answer, why: item.options.map(() => item.why), proof: item.proof, kind: "reason", turn: one.turns.findIndex(({ text }) => text.includes(item.proof)) })),
  })) } as unknown as WrittenSet;
  const exercise = listeningSetExercise(written, activity);
  const schedule = await db.studySchedule.create({ data: { title: "Longue écoute", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-12-01", endDate: "2026-12-31", profileJson: "{}", summaryJson: "{}", days: { create: { dateKey: "2026-12-07", weekNumber: 1, dayLabel: "Séance", totalMinutes: 50, activitiesJson: JSON.stringify([activity]) } } } });
  const session = await db.practiceSession.create({ data: { kind: "scheduled_activity", reference: "x", status: "in_progress", questionsJson: "[]", questionCount: 22 } });
  const row = await db.scheduledActivityAttempt.create({ data: { requestId: randomUUID(), scheduleId: schedule.id, activityId: activity.id, activityJson: JSON.stringify(activity), format: "listening", generatedJson: JSON.stringify(exercise), responseJson: "{}", feedbackJson: "", status: "in_progress", provider: "gemini", practiceSessionId: session.id } });
  return { id: row.id, exercise, url: `/flashcards?tab=activities&schedule=${schedule.id}&activity=${activity.id}` };
}
const set = (page: Page) => page.locator("[data-listening-set]");
const stop = (page: Page, number: number) => set(page).getByRole("list", { name: "Les audios" }).getByRole("button", { name: new RegExp(`^Audio ${number},`) });

test("a long listening: free voices for all, one heard as in the exam, its proof in its own recording", async ({ page }) => {
  test.setTimeout(150_000);
  const { id, exercise, url } = await seed();
  const lines = exercise.audios.map(({ turns }, index) => exercise.turns.slice(exercise.audios.slice(0, index).reduce((sum, one) => sum + one.turns, 0)).slice(0, turns));
  const made = { all: false, asked: null as unknown };
  await page.route("**/api/scheduled-activities/audio/versions**", async (route) => {
    const request = route.request(), query = new URL(request.url()).searchParams, state = () => exercise.audios.map(() => ({ state: made.all ? "ready" : "none", share: 0 }));
    if (request.method() === "POST") { made.asked = request.postDataJSON(); made.all = true; return route.fulfill({ json: { audios: state() } }); }
    if (query.get("audios")) return route.fulfill({ json: { audios: state() } });
    const index = Number(query.get("attemptId")!.split("~")[1]), own = lines[index], step = SECONDS / own.length;
    return route.fulfill({ json: { inherited: {}, recentVoices: [], versions: made.all ? [{ id: `v${index}`, attemptId: id, provider: "standard", status: "ready", createdAt: "2026-12-24T20:00:00Z", stage: "", completed: 1, total: 1, estimatedCredits: 0, voiceNames: {}, cues: [], audio: { id: `a${index}`, url: "/silence.wav", duration: SECONDS, segments: own.map(({ speakerId }, turnIndex) => ({ turnIndex, speakerId, start: turnIndex * step, end: (turnIndex + 1) * step })) } }] : [] } });
  });
  await page.route("**/silence.wav", (route) => route.fulfill({ body: wav(SECONDS), contentType: "audio/wav" }));
  const answer = async (passage: number) => {
    const asked = exercise.questions.filter((question) => question.passage === passage);
    for (const [index, question] of asked.entries()) {
      await set(page).getByRole("radio").filter({ hasText: question.options[question.correctIndex] }).first().click();
      await set(page).getByRole("button", { name: index === asked.length - 1 ? "Corriger cet audio" : "Question suivante" }).click();
    }
  };
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(url);
  await expect(set(page)).toContainText("7 audios · 22 questions");
  await expect(set(page).getByRole("heading", { name: samples[0].title })).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: "test-results/listening-set-new.png" });
  await set(page).getByRole("button", { name: "Préparer les 7 audios" }).click();
  await page.getByRole("radio", { name: /Français standard/u }).click();
  await expect.poll(() => made.asked).toMatchObject({ action: "all", attemptId: id, provider: "standard" });
  await expect(set(page).getByRole("button", { name: /^Préparer/u })).toHaveCount(0);
  await expect(set(page).getByRole("button", { name: "Écouter le document" })).toBeEnabled();

  // As in the exam: no text, no way back, and once only, also after a reload.
  await set(page).getByRole("tab", { name: "Comme à l’examen" }).click();
  await expect(set(page).getByRole("button", { name: "Afficher la transcription" })).toHaveCount(0);
  await expect(set(page).getByRole("button", { name: /Reculer/u })).toHaveCount(0);
  await set(page).getByRole("button", { name: "Écouter le document" }).click();
  await expect(set(page)).toContainText("Écoute utilisée", { timeout: 20_000 });
  await page.reload();
  await expect(set(page).getByRole("button", { name: "Une seule écoute, comme à l’examen" })).toBeDisabled();
  await answer(0);
  await expect(stop(page, 1)).toHaveAccessibleName(/2 sur 2/u);
  await expect(set(page).getByRole("button", { name: "Afficher la transcription" })).toBeVisible();

  // The seventh recording: its proof is one of its own lines, said by its own people.
  await stop(page, 7).click();
  await answer(6);
  await set(page).getByRole("button", { name: /^Question 1 :/u }).first().click();
  await expect(set(page).locator("[data-listening-proof]")).toContainText(exercise.questions.find((question) => question.passage === 6)!.evidence);
  await expect(set(page).locator("[data-listening-proof]")).toContainText("Hélène");
  await page.waitForTimeout(900);
  await page.screenshot({ path: "test-results/listening-set-proof.png" });
  await set(page).getByRole("button", { name: "Terminer ici" }).click();
  await expect(set(page).getByRole("region", { name: "Bilan" })).toContainText("2 audios écoutés sur 7");
  await expect.poll(async () => (await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } })).status).toBe("completed");
});
