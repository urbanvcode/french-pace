import { test, expect, type Page } from "@playwright/test";

const activity = {
  id: "browser-mission",
  skill: "grammar",
  title: "Introduction au subjonctif présent",
  grammarTopicId: "subjonctif-present",
  minutes: 15,
  learningStage: "recall",
  cefrLevel: "B2",
  guidance:
    "Sans notes, complétez les phrases exprimant la volonté et la nécessité.",
  focusItems: ["il faut que", "bien que"],
  steps: [
    "Identifier les déclencheurs.",
    "Répondre sans notes.",
    "Vérifier la conjugaison.",
  ],
  deliverable: "Des phrases correctes au subjonctif.",
};
const task = {
  scheduleId: "browser-schedule",
  dateKey: "2026-10-13",
  activity,
};
const exercise = {
  format: "interactive",
  title: "Préparer une sortie",
  instructions: "Complétez les trois phrases.",
  hints: ["Le subjonctif suit la nécessité."],
  questions: [0, 1, 2].map((i) => ({
    id: `q${i}`,
    question: `Il faut que tu ___ prêt (${i + 1}).`,
    practiceFormat: "typed_gap",
    responseType: "text",
    options: [],
  })),
};
function attempt(id = "attempt-1") {
  return {
    id,
    requestId: "0b1cc982-3a2f-44a0-a03d-b6897a10a402",
    scheduleId: task.scheduleId,
    activityId: activity.id,
    activity,
    status: "in_progress",
    provider: "gemini",
    exercise,
    responses: {},
    revision: 0,
    feedback: null,
    helpUsed: false,
    error: null,
    createdAt: "2026-10-13T06:00:00Z",
    completedAt: null,
    writingPrompt: null,
    submissions: [],
  };
}
async function setup(page: Page) {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
}

