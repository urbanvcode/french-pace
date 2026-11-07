import { test, expect } from "./fixtures";
import { grammarLaunchLink } from "../../src/lib/schedule/lesson-draft";

test("activity creation link prefills both si patterns and selects the B1 catalogue topic", async ({ page }) => {
  await page.goto(grammarLaunchLink({ grammarTopicId: "si-hypotheses-1-2" }));
  await expect(page.getByRole("heading", {
    name: "Si + présent / futur et Si + imparfait / conditionnel", exact: true,
  })).toBeVisible();
  await expect(page.getByRole("group", { name: "Niveau de la leçon" })
    .getByRole("button", { name: "B1", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Exprimer une hypothèse réalisable ou imaginaire dans le présent.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Créer ma leçon", exact: true })).toBeEnabled();
});

test("Grammar opens the library, then a chosen lesson without prototype controls", async ({
  page,
}) => {
  await page.goto("/grammar");
  await expect(
    page.getByRole("heading", { name: "Votre espace grammaire." }),
  ).toBeVisible();
  await expect(
    page.getByRole("form", { name: "Créer une leçon Studio" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: /Mes leçons/ })).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Leçons de référence" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Apprendre", exact: true }),
  ).toHaveCount(0);
  await page.goto("/grammar?lesson=pronouns&mode=practice");
  await expect(
    page.getByRole("link", { name: "Toutes les leçons", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("form", { name: "Créer une leçon Studio" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("group", { name: "Leçons de référence" }),
  ).toHaveCount(0);
  await page
    .getByRole("link", { name: "Toutes les leçons", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Votre espace grammaire." }),
  ).toBeVisible();
});

test("recreation opens the library with the requested topic and level", async ({
  page,
}) => {
  await page.goto(
    "/grammar?create=1&topic=Les%20pronoms%20Y%20et%20EN&level=A2",
  );
  await expect(
    page.getByRole("textbox", { name: "Sujet de la leçon" }),
  ).toHaveValue("Les pronoms Y et EN");
  // The seeded library holds « Les pronoms adverbiaux Y et EN », which matches this topic. Once the
  // list of saved lessons has loaded, the page offers that lesson and keeps the level choice behind
  // « Créer une version personnalisée »; before it loads the choice is shown. Wait for the settled
  // state, then ask for the custom version, so the check does not depend on which comes first.
  await expect(
    page.getByText("Une leçon enregistrée correspond à cette notion", {
      exact: false,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Créer une version personnalisée", exact: true })
    .click();
  await expect(
    page
      .getByRole("group", { name: "Niveau de la leçon" })
      .getByRole("button", { name: "A2", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});
import { db } from "../../src/lib/db";

test("Mes leçons includes original lessons across pages and recreates them without hiding the library", async ({
  page,
  request,
}) => {
  const originals = await db.grammarLesson.findMany({
    select: { id: true, titleFrench: true, level: true },
  });
  const newCount = await db.grammarLabLesson.count({
    where: { id: { startsWith: "studio:g-" } },
  });
  const first = await (
    await request.get("/api/grammar-lab/studio/lessons")
  ).json();
  expect(first.total).toBe(originals.length + newCount);
  const ids = new Set<string>();
  for (let pageIndex = 0; pageIndex < Math.ceil(first.total / 8); pageIndex++) {
    const result = await (
      await request.get(`/api/grammar-lab/studio/lessons?page=${pageIndex}`)
    ).json();
    expect(result.lessons.length).toBeLessThanOrEqual(8);
    for (const lesson of result.lessons) {
      expect(ids.has(lesson.id)).toBe(false);
      ids.add(lesson.id);
    }
  }
  for (const lesson of originals) expect(ids.has(lesson.id)).toBe(true);
  if (!originals.length) return;
  const original = originals[0];
  await page.goto("/grammar");
  await expect(
    page.getByRole("link", { name: "Anciennes leçons", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("textbox", { name: "Rechercher mes leçons" })
    .fill(original.titleFrench);
  await expect(
    page.getByRole("link", { name: original.titleFrench, exact: true }),
  ).toHaveAttribute("href", `/grammar/${original.id}`);
  await page
    .getByRole("button", {
      name: "Options pour " + original.titleFrench,
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Régénérer " + original.titleFrench,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Supprimer " + original.titleFrench,
      exact: true,
    }),
  ).toBeVisible();
});

test("saved lesson actions regenerate through the new pipeline and require confirmation before deleting", async ({
  page,
  request,
}) => {
  const setting = await request.post("/api/settings/ai-provider", {
    data: { action: "change", provider: "codex-cli" },
  });
  expect(setting.ok()).toBe(true);
  // A stale browser choice must not override the learner's saved connection.
  await page.addInitScript(() => localStorage.setItem("frenchprep:ai-provider", "gemini"));
  const lesson = {
    id: "test-library-original",
    title: "Les pronoms Y et EN",
    level: "A2",
    createdAt: new Date().toISOString(),
    format: "original",
    tags: ["pronoms"],
  };
  let deleted = false,
    deletes = 0;
  const generation: {
    requestId: string;
    topic: string;
    level: string;
    provider: string;
  }[] = [];
  await page.route("**/api/grammar-lab/studio/lessons?*", (route) =>
    route.fulfill({
      json: {
        lessons: deleted ? [] : [lesson],
        total: deleted ? 0 : 1,
        page: 0,
      },
    }),
  );
  await page.route("**/api/grammar-lab/studio/lessons/generate", (route) => {
    generation.push(route.request().postDataJSON());
    return route.fulfill({
      status: 503,
      json: { error: "Génération interrompue pour cet essai." },
    });
  });
  await page.route("**/api/library", (route) => {
    expect(route.request().method()).toBe("DELETE");
    expect(route.request().postDataJSON()).toEqual({
      items: [{ id: lesson.id, kind: "grammar", entity: "grammarLesson" }],
    });
    deletes++;
    deleted = true;
    return route.fulfill({ json: { deleted: true } });
  });
  await page.goto("/grammar");
  const regenerate = page.getByRole("button", {
    name: "Régénérer " + lesson.title,
    exact: true,
  });
  await page
    .getByRole("button", { name: "Options pour " + lesson.title, exact: true })
    .click();
  await regenerate.click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Génération interrompue" }),
  ).toContainText("Génération interrompue");
  await regenerate.click();
  await expect(regenerate).toBeEnabled();
  expect(generation).toHaveLength(2);
  expect(generation[0]).toMatchObject({
    topic: lesson.title,
    level: lesson.level,
    provider: "codex-cli",
  });
  expect(generation[1].requestId).toBe(generation[0].requestId);
  await expect(
    page.getByRole("link", { name: lesson.title, exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Supprimer " + lesson.title, exact: true })
    .click();
  expect(deletes).toBe(0);
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await page
    .getByRole("button", { name: "Supprimer " + lesson.title, exact: true })
    .click();
  await page.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect(
    page.getByRole("link", { name: lesson.title, exact: true }),
  ).toHaveCount(0);
  expect(deletes).toBe(1);
});

test("deleting a new lesson removes only its own revisions and sessions", async ({
  request,
}) => {
  const id = "g-" + crypto.randomUUID();
  const root = "studio:" + id;
  const originalCount = await db.grammarLesson.count();
  const created = await db.grammarLabLesson.create({
    data: {
      id: root,
      title: "Temporary deletion fixture",
      topic: "test",
      level: "A2",
      revisions: {
        create: {
          number: 1,
          contentJson: "{}",
          sessions: { create: { mode: "studio-quiz-attempt" } },
        },
      },
    },
    include: { revisions: { include: { sessions: true } } },
  });
  try {
    const result = await request.delete("/api/grammar-lab/studio/lessons", {
      data: { id },
    });
    expect(result.ok()).toBe(true);
    expect(
      await db.grammarLabLesson.findUnique({ where: { id: root } }),
    ).toBeNull();
    expect(
      await db.grammarLabRevision.findUnique({
        where: { id: created.revisions[0].id },
      }),
    ).toBeNull();
    expect(
      await db.grammarLabSession.findUnique({
        where: { id: created.revisions[0].sessions[0].id },
      }),
    ).toBeNull();
    expect(await db.grammarLesson.count()).toBe(originalCount);
    expect(
      (
        await request.delete("/api/grammar-lab/studio/lessons", {
          data: { id: "pronouns" },
        })
      ).status(),
    ).toBe(400);
  } finally {
    await db.grammarLabLesson.deleteMany({ where: { id: root } });
  }
});

test("library columns sort the complete mixed library before pagination", async ({
  page,
  request,
}) => {
  for (const sort of ["title", "category", "level", "createdAt"]) {
    for (const direction of ["asc", "desc"]) {
      const values: string[] = [];
      const first = await (
        await request.get(
          `/api/grammar-lab/studio/lessons?sort=${sort}&direction=${direction}`,
        )
      ).json();
      for (let index = 0; index < Math.ceil(first.total / 8); index++) {
        const result = index
          ? await (
              await request.get(
                `/api/grammar-lab/studio/lessons?sort=${sort}&direction=${direction}&page=${index}`,
              )
            ).json()
          : first;
        expect(result.sort).toBe(sort);
        values.push(
          ...result.lessons.map((l: Record<string, string>) =>
            l[sort].replace(/[A-Z]/g, (c) => c.toLowerCase()),
          ),
        );
      }
      for (let index = 1; index < values.length; index++)
        expect(
          direction === "asc"
            ? values[index - 1] <= values[index]
            : values[index - 1] >= values[index],
        ).toBe(true);
    }
  }
  expect(
    (
      await request.get("/api/grammar-lab/studio/lessons?sort=invalid")
    ).status(),
  ).toBe(400);
  const literal = await (
    await request.get("/api/grammar-lab/studio/lessons?search=%25")
  ).json();
  expect(literal.total).toBe(0);
  await page.goto("/grammar");
  const title = page.getByRole("columnheader", { name: "Leçon", exact: true });
  await title.getByRole("button").click();
  await expect(title).toHaveAttribute("aria-sort", "ascending");
  await title.getByRole("button").click();
  await expect(title).toHaveAttribute("aria-sort", "descending");
});

test("library sorting spans every page and category tiles filter the catalogue", async ({
  page,
  request,
}) => {
  for (const sort of ["title", "level", "createdAt"]) {
    const values: string[] = [];
    let total = 0;
    for (let index = 0; index === 0 || index * 8 < total; index++) {
      const response = await request.get(
        `/api/grammar-lab/studio/lessons?sort=${sort}&direction=asc&page=${index}`,
      );
      expect(response.ok()).toBe(true);
      const result = await response.json();
      total = result.total;
      values.push(
        ...result.lessons.map((lesson: Record<string, string>) => lesson[sort]),
      );
    }
    expect(values).toHaveLength(total);
    for (let index = 1; index < values.length; index++)
      expect(
        values[index - 1].toLowerCase() <= values[index].toLowerCase(),
      ).toBe(true);
  }
  await page.goto("/grammar");
  const categories = page.getByRole("group", {
    name: "Catégories de grammaire",
  });
  await expect(categories.getByRole("button")).toHaveCount(6);
  await categories.getByRole("button", { name: /^Temps/ }).click();
  await expect(
    page
      .getByLabel("Catalogue de grammaire")
      .locator("button:not([data-category=temps])"),
  ).toHaveCount(0);
  const column = page.getByRole("columnheader", { name: "Leçon", exact: true });
  await column.getByRole("button").focus();
  await page.keyboard.press("Enter");
  await expect(column).toHaveAttribute("aria-sort", "ascending");
  await column.getByRole("button").click();
  await expect(column).toHaveAttribute("aria-sort", "descending");
  const literal = await (
    await request.get("/api/grammar-lab/studio/lessons?search=%25")
  ).json();
  expect(literal.total).toBe(0);
});

test("topic search reuses saved lessons, then selection becomes a focused view with one input focus ring", async ({
  page,
}) => {
  let generationCalls = 0;
  await page.route("**/api/grammar-lab/studio/lessons/generate", (route) => {
    generationCalls++;
    return route.fulfill({
      status: 500,
      json: { error: "Unexpected generation" },
    });
  });
  await page.goto("/grammar");
  const topic = page.getByRole("textbox", {
    name: "Sujet de la leçon",
    exact: true,
  });
  await topic.fill("Le futur simple");
  await expect(
    page
      .getByLabel("Leçons déjà disponibles")
      .getByRole("link", { name: /Le futur simple/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Rechercher mes leçons" }),
  ).toHaveValue("Le futur simple");
  await expect(topic).toHaveCSS("outline-style", "none");
  const card = page
    .getByLabel("Catalogue de grammaire")
    .getByRole("button", { name: /^Le futur simple/ });
  await expect(card).toContainText("Déjà disponible");
  await card.click();
  await expect(
    page.getByRole("group", { name: "Catégories de grammaire" }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Catalogue de grammaire")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Le futur simple", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Ouvrir ma leçon/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Créer ma leçon", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Créer une version personnalisée" })
    .click();
  const context = page.getByRole("textbox", { name: "Contexte de la leçon" });
  await context.focus();
  await expect(context).toHaveCSS("outline-style", "none");
  await expect(
    page.getByRole("button", { name: "Créer ma leçon", exact: true }),
  ).toBeVisible();
  expect(generationCalls).toBe(0);
  await page
    .getByRole("button", { name: "Changer de notion", exact: true })
    .click();
  await expect(
    page.getByRole("group", { name: "Catégories de grammaire" }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Sujet de la leçon", exact: true }),
  ).toHaveValue("");
});

test("lesson rows stay frozen through queued generation and sorting resumes afterwards", async ({
  page,
}) => {
  let active = false,
    reads = 0;
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: active
          ? [
              {
                id: "lock-test",
                label: "Studio · Composer la leçon",
                status: "processing",
                createdAt: new Date().toISOString(),
              },
            ]
          : [],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.route("**/api/grammar-lab/studio/lessons?*", async (route) => {
    if (!route.request().url().includes("availability=1")) reads++;
    return route.continue();
  });
  await page.goto("/grammar");
  const sort = page
    .getByRole("columnheader", { name: "Leçon", exact: true })
    .getByRole("button");
  await expect(
    page.getByRole("button", { name: /Options pour / }).first(),
  ).toBeVisible();
  const titles = await page
    .locator("[role=rowgroup] [role=cell] a")
    .allTextContents();
  active = true;
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("frenchprep:ai-queue-status", {
        detail: [{ label: "Studio · Composer la leçon", status: "processing" }],
      }),
    ),
  );
  await expect(sort).toBeDisabled();
  await expect(
    page.getByRole("textbox", { name: "Rechercher mes leçons" }),
  ).toBeDisabled();
  expect(
    await page.locator("[role=rowgroup] [role=cell] a").allTextContents(),
  ).toEqual(titles);
  const before = reads;
  active = false;
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("frenchprep:ai-queue-status", { detail: [] }),
    ),
  );
  await expect(sort).toBeEnabled();
  await expect.poll(() => reads).toBeGreaterThan(before);
  await sort.click();
  await expect(
    page.getByRole("columnheader", { name: "Leçon", exact: true }),
  ).toHaveAttribute("aria-sort", "ascending");
});
