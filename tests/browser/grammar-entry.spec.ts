// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { grammarLaunchLink } from "../../src/lib/schedule/lesson-draft";

test("an activity's link opens the book on its notion, and the window to make its lesson when there is none", async ({ page }) => {
  await page.goto(grammarLaunchLink({ grammarTopicId: "si-hypotheses-1-2" }));
  const leaf = page.getByRole("article");
  await expect(leaf.getByRole("heading", { level: 2 })).toHaveText(/Les phrases avec «\ssi\s»\s:\spotentiel et irréel du présent/);
  await expect(page.locator('[data-topic-id="si-hypotheses-1-2"]')).toHaveAttribute("aria-pressed", "true");
  const open = leaf.getByRole("link", { name: "Ouvrir la leçon" }), making = page.getByRole("dialog", { name: /^Une leçon : Les phrases avec/ });
  await expect(open.or(making).first()).toBeVisible();
  if (await making.isVisible()) await expect(making.getByRole("radio", { name: "B1" })).toBeChecked();
});

test("Grammar opens the library, then a chosen lesson without prototype controls", async ({
  page,
}) => {
  await page.goto("/grammar");
  // The Grammaire entry is the workshop's page in Studio mode (12.11): no preview badge, no demos.
  await expect(page.getByRole("heading", { level: 1, name: "Grammaire" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Sommaire" })).toBeVisible();
  await page.getByRole("link", { name: "Mes leçons", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: /Mes leçons/ })).toBeVisible();
  await expect(page.getByText("Aperçu", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Parcours de démonstration")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Apprendre", exact: true }),
  ).toHaveCount(0);
  await page.goto("/grammar?lesson=pronouns&mode=practice");
  await expect(
    page.getByRole("link", { name: "Toutes les leçons", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Sommaire" })).toHaveCount(0);
  await page
    .getByRole("link", { name: "Toutes les leçons", exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Grammaire" })).toBeVisible();
});

test("recreation opens the library with the requested topic and level", async ({
  page,
}) => {
  await page.goto(
    "/grammar?create=1&topic=Les%20pronoms%20Y%20et%20EN&level=A2",
  );
  const making = page.getByRole("dialog", { name: "Une leçon sur mesure" });
  await expect(making.getByLabel("Votre question de grammaire")).toHaveValue("Les pronoms Y et EN");
  // The seeded library holds « Les pronoms adverbiaux Y et EN »: it is offered, and a new one can still be made.
  await expect(making.getByRole("link", { name: /Déjà dans vos leçons/ })).toBeVisible();
  await expect(making.getByRole("radio", { name: "A2" })).toBeChecked();
  await expect(making.getByRole("button", { name: "Créer ma leçon", exact: true })).toBeEnabled();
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
  await page.goto("/grammar?place=lessons");
  const library = page.locator("#mes-lecons");
  await library
    .getByRole("searchbox", { name: "Rechercher dans mes leçons" })
    .fill(original.titleFrench);
  await expect(
    library.getByRole("link", { name: new RegExp(original.titleFrench.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first(),
  ).toHaveAttribute("href", `/grammar/${original.id}`);
  await expect(
    library.getByRole("button", { name: "Refaire " + original.titleFrench, exact: true }),
  ).toBeAttached();
  // An original lesson is an old version, tagged to regenerate (12.11).
  await expect(
    library.locator(`[data-history-lesson="${original.id}"]`),
  ).toContainText("Ancienne version, à refaire");
  await expect(
    library.getByRole("button", { name: "Supprimer " + original.titleFrench, exact: true }),
  ).toBeAttached();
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
    revisionId: "test-library-original",
    title: "Les pronoms Y et EN",
    topic: "Les pronoms Y et EN",
    level: "A2",
    category: "pronoms",
    tags: ["pronoms"],
    concepts: [{ label: "pronoms", description: "" }],
    summary: "",
    minutes: null,
    updatedAt: new Date().toISOString(),
    number: 1,
    format: "original",
  };
  let deleted = false,
    deletes = 0;
  const generation: {
    requestId: string;
    topic: string;
    level: string;
    provider: string;
  }[] = [];
  await page.route(/\/api\/grammar-lab\?view=home/, async (route) => {
    const home = await (await route.fetch()).json();
    return route.fulfill({ json: { ...home, shelf: deleted ? [] : [lesson] } });
  });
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
  await page.goto("/grammar?place=lessons");
  const library = page.locator("#mes-lecons");
  // The queue's news brings the list in, as it does when a lesson becomes ready.
  await expect(library).toBeVisible();
  for (const status of ["processing", "completed"]) await page.evaluate((status) => window.dispatchEvent(new CustomEvent("frenchprep:ai-queue-status", { detail: [{ id: "test", label: "Studio · Leçon", status }] })), status);
  const regenerate = library.getByRole("button", {
    name: "Refaire " + lesson.title,
    exact: true,
  });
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
  const row = library.locator(`[data-history-lesson="${lesson.id}"]`);
  await expect(row).toBeVisible();
  await library
    .getByRole("button", { name: "Supprimer " + lesson.title, exact: true })
    .click();
  expect(deletes).toBe(0);
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Annuler", exact: true }).click();
  await library
    .getByRole("button", { name: "Supprimer " + lesson.title, exact: true })
    .click();
  await dialog.getByRole("button", { name: "Supprimer la leçon", exact: true }).click();
  await expect(row).toHaveCount(0);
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
  // The page's « Mes leçons » is an index of concepts now (12.11); the API keeps its sorting.
  void page;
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
  const contents = page.getByRole("navigation", { name: "Sommaire" }), book = page.locator("section").filter({ has: contents }).last();
  await contents.getByRole("group", { name: "Niveaux" }).getByRole("button", { name: "Tous" }).click();
  await contents.getByRole("button", { name: /^Temps et chronologie/ }).click();
  // Seventeen tense notions, five at a time: the book never grows.
  const size = (await book.boundingBox())!.height, notions = contents.locator("[data-topic-id]");
  const seen = new Set<string>();
  for (let index = 1; index <= 4; index++) {
    await expect(contents).toContainText(`${index}/4`);
    for (const id of await notions.evaluateAll((all) => all.map((one) => one.getAttribute("data-topic-id")!))) seen.add(id);
    expect((await book.boundingBox())!.height).toBe(size);
    if (index < 4) await contents.getByRole("button", { name: "Notions suivantes" }).click();
  }
  expect(seen.size).toBe(17);
  await contents.getByRole("group", { name: "Niveaux" }).getByRole("button", { name: "C2" }).click();
  await expect(notions).toHaveCount(1);
  const literal = await (
    await request.get("/api/grammar-lab/studio/lessons?search=%25")
  ).json();
  expect(literal.total).toBe(0);
});

test("topic search reuses saved lessons, and a notion with a saved lesson opens it instead of making one", async ({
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
  const search = page.getByRole("searchbox", { name: "Chercher une notion ou poser une question" }), contents = page.getByRole("navigation", { name: "Sommaire" }), leaf = page.getByRole("article");
  await search.fill("futur simple");
  await expect(contents.getByRole("list", { name: "Vos leçons" }).getByRole("link", { name: /Le futur simple/ }).first()).toBeVisible();
  await contents.locator('[data-topic-id="futur-simple"]').click();
  await expect(leaf.getByRole("heading", { level: 2, name: "Le futur simple" })).toBeVisible();
  await expect(leaf.getByRole("link", { name: "Ouvrir la leçon" })).toHaveAttribute("href", /^\/grammar/);
  await expect(leaf.getByRole("button", { name: "Créer la leçon" })).toHaveCount(0);
  await leaf.getByRole("button", { name: "Une autre leçon, faite pour moi" }).click();
  const making = page.getByRole("dialog", { name: "Une leçon : Le futur simple" });
  await expect(making.getByRole("textbox", { name: "Ce qui vous gêne" })).toBeVisible();
  await expect(making.getByRole("button", { name: "Créer ma leçon", exact: true })).toBeVisible();
  expect(generationCalls).toBe(0);
  await making.getByRole("button", { name: "Fermer" }).click();
  await page.getByRole("button", { name: "Effacer la recherche" }).click();
  await expect(search).toHaveValue("");
});

test("a Studio lesson in the queue is announced, and the list refreshes once it is ready", async ({
  page,
}) => {
  let reads = 0;
  await page.route(/\/api\/grammar-lab\?view=home/, async (route) => {
    reads++;
    return route.continue();
  });
  await page.goto("/grammar");
  await expect(page.getByRole("navigation", { name: "Sommaire" })).toBeVisible();
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("frenchprep:ai-queue-status", {
        detail: [{ id: "lock-test", label: "Studio · Composer la leçon", status: "processing" }],
      }),
    ),
  );
  await expect(page.getByText("Une leçon s’écrit…")).toBeVisible();
  const before = reads;
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("frenchprep:ai-queue-status", {
        detail: [{ id: "lock-test", label: "Studio · Composer la leçon", status: "completed" }],
      }),
    ),
  );
  await expect(page.getByText("Une leçon s’écrit…")).toHaveCount(0);
  await expect.poll(() => reads).toBeGreaterThan(before);
});

test("an original lesson says it is an old version and regenerates into a Studio lesson", async ({ page }) => {
  const original = await db.grammarLesson.findFirst({ select: { id: true, titleFrench: true, level: true } });
  test.skip(!original, "no original lesson in this data");
  const calls: { replacementSource: unknown; topic: string }[] = [];
  await page.route("**/api/grammar-lab/studio/lessons/generate", (route) => {
    calls.push(route.request().postDataJSON());
    return route.fulfill({ status: 503, json: { error: "Génération indisponible pour cet essai." } });
  });
  await page.goto(`/grammar/${original!.id}`);
  const notice = page.locator("[data-old-lesson]");
  await expect(notice).toContainText("Ancienne version : à régénérer");
  await expect(notice).toContainText("anciennes règles de génération");
  await notice.getByRole("button", { name: "Régénérer", exact: true }).click();
  await expect(notice.getByRole("alert")).toContainText("Génération indisponible");
  expect(calls[0]).toMatchObject({
    topic: original!.titleFrench,
    replacementSource: { id: original!.id, format: "original" },
  });
});
