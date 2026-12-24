// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { db } from "../../src/lib/db";
import { moveKey, moveOrder, readProgress, scoredSteps } from "../../src/lib/atelier/engine";
import { atelierSchema, type Atelier, type AtelierMove } from "../../src/lib/atelier/schema";
import { readExercise } from "../../src/lib/schedule/read-exercise";
import games from "../fixtures/ateliers";
import { test, expect, type Page } from "./fixtures";

/** Whole workshops, played through their real routes and database, from the first press to the results. No AI is asked. */
let count = 0;
async function seed(raw: unknown) {
  const atelier = atelierSchema.parse(raw), activityId = `workshop-${++count}`;
  const activity = { id: activityId, skill: atelier.skill, title: atelier.title, minutes: 42, cefrLevel: "B1", learningStage: "recall", guidance: atelier.instructions, focusItems: atelier.points.map((point) => point.label), checked: false };
  const schedule = await db.studySchedule.create({
    data: {
      title: "Atelier réel", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-12-01", endDate: "2026-12-31", profileJson: "{}", summaryJson: "{}",
      days: { create: { dateKey: "2026-12-07", weekNumber: 1, dayLabel: "Séance", totalMinutes: 42, activitiesJson: JSON.stringify([activity]) } },
    },
  });
  const row = await db.scheduledActivityAttempt.create({ data: { requestId: randomUUID(), scheduleId: schedule.id, activityId, activityJson: JSON.stringify(activity), format: "atelier", generatedJson: JSON.stringify(atelier), responseJson: "{}", feedbackJson: "", status: "in_progress", provider: "gemini" } });
  // As the app opens it: a question whose choices give its answer away is left out.
  const read = readExercise({ generatedJson: row.generatedJson });
  if (read.status !== "readable" || read.exercise.format !== "atelier") throw new Error("The workshop can't be read.");
  return { atelier: read.exercise, id: row.id, url: `/flashcards?tab=activities&schedule=${schedule.id}&activity=${activityId}` };
}
const shop = (page: Page) => page.locator("[data-atelier]");
const go = (page: Page, name: string | RegExp) => shop(page).getByRole("button", { name }).click();
const main = (page: Page) => page.locator("[data-atelier] > section > div");

/** Answers the open question, right or wrong, as a learner does: by pressing what is on the page. */
async function answer(page: Page, move: AtelierMove, right: boolean, board: string, index: number) {
  const step = shop(page).locator("[data-atelier-step]");
  if (move.kind === "spot") return step.locator("p[data-now] button").nth(right ? move.correct : (move.correct + 1) % move.parts.length).click();
  if (move.kind === "multi") {
    const wanted = right ? move.correct : [...move.correct.slice(1), move.options.findIndex((_, at) => !move.correct.includes(at))];
    for (const at of wanted) await step.getByRole("group", { name: move.ask }).getByRole("button").nth(at).click();
    return;
  }
  const list = move.kind === "type" ? move.choices : move.options, key = move.kind === "type" ? list.findIndex((one) => one === move.answer) : move.correct, at = right ? key : (key + 1) % list.length;
  if (board === "film" && index === 0) return step.getByRole("list", { name: move.ask }).getByRole("button").nth(at).click();
  await radio(page, list[at]);
}
/** A choice by its words: some games show them in another order. */
async function radio(page: Page, words: string) {
  const bare = (text: string) => text.split("\n").at(-1)!.replace(/^(?:les|la|le|une|un|des|du|l[’'])\s*/iu, "").trim(), all = shop(page).locator("[data-atelier-step]").getByRole("radio");
  const texts = await all.allInnerTexts(), at = texts.findIndex((text) => bare(text) === bare(words) || text.includes(words));
  expect(at, `${words} among ${texts.join(" / ")}`).toBeGreaterThanOrEqual(0);
  await all.nth(at).click();
}
async function play(page: Page, atelier: Atelier, round: "discover" | "play" | "use", wrong: string[]) {
  const shown = shop(page).locator("[data-atelier-step]");
  for (;;) {
    const id = await shown.getAttribute("data-atelier-step"), step = atelier[round].steps.find((one) => one.id === id)!;
    if (id === "q1") await expect(shop(page).getByRole("list", { name: "Les questions" }).getByRole("listitem")).toHaveCount(atelier.play.steps.filter((one) => one.game).length);
    for (const index of moveOrder(step)) {
      await answer(page, step.moves[index], !wrong.includes(moveKey(step.id, index)), round === "play" ? (step.game ?? atelier.game) : "cards", index);
      await expect.poll(async () => !!(await stored(page, step.id, index))).toBe(true);
    }
    // Marked at once, in place, with its reason.
    await expect(shown.getByRole("status")).not.toHaveCount(0);
    await go(page, "Continuer");
    if (step === atelier[round].steps.at(-1) || !(await shown.count())) return;
    await expect.poll(() => shown.getAttribute("data-atelier-step").catch(() => "")).not.toBe(id);
  }
}
let attempt = "";
const stored = async (_page: Page, step: string, index: number) => readProgress((await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: attempt } })).responseJson).answers[moveKey(step, index)];

