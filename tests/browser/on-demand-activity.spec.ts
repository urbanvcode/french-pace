// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { showAs } from "./activites-fixture";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
});

test("custom activities can be deleted from cards and lists, while planned activities have no delete action", async ({
  page,
}) => {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
  const dateKey = await page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  let tasks = ["custom-card", "custom-list", "planned"].map((id) => ({
    scheduleId: id === "planned" ? "plan" : "on-demand-test",
    dateKey,
    custom: id !== "planned",
    activity: {
      id,
      title: id,
      skill: "grammar",
      learningStage: "recognition",
      cefrLevel: "B1",
      minutes: 15,
    },
  }));
  let deleted = 0;
  await page.route("**/api/scheduled-activities/on-demand", (route) => {
    expect(route.request().method()).toBe("DELETE");
    const body = route.request().postDataJSON();
    tasks = tasks.filter((task) => task.activity.id !== body.activityId);
    deleted++;
    return route.fulfill({ json: { ok: true } });
  });
  await page.route(/\/api\/scheduled-activities(?:\?|$)/, (route) =>
    route.fulfill({ json: { tasks } }),
  );
  await page.goto("/flashcards?tab=activities");
  const deleteCard = page.getByRole("button", {
    name: "Supprimer l’activité personnalisée : custom-card",
    exact: true,
  });
  await page.getByRole("button", { name: "Voir le détail : custom-card" }).click();
  await expect(deleteCard).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Supprimer l’activité personnalisée : planned",
      exact: true,
    }),
  ).toHaveCount(0);
  // Delete is on the card's back.
  await deleteCard.click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Annuler" })
    .click();
  expect(deleted).toBe(0);
  await deleteCard.click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Supprimer", exact: true })
    .click();
  await expect(deleteCard).toHaveCount(0);
  await showAs(page, "Liste");
  await page
    .getByRole("button", {
      name: "Supprimer l’activité personnalisée : custom-list",
      exact: true,
    })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Supprimer", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: /Supprimer l’activité personnalisée/ }),
  ).toHaveCount(0);
  expect(deleted).toBe(2);
});