test("reading mission shows its two texts and quiz inside Activities", async ({ page }) => {
  await setup(page);
  const reading = {
    ...activity,
    id: "reading-mission",
    skill: "reading",
    category: "reading",
    title: "Distinguer faits et opinions",
    guidance: "Comparez deux avis sur le transport.",
    learningStage: "recognition",
    focusItems: [],
  };
  const readingExercise = {
    format: "reading",
    title: "Deux avis sur le trajet",
    instructions: "Lisez les deux textes puis répondez aux questions.",
    passages: [
      { title: "Texte A — Un trajet partagé", text: "Le trajet coûte dix euros. Camille estime que c'est pratique." },
      { title: "Texte B — Un trajet en bus", text: "Le bus part à huit heures. Alex préfère ce moyen de transport." },
    ],
    questions: [{
      id: "q1",
      question: "Quel fait est vérifiable dans le texte A ?",
      practiceFormat: "choice",
      responseType: "choice",
      options: ["Le prix du trajet", "Le confort ressenti", "La préférence de Camille", "Le goût d'Alex"],
    }, {
      id: "q2",
      question: "À quelle heure part le bus dans le texte B ?",
      practiceFormat: "choice",
      responseType: "choice",
      options: ["À sept heures", "À huit heures", "À neuf heures", "À dix heures"],
    }],
    hints: [],
  };
  await page.route("**/api/scheduled-activities?**", (route) => route.fulfill({ json: {
    task: { ...task, activity: reading },
    resources: null,
    history: [{ id: "attempt-1", title: readingExercise.title, status: "in_progress", format: "reading", createdAt: "2026-10-13T06:00:00Z", helpUsed: false }],
    attempt: { ...attempt(), activity: reading, activityId: reading.id, exercise: readingExercise },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=reading-mission");
  await expect(page.getByText("Texte A — Un trajet partagé")).toBeVisible();
  await expect(page.getByText("Texte B — Un trajet en bus")).toBeVisible();
  await expect(page.getByText("Quel fait est vérifiable dans le texte A ?")).toBeVisible();
  await expect(page.getByText("À quelle heure part le bus dans le texte B ?")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Le prix du trajet" })).toBeVisible();
  const firstOption = page.getByRole("button", { name: "Le prix du trajet" });
  const word = firstOption.locator(".interactive-word", { hasText: "prix" });
  await word.hover();
  await expect(page.locator(".interactive-word-hover-box")).toBeVisible();
  await word.click();
  await expect(firstOption).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("dialog", { name: "Actions pour prix" })).toBeVisible();
  await page.getByRole("button", { name: "Fermer les actions du mot" }).click();
  await page.getByRole("button", { name: "Le confort ressenti" }).click();
  await expect(page.getByRole("button", { name: "Le confort ressenti" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Le prix du trajet" }).click();
  await page.getByRole("button", { name: "Suivante" }).click();
  await expect(page.getByText("À quelle heure part le bus dans le texte B ?")).toBeVisible();
  await expect(page.getByText("Quel fait est vérifiable dans le texte A ?")).toHaveCount(0);
  await page.getByRole("button", { name: "Précédente" }).click();
  await expect(page.getByRole("button", { name: "Le prix du trajet" })).toHaveAttribute("aria-pressed", "true");
});
test("reading correction separates the chosen and correct answers", async ({ page }) => {
  await setup(page);
  const reading = { ...activity, skill: "reading", category: "reading", id: "reading-review", focusItems: [] };
  const question = {
    id: "q1", question: "Quel conseil donne le syndic ?", responseType: "choice", practiceFormat: "choice",
    options: ["Installer soi-même", "Ignorer l'aide", "Demander un devis", "Attendre"],
  };
  const feedback = {
    summary: "À revoir.", nextStep: "Repérez le conseil dans le texte B.",
    answers: [{ questionId: "q1", verdict: "incorrect", correction: "Demander un devis", explanation: "Le texte B recommande un devis détaillé.", alternatives: [] }],
  };
  await page.route("**/api/scheduled-activities?**", (route) => route.fulfill({ json: {
    task: { ...task, activity: reading }, resources: null,
    history: [{ id: "attempt-1", title: "Lecture", status: "completed", format: "reading", createdAt: "2026-10-13T06:00:00Z", helpUsed: false }],
    attempt: { ...attempt(), activity: reading, activityId: reading.id, status: "completed", exercise: {
      format: "reading", title: "Lecture", instructions: "Lisez les deux textes puis répondez aux questions.",
      passages: [{ title: "Texte A", text: "Un texte de lecture." }, { title: "Texte B", text: "Le syndic recommande un devis détaillé." }],
      questions: [question], hints: [],
    }, responses: { q1: "Installer soi-même" }, feedback },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=reading-review");
  await page.getByRole("button", { name: "Revoir les questions" }).click();
  await expect(page.getByText("VOTRE RÉPONSE")).toBeVisible();
  await expect(page.getByText("RÉPONSE ATTENDUE")).toBeVisible();
  await expect(page.getByText("Le texte B recommande un devis détaillé.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Demander un devis/ })).toContainText("Bonne réponse");
  const correctedOption = page.getByRole("button", { name: /Demander un devis/ });
  await correctedOption.locator(".interactive-word", { hasText: "devis" }).click();
  await expect(page.getByRole("dialog", { name: "Actions pour devis" })).toBeVisible();
  await expect(correctedOption).toHaveAttribute("aria-pressed", "false");
});

test("collection resumes the saved attempt and toggles completion from cards and lists", async ({
  page,
}) => {
  await setup(page);
  const tasks = [
    {
      ...task,
      activity: { ...activity, checked: false },
      resumeAttemptId: "attempt-1",
    },
  ];
  let writes = 0,
    generations = 0;
  await page.route("**/api/schedule/browser-schedule/day", (route) => {
    const body = route.request().postDataJSON();
    tasks[0].activity.checked = body.checked;
    writes++;
    return route.fulfill({ json: { day: {} } });
  });
  await page.route("**/api/scheduled-activities**", (route) => {
    if (route.request().method() === "POST") {
      generations++;
      return route.fulfill({ json: {} });
    }
    const url = new URL(route.request().url());
    if (url.searchParams.has("attempt"))
      return route.fulfill({ json: { attempt: attempt() } });
    if (url.searchParams.has("activity"))
      return route.fulfill({
        json: {
          task: tasks[0],
          resources: null,
          history: [
            {
              id: "attempt-1",
              status: "in_progress",
              title: exercise.title,
              createdAt: "2026-10-13T06:00:00Z",
            },
          ],
          attempt: attempt(),
        },
      });
    return route.fulfill({ json: { tasks } });
  });
  await page.goto("/flashcards?tab=activities");
  const collection = page.getByRole("region", { name: "Activités planifiées" });
  await collection
    .getByRole("button", { name: "Toutes les activités", exact: true })
    .click();
  await expect(
    collection.getByRole("button", { name: /^Reprendre l’activité :/ }),
  ).toBeVisible();
  await collection
    .getByRole("button", { name: /^Marquer comme terminée :/ })
    .click();
  await expect(
    collection.getByRole("button", { name: /^Marquer comme non terminée :/ }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(writes).toBe(1);
  await collection
    .getByRole("button", { name: "Vue liste", exact: true })
    .click();
  await collection
    .getByRole("button", { name: /^Marquer comme non terminée :/ })
    .click();
  await expect(
    collection.getByRole("button", { name: /^Marquer comme terminée :/ }),
  ).toHaveAttribute("aria-pressed", "false");
  expect(writes).toBe(2);
  await page.reload();
  await expect(
    collection.getByRole("button", { name: /^Reprendre l’activité :/ }),
  ).toBeVisible();
  await collection
    .getByRole("button", { name: /^Reprendre l’activité :/ })
    .click();
  await expect(page).toHaveURL(/attempt=attempt-1/);
  await expect(
    page.getByRole("heading", { name: exercise.title, exact: true }),
  ).toBeVisible();
  expect(generations).toBe(0);
});
test("recall mission generates, saves, explains, resumes history and starts fresh without auto-completion", async ({
  page,
}) => {
  await setup(page);
  let value: any = null,
    generation = 0,
    validations = 0;
  const history: any[] = [];
  await page.route("**/api/schedule/browser-schedule/day", async (route) => {
    validations++;
    await route.fulfill({ json: { day: {} } });
  });
  await page.route("**/api/scheduled-activities**", async (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "GET") {
      if (url.searchParams.has("attempt"))
        return route.fulfill({ json: { attempt: value } });
      return route.fulfill({
        json: {
          task,
          resources: {
            candidates: [],
            selected: null,
            createHref: "/grammar?topic=subjonctif-present",
            topicKey: "grammar:subjonctif-present",
          },
          history,
          attempt: value?.status === "completed" ? null : value,
        },
      });
    }
    const body = route.request().postDataJSON();
    if (body.action === "generate") {
      generation++;
      value = attempt(`attempt-${generation}`);
      history.unshift({
        id: value.id,
        status: value.status,
        format: "interactive",
        title: exercise.title,
        createdAt: value.createdAt,
        helpUsed: false,
      });
      return route.fulfill({ json: { attempt: value } });
    }
    if (body.action === "save") {
      value.responses = body.responses;
      value.revision++;
      return route.fulfill({ json: { revision: value.revision } });
    }
    if (body.action === "help") {
      value.helpUsed = true;
      return route.fulfill({ json: { ok: true } });
    }
    if (body.action === "evaluate") {
      value.status = "completed";
      history[0].status = "completed";
      value.feedback = {
        summary: "Vous avez correctement employé le subjonctif.",
        nextStep: "Exprimez maintenant votre volonté.",
        answers: exercise.questions.map((q) => ({
          questionId: q.id,
          verdict: "correct",
          correction: "sois",
          explanation:
            "Il faut que exprime la nécessité et exige le subjonctif présent du verbe être.",
          alternatives: [],
        })),
      };
      return route.fulfill({ json: { attempt: value } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto(
    "/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission",
  );
  const mission = page.getByRole("region", { name: "Mission planifiée" });
  await expect(
    mission.getByRole("heading", { name: "Préparer une sortie" }),
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("recall-mission.png"),
    fullPage: true,
  });
  expect(generation).toBe(1);
  await expect(
    mission.getByText("Le subjonctif suit la nécessité."),
  ).toHaveCount(0);
  await expect(
    mission.getByRole("button", { name: "Créer la leçon" }),
  ).toHaveCount(0);
  const inputs = mission.locator("textarea");
  await inputs.nth(0).fill("sois");
  await inputs.nth(1).fill("sois");
  await inputs.nth(2).fill("sois");
  await mission
    .getByRole("button", { name: "Corriger et expliquer avec l’IA" })
    .click();
  await expect(
    mission.getByText("Vous avez correctement employé le subjonctif."),
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("ai-feedback.png"),
    fullPage: true,
  });
  expect(validations).toBe(0);
  await mission.getByRole("button", { name: "Afficher l’aide" }).click();
  await expect(
    mission.getByRole("button", { name: "Créer la leçon" }),
  ).toBeVisible();
  await mission
    .getByRole("button", { name: "Valider l’activité", exact: true })
    .click();
  await expect.poll(() => validations).toBe(1);
  await mission
    .getByRole("button", { name: "Nouvelle pratique", exact: true })
    .click();
  await expect.poll(() => generation).toBe(2);
  expect(history).toHaveLength(2);
  await page.reload();
  await expect(
    mission.getByRole("heading", { name: "Préparer une sortie" }),
  ).toBeVisible();
  expect(generation).toBe(2);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test("discovery offers material first and remembers a selected matching resource", async ({
  page,
}) => {
  await setup(page);
  let generation = 0,
    selected = "";
  const resource = {
    id: "lesson-1",
    title: "Le subjonctif présent",
    href: "/grammar/lesson-1",
  };
  await page.route("**/api/scheduled-activities**", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: {
          task: {
            ...task,
            activity: {
              ...activity,
              learningStage: "discovery",
              guidance: "Découvrez le subjonctif présent.",
            },
          },
          resources: {
            candidates: [resource],
            selected: resource,
            createHref: "/grammar?topic=subjonctif-present",
          },
          history: [],
          attempt: null,
        },
      });
    const body = route.request().postDataJSON();
    if (body.action === "generate") generation++;
    if (body.action === "resource") {
      selected = body.resourceId;
      return route.fulfill({ json: { resource } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto(
    "/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission",
  );
  await expect(
    page.getByRole("button", { name: "Ouvrir la leçon", exact: true }),
  ).toBeVisible();
  expect(generation).toBe(0);
  await page
    .getByRole("button", { name: "Ouvrir la leçon", exact: true })
    .click();
  await expect.poll(() => selected).toBe(resource.id);
  await expect(page.getByRole("dialog", { name: resource.title })).toBeVisible();
  await expect(page).toHaveURL(/flashcards\?tab=activities/);
});

test("manual AI generation opens a writing mission and preserves its draft with recall help hidden", async ({
  page,
}) => {
  await setup(page);
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:ai-provider", "manual"),
  );
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "manual", configured: true }] }),
  );
  let value: any = null;
  let draft = {
    text: "",
    revision: 0,
    snapshotsJson: "[]",
    updatedAt: "2026-10-13T06:00:00Z",
  };
  const writingExercise = {
    format: "writing",
    title: "Un dialogue avant la sortie",
    instructions:
      "Écrivez cinq répliques exprimant volonté et nécessité pour préparer une sortie de groupe.",
    suggestedWords: 60,
    hints: ["Il faut que est suivi du subjonctif."],
  };
  await page.route("**/api/scheduled-activities**", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: {
          task,
          resources: {
            candidates: [],
            selected: null,
            createHref: "/grammar?topic=subjonctif-present",
          },
          history: value
            ? [
                {
                  id: value.id,
                  status: value.status,
                  title: writingExercise.title,
                  createdAt: value.createdAt,
                },
              ]
            : [],
          attempt: value,
        },
      });
    const body = route.request().postDataJSON();
    if (body.action === "help") return route.fulfill({ json: { ok: true } });
    if (!body.response) {
      value = { ...attempt(), status: "pending", exercise: null };
      return route.fulfill({
        json: {
          attempt: value,
          prompt: "Créez un dialogue inédit adapté à la mission.",
        },
      });
    }
    if (body.response === "invalid")
      return route.fulfill({
        status: 400,
        json: {
          error: "Réponse JSON invalide : réessayez sans perdre votre demande.",
        },
      });
    value = {
      ...attempt(),
      exercise: writingExercise,
      writingPrompt: {
        id: "writing-activity",
        lessonId: null,
        promptType: "scheduled_activity",
        title: writingExercise.title,
        instructions: writingExercise.instructions,
        englishInstructions: null,
        examType: "general",
        minWords: null,
        maxWords: null,
        tagsJson: "[]",
        generated: false,
        suggestedWords: 60,
        targetCefr: "B2",
        createdAt: "2026-10-13T06:00:00Z",
      },
    };
    return route.fulfill({ json: { attempt: value } });
  });
  await page.route("**/api/writing/draft**", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { draft } });
    const body = route.request().postDataJSON();
    draft = { ...draft, text: body.text, revision: draft.revision + 1 };
    return route.fulfill({ json: { draft } });
  });
  await page.goto(
    "/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission",
  );
  await expect(page.getByLabel("Réponse de l’IA")).toBeVisible();
  await page.getByLabel("Réponse de l’IA").fill("invalid");
  await page
    .getByRole("button", { name: "Utiliser la réponse IA", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Mission planifiée" }).getByRole("alert"),
  ).toContainText("Réponse JSON invalide");
  await page
    .getByLabel("Réponse de l’IA")
    .fill(JSON.stringify(writingExercise));
  await page
    .getByRole("button", { name: "Utiliser la réponse IA", exact: true })
    .click();
  await expect(
    page.getByText(writingExercise.instructions, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: writingExercise.title, exact: true }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("heading", {
      name: "Historique de vos essais",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "La consigne", exact: true }),
  ).toHaveCount(1);
  const historyControl = page.getByRole("button", {
    name: "Historique (1)",
    exact: true,
  });
  const newControl = page.getByRole("button", {
    name: "Nouvelle pratique",
    exact: true,
  });
  const completeControl = page.getByRole("button", {
    name: "Valider l’activité",
    exact: true,
  });
  expect(
    Math.abs(
      (await historyControl.boundingBox())!.y -
        (await newControl.boundingBox())!.y,
    ),
  ).toBeLessThan(2);
  expect(
    Math.abs(
      (await completeControl.boundingBox())!.y -
        (await newControl.boundingBox())!.y,
    ),
  ).toBeLessThan(2);
  expect(
    await newControl.evaluate((el) => getComputedStyle(el).borderRadius),
  ).toEqual(
    await historyControl.evaluate((el) => getComputedStyle(el).borderRadius),
  );
  await expect(
    page.getByRole("tab", { name: "Exemple", exact: true }),
  ).toHaveCount(0);
  await page
    .getByLabel("Votre réponse", { exact: true })
    .fill("Il faut que nous soyons prêts. Je veux que tu viennes avec nous.");
  await expect
    .poll(() => draft.text)
    .toContain("Il faut que nous soyons prêts");
  await page.reload();
  await expect(page.getByLabel("Votre réponse", { exact: true })).toHaveValue(
    draft.text,
  );
  await page.screenshot({
    path: test.info().outputPath("writing-mission.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Afficher l’aide", exact: true })
    .click();
  await expect(
    page.getByRole("tab", { name: "Exemple", exact: true }),
  ).toBeVisible();
});

test("activity collection scales through cards and sortable lists with shared filters and icon tooltips", async ({
  page,
}) => {
  await setup(page);
  const today = new Date();
  const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const tasks = Array.from({ length: 60 }, (_, i) => ({
    ...task,
    dateKey,
    activity: {
      ...activity,
      id: `collection-${i}`,
      title: `Mission ${String(i).padStart(2, "0")}`,
      skill: i % 2 ? "vocabulary" : "grammar",
      guidance:
        "Un objectif précis à travailler dans une situation quotidienne.",
      learningStage: i % 3 ? "application" : "recall",
      cefrLevel: i % 2 ? "B1" : "B2",
      minutes: 15 + i,
    },
  }));
  await page.route("**/api/scheduled-activities**", (route) =>
    route.fulfill({ json: { tasks } }),
  );
  await page.goto("/flashcards?tab=activities");
  const collection = page.getByRole("region", { name: "Activités planifiées" });
  await expect(collection.getByRole("heading", { level: 3 })).toHaveCount(12);
  await expect(
    collection.getByText("1–12 sur 60 activités", { exact: true }),
  ).toBeVisible();
  await collection
    .getByRole("button", { name: "Page suivante", exact: true })
    .click();
  await expect(
    collection.getByRole("heading", { name: "Mission 12", exact: true }),
  ).toBeVisible();
  await collection
    .getByRole("button", { name: "Grammaire", exact: true })
    .hover();
  await expect(
    page.getByRole("tooltip", { name: "Grammaire", exact: true }),
  ).toBeVisible();
  await collection
    .getByRole("button", { name: "Grammaire", exact: true })
    .click();
  await expect(
    collection.getByText("1–12 sur 30 activités", { exact: true }),
  ).toBeVisible();
  await collection
    .getByRole("button", { name: "Vue liste", exact: true })
    .click();
  await expect(collection.locator("tbody tr")).toHaveCount(25);
  await expect(
    collection.getByText("1–25 sur 30 activités", { exact: true }),
  ).toBeVisible();
  await collection
    .getByRole("button", { name: "Trier par durée", exact: true })
    .click();
  await collection
    .getByRole("button", { name: "Trier par durée", exact: true })
    .click();
  await expect(collection.locator("tbody tr").first()).toContainText(
    "Mission 58",
  );
  await collection
    .getByRole("searchbox", { name: "Rechercher une activité", exact: true })
    .fill("mission 08");
  await expect(collection.locator("tbody tr")).toHaveCount(1);
  await collection
    .getByRole("button", { name: "Réinitialiser les filtres", exact: true })
    .click();
  await expect(collection.locator("tbody tr")).toHaveCount(25);
  await collection
    .getByRole("button", { name: "Filtres détaillés", exact: true })
    .click();
  await expect(collection.getByText("Du", { exact: true })).toBeVisible();
  await expect(collection.getByRole("radio")).toHaveCount(0);
  const dateField = collection.getByLabel("Du", { exact: true });
  expect((await dateField.boundingBox())!.height).toBeLessThanOrEqual(44);
  await collection.locator('summary[aria-label="Étape"]').click();
  await collection
    .getByRole("radio", { name: "Rappel espacé", exact: true })
    .click();
  await expect(collection.getByRole("radio")).toHaveCount(0);
  await expect(collection.locator("tbody tr")).toHaveCount(20);
  await page.reload();
  await expect(
    collection.getByRole("button", { name: "Vue liste", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await collection
    .getByRole("button", { name: "Vue cartes", exact: true })
    .click();
  await expect(collection.getByRole("heading", { level: 3 })).toHaveCount(12);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expect(
    collection.getByRole("button", { name: "Vue cartes", exact: true }),
  ).toHaveText("");
});

test("missed activities badge filters unfinished past activities in both views", async ({ page }) => {
  await setup(page);
  const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const tasks = [
    { ...task, dateKey: dateKey(yesterday), activity: { ...activity, id: "missed-one", title: "Mission manquée 1", checked: false } },
    { ...task, dateKey: dateKey(yesterday), activity: { ...activity, id: "missed-two", title: "Mission manquée 2", checked: false } },
    { ...task, dateKey: dateKey(yesterday), activity: { ...activity, id: "completed", title: "Mission terminée", checked: true } },
    { ...task, dateKey: dateKey(new Date()), activity: { ...activity, id: "today", title: "Mission du jour", checked: false } },
  ];
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: { tasks } }));
  await page.goto("/flashcards?tab=activities");
  const collection = page.getByRole("region", { name: "Activités planifiées" });
  const missed = collection.getByRole("button", { name: "Activités manquées et non terminées" });
  await expect(missed).toContainText("2");
  await missed.click();
  await expect(missed).toHaveAttribute("aria-pressed", "true");
  await expect(collection.getByRole("heading", { name: /Mission manquée/ })).toHaveCount(2);
  await expect(collection.getByRole("heading", { name: "Mission du jour" })).toHaveCount(0);
  await collection.getByRole("button", { name: "Vue liste" }).click();
  await expect(collection.locator("tbody tr")).toHaveCount(2);
});
