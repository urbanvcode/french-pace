// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { preparePlannerLesson } from "../../src/lib/schedule/lesson-draft";
import { studentActivityCopy } from "../../src/lib/schedule/student-copy";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { addDays, formatDate, localDate, type Activity } from "../../src/lib/schedule/planner";
import { sustainableActivities } from "../../src/lib/schedule/daily-blocks";

// These fixtures become active programmes. Never run them against the user's database.
// The test server must use the same dedicated database with NODE_ENV=test.
/** Everything done to the programme as a whole sits in one named menu. */
async function programme(page: Page, name: string) {
  await page.locator("[data-part=programme-menu]").click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}

test.skip(
  process.env.NODE_ENV !== "test" || !process.env.FRENCHPREP_TEST_DATABASE_URL,
  "Planner fixtures require a dedicated FRENCHPREP_TEST_DATABASE_URL and NODE_ENV=test.",
);

const prefix = `Planner UX test ${Date.now()}`;
let fixtureId = "";
let originalActive: string[] = [];
let savedStreaks: any[] = [];
const today = localDate();
test("catch-up filters past work and saves completion to its original day", async ({
  page,
}) => {
  const past = await db.scheduleDay.create({
    data: {
      scheduleId: fixtureId,
      dateKey: addDays(today, -1),
      weekNumber: 1,
      dayLabel: "Hier",
      totalMinutes: 85,
      isRestDay: false,
      activitiesJson: JSON.stringify([
        {
          id: "missed-grammar",
          skill: "grammar",
          title: "Grammaire structurée : cause et conséquence",
          minutes: 65,
          focusItems: ["puisque", "par conséquent"],
        },
        {
          id: "missed-reading",
          skill: "reading",
          title: "Lecture à reprendre",
          minutes: 10,
        },
        {
          id: "done-reading",
          skill: "reading",
          title: "Lecture déjà validée",
          minutes: 10,
          checked: true,
        },
      ]),
    },
  });
  try {
    await page.goto("/schedule");
    await page
      .getByRole("tab", { name: "À rattraper · 2", exact: true })
      .click();
    await expect(
      page.getByText("Lecture déjà validée", { exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "30 min ou moins", exact: true })
      .click();
    await expect(
      page.getByText("Grammaire structurée : cause et conséquence", {
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(
      page.getByText("Lecture à reprendre", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "30 min ou moins", exact: true })
      .click();
    await page
      .getByRole("group", { name: "Compétence", exact: true })
      .getByRole("button", { name: /Grammaire/ })
      .click();
    // Each row is the shared one (12.13): its title opens the details, the tick validates it.
    await expect(
      page
        .getByRole("button", { name: /^Voir les consignes : Grammaire structurée/ })
        .first(),
    ).toBeVisible();
    await page.screenshot({
      path: "test-results/planner-catchup-desktop.png",
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
    await page.screenshot({
      path: "test-results/planner-catchup-mobile.png",
      fullPage: true,
    });
    await page
      .getByRole("button", { name: /^Terminer : Grammaire structurée/ })
      .click();
    await expect(
      page.getByRole("tab", { name: "À rattraper · 1", exact: true }),
    ).toBeVisible({ timeout: 15000 });
    const saved = await db.scheduleDay.findUniqueOrThrow({
      where: { id: past.id },
    });
    expect(
      JSON.parse(saved.activitiesJson).find(
        (a: { id: string }) => a.id === "missed-grammar",
      ).checked,
    ).toBe(true);
    expect(saved.completed).toBe(false);
  } finally {
    await db.scheduleDay.delete({ where: { id: past.id } });
  }
});
function detailedResponse(prompt: string) {
  const activities = JSON.parse(
    prompt.split("Slots: ")[1].split("\n")[0],
  );
  return {
    activities: activities.map((a: any) => ({
      id: a.id,
      skill: a.skill,
      title: a.title,
      guidance: a.guidance,
      steps: a.steps,
      deliverable: a.deliverable,
      focusItems: a.focusItems,
    })),
  };
}
/**
 * Stands in for an automatic AI provider: each schedule request is replayed
 * against the server in manual mode and its batch prompts are answered with
 * the fixture, so the page sees one finished automatic response.
 */
async function answerScheduleBatches(page: Page, pattern: string) {
  await page.route(pattern, async (route) => {
    const body = route.request().postDataJSON() || {};
    const url = route.request().url();
    let response = await route.fetch({
      postData: JSON.stringify({ ...body, provider: "manual" }),
    });
    let result = await response.json();
    while (result.prompt) {
      response = await route.fetch({
        url,
        postData: JSON.stringify({
          ...body,
          provider: "manual",
          draftId: result.draftId,
          response: JSON.stringify(detailedResponse(result.prompt)),
        }),
      });
      result = await response.json();
    }
    await route.fulfill({ status: response.status(), json: result });
  });
}
async function manualProgramme(
  request: any,
  path: string,
  data: Record<string, unknown>,
) {
  let response = await request.post(path, { data });
  expect(response.ok(), await response.text()).toBeTruthy();
  let result = await response.json();
  while (result.prompt) {
    response = await request.post(path, {
      data: {
        provider: "manual",
        draftId: result.draftId,
        response: JSON.stringify(detailedResponse(result.prompt)),
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    result = await response.json();
  }
  return result;
}

test("specific assignments open the matching activity and new skill progress starts empty", async ({
  page,
}) => {
  const original = await db.scheduleDay.findFirstOrThrow({
    where: { scheduleId: fixtureId, dateKey: today },
  });
  const blocks = sustainableActivities([], 1, "B1", 2) as Activity[];
  await db.scheduleDay.update({
    where: { id: original.id },
    data: { activitiesJson: JSON.stringify(blocks), completed: false },
  });
  try {
    await page.goto("/schedule");
    const rows = page.locator("[data-part=skill-row]");
    await expect(rows).toHaveCount(6);
    for (const row of await rows.all()) await expect(row).toContainText(/0 min sur/);
    // One connected day: its thread is shown and every step has its own card.
    await expect(page.getByLabel("Fil du jour")).toContainText(
      blocks[0].brief!.mission!.topic,
    );
    await expect(
      page.getByLabel("Activités de la séance").first().locator("article"),
    ).toHaveCount(blocks.length);
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      const rowsFit = await page
        .locator("[data-part=week-day]")
        .evaluateAll((rows) =>
          rows.every((row) => row.scrollWidth <= row.clientWidth + 1),
        );
      expect(rowsFit).toBe(true);
      // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
    }
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.screenshot({
      path: "test-results/planner-redesigned.png",
      fullPage: true,
    });

    // The day's production task opens in Activités with the planned activity selected.
    const output = blocks.find((b) => b.brief?.dayRole === "output")!;
    const outputCard = page.locator(`#task-${output.id}`);
    await outputCard
      .getByRole("button", { name: /^Ouvrir l’activité : / })
      .click();
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/flashcards" &&
        url.searchParams.get("tab") === "activities" &&
        url.searchParams.get("activity") === output.id,
    );
    // The planned activity is the one shown, not a generic creator.
    await expect(page.locator("main")).toContainText(
      studentActivityCopy(output).heading,
    );
  } finally {
    await db.scheduleDay.update({
      where: { id: original.id },
      data: {
        activitiesJson: original.activitiesJson,
        completed: original.completed,
      },
    });
  }
});
test.beforeAll(async () => {
  originalActive = (
    await db.studySchedule.findMany({
      where: { active: true },
      select: { id: true },
    })
  ).map((s) => s.id);
  savedStreaks = await db.studyStreak.findMany();
  const plan = await db.studySchedule.create({
    data: {
      title: prefix,
      track: "learning",
      currentLevel: "A2",
      targetLevel: "B1",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: today,
      endDate: addDays(today, 13),
      active: true,
      profileJson: JSON.stringify({
        version: 2,
        selectedWeekdays: [1, 2, 3, 4, 5, 6, 7],
      }),
      summaryJson: JSON.stringify({
        totalHours: 160,
        milestones: [
          { week: 2, label: "Consolider les structures et prendre la parole" },
        ],
      }),
      days: {
        create: Array.from({ length: 14 }, (_, i) => ({
          dateKey: addDays(today, i),
          weekNumber: Math.floor(i / 7) + 1,
          dayLabel: `Jour ${i + 1}`,
          themeLabel: "Société & échanges du quotidien",
          totalMinutes: 60,
          isRestDay: false,
          activitiesJson: JSON.stringify([
            {
              id: `${i}-listen`,
              skill: "listening",
              title: "Écoute ciblée",
              minutes: 30,
              guidance: "Écoutez un extrait et identifiez trois idées.",
              appLink: "/listening",
            },
            {
              id: `${i}-vocabulary`,
              skill: "vocabulary",
              title: "Vocabulaire ciblé",
              minutes: 15,
              guidance: "Réutilisez cinq mots nouveaux dans des phrases.",
              appLink: "/flashcards",
            },
            {
              id: `${i}-speaking`,
              skill: "speaking",
              title: "Expression orale",
              minutes: 15,
              guidance: "Enregistrez une courte réponse puis réécoutez-la.",
              appLink: "/speaking",
            },
          ]),
        })),
      },
    },
  });
  fixtureId = plan.id;
});
test("competency progress covers the whole programme after completing one week", async ({
  page,
}) => {
  const originals = await db.scheduleDay.findMany({
    where: { scheduleId: fixtureId },
  });
  await db.scheduleDay.updateMany({
    where: { scheduleId: fixtureId, weekNumber: 1 },
    data: { completed: true },
  });
  try {
    await page.goto("/schedule");
    await expect(page.locator("[data-part=skill-row][data-skill=listening]")).toContainText("3 h 30 sur 7 h");
    await expect(page.locator("[data-part=metrics]")).toContainText("validées sur 14 h");
  } finally {
    for (const day of originals)
      await db.scheduleDay.update({
        where: { id: day.id },
        data: { completed: day.completed },
      });
  }
});
test.afterAll(async () => {
  await db.studySchedule.deleteMany({
    where: { title: { startsWith: prefix } },
  });
  for (const id of originalActive)
    await db.studySchedule.update({ where: { id }, data: { active: true } });
  const current = await db.studyStreak.findMany();
  for (const row of current)
    if (!savedStreaks.some((s) => s.id === row.id))
      await db.studyStreak.delete({ where: { id: row.id } });
  for (const { id, ...data } of savedStreaks)
    await db.studyStreak.upsert({
      where: { id },
      create: { id, ...data },
      update: data,
    });
  await db.$disconnect();
});
test.beforeEach(async ({ page }) => {
  await page.route("**/api/providers", (r) =>
    r.fulfill({
      json: [
        { id: "manual", configured: true },
        { id: "gemini", configured: true },
      ],
    }),
  );
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:ai-provider", "manual"),
  );
  // Browser tests never call a real AI: background preparation is a no-op here.
  await page.route("**/api/scheduled-activities/prepare", (r) =>
    r.fulfill({ json: { queued: 0 } }),
  );
  await db.studySchedule.update({
    where: { id: fixtureId },
    data: { active: true, createdAt: new Date() },
  });
});

test("dashboard completion, failed saves, navigation, themes and mobile layout", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.goto("/schedule");
  await expect(
    page.getByRole("region", { name: "Séance" }).getByLabel("Activités de la séance").locator("article"),
  ).toHaveCount(3);
  await expect(
    page.getByRole("tab", { name: "Grille", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page
    .getByRole("button", { name: "Voir les consignes : Écoute ciblée" })
    .first()
    .click();
  await expect(page.getByRole("dialog").locator("ol li")).toHaveCount(4);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const check = page.getByRole("button", {
    name: "Terminer : Écoute ciblée",
    exact: true,
  });
  await page.route(
    `**/api/schedule/${fixtureId}/day`,
    (r) =>
      r.fulfill({
        status: 500,
        json: { error: "Test de sauvegarde : réessayez." },
      }),
    { times: 1 },
  );
  await check.click();
  await expect(page.locator("[data-part=problem]")).toContainText(
    "réessayez",
  );
  await page.getByRole("button", { name: "Réessayer", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Décocher : Écoute ciblée", exact: true }),
  ).toBeVisible();
  await expect(page.locator("[data-part=metrics] > li").first()).toContainText(
    "30 min",
  );
  await page
    .getByRole("button", { name: "Valider la journée", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Rouvrir la journée", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Rouvrir la journée", exact: true })
    .click();
  await expect(check).toBeEnabled();
  await page.getByRole("tab", { name: "Semaine", exact: true }).click();
  await expect(page.locator("[data-part=week] [data-part=week-day]")).toHaveCount(7);
  await expect(page.locator("[data-part=week]")).toHaveCount(1);
  await page.screenshot({
    path: "test-results/planner-week-skill-colors.png",
    fullPage: true,
  });
  await page.getByRole("tab", { name: "Mois", exact: true }).click();
  await expect(page.locator("[data-part=calendar]")).toBeVisible();
  await expect(page.locator("[data-part=month-day]").first()).toBeVisible();
  await page.screenshot({
    path: "test-results/planner-month-skill-colors.png",
    fullPage: true,
  });
  await page.getByRole("tab", { name: "Semaine", exact: true }).click();
  const weekRows = page.locator("[data-part=week] [data-part=week-day]");
  await expect(weekRows).toHaveCount(7);
  await weekRows.first().click();
  await expect(weekRows.first()).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({
    path: "test-results/planner-desktop-light.png",
    fullPage: true,
  });
  await page.evaluate(() => {
    localStorage.setItem(
      "frenchprep:appearance",
      JSON.stringify({ theme: "dark" }),
    );
    window.dispatchEvent(new Event("frenchprep:appearance"));
  });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({
    path: "test-results/planner-desktop-dark.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/planner-mobile-dark.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  expect(errors).toEqual([]);
});

test("history opens centered and wizard stages read as individual step cards", async ({
  page,
}) => {
  await page.goto("/schedule");
  await programme(page, "Vos programmes");
  const activeItem = page
    .locator("[data-part=history-item][data-active]")
    .filter({ hasText: prefix });
  await expect(activeItem).toBeVisible();
  await expect(activeItem.getByText("Programme actif")).toBeVisible();
  const regenerateName = `Régénérer ${prefix} avec les paramètres actuels`;
  await expect(
    activeItem.getByRole("button", { name: regenerateName, exact: true }),
  ).toBeVisible();
  await page.route(`**/api/schedule/${fixtureId}/regenerate`, (route) =>
    route.fulfill({
      json:
        route.request().postDataJSON().mode === "apply"
          ? { ok: true, updatedDays: 3 }
          : {
              ready: true,
              draftId: "history-preview",
              token: "history-token",
              updatedDays: 3,
              activities: [],
            },
    }),
  );
  await activeItem
    .getByRole("button", { name: regenerateName, exact: true })
    .click();
  const regeneration = page.getByRole("dialog", {
    name: "Régénérer mon programme",
    exact: true,
  });
  await expect(regeneration).toContainText("vos notes restent enregistrées");
  await regeneration
    .getByRole("button", { name: "Préparer l’aperçu", exact: true })
    .click();
  await regeneration
    .getByRole("button", { name: "Appliquer ces changements", exact: true })
    .click();
  await expect(page.locator("[data-part=notice]")).toContainText(
    "3 séances régénérées",
  );
  await page.unroute(`**/api/schedule/${fixtureId}/regenerate`);
  await page.reload();
  await programme(page, "Vos programmes");
  const box = await page.locator("dialog:modal").boundingBox();
  expect(box).not.toBeNull();
  const viewport = page.viewportSize()!;
  expect(Math.abs(box!.x + box!.width / 2 - viewport.width / 2)).toBeLessThan(
    8,
  );
  // Its height depends on the popup look the learner chose: the band stands at the foot of the screen.
  expect(box!.y).toBeGreaterThanOrEqual(0);
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await programme(page, "Nouveau programme");
  // Three questions and the recap; the later ones closed until reached.
  const steps = page.getByRole("list", { name: "Étapes du parcours" }).getByRole("button");
  await expect(steps).toHaveCount(4);
  await expect(steps.first()).toHaveAttribute("aria-current", "step");
  await expect(steps.nth(3)).toBeDisabled();
});

test("creator: two level pickers, live choices, one end date, and a first week read before it is kept", async ({ page }) => {
  await page.goto("/schedule");
  await programme(page, "Nouveau programme");
  const setup = page.locator("[data-part=setup]"), now = setup.getByRole("radiogroup", { name: "Aujourd’hui" }), aim = setup.getByRole("radiogroup", { name: "Mon but" }), choices = setup.getByRole("complementary", { name: "Vos choix" });
  const pick = (group: typeof now, level: string) => group.getByRole("radio", { name: new RegExp(`^${level}`) }).click();
  // Every step fits, at any width: nothing runs under its buttons, and no day circle outgrows its place.
  const fits = async () => {
    for (const width of [1920, 1470, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => setup.evaluate((node) => {
        const footer = node.querySelector("section > div:not([inert]) footer")!, scene = footer.previousElementSibling!;
        const over = Math.max(...[...scene.children].map((part) => part.getBoundingClientRect().bottom)) - footer.getBoundingClientRect().top;
        const wide = Math.max(0, ...[...node.querySelectorAll('[aria-label="Vos jours"] button')].map((day) => day.querySelector("i")!.getBoundingClientRect().width - day.getBoundingClientRect().width));
        return Math.max(Math.round(over), Math.round(wide));
      }), `at ${width}`).toBeLessThanOrEqual(0);
    }
  };
  await fits();
  // Each picker answers its own question; the goal only moves when today's level reaches it.
  await pick(now, "A1");
  await pick(aim, "B2");
  await expect(choices).toContainText("A1");
  await expect(choices).toContainText("B2");
  await pick(now, "B2");
  await expect(aim.getByRole("radio", { name: /^C1/ })).toBeChecked();
  await pick(now, "B1");
  await pick(aim, "B2");
  await setup.getByRole("button", { name: /^TEF Canada/ }).click();
  await setup.getByRole("button", { name: "Continuer", exact: true }).click();
  await fits();
  const cooking = setup.getByRole("button", { name: /^Cuisine/ });
  await cooking.click();
  await expect(cooking).toHaveAccessibleName("Cuisine, j’aime");
  const sport = setup.getByRole("button", { name: /^Sport/ });
  await sport.click();
  await sport.click();
  await expect(choices).toContainText("Sans sport");
  await setup.getByLabel("Votre vie en ce moment").fill("je travaille dans un entrepôt");
  await expect(choices).toContainText("Je travaille dans un entrepôt");
  await setup.getByRole("button", { name: "Continuer", exact: true }).click();
  // A day pressed is the end date: the time follows, and says so when it can't hold.
  // The calendar opens on the months of the end date; an earlier day is a page back.
  const earlier = setup.getByRole("button", { name: "Mois précédents" });
  for (let page = 0; page < 6 && (await earlier.isVisible()) && (await earlier.isEnabled()); page++) await earlier.click();
  await setup.locator(`[data-date="${addDays(today, 7)}"]`).click();
  await expect(setup.locator("[data-part=problem]")).toContainText("trop court");
  await fits();
  await setup.getByRole("button", { name: "Adopter une date réaliste" }).click();
  await expect(setup.locator("[data-part=problem]")).toHaveCount(0);
  await setup.getByRole("button", { name: "Sans date de fin" }).click();
  await expect(choices).toContainText("sans date de fin");
  await setup.getByRole("button", { name: "Sans date de fin" }).click();
  await setup.getByRole("button", { name: "Moins de temps" }).click();
  await fits();
  await setup.getByRole("button", { name: "Voir mon parcours" }).click();
  await expect(page.getByRole("heading", { name: "Voilà ce qu’on prépare." })).toBeFocused();
  // The questions are gone and the choices have the whole screen.
  await expect.poll(async () => (await choices.boundingBox())!.width).toBeGreaterThan(800);
  const sent: Record<string, unknown>[] = [];
  const day = (at: number, topic: string) => ({ date: addDays(today, at), topic, situation: "Quelqu’un vous attend.", written: true, input: { skill: "reading", title: "Un message" }, output: { skill: "writing", title: "Répondre" }, words: ["tomber en panne"] });
  await page.route("**/api/schedule/generate", (route) => {
    const body = route.request().postDataJSON();
    sent.push(body);
    const week = [0, 1, 2, 3, 4, 5, 6].map((at) => day(at, at === 1 && body.change ? "Un autre jour" : `Histoire ${at}`));
    return route.fulfill({ json: body.hold || body.change ? { draftId: "read-first", ready: true, week, completedDays: 30, totalDays: 30 } : { id: fixtureId } });
  });
  await setup.getByRole("button", { name: "Créer mon parcours", exact: true }).click();
  const week = setup.locator("[data-part=first-week]");
  await expect(week.getByRole("listitem").filter({ hasText: "Histoire" })).toHaveCount(7);
  expect(sent[0]).toMatchObject({ hold: true, track: "exam", examType: "tef", currentLevel: "B1", targetLevel: "B2", subjects: ["Cuisine"], avoid: ["Sport"], situations: "je travaille dans un entrepôt", planMode: "pace", hoursPerDay: 3 });
  await week.getByRole("button", { name: /Histoire 1/ }).click();
  await week.getByRole("button", { name: "Une autre histoire" }).click();
  await expect(week.getByRole("heading", { name: "Un autre jour" })).toBeVisible();
  expect(sent[1]).toMatchObject({ draftId: "read-first", change: addDays(today, 1) });
  await setup.getByRole("button", { name: "Garder ce parcours" }).click();
  await expect(page.locator("[data-part=programme-menu]")).toBeVisible();
  expect(sent[2].hold).toBeUndefined();
  await page.unroute("**/api/schedule/generate");
});

test("recalculating prefills the wizard, compares before and after, and archives the old programme", async ({
  page,
}) => {
  await page.goto("/schedule");
  await programme(page, "Recalculer mon parcours");
  // It opens on the pace, with the answers of the programme already in.
  await expect(page.getByRole("heading", { name: "Quand ?" })).toBeVisible();
  await expect(page.locator("[data-part=rhythm]")).toBeVisible();
  await expect(page.getByRole("switch", { name: /^Garder un jour léger/ })).toBeChecked();
  await expect(page.getByRole("switch", { name: /^Ne rien empiler/ })).toBeChecked();
  await page.getByRole("button", { name: "Plus de temps" }).click();
  await page.getByRole("button", { name: "Voir mon parcours", exact: true }).click();
  // What changes is struck beside what it becomes.
  await expect(page.locator("[data-part=plan-compare] s").first()).toBeVisible();
  await page.screenshot({ path: "test-results/planner-recalculate-review.png", fullPage: true });
  await answerScheduleBatches(page, "**/api/schedule/generate");
  await page.getByRole("button", { name: "Recalculer mon parcours", exact: true }).click();
  await page.getByRole("button", { name: "Garder ce parcours", exact: true }).click({ timeout: 60_000 });
  await expect(page.locator("[data-part=notice]")).toContainText("Parcours recalculé", { timeout: 60_000 });
  const created = await db.studySchedule.findFirstOrThrow({ where: { active: true }, orderBy: { createdAt: "desc" } });
  try {
    expect(created.id).not.toBe(fixtureId);
    expect(created.title).toBe(prefix);
    const profile = JSON.parse(created.profileJson);
    expect(profile.recalculatedFrom.id).toBe(fixtureId);
    expect(profile.slideMissed).toBe(true);
    expect(profile.catchUpWeekday).toBe(7);
    expect((await db.studySchedule.findUniqueOrThrow({ where: { id: fixtureId } })).active).toBe(false);
    await programme(page, "Vos programmes");
    await expect(page.locator("[data-part=history-item][data-active]")).toContainText("Recalculé depuis");
    await expect(page.getByRole("button", { name: "Reprendre", exact: true }).first()).toBeVisible();
  } finally {
    // Later tests use the fixture as the active programme.
    await db.studySchedule.delete({ where: { id: created.id } });
    await db.studySchedule.update({ where: { id: fixtureId }, data: { active: true } });
  }
});

test("a programme being prepared can be stopped and picks up again after a reload", async ({ page }) => {
  let calls = 0;
  let release: () => void = () => {};
  await page.route("**/api/schedule/generate", async (route) => {
    calls++;
    if (calls === 1)
      return route.fulfill({ json: { draftId: "stop-draft", completedDays: 7, totalDays: 21 } });
    // The second batch hangs until the learner stops it.
    await new Promise<void>((resolve) => (release = resolve));
    return route.fulfill({ json: { draftId: "stop-draft", completedDays: 14, totalDays: 21 } }).catch(() => {});
  });
  await page.goto("/schedule");
  await programme(page, "Recalculer mon parcours");
  await page.getByRole("button", { name: "Voir mon parcours", exact: true }).click();
  await page.getByRole("button", { name: "Recalculer mon parcours", exact: true }).click();
  await expect(page.locator("[data-part=clock]")).toContainText("0:0");
  await expect.poll(() => calls).toBe(2);
  await page.locator("[data-part=generation-stop]").click();
  await expect(page.locator("[data-part=generation-stopped]")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reprendre la préparation", exact: true })).toBeVisible();
  release();
  // A reload remembers the stopped preparation for the same answers.
  await page.reload();
  await programme(page, "Recalculer mon parcours");
  await page.getByRole("button", { name: "Voir mon parcours", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reprendre la préparation", exact: true })).toBeVisible();
  await page.evaluate(() => localStorage.removeItem("frenchprep:programme-draft"));
  await page.unroute("**/api/schedule/generate");
});

test("an unfinished preparation is offered on the Planifier with its own answers, without the browser's memory", async ({ page }) => {
  const source = await db.studySchedule.findUniqueOrThrow({ where: { id: fixtureId } });
  const yesterday = addDays(today, -1);
  // Made yesterday, with answers that differ from the programme's own.
  const answers = {
    track: "exam", examType: "tcf", currentLevel: "B1", targetLevel: "B2", priorityFocus: "writing",
    selectedWeekdays: [1, 3, 5], planMode: "pace", hoursPerDay: 1.5, startDate: yesterday, endDate: addDays(today, 49),
    creditValidated: false, catchUp: false, slideMissed: true, fromScheduleId: fixtureId,
    recalculatedFrom: { id: fixtureId, title: source.title },
  };
  const draft = await db.practiceSession.create({
    data: {
      kind: "schedule_plan_draft",
      questionsJson: "[]",
      metaJson: JSON.stringify({ version: 4, config: { ...answers, totalDays: 51 }, profile: answers, cursor: 12, preservedDates: [] }),
      createdAt: new Date(source.createdAt.getTime() + 1000),
    },
  });
  try {
    const sent: { draftId?: string }[] = [];
    await page.route("**/api/schedule/generate", (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ status: 400, json: { error: "Le lot n’a pas pu être validé." } });
    });
    await page.goto("/schedule");
    await page.evaluate(() => localStorage.removeItem("frenchprep:programme-draft"));
    await page.reload();
    const offer = page.locator("[data-part=unfinished]");
    await expect(offer).toContainText("12 jours sur 51");
    await page.screenshot({ path: "test-results/planner-unfinished.png" });
    await offer.getByRole("button", { name: "Reprendre la préparation", exact: true }).click();
    await expect(page.locator("[data-part=generation-stopped]")).toBeVisible();
    await page.screenshot({ path: "test-results/planner-unfinished-open.png", fullPage: true });
    await page.getByRole("button", { name: "Reprendre la préparation", exact: true }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ draftId: draft.id, hoursPerDay: 1.5, selectedWeekdays: [1, 3, 5], priorityFocus: "writing", creditValidated: false, catchUp: false });
    // Leaving the wizard brings the offer back; hiding it lasts.
    await page.getByRole("button", { name: "Retour à mon programme", exact: true }).click();
    await offer.getByRole("button", { name: "Masquer la préparation non terminée" }).click();
    await expect(offer).toHaveCount(0);
    await page.reload();
    await expect(page.locator("[data-part=programme-menu]")).toBeVisible();
    await expect(offer).toHaveCount(0);
    // Nothing prepared lies ahead any more: not offered.
    await page.evaluate(() => localStorage.removeItem("frenchprep:programme-draft-hidden"));
    const old = { ...answers, startDate: addDays(today, -12) };
    await db.practiceSession.update({ where: { id: draft.id }, data: { metaJson: JSON.stringify({ version: 4, config: { ...old, totalDays: 51 }, profile: old, cursor: 12, preservedDates: [] }) } });
    await page.reload();
    await expect(page.locator("[data-part=programme-menu]")).toBeVisible();
    await expect(offer).toHaveCount(0);
  } finally {
    await db.practiceSession.delete({ where: { id: draft.id } });
  }
});

test("Français libre logs minutes that secure the day's streak", async ({ page }) => {
  try {
    await page.goto("/schedule");
    const free = page.locator("[data-part=free-french]");
    await expect(free.getByRole("tab", { name: "Parler" })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("[data-part=streak-badge]")).not.toHaveAttribute("data-counted");
    await free.getByRole("tab", { name: "Parler" }).click();
    await free.getByRole("button", { name: "C’est parti" }).first().click();
    await free.getByRole("button", { name: "20 min", exact: true }).click();
    await free.getByRole("button", { name: "J’ai terminé" }).click();
    await expect(free).toContainText("Série assurée pour aujourd’hui");
    await expect(page.locator("[data-part=streak-badge]")).toHaveAttribute("data-counted");
    const logs = await db.practiceSession.findMany({ where: { kind: "free_french_log" } });
    expect(logs.map((l) => l.durationSeconds)).toContain(1200);
  } finally {
    await db.practiceSession.deleteMany({ where: { kind: { in: ["free_french_log", "free_french_day"] } } });
  }
});

test("ticking a 20-minute activity secures the day's streak, unticking takes it back", async ({ page }) => {
  try {
    await page.goto("/schedule");
    const badge = page.locator("[data-part=streak-badge]");
    await expect(badge).not.toHaveAttribute("data-counted");
    await page.getByRole("button", { name: "Terminer : Écoute ciblée", exact: true }).click();
    await expect(page.locator("[data-part=streak-secured]")).toContainText("Série assurée !");
    await expect(badge).toHaveAttribute("data-counted");
    await expect(page.locator("[data-part=free-french]")).toContainText("Série assurée pour aujourd’hui");
    await page.getByRole("button", { name: "Décocher : Écoute ciblée", exact: true }).click();
    await expect(badge).not.toHaveAttribute("data-counted");
    await expect(page.locator("[data-part=free-french]")).toContainText("pour garder votre série");
  } finally {
    const day = await db.scheduleDay.findFirstOrThrow({ where: { scheduleId: fixtureId, dateKey: today } });
    await db.scheduleDay.update({
      where: { id: day.id },
      data: {
        completed: false,
        activitiesJson: JSON.stringify(JSON.parse(day.activitiesJson).map((a: { checked?: boolean }) => ({ ...a, checked: false }))),
      },
    });
  }
});

test("coming back to the Planifier after finishing an activity elsewhere shows the day counted", async ({ page }) => {
  try {
    await page.goto("/schedule");
    const badge = page.locator("[data-part=streak-badge]");
    await expect(badge).not.toHaveAttribute("data-counted");
    await page.goto("/flashcards");
    // Finished on another screen: the day is ticked through the same route Activités uses.
    const saved = await page.request.patch(`/api/schedule/${fixtureId}/day`, {
      data: { dateKey: today, activityId: "0-listen", checked: true, today },
    });
    expect(saved.ok()).toBeTruthy();
    await page.goBack();
    await expect(badge).toHaveAttribute("data-counted");
  } finally {
    const day = await db.scheduleDay.findFirstOrThrow({ where: { scheduleId: fixtureId, dateKey: today } });
    await db.scheduleDay.update({
      where: { id: day.id },
      data: {
        completed: false,
        activitiesJson: JSON.stringify(JSON.parse(day.activitiesJson).map((a: { checked?: boolean }) => ({ ...a, checked: false }))),
      },
    });
  }
});

test("a Français libre entry can be removed, and the day stops counting", async ({ page }) => {
  try {
    await page.goto("/schedule");
    const free = page.locator("[data-part=free-french]");
    await expect(free.getByRole("tab", { name: "Parler" })).toBeVisible({ timeout: 20_000 });
    await free.getByRole("tab", { name: "Parler" }).click();
    await free.getByRole("button", { name: "C’est parti" }).first().click();
    await free.getByRole("button", { name: "30 min", exact: true }).click();
    await free.getByRole("button", { name: "J’ai terminé" }).click();
    await expect(page.locator("[data-part=streak-badge]")).toHaveAttribute("data-counted");
    const logs = free.locator("[data-part=free-french-logs] li");
    await expect(logs).toHaveCount(1);
    await logs.first().getByRole("button", { name: /^Retirer / }).click();
    await expect(logs).toHaveCount(0);
    await expect(page.locator("[data-part=streak-badge]")).not.toHaveAttribute("data-counted");
    expect(await db.practiceSession.count({ where: { kind: "free_french_log" } })).toBe(0);
  } finally {
    await db.practiceSession.deleteMany({ where: { kind: { in: ["free_french_log", "free_french_day"] } } });
  }
});

test("the day's welcome shows once, on the first screen, and closes", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("frenchprep:welcome-test", "1"));
  await page.goto("/schedule");
  const welcome = page.locator("[data-part=welcome-moment]");
  await expect(welcome).toBeVisible({ timeout: 15_000 });
  await expect(welcome.getByRole("dialog")).toContainText(/jours d’affilée|premier jour|Vous revoilà|Votre semaine/);
  // No scroll bar and no change of size while it plays (measured once its entrance has landed).
  await page.waitForTimeout(700);
  const box = await welcome.getByRole("dialog").boundingBox();
  await page.waitForTimeout(1200);
  expect(await welcome.getByRole("dialog").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const after = (await welcome.getByRole("dialog").boundingBox())!;
  expect(after.width).toBeCloseTo(box!.width, 0);
  expect(after.height).toBeCloseTo(box!.height, 0);
  await welcome.getByRole("button", { name: /C’est parti|Plan normal|Voir le détail/ }).first().click();
  await expect(welcome).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(welcome).toHaveCount(0);
});

test("Français libre sources can be added and the starting set restored", async ({ page }) => {
  try {
    await page.goto("/settings?tab=learning");
    const panel = page.locator("[data-part=free-french-sources]");
    await expect(panel).toContainText("RFI · Journal en français facile");
    await panel.getByLabel("Nom", { exact: true }).fill("Coffee Break French");
    await panel.getByLabel("Adresse", { exact: true }).fill("https://example.com/podcast/feed.rss");
    await panel.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(panel).toContainText("Coffee Break French");
    await page.reload();
    await expect(panel).toContainText("Coffee Break French");
    await expect(panel).toContainText("Flux RSS");
    await panel.getByRole("button", { name: "Rétablir les sources de départ" }).click();
    await expect(panel).not.toContainText("Coffee Break French");
  } finally {
    await db.practiceSession.deleteMany({ where: { id: "free-french-sources" } });
  }
});

test("automatic provider UI uses the same planning request and responsive review", async ({
  page,
}) => {
  const setting = await page.request.post("/api/settings/ai-provider", {
    data: { action: "change", provider: "gemini" },
  });
  expect(setting.ok()).toBe(true);
  let body: any;
  await page.route("**/api/schedule/generate", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ json: { id: fixtureId } });
  });
  await page.goto("/schedule");
  await programme(page, "Nouveau programme");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByRole("button", { name: "Voir mon parcours", exact: true }).click();
  await page.getByRole("button", { name: "Créer mon parcours", exact: true }).click();
  await expect.poll(() => body?.provider).toBe("gemini");
  expect(body.selectedWeekdays).toEqual([1, 2, 3, 4, 5]);
});

test("generated programme persists a day-by-day curriculum with bounded activities", async ({
  request,
}) => {
  const title = `${prefix} daily activity generation`;
  const { id, daysCount } = await manualProgramme(
    request,
    "/api/schedule/generate",
    {
      title,
      track: "learning",
      currentLevel: "A1",
      targetLevel: "A2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: today,
      selectedWeekdays: [1, 2, 3, 4, 5],
      weeklyRhythm: 5,
      priorityFocus: "balanced",
      provider: "manual",
    },
  );
  expect(daysCount).toBeGreaterThan(0);
  const plan = await db.studySchedule.findUniqueOrThrow({
    where: { id },
    include: { days: { orderBy: { dateKey: "asc" } } },
  });
  expect(plan.days.length).toBe(daysCount);
  expect(
    plan.days.some(
      (d) => !d.isRestDay && JSON.parse(d.activitiesJson).length > 0,
    ),
  ).toBeTruthy();
  for (const d of plan.days) {
    const tasks = JSON.parse(d.activitiesJson);
    expect(tasks.reduce((sum: number, a: any) => sum + a.minutes, 0)).toBe(
      d.totalMinutes,
    );
    expect(d.totalMinutes).toBeLessThanOrEqual(210);
    for (const task of tasks) {
      expect(tasks.length).toBeGreaterThanOrEqual(1);
      expect(tasks.length).toBeLessThanOrEqual(8);
      expect(task.minutes).toBeGreaterThan(0);
      expect(task.steps?.length).toBeGreaterThanOrEqual(3);
    }
  }
});

test("regeneration preserves completed sessions, past work and notes", async ({
  request,
}) => {
  const todaySession = await db.scheduleDay.findFirstOrThrow({
    where: { scheduleId: fixtureId, dateKey: today },
  });
  const nextDate = addDays(today, 1);
  const nextSession = await db.scheduleDay.findFirstOrThrow({
    where: { scheduleId: fixtureId, dateKey: nextDate },
  });
  const completedActivities = todaySession.activitiesJson;
  await db.scheduleDay.update({
    where: { id: todaySession.id },
    data: {
      completed: true,
      notesJson: JSON.stringify({ text: "Note terminée préservée" }),
    },
  });
  await db.scheduleDay.update({
    where: { id: nextSession.id },
    data: { notesJson: JSON.stringify({ text: "Note future préservée" }) },
  });

  const preview = await manualProgramme(
    request,
    `/api/schedule/${fixtureId}/regenerate`,
    { fromWeek: 1, provider: "manual" },
  );
  const response = await request.post(`/api/schedule/${fixtureId}/regenerate`, {
    data: { mode: "apply", draftId: preview.draftId, token: preview.token },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const updated = await db.studySchedule.findUniqueOrThrow({
    where: { id: fixtureId },
    include: { days: true },
  });
  const completed = updated.days.find((d) => d.dateKey === today)!;
  const regenerated = updated.days.find((d) => d.dateKey === nextDate)!;
  expect(completed.completed).toBeTruthy();
  expect(completed.activitiesJson).toBe(completedActivities);
  expect(completed.notesJson).toContain("Note terminée préservée");
  expect(regenerated.notesJson).toContain("Note future préservée");
  expect(
    JSON.parse(regenerated.activitiesJson)[0].steps.length,
  ).toBeGreaterThanOrEqual(3);
});
