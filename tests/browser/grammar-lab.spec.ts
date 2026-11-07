import { test, expect } from "./fixtures";
import { db as isolatedDb } from "../../src/lib/db";
import { randomUUID } from "node:crypto";
import { demoLesson, LAB_DEMOS } from "../../src/lib/grammar-lab/fixtures";
import { publicLabLesson } from "../../src/lib/grammar-lab/schema";
const db = isolatedDb;
const prefix = `lab-e2e-${randomUUID()}`;
const ids: Record<string, string> = {};
let legacyBefore: string;
test("workspace filters the full catalogue and keeps the selected topic in the composer", async ({
  page,
}) => {
  await page.goto("/grammar-lab");
  const catalogue = page.getByRole("region", { name: "Catalogue des notions" });
  await expect(catalogue.locator("button[data-topic-id]")).toHaveCount(99);
  await page
    .getByRole("group", { name: "Catégories de grammaire" })
    .getByRole("button", { name: /^Pronoms/ })
    .click();
  await expect(catalogue.locator("button[data-topic-id]")).toHaveCount(14);
  const choice = catalogue.locator("button[data-topic-id]").first();
  const topicId = await choice.getAttribute("data-topic-id");
  await choice.click();
  await expect(page.getByLabel("Votre sujet", { exact: true })).not.toHaveValue(
    "",
  );
  await page.route("**/api/grammar-lab/generate", async (route) => {
    expect(route.request().postDataJSON().topicId).toBe(topicId);
    await route.fulfill({
      status: 503,
      json: { error: "Essai indisponible. Votre sujet est conservé." },
    });
  });
  await page.getByRole("button", { name: "Créer ma leçon" }).click();
  await expect(
    page.locator('[data-grammar-lab="workspace"]').getByRole("alert"),
  ).toContainText("Votre sujet est conservé");
  await expect(page.getByLabel("Votre sujet", { exact: true })).not.toHaveValue(
    "",
  );
});

test("workspace stays within mobile width and respects reduced motion in dark mode", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/grammar-lab");
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-theme", "dark"),
  );
  await page
    .getByRole("group", { name: "Catégories de grammaire" })
    .getByRole("button", { name: /^Accords/ })
    .click();
  await expect(page.locator("button[data-topic-id]").first()).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const motion = await page
    .locator("button[data-topic-id]")
    .first()
    .evaluate((el) => getComputedStyle(el).animationDuration);
  expect(parseFloat(motion)).toBeLessThanOrEqual(0.001);
});

test("saved lesson actions preserve content on failure and allow cancelling deletion", async ({
  page,
}) => {
  await page.goto("/grammar-lab");
  const row = page.locator(`[data-history-lesson="${ids.actions}"]`);
  await expect(row).toBeVisible();
  await page.route(
    `**/api/grammar-lab/${ids.actions}/revision`,
    async (route) => {
      const data = route.request().postDataJSON();
      expect(data.mode).toBe("full");
      expect(data.revisionId).toBe(`${ids.actions}-v1`);
      await route.fulfill({
        status: 503,
        json: { error: "Nouvel essai indisponible. Version conservée." },
      });
    },
  );
  await row.getByRole("button", { name: /^Régénérer/ }).click();
  await expect(
    page.locator('[data-grammar-lab="workspace"]').getByRole("alert"),
  ).toContainText("Version conservée");
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: /^Supprimer/ }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Annuler" }).click();
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: /^Supprimer/ }).click();
  await dialog.getByRole("button", { name: "Supprimer la leçon" }).click();
  await expect(row).toHaveCount(0);
  expect(
    await db.grammarLabLesson.findUnique({ where: { id: ids.actions } }),
  ).toBeNull();
});
test.beforeEach(async ({ page }) => {
  // Generation is tested separately. Do not let unrelated saved queue cards cover test controls.
  await page.route("**/api/ai/queue", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          json: {
            jobs: [],
            words: [],
            settings: { paused: false, autoClose: false },
          },
        })
      : route.continue(),
  );
});
test.beforeAll(async () => {
  legacyBefore = JSON.stringify(
    await db.grammarLesson.findMany({
      orderBy: { id: "asc" },
      select: { id: true, lessonJson: true },
    }),
  );
  for (const name of [
    "past-contrast",
    "y-en",
    "imperative",
    "verb-construction",
    "present",
    "actions",
  ]) {
    const lesson = demoLesson(
        `demo-${name === "actions" ? "imperative" : name}`,
      )!.lesson,
      id = `${prefix}-${name}`,
      revisionId = `${id}-v1`;
    ids[name] = id;
    await db.grammarLabLesson.create({
      data: {
        id,
        title: lesson.plan.title,
        topic: lesson.plan.topic,
        level: lesson.plan.level,
        activeRevisionId: revisionId,
        revisions: {
          create: {
            id: revisionId,
            number: 1,
            contentJson: JSON.stringify(lesson),
            metadataJson: JSON.stringify({ provider: "test" }),
          },
        },
      },
    });
  }
});
test.afterAll(async () => {
  const after = JSON.stringify(
    await db.grammarLesson.findMany({
      orderBy: { id: "asc" },
      select: { id: true, lessonJson: true },
    }),
  );
  await db.grammarLabLesson.deleteMany({
    where: { id: { startsWith: prefix } },
  });
  
  expect(after).toBe(legacyBefore);
});

