// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { db } from "../../src/lib/db";
import { test, expect } from "./fixtures";

/** The user, 23 Dec 2026: work still going on kept no place at the foot once it was opened again. */
test("an activity being prepared stays in the row at the foot until it is ready, wherever the learner goes", async ({ page }) => {
  const activity = { id: "being-made", skill: "vocabulary", title: "Les mots du spectacle", minutes: 30, cefrLevel: "B1", learningStage: "discovery", guidance: "Apprenez ces mots.", focusItems: ["une scène"], checked: false };
  const schedule = await db.studySchedule.create({
    data: {
      title: "En préparation", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-12-01", endDate: "2026-12-31", profileJson: "{}", summaryJson: "{}",
      days: { create: { dateKey: "2026-12-07", weekNumber: 1, dayLabel: "Séance", totalMinutes: 30, activitiesJson: JSON.stringify([activity]) } },
    },
  });
  const requestId = randomUUID(), startedAt = Date.now() - 65_000;
  await db.scheduledActivityAttempt.create({ data: { requestId, scheduleId: schedule.id, activityId: activity.id, activityJson: JSON.stringify(activity), format: "atelier", generatedJson: "", responseJson: "{}", feedbackJson: "", status: "generating", leaseToken: "test", leaseUntil: new Date(Date.now() + 600_000), provider: "gemini" } });
  let stage = "content", status = "processing";
  const asked: string[] = [];
  await page.route("**/api/ai/queue", (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    const body = route.request().postDataJSON();
    asked.push(body.action);
    expect(body.id).toBe("job-test");
    status = body.action === "pause" ? "paused" : "processing";
    return route.fulfill({ json: {} });
  });
  await page.route(/\/api\/scheduled-activities\?progress=/, (route) => route.fulfill({ json: { preparation: { stage, startedAt, job: { id: "job-test", status } } } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/flashcards?tab=activities&schedule=${schedule.id}&activity=${activity.id}`);
  const pills = page.locator("[data-tucked-pills]"), pill = pills.getByRole("button", { name: /^On écrit votre activité/ });
  // Opened while it is being made: what is really happening, and its place at the foot.
  await expect(page.locator("[data-preparing]")).toContainText("On écrit votre activité");
  await expect(pill).toBeVisible();
  await page.getByRole("navigation", { name: "Parcourir FrenchPace" }).getByRole("link", { name: "Planifier" }).click();
  await expect(page).toHaveURL(/\/schedule/);
  await expect(pill).toBeVisible();
  await expect(pills).toContainText(/1:\d\d/);
  // A press opens the popup over the page the learner is on; « Réduire » puts it back.
  await pill.click();
  const popup = page.getByRole("dialog", { name: "On écrit votre activité" });
  await expect(popup).toContainText("Vérifier les réponses");
  await expect(page).toHaveURL(/\/schedule/);
  await page.screenshot({ path: "test-results/work-popup.png" });
  // « Pause », « Reprendre » and « Arrêter », on the job behind it.
  await popup.getByRole("button", { name: "Mettre en pause" }).click();
  await expect(popup.getByRole("heading", { name: "En pause" }).or(page.getByRole("heading", { name: "En pause" }))).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Reprendre", exact: true }).click();
  await expect(popup.getByRole("button", { name: "Mettre en pause" })).toBeEnabled();
  expect(asked).toEqual(["pause", "resume"]);
  await expect(popup.getByRole("button", { name: "Arrêter" })).toBeVisible();
  await page.screenshot({ path: "test-results/work-popup.png" });
  await popup.getByRole("button", { name: "Réduire" }).click();
  await expect(popup).toHaveCount(0);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/work-pill.png", clip: { x: 300, y: 780, width: 800, height: 120 } });
  await pills.getByRole("button", { name: /^Agrandir/ }).click();
  await popup.getByRole("button", { name: "Aller à l’activité" }).click();
  await expect(page.locator("[data-preparing]")).toBeVisible();
  await expect(pill).toBeVisible();
  await page.getByRole("navigation", { name: "Parcourir FrenchPace" }).getByRole("link", { name: "Accueil" }).click();
  await expect(page.locator("[data-preparing]")).toHaveCount(0);
  await page.reload();
  await expect(pill).toBeVisible();
  stage = "ready";
  await expect(pills.getByRole("button", { name: /^Votre activité est prête/ })).toBeVisible();
});
