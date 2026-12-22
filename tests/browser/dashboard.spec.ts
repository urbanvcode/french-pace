// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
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
  // Icons pass (11 Nov): the main action is a soft tint with its label in that tint, not charcoal.
  const paint = await create.evaluate((el) => ({
    label: getComputedStyle(el).color,
    fill: getComputedStyle(el).backgroundColor,
  }));
  expect(paint.label).not.toBe("rgb(255, 255, 255)");
  expect(paint.label).not.toBe(paint.fill);
  // One window, on its first question: an activity, or a lesson from its switch.
  await create.click();
  const activity = page.getByRole("dialog", { name: "Une activité pour aujourd’hui" });
  await expect(activity).toBeVisible();
  await expect(activity.locator("[data-question] h3").last()).toHaveText("Que voulez-vous travailler ?");
  await activity.getByRole("tab", { name: "Une leçon" }).click();
  const lesson = page.locator(".lesson-creator");
  await expect(lesson).toBeVisible();
  await expect(activity).toHaveCount(0);
  await lesson.getByRole("button", { name: /^Écriture/ }).click();
  await expect(lesson.locator("[data-create-skill]")).toHaveAttribute("data-create-skill", "writing");
  await expect(lesson.locator("[data-question] h3").last()).toHaveText("Quel exercice ?");
  await lesson.getByRole("button", { name: "Que voulez-vous travailler ?" }).click();
  await lesson.getByRole("tab", { name: "Une activité" }).click();
  await expect(activity).toBeVisible();
  await expect(lesson).toHaveCount(0);
  await activity.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/");
});

test("the home is about today: the day, the word and a short break, at desktop and mobile sizes", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await installDashboardPlan();
  await page.goto("/");
  const home = page.locator(".home-dashboard");
  await expect(home.getByRole("heading", { level: 1 })).toHaveText(/^Bon(jour|soir)/);
  await expect(home.getByRole("region")).toHaveCount(3);
  await expect(home).toContainText("Encore 20 min et votre journée est faite.");
  await expect(home.getByRole("link", { name: /^Objectif B2/ })).toHaveAttribute("href", "/progress");
  await expect(home.getByRole("region", { name: "Cinq minutes ?" }).getByRole("link").first()).toBeVisible();
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    // The sidebar animates its margin when crossing the mobile breakpoint.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    for (const link of await home.getByRole("link").all()) {
      const box = await link.boundingBox();
      if (box) expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    }
  }
  expect(errors).toEqual([]);
});

