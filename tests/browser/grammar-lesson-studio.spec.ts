// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db as isolatedDb } from "../../src/lib/db";

const prisma = isolatedDb;
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("grammar-lesson-view", "full"),
  );
});
let lessons: { id: string; titleFrench: string; lessonJson: string }[];
test.beforeAll(async () => {
  lessons = await prisma.grammarLesson.findMany({
    select: { id: true, titleFrench: true, lessonJson: true },
    orderBy: { createdAt: "desc" },
    take: 6,
  });
  
});

test("multiple sentence models use arrows and centered circle navigation", async ({
  page,
}) => {
  const lesson = lessons.find(
    (item) => JSON.parse(item.lessonJson).formulaPatterns?.length > 1,
  )!;
  expect(lesson).toBeTruthy();
  const data = JSON.parse(lesson.lessonJson);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`/grammar/${lesson.id}`);
  await expect(page.locator("h1")).toHaveText(lesson.titleFrench);
  const rule = page.locator("#regle");
  const schema = rule.getByLabel("Schéma de construction");
  await expect(schema).toContainText("Cause");
  await expect(schema).toContainText("Conséquence");
  expect(await schema.innerText()).not.toMatch(/[\[\]|]/);
  for (let n = 0; n < data.formulaPatterns.length; n++) {
    await expect(rule.getByRole("heading", { level: 4 }).last()).toHaveText(
      data.formulaPatterns[n].label,
    );
    await expect(rule.getByLabel("Structure de la formule")).toBeVisible();
    if (n < data.formulaPatterns.length - 1)
      await rule
        .getByRole("button", { name: "Formule suivante", exact: true })
        .click();
  }
  await expect(
    rule.getByRole("button", { name: "Formule suivante", exact: true }),
  ).toBeDisabled();
  const circles = rule.getByRole("group", { name: "Choisir : formule" });
  expect(await circles.locator("button").allTextContents()).toEqual(
    Array(data.formulaPatterns.length).fill(""),
  );
  const translation = rule
    .getByRole("button", { name: "Voir la traduction anglaise" })
    .first();
  await translation.click();
  await expect(
    page.getByRole("dialog", { name: "Traduction anglaise" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "Traduction anglaise" }),
  ).toHaveCount(0);
  const steps = page.locator("#construction");
  await expect(steps.getByRole("listitem")).toHaveCount(
    data.formationSteps.length,
  );
  await expect(
    steps.getByRole("button", { name: "Étape suivante", exact: true }),
  ).toHaveCount(0);
  await expect(steps).toContainText(data.formationSteps[1]);
  await page.locator("#regle").scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "test-results/grammar-studio-connectors-desktop.png",
  });
});