for (const game of ["film", "ensemble", "reparer", "long"] as const)
  test(`the workshop « ${game} », from its first press to its results`, async ({ page }) => {
    test.setTimeout(150_000);
    const { atelier, id, url } = await seed(games[game]);
    attempt = id;
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.route(/\/api\/vocabulary\/audio/, (route) => route.fulfill({ status: 503, json: { error: "Pas de son dans ces tests." } }));
    await page.goto(url);
    await expect(shop(page).getByRole("list", { name: "Les trois manches" })).toContainText("De mémoire");
    // Nothing ahead can be opened.
    await expect(shop(page).getByRole("button", { name: /^Utiliser/ })).toBeDisabled();
    if (game === "long") {
      await expect(main(page)).toContainText("Le film, puis Réparer mon texte");
    }
    await go(page, "Commencer");
    await play(page, atelier, "discover", []);
    await main(page).getByRole("button", { name: /^Jouer/ }).click();
    // The game's last question is missed, and one in the last round. (A word found at once in « Découvrir » is not asked in the game.)
    const [first, last] = [atelier.play.steps.at(-1)!, atelier.use.steps.at(-1)!], missed = [moveKey(first.id, first.moves.length - 1), moveKey(last.id, 0)];
    await play(page, atelier, "play", missed);
    await expect(main(page)).toContainText("De mémoire");
    // A reload comes back to the same place.
    await page.reload();
    await expect(main(page)).toContainText("De mémoire");
    await go(page, "C’est parti");
    await play(page, atelier, "use", missed);

    // The look back: every question of each round on one row, the two missed ones to press.
    const map = shop(page).getByRole("list", { name: "Toutes les questions" });
    await expect(map.getByRole("button", { name: /à revoir$/ })).toHaveCount(2);
    await map.getByRole("button", { name: /à revoir$/ }).first().click();
    await expect(shop(page).getByRole("button", { name: "Erreur suivante" })).toBeVisible();
    await go(page, "Mon résultat");
    await go(page, "Reprendre mes 2 erreurs");
    for (let turn = 0; turn < 12 && !(await shop(page).getByText("Tout est corrigé").count()); turn++) {
      const shown = shop(page).locator("[data-atelier-step]"), stepId = (await shown.getAttribute("data-atelier-step"))!, step = [first, last].find((one) => one.id === stepId)!, move = step.moves[step === first ? first.moves.length - 1 : 0];
      // The choices come back in a new order: the right one is found by its words.
      if (move.kind === "type") await radio(page, move.answer);
      else if (move.kind === "choice") await radio(page, move.options[move.correct]);
      await go(page, "Continuer");
      await page.waitForTimeout(150);
    }
    await expect(main(page)).toContainText("Tout est corrigé");
    await go(page, "Passer à l’écriture");

    // The writing module itself: the consigne, the four aids, and the workshop's own example without any AI.
    const desk = page.locator("[data-atelier-writing]");
    await expect(desk.getByRole("tab", { name: "Rédiger" })).toBeVisible();
    for (const door of ["Consigne", "Idées", "Plan", "Exemple", "Formules"]) await expect(desk.getByRole("button", { name: new RegExp(`^${door}`) }).first()).toBeVisible();
    await desk.getByRole("button", { name: /^Exemple/ }).first().click();
    await expect(desk).toContainText(atelier.use.production.model.slice(0, 24).split(" ").slice(0, 3).join(" "));
    await desk.getByRole("textbox").first().fill("Hier, j’ai visité le centre avec une amie.");
    if (game === "film") {
      // It saves by itself, and a reload comes back to it.
      await expect(desk).toContainText("Enregistré avec cet exercice");
      await page.reload();
      await expect(desk.getByRole("textbox").first()).toHaveValue("Hier, j’ai visité le centre avec une amie.");
    }
    await page.getByRole("button", { name: "Voir mon bilan" }).click();

    const end = page.locator("[data-atelier-results]");
    await expect(end).toContainText("Hier, j’ai visité le centre avec une amie.");
    const done = readProgress((await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } })).responseJson);
    const scored = scoredSteps(atelier, done).reduce((sum, step) => sum + step.moves.length, 0);
    await expect(end).toContainText(new RegExp(`${scored - 2}\\s*sur ${scored}`));
    const row = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe("completed");
    expect(readProgress(row.responseJson).production).toContain("Hier, j’ai visité");
    expect(readProgress(row.responseJson).fixed).toHaveLength(2);
    // Its text belongs to the workshop: it is no exercise of the writing page.
    expect((await db.writingPrompt.findUniqueOrThrow({ where: { id: `atelier-${id}` } })).generated).toBe(false);
    // Coming back opens on the results, and the look back is still there.
    await page.reload();
    await expect(end).toBeVisible();
    await go(page, "Revoir mes réponses");
    await expect(map).toBeVisible();
    await go(page, "Mon bilan");
    await expect(end).toBeVisible();
  });

