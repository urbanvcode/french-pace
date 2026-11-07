import { test, expect, type Page } from "./fixtures";
import {
  initializeStudioExercises,
  studioSet,
  saveStudioSet,
  ensureStudioRevision,
} from "../../src/lib/grammar-lab/studio-exercises";
import { generatedStudioFixture } from "../helpers/studio-generated-fixture";
import { validateStudioGenerated } from "../../src/lib/grammar-lab/studio-generation";
import type { StudioLesson } from "../../src/lib/grammar-lab/studio-fixtures";
import { db } from "../../src/lib/db";
import { STUDIO_LESSONS } from "../../src/lib/grammar-lab/studio-fixtures";
import { initialStudioExamples } from "../../src/lib/grammar-lab/studio-examples";
const testSessions = new Map<string, string[]>();

test.beforeEach(async ({ page, request }, info) => {
  // Each test starts its quiz afresh: an open attempt would otherwise come back answered.
  await db.grammarLabSession.deleteMany({ where: { mode: "studio-quiz-attempt" } });
  const setting = await request.post("/api/settings/ai-provider", {
    data: { action: "change", provider: "codex-cli" },
  });
  expect(setting.ok()).toBe(true);
  const created: string[] = [];
  testSessions.set(info.testId, created);
  await page.route("**/api/grammar-lab/studio/exercises", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const body = route.request().postDataJSON();
    if (body.action !== "start") return route.continue();
    const response = await route.fetch({
      postData: JSON.stringify({
        ...body,
        replay: body.sessionId ? body.replay : true,
      }),
    });
    const data = await response.json();
    if (data.id && !body.sessionId) created.push(data.id);
    return route.fulfill({ response, json: data });
  });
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
const answerRows = (page: Page) => page.locator("[data-choice-rows] [role=radio]");
async function chooseAndCheck(page: Page, index: number) {
  await answerRows(page).nth(index).click();
  await page.locator('[data-quiz-primary="check"]').click();
  await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
}

test("worked examples keep their highlights, refresh atomically and preserve content on failure", async ({
  page,
}) => {
  const examples = initialStudioExamples(STUDIO_LESSONS[1]),
    fresh = structuredClone(examples);
  fresh.forEach((e) => {
    e.sentence.text = `Voilà : ${e.sentence.text}`;
  });
  let calls = 0;
  await page.route("**/api/grammar-lab/studio/examples?*", (r) =>
    r.fulfill({ json: { examples: calls > 1 ? fresh : examples } }),
  );
  await page.route("**/api/grammar-lab/studio/examples", (r) => {
    expect(r.request().postDataJSON().provider).toBe("codex-cli");
    calls++;
    return calls === 1
      ? r.fulfill({
          status: 503,
          json: { error: "Exemples momentanément indisponibles." },
        })
      : r.fulfill({ json: { examples: fresh } });
  });
  await page.goto("/grammar-lab/studio?lesson=pronouns");
  const nav = page.getByRole("navigation", { name: "Sections de la leçon" });
  await nav.getByRole("button", { name: /Exemples/ }).click();
  const region = page.getByRole("region", {
    name: "Exemples expliqués",
    exact: true,
  });
  await expect(region.locator("article")).toHaveCount(3);
  const navBoxes = await nav
    .getByRole("button")
    .evaluateAll((elements) =>
      elements.map((el) => el.getBoundingClientRect().top),
    );
  expect(Math.max(...navBoxes) - Math.min(...navBoxes)).toBeLessThan(2);
  const card = region.locator("article").first(),
    translation = await card
      .getByRole("button", { name: "Voir la traduction anglaise", exact: true })
      .boundingBox(),
    audio = await card
      .getByRole("button", { name: "Écouter la phrase", exact: true })
      .boundingBox();
  expect(
    Math.abs(
      translation!.y + translation!.height / 2 - audio!.y - audio!.height / 2,
    ),
  ).toBeLessThan(1);
  expect(calls).toBe(0);
  await expect(
    region.getByRole("button", { name: "Écouter la phrase", exact: true }),
  ).toHaveCount(3);
  await page.getByRole("button", { name: "Suivant", exact: true }).click();
  await expect(nav.getByRole("button", { name: /Repères/ })).toHaveAttribute(
    "aria-current",
    "step",
  );
  await page.getByRole("button", { name: "Précédent", exact: true }).click();
  await expect(nav.getByRole("button", { name: /Exemples/ })).toHaveAttribute(
    "aria-current",
    "step",
  );
  await region
    .getByRole("button", {
      name: "Générer trois nouveaux exemples",
      exact: true,
    })
    .click();
  await expect(region.getByRole("alert")).toContainText("indisponibles");
  await expect(region.locator("article").first()).toContainText(
    examples[0].sentence.text,
  );
  await region
    .getByRole("button", {
      name: "Générer trois nouveaux exemples",
      exact: true,
    })
    .click();
  await expect(region.locator("article").first()).toContainText(
    fresh[0].sentence.text,
  );
  await page.reload();
  await expect(region.locator("article").first()).toContainText(
    fresh[0].sentence.text,
  );
  expect(calls).toBe(2);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-theme", "dark"),
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test.afterEach(async ({ request }, info) => {
  for (const id of testSessions.get(info.testId) || [])
    await request.post("/api/grammar-lab/studio/exercises", {
      data: { action: "delete", id, kind: "attempt" },
    });
  testSessions.delete(info.testId);
});

test("catalogue/custom lessons open in the Studio and refresh without regeneration", async ({
  page,
}) => {
  const id = `g-${crypto.randomUUID()}`,
    fixture = validateStudioGenerated({
      ...generatedStudioFixture(id),
      title: "Leçon personnalisée test",
      level: "A2",
    }) as unknown as StudioLesson;
  let calls = 0;
  await page.route(
    "**/api/grammar-lab/studio/lessons/generate",
    async (route) => {
      calls++;
      const body = route.request().postDataJSON();
      expect(body.topic).toBe("Les mots utiles pour mon projet");
      expect(body.provider).toBe("codex-cli");
      expect(body.level).toBe("A2");
      if (calls === 1)
        return route.fulfill({
          status: 503,
          json: { error: "Leçon non créée pour cet essai." },
        });
      await ensureStudioRevision(fixture, {
        review: { approved: true },
        provider: "test",
      });
      return route.fulfill({ json: { lesson: fixture } });
    },
  );
  try {
    await page.goto("/grammar");
    await page
      .getByRole("textbox", { name: "Sujet de la leçon", exact: true })
      .fill("Les mots utiles pour mon projet");
    await page
      .getByRole("group", { name: "Niveau de la leçon", exact: true })
      .getByRole("button", { name: "A2", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Créer ma leçon", exact: true })
      .click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Leçon non créée" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Votre espace grammaire.",
    );
    await page
      .getByRole("button", { name: "Créer ma leçon", exact: true })
      .click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Leçon personnalisée test",
    );
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Leçon personnalisée test",
    );
    expect(calls).toBe(2);
    await page.getByRole("button", { name: /Exercices/ }).click();
    await expect(answerRows(page).first()).toBeVisible();
    await expect(
      page.getByRole("group", { name: "Format des exercices", exact: true }),
    ).toHaveCount(0);
  } finally {
    await db.grammarLabLesson.deleteMany({ where: { id: `studio:${id}` } });
  }
});

test("personal writing review is explicit and invalidates when the submitted text changes", async ({
  page,
}) => {
  let reviews = 0;
  await page.route("**/api/grammar-lab/studio/writing", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.provider).toBe("codex-cli");
    if (body.lookup) return route.fulfill({ json: { review: null } });
    reviews++;
    return route.fulfill({
      json: {
        review: {
          status: "target_met",
          summary: "Votre texte reprend correctement le lieu et la quantité.",
          checks: [
            {
              target: "Y pour le lieu",
              evidence: "J’y vais.",
              status: "met",
              explanation: "Le lieu est repris avant le verbe.",
            },
          ],
          changes: [],
          nextStep: "Essayez la même construction dans une autre situation.",
        },
      },
    });
  });
  await page.goto("/grammar-lab/studio?lesson=pronouns");
  await page
    .getByRole("navigation", { name: "Sections de la leçon" })
    .getByRole("button", { name: /À vous/ })
    .click();
  const input = page.getByRole("textbox", {
    name: "Votre texte personnel",
    exact: true,
  });
  await input.fill("J’y vais. J’en achète trois.");
  await expect(
    page.getByRole("heading", { name: "La notion est bien utilisée" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Faire relire mon texte", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "La notion est bien utilisée" }),
  ).toBeVisible();
  await input.fill("Je vais au marché.");
  await expect(
    page.getByRole("heading", { name: "La notion est bien utilisée" }),
  ).toHaveCount(0);
  expect(reviews).toBe(1);
});

test("AI diagnosis binds the submitted answer, recovers from failure and resets on retry", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/api/practice/diagnosis", async (route) => {
    requests++;
    const body = route.request().postDataJSON();
    expect(body.answer).toBe(0);
    expect(body.provider).toBe("codex-cli");
    expect(body.attemptId).toBeTruthy();
    expect(body.questionRevision).toMatch(/^[a-f0-9]{64}$/);
    expect(body.labSession).toBe(true);
    if (requests === 1)
      return route.fulfill({
        status: 503,
        json: { error: "Connexion momentanément indisponible." },
      });
    return route.fulfill({
      json: {
        diagnosis: {
          status: "question_needs_review",
          diagnosis: "Cette réponse demande une vérification du contexte.",
          rule: "EN reprend ici les pommes dont on conserve la quantité.",
          evidence: ["Le nombre trois reste dans la réponse."],
          minimalChange: null,
          nextStep: "Identifiez le complément remplacé avant de choisir.",
        },
      },
    });
  });
  await page.goto("/grammar-lab/studio?lesson=pronouns&mode=practice");
  await chooseAndCheck(page, 0);
  await page.getByRole("button", { name: "Comprendre ma réponse" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "momentanément" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Réessayer l’explication", exact: true }).click();
  await expect(
    page.getByText("Cette question mérite une vérification.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Comprendre ma réponse" }).click();
  await page.getByRole("button", { name: "Comprendre ma réponse" }).click();
  expect(requests).toBe(2);
  await page.getByRole("button", { name: "Réessayer", exact: true }).click();
  await expect(
    page.getByText("Cette réponse demande une vérification du contexte."),
  ).toHaveCount(0);
  await chooseAndCheck(page, 1);
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Juste");
  await page.reload();
  await expect(answerRows(page).nth(1)).toHaveAttribute("data-state", "right");
});

test("new-series failure preserves the quiz; saved series support replay, history and scoped deletion", async ({
  page,
  request,
}) => {
  let generatedId = "",
    calls = 0;
  await page.route(
    "**/api/grammar-lab/studio/exercises/generate",
    async (route) => {
      const request = route.request().postDataJSON();
      expect(request.format).toBe("choice,sentence_builder");
      expect(request.provider).toBe("codex-cli");
      expect(request.count).toBe(4);
      calls++;
      if (calls === 1)
        return route.fulfill({
          status: 503,
          json: { error: "Génération indisponible pour cet essai." },
        });
      const prepared = await initializeStudioExercises("pronouns");
      if (!prepared.setId) throw new Error("Missing curated quiz");
      const source = await studioSet(prepared.setId);
      const row = await saveStudioSet(
        "pronouns",
        {
          ...source.data,
          titleFrench: "Série interface test",
          source: "generated",
          provider: "test",
        },
        crypto.randomUUID(),
      );
      generatedId = row.id;
      return route.fulfill({ json: { setId: row.id } });
    },
  );
  try {
    await page.goto("/grammar-lab/studio?lesson=pronouns&mode=practice");
    await chooseAndCheck(page, 0);
    await page
      .getByRole("button", { name: "Nouvelle série", exact: true })
      .click();
    await expect(page.getByRole("combobox")).toHaveCount(0);
    await page
      .getByRole("group", { name: "Choisir un format", exact: true })
      .getByRole("button", { name: /Choisir Reconnaître/ })
      .click();
    const formats = page.getByRole("group", {
      name: "Choisir un format",
      exact: true,
    });
    await formats.getByRole("button", { name: /Assembler/ }).click();
    await expect(
      formats.getByRole("button", { name: /Choisir Reconnaître/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      formats.getByRole("button", { name: /Assembler/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await page
      .getByRole("group", { name: "Nombre de questions", exact: true })
      .getByRole("button")
      .first()
      .click();
    await page
      .getByRole("button", { name: /Le rendre plus personnel/ })
      .click();
    await page.getByRole("button", { name: "Au travail", exact: true }).click();
    await expect(
      page.getByRole("textbox", { name: "Préciser mon besoin", exact: true }),
    ).toHaveValue("Au travail");
    await page
      .getByRole("button", { name: "Générer la série", exact: true })
      .click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Génération indisponible" }),
    ).toBeVisible();
    await expect(answerRows(page).first()).toHaveAttribute("data-state", "wrong");
    await page
      .getByRole("button", { name: "Générer la série", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Série interface test", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Nouvel essai", exact: true })
      .click();
    await expect(page.locator(".practice-runner")).toBeVisible();
    await chooseAndCheck(page, 0);
    await page.getByRole("button", { name: /Mes séries/ }).click();
    const library = page.getByRole("region", {
      name: "Historique des exercices",
      exact: true,
    });
    await expect(
      library.getByRole("button", { name: "Reprendre", exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText("Séances de cette série", { exact: true }),
    ).toHaveCount(0);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Série interface test", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: /Mes séries/ }).click();
    await page
      .getByRole("button", {
        name: "Supprimer la série Série interface test",
        exact: true,
      })
      .click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Supprimer cette série et ses séances" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Supprimer", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Série interface test", exact: true }),
    ).toHaveCount(0);
    await expect(page.locator(".practice-runner")).toBeVisible();
    expect(calls).toBe(2);
  } finally {
    if (generatedId)
      await request.post("/api/grammar-lab/studio/exercises", {
        data: { action: "delete", id: generatedId, kind: "set" },
      });
  }
});

test("quiz task and corrections explain the submitted answer, and old typed questions only read", async ({
  page,
}) => {
  await page.goto("/grammar-lab/studio?lesson=pronouns&mode=practice");
  await chooseAndCheck(page, 0);
  const wrong = page.locator('[data-choice-rows] [data-state="wrong"]'),
    correct = page.locator('[data-choice-rows] [data-state="right"]');
  await expect(wrong).toBeVisible();
  await expect(correct).toBeVisible();
  expect(
    await wrong.evaluate((el) => getComputedStyle(el).borderColor),
  ).not.toBe(await correct.evaluate((el) => getComputedStyle(el).borderColor));
  await expect(page.locator("[data-quiz-feedback]")).toContainText("lieu");
  const go = async (number: number) => {
    await page.getByRole("button", { name: "Toutes les questions", exact: true }).click();
    await page.locator("[data-quiz-grid]").getByRole("button", { name: new RegExp(`^Question ${number},`) }).click();
    await expect(page.locator("[data-quiz-grid]")).toHaveCount(0);
  };
  await go(5);
  const question = page.locator("[data-quiz-question]");
  await expect(question).toContainText("Reprenez les pommes avec EN, en conservant leur nombre.");
  await expect(question).toContainText("J’achète trois pommes.");
  await expect(question).toContainText("Question à réponse écrite");
  await expect(question.locator("textarea, input")).toHaveCount(0);
  await go(3);
  await expect(page.locator("[data-build-pool]")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-theme", "dark"),
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("visual introduction, word tools and focus-only writing assistance", async ({
  page,
}) => {
  await page.route("**/api/vocabulary/search*", (route) =>
    route.fulfill({
      json: {
        word: {
          french: "imparfait",
          english: "imperfect tense",
          partOfSpeech: "nom",
        },
        matches: [],
      },
    }),
  );
  await page.route("**/api/writing/suggestions", (route) =>
    route.fulfill({
      json: {
        suggestions: route.request().postDataJSON().before.endsWith("prépar")
          ? [
              {
                text: "préparais",
                deleteBefore: 6,
                deleteAfter: 0,
                kind: "word",
                score: 100,
              },
            ]
          : [],
      },
    }),
  );
  await page.goto("/grammar-lab/studio?lesson=past");
  const nav = page.getByRole("navigation", { name: "Sections de la leçon" });
  await expect(nav.getByRole("button")).toHaveCount(9);
  await expect(
    page.getByRole("heading", { name: "Deux temps pour construire un récit." }),
  ).toBeVisible();
  const word = page
    .locator('[class*="introDefinition"] .interactive-word')
    .filter({ hasText: /imparfait/ })
    .first();
  await word.hover();
  await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible();
  await word.click();
  await expect(
    page.getByRole("dialog", { name: /^Actions pour/ }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await nav.getByRole("button", { name: /Situation/ }).click();
  await expect(
    page.getByRole("region", { name: "Comprendre cette réponse" }),
  ).toBeVisible();
  const toolRow = page.locator('[class*="example"]').last();
  const translation = await toolRow
    .getByRole("button", { name: "Voir la traduction anglaise" })
    .boundingBox();
  const audio = await toolRow
    .getByRole("button", { name: "Écouter la phrase" })
    .boundingBox();
  expect(Math.abs(translation!.y - audio!.y)).toBeLessThanOrEqual(1);
  await nav.getByRole("button", { name: /À vous/ }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Points à vérifier dans votre texte" }),
  ).toBeVisible();
  const accents = page.getByRole("group", { name: "Caractères accentués" });
  await expect(accents).toBeHidden();
  await expect(
    page.getByRole("group", { name: "Signes de ponctuation" }),
  ).toHaveCount(0);
  const writing = page.getByLabel("Votre texte personnel");
  await writing.fill("pr");
  await expect(accents).toBeVisible();
  await accents.getByRole("button", { name: "Insérer é", exact: true }).click();
  await expect(writing).toHaveValue("pré");
  await writing.fill("prépar");
  await page.getByRole("option", { name: "préparais", exact: true }).click();
  await expect(writing).toHaveValue("préparais");
  await page.getByRole("heading", { level: 2 }).click();
  await expect(accents).toBeHidden();
  await page.reload();
  await expect(writing).toHaveValue("préparais");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-theme", "dark"),
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("Studio uses the shared grammar runner and keeps attempts outside production", async ({
  page,
}) => {
  const productionRequests: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname === "/api/practice")
      productionRequests.push(req.url());
  });
  await page.goto("/grammar-lab/studio?lesson=past&mode=practice");
  await expect(page.locator(".practice-runner")).toBeVisible();
  await chooseAndCheck(page, 0);
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Oui");
  await page.getByRole("button", { name: "Toutes les questions", exact: true }).click();
  await page.locator("[data-quiz-grid]").getByRole("button", { name: /^Question 4,/ }).click();
  await expect(page.getByRole("group", { name: "Les indices" })).toBeVisible();
  await page.getByRole("button", { name: "Question précédente", exact: true }).click();
  await expect(page.locator("[data-build-pool]")).toBeVisible();
  // A move saves one step after the save in flight: give it the moment a person would.
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[data-quiz-save-status]")).toContainText("Enregistré");
  await page.reload();
  await expect(page.locator("[data-build-pool]")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-theme", "dark"),
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(productionRequests).toEqual([]);
});