test("subjunctive cards, vocabulary and tooltips work on desktop and mobile", async ({
  page,
}) => {
  const lesson = lessons.find(
    (item) =>
      /subjonctif/i.test(item.titleFrench) &&
      JSON.parse(item.lessonJson).conjugationTables?.length,
  )!;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/vocabulary/search?**", (route) =>
    route.fulfill({ json: { word: null, matches: [] } }),
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`/grammar/${lesson.id}`);
  const nav = page.getByRole("navigation", { name: "Contenu de la leçon" });
  await expect(
    page
      .locator("#regle")
      .getByRole("button", { name: "Formule suivante", exact: true }),
  ).toHaveCount(0);
  await nav.getByRole("button", { name: "La règle", exact: true }).hover();
  await expect(page.getByRole("tooltip")).toHaveText("La règle");
  await page.mouse.move(0, 0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  expect(await nav.locator("button").allTextContents()).toEqual(
    Array(await nav.locator("button").count()).fill(""),
  );
  await expect(page.locator("#construction h3").nth(1)).toContainText(
    "Choisir le sujet",
  );
  const formation = page.getByRole("button", {
    name: "Comprendre la formation",
    exact: true,
  });
  await formation.click();
  await expect(page.locator(".grammar-conjugation-steps")).toBeVisible();
  await formation.click();
  await expect(page.locator(".grammar-conjugation-steps")).toHaveCount(0);
  const colors = page.getByRole("button", {
    name: "Masquer les couleurs",
    exact: true,
  });
  await colors.click();
  await expect(
    page.getByRole("button", {
      name: "Colorer radical et terminaison",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "false");
  await page
    .getByRole("button", {
      name: "Colorer radical et terminaison",
      exact: true,
    })
    .click();
  const word = page.locator("#regle .interactive-word").first();
  await word.click();
  await expect(
    page.getByRole("dialog", { name: /^Actions pour/ }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "test-results/grammar-studio-subjunctive-desktop.png",
  });
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (width === 390) {
      await nav.getByRole("button", { name: "La règle", exact: true }).click();
      // The rule lands just under the sticky navigation: not covered by it, and close to it.
      // A fixed pixel range was wrong once the phone strip added its own scroll padding.
      await page.waitForFunction(() => {
        const rule = document.getElementById("regle")!.getBoundingClientRect();
        const bar = document.querySelector('nav[aria-label="Contenu de la leçon"]')!.getBoundingClientRect();
        return rule.top >= bar.bottom && rule.top - bar.bottom <= 40;
      });
      await page.screenshot({
        path: "test-results/grammar-studio-mobile-rule.png",
      });
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await page.screenshot({
      path: `test-results/grammar-studio-subjunctive-${width}.png`,
      fullPage: true,
    });
  }
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-theme", "dark"),
  );
  await page
    .locator("#regle")
    .screenshot({ path: "test-results/grammar-studio-dark-rule.png" });
  await page.screenshot({
    path: "test-results/grammar-studio-dark.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("older generated lessons retain their original content in the guided view", async ({
  page,
}) => {
  const older = lessons.filter(
    (item) => !JSON.parse(item.lessonJson).formulaPatterns?.length,
  );
  expect(older.length).toBeGreaterThan(0);
  for (const lesson of older) {
    const data = JSON.parse(lesson.lessonJson);
    await page.goto(`/grammar/${lesson.id}`);
    await expect(page.locator("h1")).toHaveText(lesson.titleFrench);
    for (let n = 0; n < data.formationSteps.length; n++) {
      const words = (text: string) =>
        (text.match(/[\p{L}\p{M}\p{N}]+/gu) || []).join(" ");
      await expect
        .poll(async () =>
          words(
            await page
              .locator("#construction .grammar-v3-step-copy")
              .nth(n)
              .innerText(),
          ),
        )
        .toBe(words(data.formationSteps[n]));
    }
    await expect(page.locator("#exemples article")).toHaveCount(
      data.examples.length,
    );
  }
});

test("history filters slide open on demand and keep the selected sort and search", async ({
  page,
}) => {
  const lesson = lessons.find(
    (item) =>
      /subjonctif/i.test(item.titleFrench) &&
      JSON.parse(item.lessonJson).conjugationTables?.length,
  )!;
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`/grammar/${lesson.id}`);
  const history = page.locator(".grammar-v3-exercise-history");
  const drawer = history.locator(".grammar-history-filter-drawer");
  await expect(drawer).toHaveAttribute("aria-hidden", "true");
  await expect(
    history.getByRole("group", { name: "Filtrer les séries par format" }),
  ).toHaveCount(0);
  await history
    .getByRole("button", {
      name: "Afficher les filtres et le tri",
      exact: true,
    })
    .click();
  await expect(drawer).toHaveAttribute("aria-hidden", "false");
  await history.getByRole("button", { name: "Anciennes", exact: true }).click();
  await expect(page).toHaveURL(/exerciseSort=oldest/);
  await expect(
    history.locator(".grammar-history-filter-summary"),
  ).toContainText("Plus anciennes");
  await page.reload();
  await expect(drawer).toHaveAttribute("aria-hidden", "true");
  await history.scrollIntoViewIfNeeded();
  await history.screenshot({
    path: "test-results/grammar-history-refined-desktop.png",
  });
  await history
    .getByRole("button", {
      name: "Afficher les filtres et le tri",
      exact: true,
    })
    .click();
  const format = history.getByRole("button", {
    name: "Phrases à trous",
    exact: true,
  });
  await drawer.evaluate(async (element) => {
    await Promise.all(
      element
        .getAnimations({ subtree: true })
        .map((animation) => animation.finished),
    );
  });
  await format.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await format.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Phrases à trous");
  await format.click();
  await expect(page).toHaveURL(/exerciseFormat=fill_blank/);
  await expect(
    history.locator(".grammar-history-filter-summary"),
  ).toContainText("Phrases à trous");
  await history.getByRole("searchbox").fill("no-matching-series-xyz");
  await history
    .getByRole("button", { name: "Rechercher", exact: true })
    .click();
  await expect(page).toHaveURL(/exerciseSort=oldest/);
  await expect(page).toHaveURL(/exerciseFormat=fill_blank/);
  await expect(history).toContainText("Aucune série ne correspond");
  await history
    .getByRole("link", { name: "Effacer les filtres", exact: true })
    .click();
  await expect(history.locator(".grammar-v3-set-row")).not.toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await history
    .getByRole("button", {
      name: "Afficher les filtres et le tri",
      exact: true,
    })
    .click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await history.screenshot({
    path: "test-results/grammar-history-refined-mobile.png",
  });
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-theme", "dark"),
  );
  await history.screenshot({
    path: "test-results/grammar-history-refined-dark.png",
  });
});

