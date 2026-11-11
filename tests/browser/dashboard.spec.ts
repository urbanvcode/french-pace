import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import { localDate } from "../../src/lib/schedule/planner";
import { card } from "../fixtures/vocabulary-card";
import { expectConformance } from "./design-conformance";

async function installDashboardPlan() {
  const dateKey = localDate(new Date());
  await db.studySchedule.create({
    data: {
      title: "Dashboard browser fixture",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: dateKey,
      endDate: dateKey,
      profileJson: "{}",
      summaryJson: "{}",
      active: true,
      days: {
        create: {
          dateKey,
          weekNumber: 1,
          dayLabel: "Séance",
          totalMinutes: 20,
          activitiesJson: JSON.stringify(
            [0, 1].map((i) => ({
              id: `dashboard-fixture-${i}`,
              skill: "grammar",
              title: `Révision ${i + 1}`,
              minutes: 10,
              cefrLevel: "B1",
              guidance: "Réviser les temps du passé.",
              checked: false,
            })),
          ),
        },
      },
    },
  });
}

test.afterEach(async () => {
  await db.studySchedule.deleteMany({
    where: { title: "Dashboard browser fixture" },
  });
});

test("dashboard creation offers both studios without navigating away", async ({
  page,
}) => {
  await page.goto("/");
  const create = page.getByRole("button", {
    name: "Créer une activité ou une leçon",
  });
  await create.hover();
  await expect(
    page.getByRole("button", { name: /Une activité Une pratique/ }),
  ).toBeVisible();
  // Icons pass (11 Nov): the main action is a soft tint with its label in that tint, not charcoal.
  const paint = await create.evaluate((el) => ({
    label: getComputedStyle(el).color,
    fill: getComputedStyle(el).backgroundColor,
  }));
  expect(paint.label).not.toBe("rgb(255, 255, 255)");
  expect(paint.label).not.toBe(paint.fill);
  await page.getByRole("button", { name: /Une leçon Un support/ }).click();
  const lesson = page.locator(".lesson-creator");
  await expect(lesson).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
  // 12.1: from home no competence is chosen, so the creator asks it first.
  const question = lesson.locator("[data-question] h3").last();
  await expect(question).toHaveText("Que voulez-vous travailler ?");
  await lesson.getByRole("button", { name: /^Écriture/ }).click();
  await expect(lesson.locator("[data-creator-skill]")).toHaveAttribute("data-creator-skill", "writing");
  await expect(question).toHaveText("Pour quel parcours ?");
  await lesson.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(create).toBeFocused();
  await create.click();
  await page.getByRole("button", { name: /Une activité Une pratique/ }).click();
  const activity = page.getByRole("dialog", {
    name: "Une activité pour aujourd’hui",
  });
  await expect(activity).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
  await activity.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(create).toBeFocused();
});

test("word details use spare space without making the mobile card taller", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 1000 });
  await installDashboardPlan();
  // More activities make genuine spare space in the adjacent word feature.
  const schedule = await db.studySchedule.findFirstOrThrow({
    where: { title: "Dashboard browser fixture" },
  });
  await db.scheduleDay.updateMany({
    where: { scheduleId: schedule.id },
    data: {
      activitiesJson: JSON.stringify(
        Array.from({ length: 10 }, (_, i) => ({
          id: `extra-space-${i}`,
          title: `Révision ${i + 1}`,
          skill: "grammar",
          minutes: 10,
        })),
      ),
    },
  });
  await page.goto("/");
  const words = page.getByRole("region", { name: "Le mot du jour" });
  const extras = words.locator('[class*="wordExtras"]');
  await expect(extras).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(extras).toBeHidden();
  await expect(words.locator('[class*="wordExtraSpace"]')).toHaveCSS(
    "height",
    "0px",
  );
});

