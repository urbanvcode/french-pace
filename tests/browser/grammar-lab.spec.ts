// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";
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
  // The catalogue counts every notion and shows them twelve at a time, with « Voir plus » (12.11).
  const results = page.locator('[data-grammar-lab="workspace"]').getByText(/^\d+ résultats?/);
  await expect(results).toHaveText("99 résultats");
  await expect(catalogue.locator("button[data-topic-id]")).toHaveCount(12);
  await page.getByRole("button", { name: /^Voir plus de notions/ }).click();
  await expect(catalogue.locator("button[data-topic-id]")).toHaveCount(24);
  await page
    .getByRole("group", { name: "Catégories de grammaire" })
    .getByRole("button", { name: /^Pronoms/ })
    .click();
  await expect(results).toHaveText("14 résultats");
  await expect(catalogue.locator("button[data-topic-id]")).toHaveCount(12);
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
  // Under reduced motion the shared arrival is a short fade at most (--motion-enter, tokens.css).
  expect(parseFloat(motion)).toBeLessThanOrEqual(0.1);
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
    .getByRole("tablist", { name: "Niveau des notions" })
    .getByRole("tab", { name: "A1", exact: true })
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
    // The reading modes are the shared mode switch (tabs) since 12.11.
    .getByRole("tab", { name: /^Fiche complète/ })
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

/* 12.11, the workshop on the design language: the question panel leads, the chosen notion pops out
 * as its own card, the catalogue below, and « Mes leçons » as an index of concepts. Light and dark,
 * every width the standard names, contrast measured on the real page. */
const SCOPE = ['[data-grammar-lab="workspace"]'];
/** Anything past the window's edge; the page wash parks its blobs there on purpose, clipped. */
const overflowing = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth)
      found.push(`page ${document.documentElement.scrollWidth} > ${innerWidth}`);
    for (const wash of document.querySelectorAll<HTMLElement>(".page-wash")) {
      const style = getComputedStyle(wash);
      if (style.position !== "fixed" || style.overflow !== "hidden")
        found.push(`page-wash not clipped: ${style.position} ${style.overflow}`);
    }
    for (const element of document.querySelectorAll('[data-grammar-lab="workspace"] *')) {
      if (element.closest(".page-wash, [role=region], [role=tablist], nav")) continue;
      const box = element.getBoundingClientRect();
      if (box.width && box.right > innerWidth + 1)
        found.push(`${element.tagName.toLowerCase()}.${String(element.className).slice(0, 50)} right ${Math.round(box.right)}`);
    }
    return found.slice(0, 12);
  });
async function openWorkshop(page: Page, theme: "light" | "dark", width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.addInitScript((value) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
  }, theme);
  await page.goto("/grammar-lab");
  await expect(page.locator("button[data-topic-id]").first()).toBeVisible();
  await page.addStyleTag({ content: ".smart-tutor { display: none !important; }" });
}
test.describe("design language", () => {
  const lowContrast = async (page: Page) =>
    (await measureTextContrast(page, SCOPE)).filter((r) => r.ratio < r.needs);
  for (const theme of ["light", "dark"] as const)
    for (const width of [1440, 1024, 768, 664, 390])
      test(`${theme} ${width}: conformance, contrast, no sideways scroll`, async ({ page }) => {
        test.setTimeout(120_000);
        await openWorkshop(page, theme, width);
        // No uppercase eyebrows, no native selects, one title for the page.
        await expect(page.locator('[data-grammar-lab="workspace"] select')).toHaveCount(0);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Grammaire");
        // The six levels share the row without scrolling.
        for (const name of ["Votre niveau", "Niveau des notions"]) {
          const levels = page.getByRole("tablist", { name });
          expect(await levels.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), name).toBe(true);
        }
        await page.waitForTimeout(1200);
        expect(await lowContrast(page)).toEqual([]);
        expect(await overflowing(page)).toEqual([]);
        await expectConformance(page, SCOPE, [
          { name: "at rest" },
          {
            name: "a notion chosen",
            open: async (p) => {
              await p.locator("button[data-topic-id]").first().click();
              await p.evaluate(() => window.scrollTo(0, 0));
            },
          },
          {
            name: "my need unfolded",
            open: async (p) => p.getByRole("button", { name: /Préciser mon besoin/ }).click(),
          },
        ]);
        // The chosen notion stands apart: its own raised card, with its title and a way to remove it.
        const picked = page.locator('[aria-live="polite"]').filter({ hasText: "Notion choisie" });
        await expect(picked).toBeVisible();
        await expect(picked.getByRole("button", { name: "Retirer la notion" })).toBeVisible();
        expect(await picked.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none");
        expect(await lowContrast(page)).toEqual([]);
        expect(await overflowing(page)).toEqual([]);
      });

  test("my lessons are an index of concepts: one picked shows its meaning and its lessons", async ({ page }) => {
    await openWorkshop(page, "light", 1440);
    const library = page.locator("#mes-lecons");
    const index = library.getByRole("navigation", { name: "Index des notions" });
    await expect(index.getByRole("button", { name: /^Toutes les leçons/ })).toHaveAttribute("aria-pressed", "true");
    // The demo lessons seeded above teach the pronoun Y: pick it in the index.
    const concept = index.getByRole("button", { name: /^Y\s*\d+$/ });
    await concept.click();
    await expect(concept).toHaveAttribute("aria-pressed", "true");
    await expect(library.getByRole("heading", { level: 3 })).toHaveText("Y");
    await expect(library.locator(`[data-history-lesson="${ids["y-en"]}"]`)).toBeVisible();
    // Search narrows the index; a lesson opens from its row.
    await library.getByRole("searchbox", { name: "Rechercher dans mes leçons" }).fill("zzzz-aucune");
    await expect(index.getByText("Aucune notion trouvée.")).toBeVisible();
    await library.getByRole("searchbox", { name: "Rechercher dans mes leçons" }).fill("");
    await expectConformance(page, ["#mes-lecons"], [{ name: "a concept picked" }]);
  });
});
