// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

test("activity vocabulary series stay compact inside the brief and support search, pages and icon creation", async ({
  page,
}) => {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "manual", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
  const candidates = Array.from({ length: 19 }, (_, i) => ({
    id: `support-${i}`,
    title: `Mobilité — Collection ${i + 1}`,
    href: `/vocabulary?mode=daily&set=support-${i}`,
    createdAt: "2026-10-14T08:00:00Z",
    levels: ["B1"],
    wordCount: 15,
    words: [`expression-${i}`, i === 17 ? "emprunter" : "circuler"],
  }));
  await page.route("**/api/scheduled-activities**", (route) =>
    route.fulfill({
      json: {
        task: {
          scheduleId: "support-test",
          activity: {
            id: "support-mission",
            skill: "vocabulary",
            title: "Découvrir les expressions",
            guidance: "Découvrez les expressions de mobilité.",
            minutes: 20,
            learningStage: "discovery",
            focusItems: ["un billet", "réserver", "découvrir"],
          },
        },
        resources: { candidates, selected: null, createHref: "/vocabulary" },
        history: [],
        attempt: null,
      },
    }),
  );
  await page.goto(
    "/flashcards?tab=activities&schedule=support-test&activity=support-mission",
  );
  // The brief and its series list start folded; open them as a learner would.
  const brief = page.getByRole("button", { name: "Consigne et objectifs" });
  await expect(brief).toBeVisible();
  await brief.click();
  await expect(brief).toHaveAttribute("aria-expanded", "true");
  const picker = page.getByRole("region", {
    name: "Série de vocabulaire",
    exact: true,
  });
  const showSeries = picker.getByRole("button", { name: "Afficher les séries" });
  if (await showSeries.count()) await showSeries.click();
  await expect(picker.getByRole("button", { name: /^Ouvrir :/ })).toHaveCount(
    5,
  );
  await picker.getByRole("button", { name: "Séries suivantes" }).click();
  await expect(picker).toContainText("6–10 sur 19");
  await picker.getByRole("searchbox").fill("emprunter");
  await expect(picker.getByRole("button", { name: /^Ouvrir :/ })).toHaveCount(
    1,
  );
  await expect(picker).toContainText("Collection 18");
  await expect(picker).toContainText("15 mots");
  await picker.screenshot({
    path: test.info().outputPath("support-picker-search.png"),
  });
  // 1.7.20+3: the panel and its tiles read at rest in both themes, the series in use marked.
  const rowShots = process.env.FRENCHPREP_ROW_SHOTS_DIR;
  if (rowShots) {
    await picker.getByRole("searchbox").fill("");
    for (const theme of ["light", "dark"]) {
      await page.evaluate((theme) => { document.documentElement.dataset.theme = theme; }, theme);
      await page.mouse.move(0, 0);
      await picker.screenshot({ path: `${rowShots}/series-${theme}.png`, animations: "disabled" });
    }
    await page.evaluate(() => { document.documentElement.dataset.theme = "light"; });
    await picker.getByRole("searchbox").fill("emprunter");
  }
  await picker.getByRole("searchbox").fill("");
  await page.setViewportSize({ width: 390, height: 844 });
  // The panel settles to the new width on the next frame.
  await expect.poll(() =>
    picker.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    ),
  ).toBe(false);
  await picker.screenshot({
    path: test.info().outputPath("support-picker-mobile.png"),
  });
  await expect(
    page.getByRole("heading", { name: "Choisir le support de cette notion" }),
  ).toHaveCount(0);
  await expect(
    picker.getByRole("button", { name: "Créer une autre série" }),
  ).toHaveText("");
  await picker.getByRole("button", { name: "Créer une autre série" }).click();
  const creator = page.getByRole("dialog", {
    name: "Créer une série pour cette activité",
    exact: true,
  });
  await expect(creator.getByLabel("Mots de l’activité")).toContainText("un billet");
  await expect(creator.getByLabel("Mots de l’activité").locator(":scope > span")).toHaveCount(3);
  await expect(creator.getByRole("group", { name: "Catégories de thèmes" })).toHaveCount(0);
  await expect(creator.getByRole("heading", { name: "Quels mots voulez-vous apprendre ?" })).toHaveCount(0);
  await expect(creator.getByRole("button", { name: /Préparer ma demande IA|Générer les mots/ })).toBeInViewport();
  await expect(creator).toContainText(
    "Les fiches déjà enregistrées seront réutilisées.",
  );
  await expect(
    creator.getByRole("heading", { name: "Vos séries", exact: true }),
  ).toHaveCount(0);
  expect(
    await creator.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    ),
  ).toBe(false);
  const action = creator.getByRole("button", { name: /Préparer ma demande IA|Générer les mots/ });
  await action.hover();
  await expect(action).toHaveCSS("border-radius", "999px"); // the shared pill (--r-pill), not the old 12px square
  await expect(action).toHaveCSS("background-image", "none");
  await page.locator("html").evaluate((element) => { element.dataset.theme = "dark"; });
  await action.hover();
  await expect(action).toHaveCSS("background-image", "none");
  await page.locator("html").evaluate((element) => { element.dataset.theme = "light"; });
  await creator.screenshot({
    path: test.info().outputPath("activity-series-creator-mobile.png"),
  });
});
