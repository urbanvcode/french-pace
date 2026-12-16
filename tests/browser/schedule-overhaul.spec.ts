// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { generatedGrammarSchema } from "../../src/lib/generated-content";
import { GRAMMAR_TOPICS } from "../../src/lib/grammar-topics";
import { test, expect, whenHydrated } from "./fixtures";
import { db } from "../../src/lib/db";
import { generateFullCurriculum } from "../../src/lib/ai/curriculum-generator";
import { stageLabels } from "../../src/lib/schedule/engine";
import {
  addDays,
  localDate,
  type Activity,
} from "../../src/lib/schedule/planner";

test.skip(
  process.env.NODE_ENV !== "test" || !process.env.FRENCHPREP_TEST_DATABASE_URL,
  "Requires an isolated test database.",
);
const today = localDate();
let id = "";
const prefix = `Schedule overhaul ${Date.now()}`;
function answer(prompt: string) {
  const slots = JSON.parse(
    prompt.split("Slots: ")[1].split("\nReturn ONLY JSON:")[0],
  );
  return JSON.stringify({
    activities: slots.map((a: Activity) => ({
      id: a.id,
      skill: a.skill,
      title: a.title,
      guidance: a.guidance,
      steps: a.steps,
      deliverable: a.deliverable,
      focusItems: a.focusItems,
    })),
  });
}
test.beforeEach(async ({ page, request }) => {
  await db.studySchedule.updateMany({ data: { active: false } });
  const config = {
    track: "exam" as const,
    examType: "tcf",
    currentLevel: "B1",
    targetLevel: "B2",
    hoursPerDay: 1,
    startDate: addDays(today, -1),
    totalDays: 18,
    selectedWeekdays: [1, 2, 3, 4, 5, 6, 7],
  };
  const days = generateFullCurriculum(config);
  const current = days.find((d) => d.dateKey === today)!;
  const activities = JSON.parse(current.activitiesJson);
  activities[0].checked = true;
  current.activitiesJson = JSON.stringify(activities);
  const plan = await db.studySchedule.create({
    data: {
      title: prefix,
      track: "exam",
      examType: "tcf",
      currentLevel: "B1",
      targetLevel: "B2",
      hoursPerDay: 1,
      startDate: config.startDate,
      endDate: addDays(today, 17),
      planMode: "pace",
      profileJson: JSON.stringify({ ...config, version: 4 }),
      summaryJson: "{}",
      active: true,
      days: {
        create: days.map((d) => ({
          ...d,
          notesJson: JSON.stringify({ text: `Note ${d.dateKey}` }),
        })),
      },
    },
  });
  id = plan.id;
  const isolated = await request.get(`/api/schedule/${id}`);
  expect(
    isolated.ok(),
    "The test server must use the isolated fixture database",
  ).toBeTruthy();
  expect((await isolated.json()).title).toBe(prefix);
  await page.route("**/api/providers", (r) =>
    r.fulfill({ json: [{ id: "manual", configured: true }] }),
  );
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:ai-provider", "manual"),
  );
  // Browser tests never call a real AI: background preparation is a no-op here.
  await page.route("**/api/scheduled-activities/prepare", (r) =>
    r.fulfill({ json: { queued: 0 } }),
  );
});
test.afterEach(async () => {
  await db.practiceSession.deleteMany({
    where: { kind: "schedule_plan_draft" },
  });
  await db.studySchedule.deleteMany({
    where: { title: { startsWith: prefix } },
  });
});

