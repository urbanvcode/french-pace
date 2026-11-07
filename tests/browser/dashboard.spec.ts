import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import { localDate } from "../../src/lib/schedule/planner";
import { card } from "../fixtures/vocabulary-card";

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
  expect(await create.evaluate((el) => getComputedStyle(el).color)).toBe(
    "rgb(255, 255, 255)",
  );
  await page.getByRole("button", { name: /Une leçon Un support/ }).click();
  const lesson = page.locator(".lesson-creator");
  await expect(lesson).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
  await lesson
    .getByRole("button", { name: "Expression écrite", exact: true })
    .click();
  await expect(lesson).toHaveAttribute("data-skill", "writing");
  await lesson.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(
    lesson.getByRole("heading", {
      name: "À quoi doit ressembler cette séance ?",
    }),
  ).toBeVisible();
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
  await expect(
    home.getByRole("heading", { name: "À vous de jouer" }),
  ).toBeVisible();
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
  const grammar = stats.getByRole("link", { name: /Leçons de grammaire/ });
  await expect(grammar.locator("strong")).toHaveText(String(grammarCount));
  await expect(grammar).toContainText("Votre collection");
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
  expect(planBox!.x).toBeLessThan(wordBox!.x);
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
  test.afterEach(async () => {
    await db.newsEdition.deleteMany({});
    await db.newsStory.deleteMany({});
    await db.vocabularyItem.deleteMany({ where: { normalizedKey: { startsWith: "home-state-" } } });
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
    await db.vocabularyItem.deleteMany({ where: { saved: true } });
    await page.route("**/api/easy-news", (route) => route.fulfill({ status: 500, body: "{}" }));
    await page.goto("/");
    const plan = page.getByRole("region", { name: "Programme du jour" });
    await expect(plan.getByRole("link", { name: "Créer mon programme" })).toHaveAttribute("href", "/schedule");
    await expect(plan.getByRole("progressbar")).toHaveCount(0);
    const words = page.getByRole("region", { name: "Le mot du jour" });
    await expect(words.getByRole("link", { name: "Ajouter des mots" })).toHaveAttribute("href", "/vocabulary");
    await expect(page.getByText("Vos séances enregistrées apparaîtront ici.")).toBeVisible();
  });

  test("a word of the day shows its level and a spoken-audio failure stays on the card", async ({
    page,
  }) => {
    await db.vocabularyItem.deleteMany({ where: { saved: true } });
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
    await expect(words.getByText("B2", { exact: true })).toBeVisible();
    await words.getByRole("button", { name: "Écouter : la réussite" }).click();
    await expect(words.getByText("L’audio est indisponible pour le moment.")).toBeVisible();
    await expect(words.getByRole("button", { name: "Écouter : la réussite" })).toBeEnabled();
  });
});