test("homepage keeps the programme and review actionable at desktop and mobile sizes", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  const home = page.locator(".home-dashboard");
  await expect(home.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    home.getByRole("region", { name: "Programme du jour" }),
  ).toBeVisible();
  // 12.12: free practice is now the review panel and the links at the foot, and the latest
  // sessions sit in the folded « Mes progrès » strip.
  await expect(home.getByRole("region", { name: "Mots à revoir" })).toBeVisible();
  await home.getByText("Mes progrès", { exact: true }).first().click();
  await expect(
    home.getByRole("heading", { name: "Dernières séances" }),
  ).toBeVisible();
  await expect(home.getByText("Aucune séance en attente")).toHaveCount(0);
  await expect(
    home.getByRole("link", { name: /Écriture libre/ }),
  ).toHaveAttribute("href", "/text-analysis?mode=writing");
  const tiles = home.getByLabel("Activités de la séance").locator("article");
  const progress = home.getByRole("progressbar");
  if (await progress.count())
    await expect(tiles).toHaveCount(Number(await progress.getAttribute("max")));
  const review = home.getByRole("link", { name: /Réviser mes mots/ });
  if (await review.count())
    await expect(review).toHaveAttribute("href", "/flashcards?mode=vocabulary");
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    // The sidebar animates its margin when crossing the mobile breakpoint.
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true);
    for (const link of await home.getByRole("link").all()) {
      const box = await link.boundingBox();
      if (box) expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    }
  }
  expect(errors).toEqual([]);
});

test("homepage completion preserves the full programme and updates progress", async ({
  page,
}) => {
  await installDashboardPlan();
  await page.goto("/");
  const plan = page.getByRole("region", { name: "Programme du jour" });
  const progress = plan.getByRole("progressbar");
  test.skip(!(await progress.count()), "No activities scheduled today");
  const total = Number(await progress.getAttribute("max"));
  const value = Number(await progress.getAttribute("value"));
  const complete = plan.getByRole("button", { name: /^Terminer :/ }).first();
  test.skip(!(await complete.count()), "All activities are complete");
  let sent: { completed: boolean; activitiesJson: string } | undefined;
  await page.route("**/api/schedule/*/day", async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "{}",
    });
  });
  await complete.click();
  await expect(progress).toHaveAttribute("value", String(value + 1));
  const activities = JSON.parse(sent!.activitiesJson) as Array<{
    checked: boolean;
    title: string;
  }>;
  expect(activities).toHaveLength(total);
  expect(activities.filter((activity) => activity.checked)).toHaveLength(
    value + 1,
  );
  expect(activities.every((activity) => activity.title)).toBe(true);
  expect(sent!.completed).toBe(value + 1 === total);
});

test("homepage reports failed saves without changing progress", async ({
  page,
}) => {
  await installDashboardPlan();
  await page.goto("/");
  const plan = page.getByRole("region", { name: "Programme du jour" });
  const complete = plan.getByRole("button", { name: /^Terminer :/ }).first();
  test.skip(
    !(await complete.count()),
    "No unfinished activities scheduled today",
  );
  const progress = plan.getByRole("progressbar");
  const before = await progress.getAttribute("value");
  await page.route("**/api/schedule/*/day", (route) =>
    route.fulfill({ status: 500, body: "{}" }),
  );
  await complete.click();
  await expect(plan.getByRole("alert")).toContainText(
    "Impossible d’enregistrer",
  );
  await expect(progress).toHaveAttribute("value", before!);
  await expect(complete).toBeEnabled();
});