test("planner word actions work on tile titles and inside modals; filter icons and level align", async ({
  page,
}) => {
  await page.route("**/api/vocabulary/search?*", (route) =>
    route.fulfill({
      json: {
        contextualWord: {
          id: "test-word",
          french: "passé",
          english: "past",
          cefrLevel: "B1",
          partOfSpeech: "adjectif",
        },
        words: [],
      },
    }),
  );
  await page.goto("/schedule");
  const board = page.getByLabel("Activités de la séance").first();
  const word = board
    .locator("article")
    .first()
    .locator(".interactive-word")
    .first();
  // On a fresh server the page compiles on first visit; a hover before React has taken over is dropped.
  await whenHydrated(word);
  await word.hover();
  await expect(
    page.locator(".interactive-word-hover-tooltip:popover-open"),
  ).toBeVisible();
  await word.click();
  const menu = page.locator(".global-word-menu:popover-open");
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: "Fermer les actions du mot" }).click();
  await board
    .locator("article")
    .first()
    .click({ position: { x: 8, y: 8 } });
  const modal = page.locator("dialog:modal");
  await modal.locator("h2 .interactive-word").first().click();
  await expect(modal.locator(".global-word-menu:popover-open")).toBeVisible();
  await modal
    .locator(".global-word-menu")
    .getByRole("button", { name: "Fermer les actions du mot" })
    .click();
  // The stage badge and the level badge sit on one line, whatever the stage.
  const level = modal.getByLabel(/^Niveau /).first();
  const label = level
    .locator("xpath=..")
    .getByText(new RegExp(`^(${Object.values(stageLabels).join("|")})$`))
    .first();
  const centre = (box: { y: number; height: number } | null) => box!.y + box!.height / 2;
  expect(
    Math.abs(centre(await label.boundingBox()) - centre(await level.boundingBox())),
  ).toBeLessThan(1);
  await modal.getByRole("button", { name: "Fermer", exact: true }).click();
  await page
    .getByRole("tab", { name: "Toutes les activités", exact: true })
    .click();
  await page.getByRole("button", { name: "Filtrer : Compétence" }).click();
  const skill = page.getByRole("radio", { name: "Lecture", exact: true });
  await expect(skill.locator("svg")).toHaveCount(1);
  await expect(skill).toHaveCSS("color", "rgb(21, 113, 145)");
  await page.getByRole("button", { name: "Filtrer : Étape" }).click();
  const stage = page.getByRole("radio", { name: "Découverte", exact: true });
  await expect(stage.locator("svg")).toHaveCount(1);
  await expect(stage).not.toContainText("Découverte");
  await stage.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Découverte");
});

