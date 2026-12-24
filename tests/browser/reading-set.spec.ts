// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { db } from "../../src/lib/db";
import { setExercise } from "../../src/lib/reading-set/progress";
import type { ReadingSet } from "../../src/lib/reading-set/write";
import { WRITTEN } from "../fixtures/reading-set";
import { test, expect, type Page } from "./fixtures";

/** A long reading on its real page and database: two texts read, a reload, a detailed reason, then stopping early. */
async function seed() {
  const exercise = setExercise({ title: "La médiathèque du quartier", mission: "Comprendre ce que chacun attend d’une médiathèque.", texts: WRITTEN } as unknown as ReadingSet);
  const activity = { id: "long-reading", skill: "reading", category: "reading", title: exercise.title, minutes: 50, cefrLevel: "B1", learningStage: "recognition", guidance: "Lisez les textes.", focusItems: [], checked: false };
  const schedule = await db.studySchedule.create({
    data: { title: "Longue lecture", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-12-01", endDate: "2026-12-31", profileJson: "{}", summaryJson: "{}", days: { create: { dateKey: "2026-12-07", weekNumber: 1, dayLabel: "Séance", totalMinutes: 50, activitiesJson: JSON.stringify([activity]) } } },
  });
  const session = await db.practiceSession.create({ data: { kind: "scheduled_activity", reference: "x", status: "in_progress", questionsJson: "[]", questionCount: 28 } });
  const row = await db.scheduledActivityAttempt.create({ data: { requestId: randomUUID(), scheduleId: schedule.id, activityId: activity.id, activityJson: JSON.stringify(activity), format: "reading", generatedJson: JSON.stringify(exercise), responseJson: "{}", feedbackJson: "", status: "in_progress", provider: "gemini", practiceSessionId: session.id } });
  return { id: row.id, exercise, url: `/flashcards?tab=activities&schedule=${schedule.id}&activity=${activity.id}` };
}
const set = (page: Page) => page.locator("[data-reading-set]");
const stop = (page: Page, number: number) => set(page).getByRole("list", { name: "Les textes" }).getByRole("button", { name: new RegExp(`^Texte ${number},`) });

test("a long reading, one text at a time, stopped after two", async ({ page }) => {
  test.setTimeout(150_000);
  const { id, exercise, url } = await seed();
  const answer = async (passage: number, miss: boolean) => {
    const asked = exercise.questions.filter((question) => question.passage === passage);
    for (const [index, question] of asked.entries()) {
      // A sentence before the question is shown as its situation.
      await expect(set(page).getByRole("heading", { name: question.question.split(/(?<=\.)\s/u).at(-1)! })).toBeVisible();
      const right = question.options[question.correctIndex], words = miss && !index ? question.options.find((option) => option !== right)! : right;
      await set(page).getByRole("radio").filter({ hasText: words }).first().click();
      await set(page).getByRole("button", { name: index === asked.length - 1 ? "Corriger ce texte" : "Question suivante" }).click();
    }
  };
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(url);
  await expect(set(page)).toContainText("7 textes · 28 questions");
  await answer(0, true);
  await expect(set(page).locator("[data-results-score]")).toContainText("sur 3");
  await expect(stop(page, 1)).toHaveAccessibleName(/2 sur 3/u);
  // One row under the result: the quiet ways in a capsule, the two that matter beside it, all of one height.
  const foot = set(page).locator("[data-results-foot]");
  await expect(foot).toContainText("Votre erreur revient demain.");
  const tall = (row: typeof foot) => row.locator(":scope > button, :scope > [role=group]").evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().height)));
  expect(new Set(await tall(foot)).size).toBe(1);
  await page.waitForTimeout(1200);
  await foot.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/result-foot.png" });
  // The way on goes to the next text, where only its own questions wait.
  await set(page).getByRole("button", { name: /^Texte suivant/u }).click();
  await expect(stop(page, 2)).toHaveAttribute("aria-current", "step");
  // Half an answer survives a detour and a reload.
  const kept = exercise.questions.find((question) => question.passage === 1)!, words = kept.options[kept.correctIndex];
  await set(page).getByRole("radio").filter({ hasText: words }).first().click();
  await stop(page, 7).click();
  await expect(set(page).getByRole("heading", { name: exercise.passages[6].title })).toBeVisible();
  await page.reload();
  await expect(stop(page, 2)).toHaveAttribute("aria-current", "step");
  await expect(set(page).getByRole("radio").filter({ hasText: words }).first()).toHaveAttribute("aria-checked", "true");
  await answer(1, false);
  await expect(stop(page, 2)).toHaveAccessibleName(/3 sur 3/u);

  // Back on the first text: its correction, its proof, and the fuller reason, asked for once.
  const sent: Record<string, unknown>[] = [];
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/explain-answer", async (route) => {
    sent.push(route.request().postDataJSON());
    if (sent.length === 1) await held;
    await route.fulfill({ json: { explanation: {
      clue: "aucune pénalité ne sera appliquée", meaning: "Garder un livre trop longtemps ne coûte rien cet été.", so: "Un retard n’a donc aucune conséquence sur votre argent.",
      options: [{ fault: "absent", note: "C’est ce que dit la phrase." }, { fault: "opposite", note: "La mairie est citée, mais pour le prêt. Le texte exclut toute pénalité." }, { fault: "absent", note: "Le texte ne parle pas de votre carte." }, { fault: "elsewhere", note: "« En ligne » concerne les réservations, pas les retards." }],
      tip: "Cherchez la phrase exacte qui parle de la situation demandée.",
    } } });
  });
  const card = set(page).getByRole("region", { name: "Pourquoi cette réponse" });
  const correction = async (number: number) => { await set(page).getByRole("button", { name: new RegExp(`^Question ${number} :`, "u") }).first().click(); };
  await stop(page, 1).click();
  await correction(1);
  await card.getByRole("button", { name: "Expliquer en détail" }).click();
  // Gone to another question before it came: it is there on the way back, open, and was asked for once.
  await correction(2);
  await expect(card.getByRole("button", { name: "Expliquer en détail" })).toBeVisible();
  release();
  await correction(1);
  await expect(card).toContainText("Cherchez la phrase exacte");
  await expect(card.getByRole("listitem")).toHaveCount(6);
  // One row under a correction too: a capsule, then one main button, all of one height.
  const row = set(page).getByRole("group", { name: "Dans mes corrections" }).locator("..");
  expect(new Set(await tall(row)).size).toBe(1);
  await expect(row.getByRole("button", { name: "Mon résultat" })).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await page.addStyleTag({ content: "[data-dock], [role=group][aria-label^=Tuteur] { visibility: hidden }" });
  await page.waitForTimeout(900);
  await card.screenshot({ path: "tmp/explained.png" });
  await stop(page, 2).click();
  await stop(page, 1).click();
  await correction(1);
  await expect(card).toContainText("Cherchez la phrase exacte");
  await page.reload();
  await stop(page, 1).click();
  await correction(1);
  await expect(card).toContainText("Cherchez la phrase exacte");
  // Folded, it stays folded, and opens again at once.
  await card.getByRole("button", { name: "Replier l’explication" }).click();
  await page.addStyleTag({ content: "[data-dock], [role=group][aria-label^=Tuteur] { visibility: hidden }" });
  await page.waitForTimeout(900);
  await set(page).screenshot({ path: "tmp/short-reason.png" });
  await card.getByRole("button", { name: "Revoir l’explication" }).click();
  await expect(card).toContainText("Cherchez la phrase exacte");
  expect(sent).toHaveLength(1);
  await card.getByRole("button", { name: "Plus simple" }).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent.map(({ mode }) => mode)).toEqual(["detail", "simple"]);
  expect(sent[0].text).toBe(exercise.passages[0].text);
  expect(Object.keys(sent[0]).sort()).toEqual(["chosen", "correct", "mode", "options", "provider", "question", "text"]);

  await set(page).getByRole("button", { name: "Terminer ici" }).click();
  const end = set(page).getByRole("region", { name: "Bilan" });
  await expect(end).toContainText("2 textes lus sur 7");
  await expect(end).toContainText(/5\s*sur 6/u);
  await expect.poll(async () => (await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } })).status).toBe("completed");
  await page.reload();
  await expect(end).toBeVisible();
  await expect(stop(page, 5)).toBeDisabled();
});