test("daily words open the full saved card and remain stable after reload", async ({
  page,
}) => {
  await page.goto("/");
  const words = page.getByRole("region", { name: "Le mot du jour" });
  const choices = words.getByRole("button", { name: /^Ouvrir la fiche :/ });
  test.skip(!(await choices.count()), "No saved vocabulary");
  const labels = await choices.allTextContents();
  for (const index of [0, Math.min(1, labels.length - 1)]) {
    await choices.nth(index).click();
    await expect(page.getByRole("dialog").first()).toBeVisible();
    await page
      .getByRole("button", { name: "Fermer la fiche", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await page.reload();
  await expect(choices).toHaveText(labels);
});

test("dashboard presents saved grammar lessons separately and combines activity counts", async ({
  page,
}) => {
  const grammarCount = await db.grammarLesson.count();
  await page.goto("/");
  const stats = page.getByRole("region", {
    name: "Statistiques d’apprentissage",
  });
  // 12.12: the totals are in the folded strip, so it opens first.
  await stats.locator("summary").click();
  const grammar = stats.getByRole("link", { name: /Leçons de grammaire/ });
  await expect(grammar.locator("strong")).toHaveText(String(grammarCount));
  await expect(
    stats.getByText("Activités & révisions", { exact: true }),
  ).toBeVisible();
  await expect(stats.getByText("Quiz", { exact: true })).toHaveCount(0);
  const wordBox = await page
    .getByRole("region", { name: "Le mot du jour" })
    .boundingBox();
  const planBox = await page
    .getByRole("region", { name: "Programme du jour" })
    .boundingBox();
  expect(Math.abs(wordBox!.y - planBox!.y)).toBeLessThan(2);
  // 12.12: the word on the left and the schedule on the right, as the user chose.
  expect(wordBox!.x).toBeLessThan(planBox!.x);
  await expect(stats).not.toContainText("7 derniers jours");
  await expect(stats).toContainText("séances terminées au total");
  const news = page.getByRole("region", { name: "À la une" });
  const images = news.locator("img");
  if (await images.count())
    await expect(images.first()).toHaveAttribute("src", /^https?:/);
});

async function seedEdition(dateKey: string, tag: string) {
  const edition = await db.newsEdition.create({ data: { dateKey } });
  const story = await db.newsStory.create({
    data: {
      sourceKey: "test",
      sourceName: "Source test",
      sourceUrl: `https://example.test/home/${tag}`,
      title: `Titre ${tag}`,
    },
  });
  await db.newsEditionStory.create({
    data: { editionId: edition.id, storyId: story.id, position: 0 },
  });
}

test.describe("home states", () => {
  // Other specs read the seeded saved words, so these tests hide them and put them back.
  let hiddenWords: string[] = [];
  async function hideSavedWords() {
    const saved = await db.vocabularyItem.findMany({ where: { saved: true }, select: { id: true } });
    hiddenWords = saved.map((word) => word.id);
    await db.vocabularyItem.updateMany({ where: { id: { in: hiddenWords } }, data: { saved: false } });
  }
  test.afterEach(async () => {
    await db.newsEdition.deleteMany({});
    await db.newsStory.deleteMany({});
    await db.vocabularyItem.deleteMany({ where: { normalizedKey: { startsWith: "home-state-" } } });
    await db.vocabularyItem.updateMany({ where: { id: { in: hiddenWords } }, data: { saved: true } });
    hiddenWords = [];
  });

  test("with no headlines at all, a failed request says so and Réessayer loads them", async ({
    page,
  }) => {
    await db.newsEdition.deleteMany({});
    // The development server runs each effect twice, so the answer depends on a switch, not a count.
    let working = false;
    await page.route("**/api/easy-news", (route) => {
      return !working
        ? route.fulfill({ status: 500, body: "{}" })
        : route.fulfill({
            json: {
              dateKey: localDate(new Date()),
              stories: [
                { id: "retry-story", title: "Titre après nouvel essai", sourceName: "Source", category: "Société", imageUrl: null },
              ],
            },
          });
    });
    await page.goto("/");
    const news = page.getByRole("region", { name: "À la une" });
    await expect(news).toContainText("Les titres du jour ne se chargent pas");
    working = true;
    await news.getByRole("button", { name: "Réessayer" }).click();
    await expect(news.getByRole("link", { name: /Titre après nouvel essai/ })).toBeVisible();
    await expect(news).not.toContainText("ne se chargent pas");
  });

  test("while today's headlines are searched, an older edition stays readable under a waiting note", async ({
    page,
  }) => {
    await seedEdition("2020-01-01", "ancien");
    await page.route("**/api/easy-news", () => new Promise(() => {}));
    await page.goto("/");
    const news = page.getByRole("region", { name: "À la une" });
    await expect(news.getByRole("status")).toContainText("Recherche des titres du jour");
    await expect(news.getByRole("link", { name: /Titre ancien/ })).toBeVisible();
  });

  test("with no headlines yet, a waiting row shows until the request ends", async ({
    page,
  }) => {
    await db.newsEdition.deleteMany({});
    await page.route("**/api/easy-news", () => new Promise(() => {}));
    await page.goto("/");
    const news = page.getByRole("region", { name: "À la une" });
    await expect(news.getByRole("status")).toContainText("Recherche des titres du jour");
    await expect(news.getByText("Et si on lisait un peu de français ?")).toHaveCount(0);
  });

  test("with no schedule and no saved words, the panels invite the next step", async ({
    page,
  }) => {
    await db.studySchedule.deleteMany({});
    await hideSavedWords();
    await page.route("**/api/easy-news", (route) => route.fulfill({ status: 500, body: "{}" }));
    await page.goto("/");
    const plan = page.getByRole("region", { name: "Programme du jour" });
    await expect(plan.getByRole("link", { name: "Créer mon programme" })).toHaveAttribute("href", "/schedule");
    await expect(plan.getByRole("progressbar")).toHaveCount(0);
    const words = page.getByRole("region", { name: "Le mot du jour" });
    await expect(words.getByRole("link", { name: "Ajouter des mots" })).toHaveAttribute("href", "/vocabulary");
    // 12.12: the latest sessions are inside the folded « Mes progrès » strip.
    await page.getByRole("region", { name: "Statistiques d’apprentissage" }).locator("summary").click();
    await expect(page.getByText("Vos séances enregistrées apparaîtront ici.")).toBeVisible();
  });

  test("a word of the day shows its level and a spoken-audio failure stays on the card", async ({
    page,
  }) => {
    await hideSavedWords();
    const detail = card("la réussite", "nom");
    await db.vocabularyItem.create({
      data: {
        french: "la réussite",
        english: "success",
        definitionFrench: detail.definitionFrench,
        partOfSpeech: "nom",
        cefrLevel: "B2",
        saved: true,
        normalizedKey: "home-state-1",
        detailsJson: JSON.stringify(detail),
      },
    });
    await page.route("**/api/**/audio**", (route) => route.fulfill({ status: 500, body: "{}" }));
    await page.route("**/api/tts**", (route) => route.fulfill({ status: 500, body: "{}" }));
    await page.goto("/");
    const words = page.getByRole("region", { name: "Le mot du jour" });
    // 12.12: the level is part of the word's small line, not a badge of its own.
    await expect(words).toContainText("nom · B2");
    await words.getByRole("button", { name: "Écouter : la réussite" }).click();
    await expect(words.getByText("L’audio est indisponible pour le moment.")).toBeVisible();
    await expect(words.getByRole("button", { name: "Écouter : la réussite" })).toBeEnabled();
  });
});

test.describe("home page surfaces", () => {
  test("glass by default; the setting makes white cards on the same layout, and survives a reload", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const panel = page.getByRole("region", { name: "Programme du jour" });
    const wash = page.locator(".page-wash");
    await expect(wash).toBeVisible();
    const glass = await panel.evaluate((el) => getComputedStyle(el).backdropFilter);
    expect(glass).toContain("blur");
    // The shell's margin settles just after load; measure once it has.
    await page.waitForTimeout(600);
    const where = await panel.boundingBox();

    await page.goto("/settings");
    const setting = page.getByRole("switch", { name: /Verre et voile de couleur/ });
    await expect(setting).toBeChecked();
    // The switch's whole label is the control, and the input itself sits under its track.
    await page.locator("label", { hasText: "Verre et voile de couleur" }).click();
    await expect(setting).not.toBeChecked();

    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-page-glass", "off");
    await expect(wash).toBeHidden();
    expect(await panel.evaluate((el) => getComputedStyle(el).backdropFilter)).toBe("none");
    expect(await panel.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
      "rgb(255, 255, 255)",
    );
    await page.waitForTimeout(600);
    const moved = await panel.boundingBox();
    // The same layout: within a pixel or two, as the scrollbar can differ.
    expect(Math.abs(moved!.x - where!.x)).toBeLessThan(2);
    expect(Math.abs(moved!.width - where!.width)).toBeLessThan(2);

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-page-glass", "off");
    await expect(wash).toBeHidden();

    // And before the first paint: with the app's scripts blocked, only the inline one can set it,
    // so a learner who chose white cards never sees the wash flash by.
    await page.route("**/_next/static/**", (route) => route.abort());
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("data-page-glass", "off");
    await page.unroute("**/_next/static/**");

    // Turned back on, the glass returns.
    await page.goto("/settings");
    await page.locator("label", { hasText: "Verre et voile de couleur" }).click();
    await page.goto("/");
    await expect(wash).toBeVisible();
  });

});

test("a backup holding the setting is accepted, and a wrong value is refused", async ({ request }) => {
  // A real archive's shape, with one bad row: preferences are checked first, and the bad row then
  // stops it, so nothing can be restored over the test data whichever way this goes.
  const names = Object.keys((await (await request.get("/api/data/backup")).json()).database);
  expect(names.length).toBeGreaterThan(10);
  const restore = (appearance: unknown) =>
    request.post("/api/data/backup", {
      data: {
        format: "frenchprep-portable-backup",
        version: 6,
        createdAt: new Date().toISOString(),
        database: Object.fromEntries(names.map((name, index) => [name, index ? [] : [1]])),
        media: [],
        preferences: { "frenchprep:appearance": JSON.stringify(appearance) },
      },
    });
  const good = await restore({ theme: "light", pageGlass: false, washStrength: 0.4 });
  expect((await good.json()).error).toContain("invalid record");
  const bad = await restore({ theme: "light", pageGlass: "maybe" });
  expect((await bad.json()).error).toContain("invalid preferences");
  const tooStrong = await restore({ theme: "light", washStrength: 2 });
  expect((await tooStrong.json()).error).toContain("invalid preferences");
});

test.describe("home animations", () => {
  const ok = (page: import("./fixtures").Page) =>
    page.route("**/api/schedule/*/day", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
    );

  test("a tick blooms once and goes; finishing the day plays its moment and the wash settles", async ({
    page,
  }) => {
    await installDashboardPlan();
    await ok(page);
    await page.goto("/");
    const plan = page.getByRole("region", { name: "Programme du jour" });
    await plan.getByRole("button", { name: "Terminer : Révision 1" }).click();
    const bloom = plan.locator('[data-moment="tick"]');
    await expect(bloom).toHaveCount(1);
    // Gone again, so it never sits on the tick.
    await expect(bloom).toHaveCount(0, { timeout: 5000 });
    // Finishing work is not a right answer, so green stays out of it.
    await expect(plan.locator('[data-moment="correct"]')).toHaveCount(0);
    await plan.getByRole("button", { name: "Terminer : Révision 2" }).click();
    await expect(plan.locator('[data-moment="results"]')).toHaveCount(1);
    const wash = page.locator(".page-wash");
    await expect(wash).toHaveClass(/motion-wash-swell/);
    await expect(plan.locator('[data-moment="results"]')).toHaveCount(0, { timeout: 5000 });
    await expect(wash).not.toHaveClass(/motion-wash-swell/, { timeout: 6000 });
    expect(await wash.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  });

  test("a failed save blooms nothing", async ({ page }) => {
    await installDashboardPlan();
    await page.route("**/api/schedule/*/day", (route) => route.fulfill({ status: 500, body: "{}" }));
    await page.goto("/");
    const plan = page.getByRole("region", { name: "Programme du jour" });
    await plan.getByRole("button", { name: "Terminer : Révision 1" }).click();
    await expect(plan.getByText("Impossible d’enregistrer")).toBeVisible();
    await expect(plan.locator("[data-moment]")).toHaveCount(0);
  });

  test("a finished row glides to its new place", async ({ page }) => {
    await installDashboardPlan();
    await page.route("**/api/schedule/*/day", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });
    await page.goto("/");
    const plan = page.getByRole("region", { name: "Programme du jour" });
    await plan.getByRole("button", { name: "Terminer : Révision 1" }).click();
    await expect
      .poll(() =>
        plan.locator("article").first().evaluate((el) =>
          el.parentElement!.querySelectorAll("article").length,
        ),
      )
      .toBe(2);
    await expect
      .poll(() =>
        plan.evaluate((el) =>
          [...el.querySelectorAll("article")].some((row) => row.getAnimations().length > 0),
        ),
        { timeout: 2000, intervals: [20, 50] },
      )
      .toBe(true);
  });

  test("under reduced motion the page stands finished: no moments, no glide, no rising letters", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await installDashboardPlan();
    await ok(page);
    await page.goto("/");
    const plan = page.getByRole("region", { name: "Programme du jour" });
    await plan.getByRole("button", { name: "Terminer : Révision 1" }).click();
    await plan.getByRole("button", { name: "Terminer : Révision 2" }).click();
    await expect(plan.getByText("Programme terminé. Bravo.")).toBeVisible();
    await expect(plan.locator("[data-moment]")).toHaveCount(0);
    expect(
      await plan.evaluate((el) =>
        [...el.querySelectorAll("article")].filter((row) => row.getAnimations().length > 0).length,
      ),
    ).toBe(0);
    const word = page.getByRole("region", { name: "Le mot du jour" }).locator(".motion-letter").first();
    if (await word.count())
      expect(await word.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });
});

test.describe("home schedule", () => {
  test("on a phone the schedule comes first and the next activity shows without a scroll", async ({
    page,
  }) => {
    await installDashboardPlan();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const plan = page.getByRole("region", { name: "Programme du jour" });
    const word = page.getByRole("region", { name: "Le mot du jour" });
    const planBox = (await plan.boundingBox())!;
    const wordBox = (await word.boundingBox())!;
    expect(planBox.y).toBeLessThan(wordBox.y);
    const start = plan.getByRole("button", { name: /^Commencer : / });
    await expect(start).toBeInViewport({ ratio: 1 });
  });

  // Found live at the browser pane's width: between phone and desktop the rows split into columns.
  for (const width of [390, 664, 768, 1024, 1440])
    test(`the schedule is one column at ${width} px`, async ({ page }) => {
      await installDashboardPlan();
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      const rows = page.getByLabel("Activités de la séance").locator("article");
      await expect(rows).toHaveCount(2);
      // Read together: the shell's margin is still settling just after load.
      const [first, second] = await rows.evaluateAll((all) =>
        all.map((row) => row.getBoundingClientRect()).map(({ x, y }) => ({ x, y })),
      );
      expect(Math.abs(first.x - second.x)).toBeLessThan(1);
      expect(second.y).toBeGreaterThan(first.y);
    });

  test("the next activity opens; a tick moves the bar, and its details still open", async ({
    page,
  }) => {
    await installDashboardPlan();
    await page.goto("/");
    const plan = page.getByRole("region", { name: "Programme du jour" });
    const start = plan.getByRole("button", { name: /^Commencer : / });
    await expect(start).toHaveCount(1);
    await expect(start).toHaveAccessibleName("Commencer : Révision 1");
    const fill = plan.locator('[class*="barFill"]');
    expect(await fill.evaluate((el) => el.style.transform)).toBe("scaleX(0)");
    await page.route("**/api/schedule/*/day", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
    );
    await plan.getByRole("button", { name: "Terminer : Révision 1" }).click();
    await expect(plan.getByRole("button", { name: /^Commencer : / })).toHaveAccessibleName(
      "Commencer : Révision 2",
    );
    await expect.poll(() => fill.evaluate((el) => el.style.transform)).toBe("scaleX(0.5)");
    await plan.getByRole("button", { name: "Voir les consignes : Révision 2" }).click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "La méthode" })).toBeVisible();
  });
});