test("whole programme list sorts, searches, opens details and saves the correct activity", async ({
  page,
}) => {
  await page.goto("/schedule");
  await page
    .getByRole("tab", { name: "Toutes les activités", exact: true })
    .click();
  const list = page.getByRole("region", {
    name: "Toutes les activités",
    exact: true,
  });
  const rows = list.locator("tbody tr");
  expect(await rows.count()).toBeGreaterThan(20);
  await list.getByRole("button", { name: "Durée", exact: true }).click();
  await expect(
    list.getByRole("columnheader", { name: "Durée" }),
  ).toHaveAttribute("aria-sort", "ascending");
  await list.getByRole("button", { name: "Durée", exact: true }).click();
  await expect(
    list.getByRole("columnheader", { name: "Durée" }),
  ).toHaveAttribute("aria-sort", "descending");
  await page.screenshot({ path: "test-results/schedule-activity-list.png" });
  await list.getByRole("searchbox").fill("zzzz-no-match");
  await expect(rows).toHaveCount(0);
  await expect(
    list.getByText("Aucune activité ne correspond à vos filtres."),
  ).toBeVisible();
  await list.getByRole("button", { name: "Réinitialiser les filtres" }).click();
  await list
    .getByRole("button", { name: "Filtrer : Statut", exact: true })
    .click();
  await page.getByRole("radio", { name: "Validée", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await rows.first().locator("td").nth(1).getByRole("button").focus();
  await page.keyboard.press("Enter");
  // The filter's popover may still be fading out: the activity's popup is the modal one.
  const popup = page.locator("dialog:modal");
  await expect(popup).toBeVisible();
  // The activity popup is the shared one (12.13), at the Dialog's wide size.
  await expect(popup).toHaveCSS("width", "720px");
  await popup.getByRole("button", { name: "Fermer", exact: true }).click();
  await rows
    .first()
    .getByRole("button", { name: /Décocher/ })
    .click();
  await expect(rows).toHaveCount(0);
  const day = await db.scheduleDay.findFirstOrThrow({
    where: { scheduleId: id, dateKey: today },
  });
  expect(JSON.parse(day.activitiesJson)[0].checked).toBe(false);
  await list.getByRole("button", { name: "Réinitialiser les filtres" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
});

test("daily tiles share compact details on planner and dashboard with neutral borders and tooltips", async ({
  page,
}) => {
  await page.goto("/schedule");
  const board = page.getByLabel("Activités de la séance").first();
  const tile = board.locator("article").first();
  await expect(tile).toBeVisible();
  // Cards (12.13c): no side border carries a colour; any edge is the neutral line, the same all round.
  const borders = await tile.evaluate((element) => {
    const style = getComputedStyle(element);
    const probe = document.createElement("i");
    probe.style.color = "var(--line)";
    element.append(probe);
    const line = getComputedStyle(probe).color;
    probe.remove();
    return { left: style.borderLeftWidth, right: style.borderRightWidth, top: style.borderTopColor, leftColour: style.borderLeftColor, line, topWidth: style.borderTopWidth };
  });
  expect(borders.left).toBe(borders.right);
  expect(borders.left).toBe(borders.topWidth);
  if (borders.topWidth !== "0px") {
    expect(borders.top).toBe(borders.line);
    expect(borders.leftColour).toBe(borders.line);
  }
  const info = tile.getByRole("button", { name: /Voir les consignes/ }).last();
  await tile.click({ position: { x: 8, y: 8 } });
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "Votre mission" }),
  ).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Fermer", exact: true })
    .click();
  // The row's title is the way into the details (12.13): a button named for them.
  await expect(info).toHaveAccessibleName(/^Voir les consignes : /);
  await info.click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Votre mission" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: "La méthode" }),
  ).toBeVisible();
  // The popup's head carries the competence mark (12.13c), tinted in its colour.
  await expect(dialog.locator("[data-part=detail-head] svg").first()).toBeVisible();
  expect((await dialog.locator("h2").first().innerText()).length).toBeLessThan(
    120,
  );
  await expect(dialog).toHaveCSS("overflow", "hidden");
  const content = dialog.getByRole("region", { name: "Contenu de la fenêtre" });
  await expect(content).toHaveCSS("overflow-y", "auto");
  // The dialog arrives with motion-enter; measure once it has settled.
  await dialog.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  const headerTop = (await dialog.locator("h2").first().boundingBox())!.y;
  await content.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  expect((await dialog.locator("h2").first().boundingBox())!.y).toBe(headerTop);
  await content.evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.screenshot({ path: "test-results/activity-detail-desktop.png" });
  await dialog.getByRole("button", { name: "Fermer", exact: true }).click();
  await page
    .getByRole("button", { name: "Recalculer mon parcours", exact: true })
    .hover();
  await expect(page.getByRole("tooltip")).toHaveText("Recalculer mon parcours");
  await page.screenshot({ path: "test-results/activity-board-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(board.locator("article").last()).toBeVisible();
  // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
  await page.goto("/");
  const homeBoard = page.getByLabel("Activités de la séance");
  await expect(homeBoard.locator("article").first()).toBeVisible();
  const before = await db.scheduleDay.findFirstOrThrow({
    where: { scheduleId: id, dateKey: today },
  });
  const originalActivities = JSON.parse(before.activitiesJson);
  // Completed tiles move to the end of the board; uncheck that tile wherever it is.
  await homeBoard
    .getByRole("button", { name: /Décocher/ })
    .first()
    .click();
  await expect(
    homeBoard
      .locator("article")
      .first()
      .getByRole("button", { name: /Terminer/ }),
  ).toHaveAttribute("aria-pressed", "false");
  // The tile updates before the save lands; wait for the stored value.
  await expect
    .poll(async () => {
      const day = await db.scheduleDay.findUniqueOrThrow({ where: { id: before.id } });
      return JSON.parse(day.activitiesJson)[0].checked;
    })
    .toBe(false);
  const saved = await db.scheduleDay.findUniqueOrThrow({
    where: { id: before.id },
  });
  const savedActivities = JSON.parse(saved.activitiesJson);
  expect(savedActivities.map((a: Activity) => a.id)).toEqual(
    originalActivities.map((a: Activity) => a.id),
  );
  await homeBoard
    .locator("article")
    .first()
    .getByRole("button", { name: /Voir les consignes/ })
    .last()
    .click();
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "La méthode" }),
  ).toBeVisible();
});