test("on-demand popup offers the six current skills and opens today's chosen practice", async ({
  page,
}) => {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
  let created: any = null;
  let creationCalls = 0;
  let firstRequestId = "";
  await page.route("**/api/scheduled-activities/on-demand", (route) => {
    creationCalls++;
    created = route.request().postDataJSON();
    if (creationCalls === 1) {
      firstRequestId = created.requestId;
      return route.fulfill({
        status: 503,
        json: { error: "Réessayez la création." },
      });
    }
    expect(created.requestId).toBe(firstRequestId);
    return route.fulfill({
      json: { scheduleId: "on-demand-test", activityId: created.requestId },
    });
  });
  await page.route(/\/api\/scheduled-activities(?:\?|$)/, (route) => {
    if (!created) return route.fulfill({ json: { tasks: [] } });
    const activity = {
      id: created.requestId,
      skill: created.skill,
      category: created.skill,
      title: "Mobilité et environnement",
      minutes: created.minutes,
      cefrLevel: created.level,
      learningStage: "recognition",
      requestedFormat: "reading",
    };
    const attempt = {
      id: "on-demand-attempt",
      requestId: created.requestId,
      scheduleId: "on-demand-test",
      activityId: activity.id,
      activity,
      status: "in_progress",
      provider: "gemini",
      exercise: {
        format: "reading",
        title: "Deux points de vue sur la mobilité",
        instructions: "Lisez les textes.",
        passages: [
          { title: "Texte A", text: "Camille prend le bus." },
          { title: "Texte B", text: "Alex préfère le vélo." },
        ].slice(0, created.readingPassageCount),
        questions: [
          {
            id: "q1",
            question: "Quel transport utilise Camille ?",
            practiceFormat: "choice",
            responseType: "choice",
            options: ["Le bus", "Le vélo", "Le train", "La voiture"],
          },
        ],
        hints: [],
      },
      responses: {},
      revision: 0,
      feedback: null,
      helpUsed: false,
      writingPrompt: null,
      submissions: [],
      createdAt: "2026-10-15T12:00:00Z",
    };
    if (route.request().method() === "POST")
      return route.fulfill({ json: { attempt } });
    return route.fulfill({
      json: {
        task: {
          scheduleId: "on-demand-test",
          dateKey: created.dateKey,
          activity,
        },
        resources: null,
        history: [],
        attempt: null,
      },
    });
  });
  await page.goto("/flashcards?tab=activities");
  await page
    .getByRole("button", { name: "Créer une activité pour aujourd’hui" })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Une activité pour aujourd’hui",
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("select")).toHaveCount(0);
  await expect(
    dialog
      .getByRole("group", { name: "Compétence", exact: true })
      .getByRole("button"),
  ).toHaveCount(6);
  // Écriture offers every écrit format; task 3 says it comes with documents.
  const back = dialog.getByRole("button", { name: "Quel exercice ?" });
  const skills = dialog.getByRole("button", { name: "Que voulez-vous travailler ?" });
  await dialog.getByRole("button", { name: "Écriture", exact: true }).click();
  const writingTypes = dialog.getByRole("group", { name: "Type d’écrit" });
  await expect(writingTypes.getByRole("button", { name: /Tâche 3/ })).toContainText("2 documents à lire");
  await dialog.getByRole("button", { name: "TEF Canada", exact: true }).click();
  await expect(writingTypes.getByRole("button", { name: /Section A/ })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "TCF Canada", exact: true }).click();
  // A single choice moves on by itself, and the path goes back to change it.
  await writingTypes.getByRole("button", { name: /Tâche 3/ }).click();
  await expect(dialog.getByRole("region", { name: "Vos choix" })).toContainText("Tâche 3");
  await skills.click();
  await dialog.getByRole("button", { name: "Lecture", exact: true }).click();
  await expect(dialog.getByRole("button", { name: /Deux textes et quiz/ })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: /Un texte et quiz/ }).click();
  await expect(dialog.getByRole("region", { name: "Vos choix" })).toContainText("Un texte et quiz");
  await back.click();
  await expect(dialog.getByRole("button", { name: /Un texte et quiz/ })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog.getByLabel("Sujet ou notion").fill("Mobilité et environnement");
  await dialog.getByRole("button", { name: "B2", exact: true }).click();
  await dialog.getByRole("button", { name: "20 min", exact: true }).click();
  await page.screenshot({
    path: test.info().outputPath("on-demand-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog).toBeVisible();
  // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
  await page.screenshot({
    path: test.info().outputPath("on-demand-mobile.png"),
    fullPage: true,
  });
  await dialog.getByRole("button", { name: "Créer et commencer" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Réessayez la création.",
  );
  await expect(dialog.getByLabel("Sujet ou notion")).toHaveValue(
    "Mobilité et environnement",
  );
  await dialog.getByRole("button", { name: "Créer et commencer" }).click();
  await expect(page).toHaveURL(/schedule=on-demand-test/);
  await expect(
    page.getByRole("heading", { name: "Deux points de vue sur la mobilité" }),
  ).toBeVisible();
  expect(created).toMatchObject({
    skill: "reading",
    format: "reading",
    readingPassageCount: 1,
    level: "B2",
    minutes: 20,
    topic: "Mobilité et environnement",
  });
  expect(created.dateKey).toBe(
    await page.evaluate(() => {
      const date = new Date();
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    }),
  );
});

test("listening generator offers solo news, explanation and argument without forcing a topic", async ({
  page,
}) => {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
  await page.route(/\/api\/scheduled-activities(?:\?|$)/, (route) =>
    route.fulfill({ json: { tasks: [] } }),
  );
  await page.goto("/flashcards?tab=activities");
  await page
    .getByRole("button", { name: "Créer une activité pour aujourd’hui" })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Une activité pour aujourd’hui",
  });
  await dialog
    .getByRole("group", { name: "Compétence", exact: true })
    .getByRole("button")
    .filter({ hasText: "Écoute" })
    .click();
  const modes = dialog.getByRole("group", {
    name: "Document à écouter",
    exact: true,
  });
  await expect(modes.getByRole("button")).toHaveCount(4);
  for (const label of [
    "Bulletin d’actualité",
    "Comprendre un sujet",
    "Point de vue argumenté",
  ]) {
    await modes.getByRole("button", { name: new RegExp(label) }).click();
    await expect(
      modes.getByRole("button", { name: new RegExp(label) }),
    ).toHaveAttribute("aria-pressed", "true");
  }
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(dialog.getByLabel("Sujet ou notion")).toHaveValue("");
  await expect(dialog.getByRole("region", { name: "Vos choix" })).toContainText("Point de vue argumenté");
  await dialog.screenshot({
    path: test.info().outputPath("solo-listening-generator.png"),
  });
});