test("preview is link-only and custom generation opens the new system", async ({
  page,
}) => {
  await page.goto("/grammar-lab");
  await expect(
    page.getByRole("heading", { name: "Grammaire", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".sidebar").getByRole("link", { name: /Grammaire Lab/ }),
  ).toHaveCount(0);
  await page
    .getByRole("group", { name: "Niveau des notions" })
    .getByRole("button", { name: "A1", exact: true })
    .click();
  await expect(
    page.locator(
      '[data-grammar-lab="workspace"] button[data-topic-id="present"]',
    ),
  ).toBeVisible();
  await page.route("**/api/grammar-lab/generate", async (route) => {
    const input = route.request().postDataJSON();
    expect(input.topic).toContain("pronoms");
    expect(input.provider).not.toBe("manual");
    await route.fulfill({
      json: { id: ids["y-en"], href: `/grammar-lab/${ids["y-en"]}` },
    });
  });
  await page
    .getByLabel("Votre sujet", { exact: true })
    .fill("Mes pronoms dans une phrase complexe");
  await page.getByRole("button", { name: "Créer ma leçon" }).click();
  await expect(page).toHaveURL(new RegExp(ids["y-en"]));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Y et EN : remplacer sans perdre le sens",
  );
});

test("separate concept highlights, exact formulas and optional checks survive reload", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`/grammar-lab/${ids["past-contrast"]}`);
  const lab = page.locator('[data-grammar-lab="reader"]');
  await expect(
    lab.locator('mark[data-concept="imparfait"]').first(),
  ).toBeVisible();
  const colours = await lab
    .locator("mark[data-concept]")
    .evaluateAll((nodes) =>
      Object.fromEntries(
        nodes.map((n) => [
          n.getAttribute("data-concept"),
          getComputedStyle(n).color,
        ]),
      ),
    );
  expect(colours["imparfait"]).not.toBe(colours["passe-compose"]);
  await page
    .getByRole("navigation", { name: "Étapes de la leçon" })
    .getByRole("button", { name: /Comprendre le choix/ })
    .click();
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Vérifier", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("C’est juste");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  const formulas = lab.locator('[data-block-type="construction"]');
  await expect(
    formulas.getByLabel("Passé composé", { exact: true }),
  ).toBeVisible();
  await expect(formulas.getByLabel("Imparfait", { exact: true })).toBeVisible();
  const input = page.getByRole("textbox", {
    name: "Votre réponse",
    exact: true,
  });
  await input.fill("preparions");
  await page.getByRole("button", { name: "Vérifier", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Un point à revoir");
  await input.fill("préparions");
  await page
    .getByRole("button", { name: "Vérifier à nouveau", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("C’est juste");
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 2, name: "Passer à la pratique" }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Votre réponse", exact: true }),
  ).toHaveValue("préparions");
  await expect(page.getByRole("status")).toContainText("C’est juste");
  await page
    .getByRole("button", { name: "Fiche complète", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Observer en contexte" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "À vous de jouer" }),
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Masquer les repères de couleur",
      exact: true,
    })
    .click();
  await expect(lab.locator("mark[data-concept]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("pronoun mappings and imperative tables adapt on mobile, dark and reduced-motion views", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/grammar-lab/${ids["y-en"]}?view=reference`);
  const lab = page.locator('[data-grammar-lab="reader"]');
  await expect(lab.locator('[data-block-type="replacement"]')).toBeVisible();
  await expect(lab.getByText("À conserver :", { exact: false })).toContainText(
    "trois",
  );
  await expect(lab.locator("table")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-theme", "dark"),
  );
  expect(
    await lab
      .locator('mark[data-concept="y"]')
      .first()
      .evaluate((n) => getComputedStyle(n).color),
  ).not.toBe("rgb(53, 106, 195)");
  expect(
    await lab
      .locator('section[id="section-observer"]')
      .evaluate((n) => getComputedStyle(n).animationName),
  ).toBe("none");
  await page.goto(`/grammar-lab/${ids["imperative"]}?view=reference`);
  await expect(
    page.locator('[data-grammar-lab="reader"] table tbody tr'),
  ).toHaveCount(3);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 768, height: 1024 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("answers are revision-bound, unseen answers stay private, and consulted solutions are recorded", async ({
  request,
}) => {
  const id = ids["verb-construction"],
    revisionId = `${id}-v1`;
  const lesson = await (await request.get(`/api/grammar-lab/${id}`)).json();
  expect(JSON.stringify(lesson.lesson)).not.toContain('"expectedAnswer"');
  expect(lesson.lesson).toEqual(
    publicLabLesson(demoLesson("demo-verb-construction")!.lesson),
  );
  const invalid = await request.post(`/api/grammar-lab/${id}/practice`, {
    data: { revisionId, checkId: "construire-q1", answer: "a" },
  });
  expect(invalid.ok()).toBe(true);
  expect((await invalid.json()).correct).toBe(false);
  const reveal = await request.post(`/api/grammar-lab/${id}/practice`, {
    data: { revisionId, checkId: "construire-q1", action: "reveal" },
  });
  const feedback = await reveal.json();
  expect(feedback.revealed).toBe(true);
  expect(feedback.firstCorrect).toBe(false);
  const foreign = await request.post(
    `/api/grammar-lab/${ids["y-en"]}/practice`,
    {
      data: {
        revisionId: `${ids["y-en"]}-v1`,
        sessionId: feedback.sessionId,
        checkId: "construire-q1",
        answer: "y",
      },
    },
  );
  expect(foreign.ok()).toBe(false);
});

test("reference corpus renders every family on desktop and mobile without losing word interactions", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const demo of LAB_DEMOS) {
      await page.goto(`/grammar-lab/${demo.id}?view=reference`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        demo.lesson.plan.title,
      );
      await expect(
        page.locator(
          '[data-grammar-lab="reader"] section[id="section-appliquer"]',
        ),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `${demo.id} at ${width}`,
      ).toBe(true);
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`/grammar-lab/${ids["y-en"]}`);
  await page.route("**/api/vocabulary/search?**", (route) =>
    route.fulfill({ json: { word: null, matches: [] } }),
  );
  await page
    .locator(
      '[data-grammar-lab="reader"] mark[data-concept="y"] .interactive-word',
    )
    .first()
    .click();
  await expect(
    page.getByRole("dialog", { name: /^Actions pour/ }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  const english = page
    .getByRole("button", { name: "Voir la traduction anglaise" })
    .first();
  await english.click();
  await expect(
    page.getByRole("dialog", { name: "Traduction anglaise" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});

test("ordering sessions expose shuffled tokens and restore the submitted order", async ({
  request,
  page,
}) => {
  const id = ids.present,
    revisionId = `${id}-v1`;
  const check = structuredClone(
    demoLesson("demo-present")!.lesson.steps[3].checks[0],
  );
  check.tokens = ["Ils", "parlent", "français."];
  check.sentence = check.expectedAnswer;
  const session = await db.grammarLabSession.create({
    data: { revisionId, mode: "practice", checksJson: JSON.stringify([check]) },
  });
  const visible = await (
    await request.get(`/api/grammar-lab/${id}/practice?session=${session.id}`)
  ).json();
  expect(visible.checks[0].sentence).toBe("");
  expect(visible.checks[0].tokens).not.toEqual(check.tokens);
  const tokens: string[] = visible.checks[0].tokens;
  const order = ["Ils", "parlent", "français."].map((t) => tokens.indexOf(t));
  const result = await request.post(`/api/grammar-lab/${id}/practice`, {
    data: {
      revisionId,
      sessionId: session.id,
      checkId: check.id,
      answer: order.map((i) => tokens[i]).join(" "),
      order,
    },
  });
  expect(result.ok()).toBe(true);
  expect((await result.json()).correct).toBe(true);
  const resumed = await (
    await request.get(`/api/grammar-lab/${id}/practice?session=${session.id}`)
  ).json();
  expect(resumed.answers[check.id].order).toEqual(order);
  await page.goto(
    `/grammar-lab/${id}?revision=${revisionId}&view=practice&session=${session.id}`,
  );
  // Every check has its answer, so the series opens on its results, with the submitted order.
  const series = page.getByRole("region", { name: "Votre série", exact: true });
  await expect(series.locator("[data-quiz-results]")).toContainText(
    "Ils parlent français.",
  );
  await series.getByRole("button", { name: "Revoir les questions" }).click();
  await expect(series.locator("[data-build-sentence]")).toHaveText(
    /^Ils\s*parlent\s*français\.$/,
  );
  await page.reload();
  await expect(
    page
      .getByRole("region", { name: "Votre série", exact: true })
      .locator("[data-quiz-results]"),
  ).toContainText("Ils parlent français.");
});