test("regeneration shows batch progress and keeps AI controls above the modal", async ({
  page,
}) => {
  await page.route("**/api/providers", (r) =>
    r.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:ai-provider", "gemini"),
  );
  // The generations dock shows the shared AI queue; give it a running job.
  await page.route("**/api/ai/queue", (r) =>
    r.fulfill({
      json: {
        jobs: [{ id: "regen-job", label: "Planifier · Régénérer", status: "processing", createdAt: new Date().toISOString() }],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  let release!: () => void;
  let gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route(`**/api/schedule/${id}/regenerate`, async (r) => {
    calls++;
    await gate;
    await r.fulfill({
      json:
        calls === 1
          ? { draftId: "test-draft", completedDays: 7, totalDays: 18 }
          : {
              error:
                "Le lot n’a pas pu être validé. Les lots déjà préparés sont conservés.",
            },
      status: calls === 1 ? 200 : 400,
    });
    gate = new Promise<void>((resolve) => {
      release = resolve;
    });
  });
  await page.goto("/schedule");
  // Régénérer lives in « Vos programmes »; the header's tool is now « Recalculer mon parcours ».
  await page.getByRole("button", { name: "Historique", exact: true }).click();
  await page
    .getByRole("button", {
      name: `Régénérer ${prefix} avec les paramètres actuels`,
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog", { name: "Régénérer mon programme" });
  await dialog
    .getByRole("button", { name: "Préparer l’aperçu", exact: true })
    .click();
  const progress = dialog.getByRole("progressbar", {
    name: "Progression de la préparation",
  });
  await expect(progress).toHaveAttribute("value", "0");
  await expect(dialog.getByText("Préparation de vos activités…")).toBeVisible();
  await expect(
    page.locator("dialog:modal [data-floating-layer]:popover-open .ai-job-bar"),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/regeneration-loading.png" });
  release();
  await expect(progress).toHaveAttribute("value", "7");
  await expect(dialog.getByText("38%", { exact: true })).toBeVisible();
  release();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByText("Préparation interrompue")).toBeVisible();
  await expect(progress).toHaveAttribute("value", "7");
  await expect(
    dialog.getByRole("button", { name: "Préparer l’aperçu", exact: true }),
  ).toBeEnabled();
});

test("manual regeneration previews all batches and preserves checked work and notes", async ({
  page,
}) => {
  const before = await db.studySchedule.findUniqueOrThrow({
    where: { id },
    include: { days: { orderBy: { dateKey: "asc" } } },
  });
  const completed = JSON.parse(
    before.days.find((d) => d.dateKey === today)!.activitiesJson,
  ).find((a: Activity) => a.checked);
  // Automatic provider stand-in: replay each request in manual mode and answer
  // every batch with the fixture, so the dialog receives finished previews.
  await page.route(`**/api/schedule/${id}/regenerate`, async (route) => {
    const body = route.request().postDataJSON() || {};
    if (body.mode === "apply") return route.continue();
    let response = await route.fetch({
      postData: JSON.stringify({ ...body, provider: "manual" }),
    });
    let result = await response.json();
    while (result.prompt) {
      response = await route.fetch({
        postData: JSON.stringify({
          provider: "manual",
          draftId: result.draftId,
          response: answer(result.prompt),
        }),
      });
      result = await response.json();
    }
    await route.fulfill({ status: response.status(), json: result });
  });
  await page.goto("/schedule");
  // Régénérer lives in « Vos programmes »; the header's tool is now « Recalculer mon parcours ».
  await page.getByRole("button", { name: "Historique", exact: true }).click();
  await page
    .getByRole("button", {
      name: `Régénérer ${prefix} avec les paramètres actuels`,
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog", { name: "Régénérer mon programme" });
  await dialog
    .getByRole("button", { name: "Préparer l’aperçu", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", {
      name: "Appliquer ces changements",
      exact: true,
    }),
  ).toBeVisible();
  const prepared = await db.studySchedule.findUniqueOrThrow({
    where: { id },
    include: { days: true },
  });
  expect(prepared.days.find((d) => d.dateKey === today)!.activitiesJson).toBe(
    before.days.find((d) => d.dateKey === today)!.activitiesJson,
  );
  await dialog.locator("details").first().locator("summary").click();
  await expect(
    dialog.getByLabel("Activités de la séance").first(),
  ).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 2),
    ).toBe(true);
  }
  await page.screenshot({
    path: "test-results/schedule-regeneration-preview.png",
    fullPage: true,
  });
  // The finished-generation panel can sit over the dialog footer; collapse it first.
  const collapseQueue = page.getByRole("button", { name: "Réduire la file" });
  if (await collapseQueue.count()) await collapseQueue.first().click();
  await dialog
    .getByRole("button", { name: "Appliquer ces changements", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  const after = await db.studySchedule.findUniqueOrThrow({
    where: { id },
    include: { days: true },
  });
  expect(
    JSON.parse(
      after.days.find((d) => d.dateKey === today)!.activitiesJson,
    ).find((a: Activity) => a.id === completed.id),
  ).toEqual(completed);
  for (const original of before.days)
    expect(
      after.days.find((d) => d.dateKey === original.dateKey)!.notesJson,
    ).toBe(original.notesJson);
  expect(after.days.find((d) => d.dateKey < today)!.activitiesJson).toBe(
    before.days[0].activitiesJson,
  );
});

test("stale regeneration rejects apply and leaves original work intact", async ({
  request,
}) => {
  let response = await request.post(`/api/schedule/${id}/regenerate`, {
    data: { provider: "manual" },
  });
  let result = await response.json();
  while (!result.ready) {
    response = await request.post(`/api/schedule/${id}/regenerate`, {
      data: {
        draftId: result.draftId,
        provider: "manual",
        response: answer(result.prompt),
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    result = await response.json();
  }
  const before = await db.scheduleDay.findMany({ where: { scheduleId: id } });
  await request.patch(`/api/schedule/${id}/day`, {
    data: {
      dateKey: today,
      notesJson: JSON.stringify({ text: "Edited during preview" }),
    },
  });
  response = await request.post(`/api/schedule/${id}/regenerate`, {
    data: { mode: "apply", draftId: result.draftId, token: result.token },
  });
  expect(response.status()).toBe(409);
  const after = await db.scheduleDay.findMany({ where: { scheduleId: id } });
  for (const original of before)
    expect(after.find((d) => d.id === original.id)!.activitiesJson).toBe(
      original.activitiesJson,
    );
});

test("creation persists only after every batch and respects deadline settings", async ({
  request,
}) => {
  let response = await request.post("/api/schedule/generate", {
    data: {
      track: "learning",
      currentLevel: "A1",
      targetLevel: "A2",
      planMode: "goal",
      hoursPerDay: 1,
      startDate: today,
      endDate: addDays(today, 20),
      selectedWeekdays: [2, 4, 7],
      priorityFocus: "oral",
      provider: "manual",
    },
  });
  let result = await response.json();
  expect(response.ok(), await response.text()).toBeTruthy();
  expect(
    (await db.studySchedule.findUniqueOrThrow({ where: { id } })).active,
  ).toBe(true);
  let count = 0;
  while (!result.id) {
    response = await request.post("/api/schedule/generate", {
      data: {
        provider: "manual",
        draftId: result.draftId,
        response: answer(result.prompt),
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    result = await response.json();
    count++;
  }
  expect(count).toBeGreaterThan(1);
  const created = await db.studySchedule.findUniqueOrThrow({
    where: { id: result.id },
    include: { days: true },
  });
  expect(created.endDate).toBe(addDays(today, 20));
  expect(JSON.parse(created.profileJson).version).toBe(4);
  expect(JSON.parse(created.summaryJson).uncoveredMinutes).toBeGreaterThan(0);
  expect(
    created.days.every(
      (d) =>
        JSON.parse(d.activitiesJson).reduce(
          (n: number, a: Activity) => n + a.minutes,
          0,
        ) === d.totalMinutes,
    ),
  ).toBe(true);
  await db.studySchedule.delete({ where: { id: created.id } });
});

test("automatic creation advances batches and preserves request settings", async ({
  page,
}) => {
  await page.route("**/api/providers", (r) =>
    r.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:ai-provider", "gemini"),
  );
  const calls: any[] = [];
  await page.route("**/api/schedule/generate", async (route) => {
    calls.push(route.request().postDataJSON());
    await route.fulfill({
      json:
        calls.length < 3
          ? {
              draftId: "batch-test",
              completedWeeks: calls.length * 2,
              totalWeeks: 6,
            }
          : { id },
    });
  });
  await page.goto("/schedule");
  await page.getByRole("button", { name: /Nouveau programme/ }).click();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  // A one-hour day is one thread: input, one language step, output.
  await expect(
    page.getByLabel("Activités de la séance").locator("article"),
  ).toHaveCount(3);
  // The generations panel can cover the wizard footer; collapse it first.
  const collapseQueue = page.getByRole("button", { name: "Réduire la file" });
  if (await collapseQueue.count()) await collapseQueue.first().click();
  await page
    .getByRole("button", { name: "Créer mon programme", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Recalculer mon parcours", exact: true }),
  ).toBeVisible();
  expect(calls).toHaveLength(3);
  expect(calls[1].draftId).toBe("batch-test");
  expect(calls[0].selectedWeekdays).toEqual([1, 2, 3, 4, 5]);
});

test("grammar assignments preserve stage and instructions in saved lesson practice", async ({
  page,
}) => {
  const topic = GRAMMAR_TOPICS.find(
    (t) => t.id === "subjunctive-introduction",
  )!;
  const lesson = generatedGrammarSchema.parse({
    titleFrench: topic.title,
    titleEnglish: "Present subjunctive",
    level: topic.level,
    tags: ["modes"],
    summaryFrench: "Exprimer la nécessité.",
    summaryEnglish: "Express necessity.",
    ruleFrench: "Après il faut que, utilisez le subjonctif.",
    ruleEnglish: "Use the subjunctive after il faut que.",
    examples: [
      { french: "Il faut que je parte.", english: "I must leave." },
      { french: "Il faut que tu viennes.", english: "You must come." },
      { french: "Il faut que nous parlions.", english: "We must speak." },
    ],
    pitfalls: [
      {
        french: "Il faut que tu viens.",
        english: "Use viennes after il faut que.",
      },
    ],
    questions: [0, 1, 2, 3].map((i) => ({
      id: `q${i}`,
      question: "Choisissez la bonne forme.",
      options: ["vienne", "vient", "venir", "venu"],
      correctIndex: 0,
      explanation: "Il faut que demande le subjonctif.",
    })),
  });
  const saved = await db.grammarLesson.create({
    data: {
      concept: topic.concept,
      titleFrench: topic.title,
      level: topic.level,
      summaryFrench: lesson.summaryFrench,
      lessonJson: JSON.stringify(lesson),
    },
  });
  try {
    const focus =
      "Corrigez six phrases sur les horaires de travail et justifiez les formes du subjonctif.";
    await page.goto(
      `/grammar/legacy?${new URLSearchParams({ topic: topic.id, stage: "correction", practiceFocus: focus })}`,
    );
    // An existing lesson sends a practice stage straight to grammar practice,
    // carrying the planned topic and focus.
    await page.waitForURL(/\/flashcards\?/);
    const url = new URL(page.url());
    expect(url.searchParams.get("mode")).toBe("grammar");
    expect(url.searchParams.get("topic")).toBe(topic.id);
    expect(url.searchParams.get("focus")).toBe(focus);
  } finally {
    await db.grammarLesson.delete({ where: { id: saved.id } });
  }
});
