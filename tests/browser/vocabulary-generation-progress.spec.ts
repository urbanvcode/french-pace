// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { card } from "../fixtures/vocabulary-card";

test("series progress is a popup, counts prepared roots, and resumes after an API error", async ({
  page,
}) => {
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  const partial = {
    draftId: "partial-series",
    ready: false,
    total: 15,
    preparedWords: 12,
    preparedFamilies: 0,
    completed: 0,
    phase: "words",
  };
  let posts = 0;
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/vocabulary/daily**", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: partial });
    posts++;
    if (posts === 1) return route.fulfill({ json: partial });
    if (posts === 2) {
      await gate;
      return route.fulfill({
        status: 503,
        json: {
          error:
            "Le fournisseur est temporairement indisponible. Les fiches déjà préparées sont conservées.",
        },
      });
    }
    expect(route.request().postDataJSON().draftId).toBe("partial-series");
    return route.fulfill({
      json: {
        ...partial,
        ready: true,
        phase: "families",
        completed: 15,
        preparedWords: 15,
        words: Array.from({ length: 15 }, (_, i) => card(`mot-test-${i}`)),
      },
    });
  });
  await page.goto("/vocabulary?mode=daily&count=15");
  // 12.9: the creator opens in its own window from « Créer une série ».
  await page.getByRole("button", { name: "Créer une série", exact: true }).click();
  await page
    .getByRole("button", { name: "Générer les mots", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Préparation des fiches",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  const centeringError = () => dialog.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return Math.max(Math.abs(box.x + box.width / 2 - innerWidth / 2), Math.abs(box.y + box.height / 2 - innerHeight / 2));
  });
  await expect.poll(centeringError).toBeLessThan(2);
  await expect(dialog.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "40",
  );
  await expect.poll(() => dialog.getByRole("progressbar").evaluate((element) => {
    const fill = element.firstElementChild as HTMLElement;
    return fill.getBoundingClientRect().width / element.getBoundingClientRect().width;
  })).toBeCloseTo(0.4, 2);
  await expect(dialog.getByText("Mots préparés", { exact: true }).locator("..").locator("strong")).toHaveText("12");
  await expect(dialog.locator('[data-variant="task"]')).toBeVisible();
  await dialog.screenshot({
    path: test.info().outputPath("vocabulary-progress-popup.png"),
  });
  release!();
  await expect(dialog).toContainText("Préparation interrompue");
  await expect(dialog).not.toContainText("En attente de votre réponse IA");
  await page.setViewportSize({ width: 390, height: 844 });
  // On a phone every popup starts below the shelf's top strip (12.1), so it is centred across and
  // kept on screen, not centred down.
  await expect.poll(() => dialog.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return Math.abs(box.x + box.width / 2 - innerWidth / 2);
  })).toBeLessThan(2);
  expect(await dialog.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= innerHeight;
  })).toBe(true);
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    ),
  ).toBe(false);
  await dialog.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("button", { name: "Voir la progression", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Reprendre la génération", exact: true })
    .click();
  await expect(dialog.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "100",
  );
  await dialog
    .getByRole("button", { name: "Voir les fiches", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Choisissez vos fiches" }),
  ).toBeVisible();
  await expect(page.locator(".daily-series-preview, .daily-series-preview-grid, .series-controls")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Générer les mots", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Enregistrer et ouvrir", exact: true })).toBeVisible();
});