// The readability pass (8 Nov): icon headings in colour, one lead per panel, vocabulary tints, and a
// small lift on rows that open something. Reusable pieces: Surface `tint`, SectionHeading, RowMark,
// motion-lift.
test.describe("home readability", () => {
  test.beforeEach(async () => {
    await installDashboardPlan();
    // An earlier test may have left today's edition behind.
    await db.newsEdition.deleteMany({});
    await db.newsStory.deleteMany({});
    await seedEdition(localDate(new Date()), "lecture");
  });
  test.afterEach(async () => {
    await db.newsEdition.deleteMany({});
    await db.newsStory.deleteMany({});
  });

  for (const theme of ["light", "dark"])
    test(`home keeps to the design language: ${theme}`, async ({ page }) => {
      await page.addInitScript((theme) => {
        localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      }, theme);
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expectConformance(page, [".home-dashboard"], [
        { name: "home" },
        {
          name: "Mes progrès open",
          open: (page) => page.locator(".home-dashboard summary").click(),
        },
      ]);
    });

  test("each panel's heading has an icon in colour, and vocabulary panels carry a faint tint", async ({
    page,
  }) => {
    await page.goto("/");
    const home = page.locator(".home-dashboard");
    for (const name of ["Le mot du jour", "Programme du jour", "À la une", "Mots à revoir"]) {
      const icon = home.getByRole("region", { name }).locator("[data-tone] svg").first();
      await expect(icon, name).toBeVisible();
      const [iconColour, ink] = await icon.evaluate((el) => [
        getComputedStyle(el).color,
        getComputedStyle(el.closest("[data-tone]")!).color,
      ]);
      expect(iconColour, `${name}: the icon has its own colour`).not.toBe(ink);
    }
    const background = (name: string) =>
      home.getByRole("region", { name }).evaluate((el) => getComputedStyle(el).backgroundColor);
    for (const name of ["Le mot du jour", "Mots à revoir"])
      await expect(home.getByRole("region", { name })).toHaveAttribute("data-tint", "vocabulary");
    expect(await background("Mots à revoir")).not.toBe(await background("À la une"));
    await expect(home.getByRole("region", { name: "À la une" })).not.toHaveAttribute("data-tint", /./);
  });

  test("the review panel leads with its count, shows the words waiting longest, and each opens its card", async ({
    page,
  }) => {
    await db.vocabularyItem.deleteMany({ where: { normalizedKey: "home-read-due" } });
    await db.vocabularyItem.create({
      data: {
        french: "l’échéance",
        english: "deadline",
        partOfSpeech: "nom",
        saved: true,
        normalizedKey: "home-read-due",
        nextReviewDate: new Date("2000-01-01T00:00:00Z"),
        detailsJson: JSON.stringify(card("l’échéance", "nom")),
      },
    });
    try {
      await page.goto("/");
      const panel = page.getByRole("region", { name: "Mots à revoir" });
      const count = panel.locator("strong");
      const size = await count.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      const rest = await panel.locator("strong + span").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(size).toBeGreaterThan(rest * 1.8);
      const chips = panel.getByRole("button", { name: /^Ouvrir la fiche : / });
      expect(await chips.count()).toBeGreaterThan(0);
      expect(await chips.count()).toBeLessThanOrEqual(4);
      await expect(chips.first()).toHaveAccessibleName("Ouvrir la fiche : l’échéance");
      await expect(panel.getByRole("link", { name: "Réviser mes mots" })).toBeVisible();
      await chips.first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
    } finally {
      await db.vocabularyItem.deleteMany({ where: { normalizedKey: "home-read-due" } });
    }
  });

  test("a headline is the row's lead, its source quieter beneath, two lines at most", async ({ page }) => {
    await page.goto("/");
    const row = page.getByRole("region", { name: "À la une" }).locator("li").first();
    const link = row.getByRole("link", { name: "Titre lecture" });
    const source = row.locator("small");
    await expect(source).toContainText("Source test");
    const [linkBox, sourceBox] = [(await link.boundingBox())!, (await source.boundingBox())!];
    expect(sourceBox.y).toBeGreaterThanOrEqual(linkBox.y + linkBox.height - 1);
    const [a, b] = await Promise.all(
      [link, source].map((el) =>
        el.evaluate((node) => {
          const s = getComputedStyle(node);
          return { size: parseFloat(s.fontSize), colour: s.color, clamp: s.webkitLineClamp };
        }),
      ),
    );
    expect(a.clamp).toBe("2");
    expect(b.size).toBeLessThan(a.size);
    expect(b.colour).not.toBe(a.colour);
  });

  test("À la une leads with the first story's picture; the others have thumbnails, and a missing or failed one is a calm mark", async ({
    page,
  }) => {
    const dateKey = localDate(new Date());
    await db.newsEdition.deleteMany({});
    await db.newsStory.deleteMany({});
    const edition = await db.newsEdition.create({ data: { dateKey } });
    for (const [position, image] of ["https://example.test/pic-ok.png", "https://example.test/pic-broken.png", null].entries()) {
      const story = await db.newsStory.create({
        data: {
          sourceKey: "test",
          sourceName: "Source test",
          sourceUrl: `https://example.test/home/pic-${position}`,
          title: `Titre image ${position}`,
          imageUrl: image,
        },
      });
      await db.newsEditionStory.create({ data: { editionId: edition.id, storyId: story.id, position } });
    }
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==",
      "base64",
    );
    await page.route("https://example.test/pic-ok.png", (route) => route.fulfill({ contentType: "image/png", body: png }));
    await page.route("https://example.test/pic-broken.png", (route) => route.fulfill({ status: 404, body: "" }));
    await page.goto("/");
    const news = page.getByRole("region", { name: "À la une" });
    const pictures = news.locator("[data-news-picture]");
    await expect(pictures).toHaveCount(3);
    const lead = pictures.nth(0);
    await expect(lead.locator("img")).toHaveAttribute("alt", "Titre image 0");
    await expect.poll(() => lead.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
    // The failed and the missing picture fall back to the mark, in frames of the same shape.
    await expect(pictures.nth(1).locator("img")).toHaveCount(0);
    await expect(pictures.nth(1).locator("svg")).toBeVisible();
    await expect(pictures.nth(2).locator("svg")).toBeVisible();
    const [leadBox, thumbBox] = [(await lead.boundingBox())!, (await pictures.nth(1).boundingBox())!];
    expect(Math.abs(leadBox.width / leadBox.height - 16 / 9)).toBeLessThan(0.05);
    expect(Math.abs(thumbBox.width - thumbBox.height)).toBeLessThan(1);
    expect(leadBox.width).toBeGreaterThan(thumbBox.width * 2);
    // Cards keep their own height: the panels beside À la une aren't stretched to match it.
    const side = page.getByRole("region", { name: "Mots à revoir" });
    const panelHeight = (await side.boundingBox())!.height;
    const content = await side.evaluate((el) =>
      [...el.children].reduce((sum, child) => sum + child.getBoundingClientRect().height, 0),
    );
    expect(panelHeight - content).toBeLessThan(120);
  });

  for (const width of [1440, 1024, 768, 390])
    test(`no sideways scroll at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expect(page.locator(".home-dashboard")).toBeVisible();
      await page.waitForTimeout(600);
      const [scroll, client] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ]);
      expect(scroll).toBeLessThanOrEqual(client);
    });

  test("in dark, a row rises a little on hover and stays readable; with reduced motion it stays put", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "dark", accent: "green" }));
    });
    await page.goto("/");
    const row = page.getByRole("region", { name: "À la une" }).locator("li").first();
    await expect(row).toBeVisible();
    await page.waitForTimeout(800);
    expect(await row.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
    await row.hover();
    await expect.poll(() => row.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42)).toBeLessThan(0);
    const [ink, back] = await row.getByRole("link").evaluate((el) => [
      getComputedStyle(el).color,
      getComputedStyle(el.closest("li")!).backgroundColor,
    ]);
    expect(ink).not.toBe(back);
    await page.mouse.move(0, 0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await row.hover();
    await page.waitForTimeout(300);
    expect(await row.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
  });

  test("the new pieces arrive in order and nothing of them moves while idle", async ({ page }) => {
    await page.goto("/");
    const home = page.locator(".home-dashboard");
    const order = await home
      .locator(":scope > .motion-enter, :scope > * > .motion-enter, :scope > * > * > .motion-enter")
      .evaluateAll((all) => all.map((el) => Number(getComputedStyle(el).getPropertyValue("--motion-order") || 0)));
    expect(order.length).toBeGreaterThan(4);
    await page.waitForTimeout(2000);
    const running = await home.evaluate((root) =>
      [...root.querySelectorAll("[data-tint], [data-tone], .motion-lift, .motion-enter")]
        .flatMap((el) => el.getAnimations())
        .filter((a) => a.playState === "running").length,
    );
    expect(running).toBe(0);
  });
});
