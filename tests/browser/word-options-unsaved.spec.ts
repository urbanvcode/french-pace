// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { card } from "../fixtures/vocabulary-card";

test("quick translation stays available until a complete personal card is saved", async ({
  page,
}) => {
  let stage: "new" | "queued" | "catalogue" | "incomplete" | "complete" = "new";
  let translations = 0;
  let additions = 0;
  let retries = 0;
  let releaseQueueReply!: () => void;
  const queueReply = new Promise<void>((resolve) => {
    releaseQueueReply = resolve;
  });
  let queueJobs: {
    id: string;
    word: string;
    status: string;
    createdAt: string;
    error?: string;
    saved?: { id: string; french: string };
  }[] = [];
  let translated: Record<string, unknown> | undefined;
  const complete = {
    ...card("un imprimeur"),
    gender: "masculin",
    plural: "imprimeurs",
    english: "printer",
    pronunciationSimple: "am-pree-muhr",
    definitionFrench:
      "Personne ou entreprise qui réalise des travaux d’impression.",
    usageFrequency: "common",
  };
  const passage = "L’imprimeur prépare les affiches du festival.";
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: queueJobs,
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.route("**/api/vocabulary/queue", async (route) => {
    if (route.request().method() === "PATCH") {
      expect(route.request().postDataJSON()).toEqual({
        id: "unsaved-queue-test",
        action: "retry",
      });
      retries++;
      queueJobs[0].status = "processing";
      delete queueJobs[0].error;
      return route.fulfill({ json: { jobs: queueJobs } });
    }
    if (route.request().method() !== "POST")
      return route.fulfill({ json: { jobs: [] } });
    additions++;
    stage = "queued";
    queueJobs = [
      {
        id: "unsaved-queue-test",
        word: "imprimeur",
        status: "processing",
        createdAt: new Date().toISOString(),
      },
    ];
    await queueReply;
    return route.fulfill({
      json: { job: queueJobs[0] },
    });
  });
  await page.route("**/api/vocabulary/search*", (route) => {
    if (route.request().method() === "POST")
      return route.fulfill({
        json: {
          preview: {
            french: "les affiches",
            english: "posters",
            cefrLevel: "B1",
            definitionFrench: passage,
            examples: [],
          },
        },
      });
    return route.fulfill({
      json: {
        word:
          stage === "new" || stage === "queued"
            ? null
            : {
                id: "imprimeur-state-test",
                french: "un imprimeur",
                english: "printer",
                saved: stage !== "catalogue",
                definitionFrench: complete.definitionFrench,
                partOfSpeech: "nom",
                cefrLevel: "B1",
                detailsJson:
                  stage === "incomplete" ? null : JSON.stringify(complete),
              },
        formAnalysis: {
          form: "imprimeur",
          canonical: "imprimeur",
          partOfSpeech: "nom",
          label: "forme attestée · masculin singulier",
          kind: "inflection",
        },
        matches: [],
      },
    });
  });
  await page.route("**/api/vocabulary/translate", (route) => {
    translations++;
    translated = route.request().postDataJSON();
    return route.fulfill({
      json: { translation: "printer; printing company" },
    });
  });
  await page.goto("/vocabulary?mode=dictionary");
  await page
    .getByRole("searchbox", { name: "Mot à chercher", exact: true })
    .fill("affiches");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  const word = page
    .locator("dialog .interactive-word")
    .filter({ hasText: /imprimeur/ })
    .first();
  const menu = page.getByRole("dialog", {
    name: "Actions pour imprimeur",
    exact: true,
  });
  const translation = page.getByRole("region", {
    name: "Traduction rapide",
    exact: true,
  });
  await word.click();
  await expect(menu).toHaveAttribute("data-word-state", "new");
  await expect(menu).toContainText("Nouveau");
  await expect(menu).toContainText("Ajoutez ce mot à votre dictionnaire");
  const add = menu.getByRole("button", {
    name: "Ajouter à ma collection",
    exact: true,
  });
  // 12.19: the card's own action is a soft tint of the host's colour, never charcoal.
  await expect(add).toHaveClass(/word-collection-action/);
  expect(await add.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(
    "rgb(41, 41, 46)",
  );
  await expect(menu).toHaveCSS("opacity", "1");
  const newBounds = (await menu.boundingBox())!;
  await page.screenshot({
    path: "test-results/word-options-new-word.png",
    clip: {
      x: newBounds.x - 10,
      y: newBounds.y - 10,
      width: newBounds.width + 20,
      height: newBounds.height + 20,
    },
  });
  await page
    .locator("html")
    .evaluate((element) => (element.dataset.theme = "dark"));
  // 12.19: the card's own action is a soft tint of the host's colour, never charcoal.
  await expect(add).toHaveClass(/word-collection-action/);
  expect(await add.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(
    "rgb(41, 41, 46)",
  );
  await page.screenshot({
    path: "test-results/word-options-new-word-dark.png",
    clip: {
      x: newBounds.x - 10,
      y: newBounds.y - 10,
      width: newBounds.width + 20,
      height: newBounds.height + 20,
    },
  });
  await page
    .locator("html")
    .evaluate((element) => (element.dataset.theme = "light"));
  await menu.getByRole("button", { name: "Traduire", exact: true }).click();
  await expect(translation).toContainText("printer; printing company");
  expect(additions).toBe(0);
  expect(translated?.text).toBe("imprimeur");
  expect(translated?.context).toContain("affiches du festival");
  await page.keyboard.press("Escape");
  await menu.getByRole("button", { name: "Fermer les actions du mot" }).click();
  await word.click();
  await menu.getByRole("button", { name: "Traduire", exact: true }).click();
  await expect(translation).toContainText("printer; printing company");
  expect(translations).toBe(1);
  await page.keyboard.press("Escape");
  await menu
    .getByRole("button", { name: "Ajouter à ma collection", exact: true })
    .click();
  await expect(menu).toBeVisible();
  await expect(menu).toContainText("Votre fiche se prépare");
  await expect(add).toBeDisabled();
  await expect.poll(() => additions).toBe(1);
  // Closing remains a deliberate action, even while generation is running.
  await menu.getByRole("button", { name: "Fermer les actions du mot" }).click();
  await expect(menu).toHaveCount(0);
  await word.click();
  releaseQueueReply();
  await expect(menu).toContainText("Votre fiche se prépare");
  await expect(add).toBeDisabled();
  await expect(menu).toHaveAttribute("data-word-state", "new");
  await expect(
    menu.getByRole("button", { name: "Traduire", exact: true }),
  ).toBeVisible();
  await expect(menu).toHaveCSS("opacity", "1");
  const bounds = (await menu.boundingBox())!;
  await page.screenshot({
    path: "test-results/word-options-generating.png",
    clip: {
      x: bounds.x - 10,
      y: bounds.y - 10,
      width: bounds.width + 20,
      height: bounds.height + 20,
    },
  });
  queueJobs[0].status = "failed";
  queueJobs[0].error = "La connexion a été interrompue.";
  await expect(menu).toContainText("Création interrompue");
  await menu
    .getByRole("button", {
      name: "Réessayer la création de la fiche",
      exact: true,
    })
    .click();
  await expect(menu).toContainText("Votre fiche se prépare");
  expect(retries).toBe(1);
  expect(additions).toBe(1);
  stage = "catalogue";
  await page.evaluate(() =>
    window.dispatchEvent(new Event("frenchprep:vocabulary-changed")),
  );
  await expect(menu.locator(".word-popover-translation")).toHaveText("printer");
  await expect(menu).toHaveAttribute("data-word-state", "new");
  await expect(
    menu.getByRole("button", { name: "Ajouter à ma collection", exact: true }),
  ).toBeVisible();
  await expect(
    menu.getByRole("button", { name: "Traduire", exact: true }),
  ).toBeVisible();
  stage = "incomplete";
  await page.evaluate(() =>
    window.dispatchEvent(new Event("frenchprep:vocabulary-changed")),
  );
  await expect(menu).toHaveAttribute("data-word-state", "incomplete");
  await expect(menu).toContainText("À compléter");
  await expect(
    menu.getByRole("button", { name: "Compléter la fiche", exact: true }),
  ).toBeVisible();
  await menu.getByRole("button", { name: "Traduire", exact: true }).click();
  await expect(translation).toContainText("printer; printing company");
  const currentMenu = (await menu.elementHandle())!;
  stage = "complete";
  queueJobs[0].status = "completed";
  queueJobs[0].saved = { id: "imprimeur-state-test", french: "un imprimeur" };
  await expect(menu).toHaveAttribute("data-word-state", "saved");
  expect(await currentMenu.evaluate((element) => element.isConnected)).toBe(
    true,
  );
  await expect(menu).toContainText("Ajouté à votre dictionnaire");
  await expect(page.locator(".lexical-modal")).toHaveCount(0);
  await expect(translation).toHaveCount(0);
  await expect(
    menu.getByRole("button", { name: "Traduire", exact: true }),
  ).toHaveCount(0);
  await expect(
    menu.getByRole("button", { name: "Compléter la fiche", exact: true }),
  ).toHaveCount(0);
  await expect(
    menu.getByRole("button", { name: "Ajouter à ma collection", exact: true }),
  ).toHaveCount(0);
  await expect(
    menu.getByRole("button", { name: "Ouvrir la fiche", exact: true }),
  ).toBeVisible();
  await expect(menu.locator(".word-popover-translation")).toHaveText("printer");
  await menu.getByRole("button", { name: "Fermer les actions du mot" }).click();
  await word.click();
  await expect(menu).toHaveAttribute("data-word-state", "saved");
  await expect(
    menu.getByRole("button", { name: "Traduire", exact: true }),
  ).toHaveCount(0);
  expect(translations).toBe(1);
});