test("ticking an activity saves the whole programme and brings the next one forward", async ({ page }) => {
  await installDashboardPlan();
  await page.goto("/");
  const plan = page.getByRole("region", { name: "Programme du jour" });
  let sent: { completed: boolean; activitiesJson: string } | undefined;
  await page.route("**/api/schedule/*/day", async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await plan.getByRole("button", { name: "Terminer : Révision 1" }).click();
  await expect(plan.getByRole("heading", { name: "Révision 2" })).toBeVisible();
  await expect(plan.getByRole("list", { name: "Les étapes du jour : 1 sur 2 terminée" })).toBeVisible();
  await expect(plan.getByRole("button", { name: "Commencer : Révision 2" })).toBeFocused();
  await expect(page.locator(".home-dashboard")).toContainText("Encore 10 min");
  const activities = JSON.parse(sent!.activitiesJson) as Array<{ checked: boolean; title: string; skill: string }>;
  expect(activities.map((activity) => [activity.title, activity.checked, activity.skill])).toEqual([
    ["Révision 1", true, "grammar"],
    ["Révision 2", false, "grammar"],
  ]);
  expect(sent!.completed).toBe(false);
  // A finished step opens again from the path, and can be unticked.
  await plan.getByRole("button", { name: /^Révision 1, 10 min, terminée/ }).click();
  await expect(plan.getByRole("button", { name: "Revoir : Révision 1" })).toBeVisible();
  await plan.getByRole("button", { name: "Décocher : Révision 1" }).click();
  await expect(plan.getByRole("list", { name: "Les étapes du jour : 0 sur 2 terminée" })).toBeVisible();
});

test("a failed save says so and changes nothing", async ({ page }) => {
  await installDashboardPlan();
  await page.goto("/");
  const plan = page.getByRole("region", { name: "Programme du jour" });
  await page.route("**/api/schedule/*/day", (route) => route.fulfill({ status: 500, body: "{}" }));
  const tick = plan.getByRole("button", { name: "Terminer : Révision 1" });
  await tick.click();
  await expect(plan.getByRole("alert")).toContainText("Impossible d’enregistrer");
  await expect(plan.locator("[data-moment]")).toHaveCount(0);
  await expect(tick).toBeEnabled();
});

test("the day's words take the card in turn, open their full card, and stay the same after a reload", async ({ page }) => {
  await page.goto("/");
  const region = page.getByRole("region", { name: "Le mot du jour" });
  const choices = region.getByRole("group", { name: "Les mots du jour" }).getByRole("button");
  test.skip((await choices.count()) < 2, "Too few saved words");
  const labels = await choices.allTextContents();
  await choices.nth(1).click();
  await expect(region.getByRole("heading", { name: labels[1], exact: true })).toBeVisible();
  await region.getByRole("button", { name: `Ouvrir la fiche : ${labels[1]}` }).click();
  await expect(page.getByRole("dialog").first()).toBeVisible();
  await page.getByRole("button", { name: "Fermer la fiche", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(choices).toHaveText(labels);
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

  test("today's lead story replaces the last edition's; without any, the link to the news stays", async ({ page }) => {
    await db.newsEdition.deleteMany({});
    await page.route("**/api/easy-news", (route) => route.fulfill({ status: 500, body: "{}" }));
    await page.goto("/");
    const short = page.getByRole("region", { name: "Cinq minutes ?" });
    await expect(short.getByRole("link", { name: /Lire une actualité/ })).toHaveAttribute("href", "/easy-news");
    await seedEdition("2020-01-01", "ancien");
    await page.unroute("**/api/easy-news");
    let answer: () => void = () => {};
    const wait = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/easy-news", async (route) => {
      await wait;
      await route.fulfill({ json: { dateKey: localDate(new Date()), stories: [{ id: "today-story", title: "Titre du jour", sourceName: "Source", category: "Société", imageUrl: "https://example.test/broken.png" }] } }).catch(() => {});
    });
    await page.route("https://example.test/broken.png", (route) => route.fulfill({ status: 404, body: "" }));
    await page.goto("/");
    await expect(short.getByRole("link", { name: /Titre ancien/ })).toBeVisible();
    answer();
    const story = short.getByRole("link", { name: /Titre du jour/ });
    await expect(story).toHaveAttribute("href", "/easy-news/today-story");
    // A picture that fails gives way to a calm mark.
    await expect(story.locator("img")).toHaveCount(0);
    await expect(story.locator("svg")).toBeVisible();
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
    await expect(plan.getByRole("list")).toHaveCount(0);
    const words = page.getByRole("region", { name: "Le mot du jour" });
    await expect(words.getByRole("link", { name: "Ajouter des mots" })).toHaveAttribute("href", "/vocabulary");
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
    await expect(words.getByText("success", { exact: true })).toBeVisible();
    await words.getByRole("button", { name: "Écouter : la réussite" }).click();
    await expect(words.getByText("L’audio est indisponible pour le moment.")).toBeVisible();
    await expect(words.getByRole("button", { name: "Écouter : la réussite" })).toBeEnabled();
  });
});

test.describe("home page surfaces", () => {
  test("a wash of colour by default; the setting removes it on the same layout, and survives a reload", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const panel = page.getByRole("region", { name: "Programme du jour" });
    const wash = page.locator(".page-wash").first();
    await expect(wash).toBeVisible();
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
    await expect(page.locator(".home-dashboard")).toContainText("Votre journée est faite.");
    await expect(plan.locator('[data-moment="results"]')).toHaveCount(0, { timeout: 5000 });
    // One wash is left: its colours only drift.
    const wash = page.locator(".page-wash");
    await expect(wash).toHaveCount(1, { timeout: 6000 });
    await expect(wash).not.toHaveClass(/motion-wash-swell/, { timeout: 6000 });
    expect(new Set(await wash.evaluate((el) => el.getAnimations({ subtree: true }).map((a) => (a as CSSAnimation).animationName)))).toEqual(new Set(["wash-drift"]));
  });

  test("under reduced motion the page stands finished: no moments, no rising letters", async ({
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
    const word = page.getByRole("region", { name: "Le mot du jour" }).locator(".motion-letter").first();
    if (await word.count())
      expect(await word.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });
});

test.describe("home schedule", () => {
  const skillsOfTheDay = ["listening", "speaking", "reading", "writing", "grammar", "vocabulary", "grammar", "reading", "vocabulary", "listening"];
  async function longDay() {
    await installDashboardPlan();
    const schedule = await db.studySchedule.findFirstOrThrow({ where: { title: "Dashboard browser fixture" } });
    await db.scheduleDay.updateMany({
      where: { scheduleId: schedule.id },
      data: {
        activitiesJson: JSON.stringify(
          skillsOfTheDay.map((skill, i) => ({ id: `long-${i}`, title: `Étape ${i + 1}`, skill, minutes: 10, steps: ["Repérez l’idée.", "Sans notes, répondez.", "Jouer : répondez au voisin."] })),
        ),
      },
    });
  }

  test("on a phone the next activity shows without a scroll, before the word", async ({ page }) => {
    await installDashboardPlan();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const plan = page.getByRole("region", { name: "Programme du jour" });
    const word = page.getByRole("region", { name: "Le mot du jour" });
    expect((await plan.boundingBox())!.y).toBeLessThan((await word.boundingBox())!.y);
    await expect(plan.getByRole("button", { name: /^Commencer : / })).toBeInViewport({ ratio: 1 });
  });

  for (const width of [390, 664, 1024, 1440])
    test(`ten activities stay on one line, apart, at ${width} px`, async ({ page }) => {
      await longDay();
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      const steps = page.getByRole("list", { name: /^Les étapes du jour/ }).getByRole("listitem");
      await expect(steps).toHaveCount(10);
      await page.waitForTimeout(1500);
      const dots = await steps.locator("button > span:first-child").evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map(({ left, right, top }) => ({ left, right, top })));
      for (const [index, dot] of dots.entries()) {
        expect(Math.abs(dot.top - dots[0].top)).toBeLessThan(1);
        if (index) expect(dot.left).toBeGreaterThan(dots[index - 1].right);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });

  test("a step opens in place: the ring travels, the page takes its colour, its method opens", async ({ page }) => {
    await longDay();
    await page.goto("/");
    const plan = page.getByRole("region", { name: "Programme du jour" });
    // It opens in the French colours, then goes to the next activity and takes its colour.
    await expect(plan.locator("[data-far]")).toHaveCount(1);
    expect(await page.locator(".page-wash").first().getAttribute("data-skill")).toBeNull();
    await expect(page.locator(".page-wash").last()).toHaveAttribute("data-skill", "listening");
    await expect(plan.locator("[data-far]")).toHaveCount(0);
    await plan.getByRole("button", { name: /^Étape 5,/ }).click();
    await expect(plan.getByRole("heading", { name: "Étape 5" })).toBeVisible();
    await expect(plan).toContainText("Plus tard");
    await expect(page.locator(".page-wash").last()).toHaveAttribute("data-skill", "grammar");
    // The verb leads; a task that opens otherwise has none.
    await expect(plan.getByRole("list", { name: "Ce que vous allez faire" }).locator("b")).toHaveText(["Repérez", "Jouer"]);
    const [ring, dot] = await Promise.all([plan.locator('[class*="ring"]').first(), plan.locator('[aria-current="step"] > span').first()].map(async (el) => el));
    await expect
      .poll(async () => {
        const [a, b] = [(await ring.boundingBox())!, (await dot.boundingBox())!];
        return Math.abs(a.x + a.width / 2 - b.x - b.width / 2) + Math.abs(a.y + a.height / 2 - b.y - b.height / 2);
      })
      .toBeLessThan(2);
    await plan.getByRole("button", { name: "Voir les consignes : Étape 5" }).click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "La méthode" })).toBeVisible();
  });
});

test.describe("home readability", () => {
  test.beforeEach(installDashboardPlan);

  for (const theme of ["light", "dark"])
    test(`home keeps to the design language: ${theme}`, async ({ page }) => {
      await page.addInitScript((theme) => {
        localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      }, theme);
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expectConformance(page, [".home-dashboard"], [{ name: "home" }]);
    });

  test("the page arrives, then nothing moves while idle", async ({ page }) => {
    await page.goto("/");
    const home = page.locator(".home-dashboard");
    await expect(home).toBeVisible();
    await page.waitForTimeout(3500);
    expect(await home.evaluate((root) => [...root.querySelectorAll("section, section *")].flatMap((el) => el.getAnimations()).filter((a) => a.playState === "running").length)).toBe(0);
  });
});