test("wide explanations fill their card and corrections identify changed words", async ({
  page,
}) => {
  const lesson = lessons.find(
    (item) => JSON.parse(item.lessonJson).formulaPatterns?.length > 1,
  )!;
  const data = JSON.parse(lesson.lessonJson);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`/grammar/${lesson.id}`);
  const construction = page.locator("#construction");
  const stepCount =
    data.constructionSteps?.length || data.formationSteps.length;
  await expect(construction.getByRole("listitem")).toHaveCount(stepCount);
  const width = await construction
    .locator(".grammar-readable-copy")
    .last()
    .evaluate((element) => ({
      text: element.getBoundingClientRect().width,
      available: element.parentElement!.getBoundingClientRect().width,
    }));
  expect(Math.abs(width.text - width.available)).toBeLessThan(2);
  await construction.screenshot({
    path: "test-results/grammar-construction-full-width.png",
  });
  const correction = page.locator("#erreurs article").first();
  await expect(correction.locator("mark")).not.toHaveCount(0);
  await expect(correction).toContainText("Pourquoi ?");
  await correction.screenshot({
    path: "test-results/grammar-correction-refined.png",
  });
  await page
    .locator("#comparaisons")
    .screenshot({ path: "test-results/grammar-comparisons-refined.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(correction).toContainText(data.commonMistakes[0].correct);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await correction.screenshot({
    path: "test-results/grammar-correction-refined-mobile.png",
  });
});

test("all uses and sentence roles stay readable without revealing controls", async ({
  page,
}) => {
  const lesson = lessons.find(
    (item) => JSON.parse(item.lessonJson).formulaPatterns?.length > 1,
  )!;
  const data = JSON.parse(lesson.lessonJson);
  await page.goto(`/grammar/${lesson.id}`);
  const rule = page.locator("#regle");
  for (let n = 0; n < data.formulaPatterns.length; n++) {
    const circle = rule.getByRole("button", {
      name: `Formule ${n + 1} : ${data.formulaPatterns[n].label}`,
      exact: true,
    });
    await circle.click();
    await expect(circle).toHaveAttribute("aria-pressed", "true");
    const model = rule.getByLabel("Structure de la formule");
    await expect(model).toBeVisible();
    for (const part of data.formulaPatterns[n].parts) {
      await expect(model).toContainText(part.text.trim());
      await expect(model).toContainText(part.label);
    }
  }
  const usages = page.locator("#usages");
  for (let n = 0; n < data.uses.length; n++) {
    await expect(usages.locator("h3").nth(n)).toHaveText(data.uses[n].label);
    await expect(usages.locator("article").nth(n)).toContainText(
      data.uses[n].example,
    );
    await expect(usages.locator(".grammar-readable-copy").nth(n)).toBeVisible();
  }
  await usages.screenshot({
    path: "test-results/grammar-usage-phrase-card.png",
  });
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const padding = await rule
      .locator(".interactive-word")
      .first()
      .evaluate((element) => getComputedStyle(element).padding);
    expect(padding).toBe("0px");
  }
});

test("correction circles and arrows preserve each explanation and boundary", async ({
  page,
}) => {
  const lesson = lessons.find(
    (item) => JSON.parse(item.lessonJson).formulaPatterns?.length > 1,
  )!;
  const data = JSON.parse(lesson.lessonJson);
  const corrections = [
    ...data.commonMistakes.map(
      (item: { incorrect: string; correct: string }) => ({
        wrong: item.incorrect,
        right: item.correct,
      }),
    ),
    ...data.pitfalls.map(
      (item: { french: string; correctionFrench: string }) => ({
        wrong: item.french,
        right: item.correctionFrench,
      }),
    ),
  ];
  await page.goto(`/grammar/${lesson.id}`);
  const section = page.locator("#erreurs");
  await expect(
    section.getByRole("button", { name: "Correction précédente", exact: true }),
  ).toBeDisabled();
  for (let n = 0; n < corrections.length; n++) {
    if (n)
      await section
        .getByRole("button", { name: "Correction suivante", exact: true })
        .click();
    await expect(section.locator("article")).toContainText(
      corrections[n].right,
    );
    await expect(section.locator("article")).toContainText(
      corrections[n].wrong,
    );
  }
  await expect(
    section.getByRole("button", { name: "Correction suivante", exact: true }),
  ).toBeDisabled();
  await section
    .getByRole("button", { name: "Correction 1 : Correction 1", exact: true })
    .click();
  await expect(section.locator("article")).toContainText(corrections[0].right);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
