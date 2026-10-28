import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";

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
  expect(wordBox!.y).toBeLessThan(planBox!.y);
  const news = page.getByRole("region", { name: "À la une" });
  const images = news.locator("img");
  if (await images.count())
    await expect(images.first()).toHaveAttribute("src", /^https?:/);
});
