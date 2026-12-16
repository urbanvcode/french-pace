// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { segmentAnalysis } from "../../src/lib/text-analysis";
import { analysisSentence } from "../fixtures/text-analysis";
import { db } from "../../src/lib/db";

test("glass confirmations have icon-only actions, keyboard cancellation and restored focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem("frenchprep:sidebar-hidden", "true");
    localStorage.setItem(
      "frenchprep:text-analysis:draft",
      "Un brouillon à conserver.",
    );
  });
  await page.goto("/text-analysis");
  const editor = page.getByRole("textbox", {
    name: "Texte français à analyser",
  });
  await expect(editor).toHaveValue("Un brouillon à conserver.");
  const opener = page.getByRole("button", {
    name: "Nouveau texte",
    exact: true,
  });
  await opener.click();
  const dialog = page.getByRole("alertdialog", {
    name: "Commencer un nouveau texte ?",
  });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((element) => element.matches(":modal"))).toBe(
    true,
  );
  const cancel = dialog.getByRole("button", { name: "Annuler", exact: true });
  const accept = dialog.getByRole("button", { name: "Confirmer", exact: true });
  await expect(cancel).toBeFocused();
  await expect(cancel).toHaveText("");
  await expect(accept).toHaveText("");
  await page.keyboard.press("Tab");
  await expect(accept).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(cancel).toBeFocused();
  await page.mouse.move(30, 30);
  await page.screenshot({ path: "test-results/confirmation-glass-light.png" });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(editor).toHaveValue("Un brouillon à conserver.");
  await opener.click();
  await accept.click();
  await expect(dialog).toHaveCount(0);
  await expect(editor).toHaveValue("");
});

test("destructive glass confirmations support dark mobile layouts and reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("frenchprep:sidebar-hidden", "true");
    localStorage.setItem(
      "frenchprep:appearance",
      JSON.stringify({ theme: "dark", accent: "green" }),
    );
  });
  const source = "Je lis un livre.";
  const sources = segmentAnalysis(source);
  const record = {
    id: "glass-analysis",
    title: "Ma lecture",
    source,
    provider: "manual",
    status: "complete",
    error: null,
    vocabularyJobId: null,
    createdAt: "2026-11-01T10:00:00.000Z",
    chunks: [
      {
        id: "glass-chunk",
        kind: "passage",
        position: 0,
        sourceJson: JSON.stringify(sources),
        resultJson: JSON.stringify({
          sentences: sources.map(analysisSentence),
        }),
      },
    ],
  };
  let deletions = 0;
  await page.route("**/api/text-analysis/glass-analysis", (route) => {
    if (route.request().method() === "DELETE") {
      deletions++;
      return route.fulfill({ json: { success: true } });
    }
    return route.fulfill({ json: record });
  });
  await page.goto("/text-analysis?id=glass-analysis");
  await expect(page.getByRole("heading", { name: "Ma lecture" })).toBeVisible();
  const opener = page.getByRole("button", { name: "Supprimer", exact: true });
  await opener.click();
  const dialog = page.getByRole("alertdialog", {
    name: "Supprimer cette analyse ?",
  });
  await expect(dialog).toBeVisible();
  // Its own two: what floats above every popup lives inside it on purpose, and is reachable from it.
  await expect(dialog.locator("button:not([data-floating-layer] button)")).toHaveCount(2);
  // The shared dialog plays a 100 ms fade under reduced motion (tokens.css), not a movement.
  expect(
    await dialog.evaluate((element) => getComputedStyle(element).animationDuration),
  ).toBe("0.1s");
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.mouse.move(5, 5);
  await page.screenshot({
    path: "test-results/confirmation-glass-dark-mobile.png",
  });
  await page.mouse.click(5, 5);
  await expect(dialog).toHaveCount(0);
  expect(deletions).toBe(0);
  await expect(opener).toBeFocused();
  await opener.click();
  await dialog.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => deletions).toBe(1);
});

test("confirmation stays above an open Planner dialog and preserves custom action labels", async ({
  page,
}) => {
  const plan = await db.studySchedule.create({
    data: {
      title: "Confirmation glass fixture",
      track: "learning",
      currentLevel: "A1",
      targetLevel: "A2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: "2026-11-01",
      endDate: "2026-11-08",
      profileJson: "{}",
      summaryJson: "{}",
      active: false,
    },
  });
  let deletions = 0;
  try {
    await page.route("**/api/providers", (route) =>
      route.fulfill({ json: [{ id: "manual", configured: true }] }),
    );
    await page.route(`**/api/schedule/${plan.id}`, (route) => {
      deletions++;
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto("/schedule");
    await page.getByRole("button", { name: "Historique", exact: true }).click();
    const history = page.getByRole("dialog", {
      name: "Vos programmes",
      exact: true,
    });
    const opener = history.getByRole("button", {
      name: `Supprimer ${plan.title}`,
      exact: true,
    });
    await opener.click();
    const confirmation = page.getByRole("alertdialog");
    await expect(confirmation).toBeVisible();
    await expect(page.locator("dialog[open]")).toHaveCount(2);
    await expect(
      confirmation.getByRole("button", {
        name: "Supprimer le programme",
        exact: true,
      }),
    ).toHaveText("");
    await confirmation
      .getByRole("button", { name: "Annuler", exact: true })
      .click();
    await expect(confirmation).toHaveCount(0);
    await expect(history).toBeVisible();
    await expect(opener).toBeFocused();
    expect(deletions).toBe(0);
    await opener.click();
    await confirmation
      .getByRole("button", { name: "Supprimer le programme", exact: true })
      .click();
    await expect.poll(() => deletions).toBe(1);
    await expect(confirmation).toHaveCount(0);
  } finally {
    await db.studySchedule.delete({ where: { id: plan.id } });
  }
});
