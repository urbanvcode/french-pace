// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { mkdirSync } from "node:fs";
import { test, expect, type Page } from "./fixtures";
import {
  listeningActivity,
  listeningExercise,
} from "../fixtures/listening-activity";
import { listeningExerciseSchema } from "../../src/lib/schedule/listening-content";
import { publicListeningTask } from "../../src/lib/listening-tasks";

// Chunk 8.5: the premium voice reaches a learner through a cost in plain words and a yes. Every
// request is answered here, so no voice engine runs and nothing can be paid for. Shots only when
// FRENCHPREP_PREMIUM_SHOTS names a folder.

const url =
  "/flashcards?tab=activities&schedule=player-plan&activity=listening-mission";
const SERVICE_NAMES = /eleven|voice director|\bv4\b/i;
const QUOTED = "11111111-1111-4111-8111-111111111111";
const FAILED = "22222222-2222-4222-8222-222222222222";

type Version = Record<string, unknown>;
function version(id: string, status: string, extra: Version = {}): Version {
  return {
    id,
    attemptId: "player-test",
    provider: "elevenlabs",
    status,
    createdAt: "2026-11-07T08:00:00Z",
    stage: status === "quoted" ? "Prêt à générer · action requise" : "Prêt à écouter",
    completed: 0,
    total: 5,
    estimatedCredits: 4200,
    voiceNames: { lea: "Aurore", marc: "Steve" },
    cues: [],
    ...extra,
  };
}

type Mock = {
  posts: Record<string, unknown>[];
  versions: Version[];
  resume: { received: number; total: number; payAgain: string | null };
  remaining: number;
};

/** A listening activity page whose audio routes are answered here. */
async function openStudio(
  page: Page,
  options: { versions?: Version[]; configured?: boolean; remaining?: number } = {},
) {
  const mock: Mock = {
    posts: [],
    versions: options.versions ?? [],
    resume: { received: 2, total: 5, payAgain: null },
    remaining: options.remaining ?? 10000,
  };
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.fulfill({
      json:
        options.configured === false
          ? { configured: false }
          : { configured: true, remaining: mock.remaining, voices: [] },
    }),
  );
  await page.route("**/api/listening-ambience", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: false } } }),
  );
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({ json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } } }),
  );
  const exercise = listeningExerciseSchema.parse({
    ...listeningExercise,
    turns: [...listeningExercise.turns],
  });
  const attempt = {
    id: "player-test",
    requestId: "req-player",
    scheduleId: "player-plan",
    activityId: listeningActivity.id,
    activity: listeningActivity,
    status: "in_progress",
    provider: "gemini",
    responses: {},
    revision: 0,
    feedback: null,
    helpUsed: false,
    error: null,
    createdAt: "2026-10-22T06:00:00Z",
    writingPrompt: null,
    submissions: [],
    exercise: {
      ...exercise,
      scene: { setting: "cafe", description: "Une discussion autour d’un café" },
      questions: exercise.questions.map((q) => ({
        id: q.id,
        question: q.question,
        responseType: q.responseType,
        options: q.options,
        practiceFormat: q.practiceFormat,
        ...(q.task ? { task: publicListeningTask(q.task, q.id) } : {}),
        purpose: q.purpose,
      })),
    },
  };
  await page.route(/\/api\/scheduled-activities(?:\?|$)/, (route) => {
    if (route.request().method() === "POST")
      return route.fulfill({ json: { revision: 0 } });
    return route.fulfill({
      json: {
        task: { scheduleId: attempt.scheduleId, dateKey: "2026-10-22", activity: listeningActivity },
        resources: null,
        history: [{ id: attempt.id, format: "listening", status: "in_progress", createdAt: attempt.createdAt }],
        attempt,
      },
    });
  });
  await page.route(/\/api\/scheduled-activities\/audio\/versions(?:\?|$)/, (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { versions: mock.versions } });
    const body = route.request().postDataJSON();
    mock.posts.push(body);
    if (body.action === "quote")
      return route.fulfill({
        json: {
          version: version(QUOTED, "quoted", { stage: "Prêt à générer · action requise" }),
          remaining: mock.remaining,
        },
      });
    if (body.action === "resume-state") return route.fulfill({ json: mock.resume });
    return route.fulfill({
      json: { version: version(body.id, "queued", { stage: "Voix premium · dialogue 1/5" }) },
    });
  });
  return mock;
}

const studioOf = (page: Page) => page.getByRole("region", { name: "Document sonore" });
const dialog = (page: Page) => page.getByRole("alertdialog");
const actions = (mock: Mock) => mock.posts.map((post) => post.action);

async function pickPremiumAndQuote(page: Page) {
  const studio = studioOf(page);
  await studio.getByRole("button", { name: "Studio audio", exact: true }).click();
  await studio.getByRole("button", { name: "Réglages audio et voix", exact: true }).click();
  await studio.getByRole("button", { name: /Voix premium/ }).first().click();
  await studio.getByRole("button", { name: "Retour au studio audio", exact: true }).click();
  await studio.getByRole("button", { name: "Nouvelle version audio", exact: true }).click();
  await expect(page.getByRole("region", { name: "Préparation audio" })).toContainText("≈ 4 200");
}

test("the studio opens on the free voice, never on the premium one", async ({ page }) => {
  const mock = await openStudio(page);
  await page.goto(url);
  const studio = studioOf(page);
  await studio.getByRole("button", { name: "Studio audio", exact: true }).click();
  await studio.getByRole("button", { name: "Réglages audio et voix", exact: true }).click();
  const engines = studio.getByRole("group", { name: "Moteur audio" });
  await expect(engines.getByRole("button", { name: /Local · Naturel/ })).toHaveAttribute("aria-pressed", "true");
  await expect(engines.getByRole("button", { name: /Voix premium/ })).toHaveAttribute("aria-pressed", "false");
  expect(mock.posts).toEqual([]);
});

test("a premium version shows its cost in plain words and asks before anything is generated", async ({ page }) => {
  const mock = await openStudio(page);
  await page.goto(url);
  await pickPremiumAndQuote(page);
  const panel = page.getByRole("region", { name: "Préparation audio" });
  await expect(panel).toContainText("Il vous restera environ 5 800 crédits.");
  await expect(panel).toContainText("service payant");
  expect(await panel.innerText()).not.toMatch(SERVICE_NAMES);

  // Asking: nothing is sent until the check is pressed, and the cost is in the question.
  await panel.getByRole("button", { name: "Générer cette version audio" }).click();
  await expect(dialog(page)).toContainText("environ 4 200 crédits");
  await expect(dialog(page)).toContainText("Il vous en restera environ 5 800");
  expect(await dialog(page).innerText()).not.toMatch(SERVICE_NAMES);
  expect(actions(mock)).toEqual(["quote"]);

  // No: still nothing.
  await dialog(page).getByRole("button", { name: "Pas maintenant" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(actions(mock)).toEqual(["quote"]);

  // Yes: the amount shown is the amount sent, and only then does it generate.
  await panel.getByRole("button", { name: "Générer cette version audio" }).click();
  await dialog(page).getByRole("button", { name: "Utiliser les crédits" }).click();
  await expect.poll(() => actions(mock)).toEqual(["quote", "generate"]);
  expect(mock.posts[1]).toMatchObject({ id: QUOTED, confirmedCredits: 4200 });
  expect(mock.posts[1].payAgain).toBeUndefined();
});

test("a balance that is too small says so and asks nothing", async ({ page }) => {
  const mock = await openStudio(page, { remaining: 1000 });
  await page.goto(url);
  await pickPremiumAndQuote(page);
  const panel = page.getByRole("region", { name: "Préparation audio" });
  await expect(panel).toContainText("Votre compte a 1 000 crédits");
  await panel.getByRole("button", { name: "Générer cette version audio" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(panel).toContainText("Ajoutez du crédit");
  expect(actions(mock)).toEqual(["quote"]);
});

const retryCases = [
  {
    payAgain: "may-be-paid",
    texts: ["Reprendre en payant peut-être deux fois ?", "peut-être déjà été facturé", "payer ce bloc deux fois"],
  },
  {
    payAgain: "failed-check",
    texts: ["Reprendre en payant ce bloc à nouveau ?", "n’a pas passé la vérification", "facturera à nouveau"],
  },
  {
    payAgain: null,
    texts: ["Reprendre la voix premium ?", "conservés et ne seront pas payés une seconde fois"],
  },
] as const;
for (const { payAgain, texts } of retryCases)
  test(`the retry of a stopped premium recording asks first (${payAgain ?? "nothing at risk"})`, async ({ page }) => {
    const mock = await openStudio(page, {
      versions: [version(FAILED, "failed", { stage: "Voix premium · dialogue 3/5", completed: 2, error: "La voix premium n’a pas répondu." })],
    });
    mock.resume = { received: 2, total: 5, payAgain };
    await page.goto(url);
    const studio = studioOf(page);
    await studio.getByRole("button", { name: "Studio audio", exact: true }).click();
    await studio.getByRole("button", { name: "Enregistrements conservés", exact: true }).click();
    await studio.getByRole("button", { name: /^Reprendre/ }).click();
    for (const text of texts) await expect(dialog(page)).toContainText(text);
    expect(await dialog(page).innerText()).not.toMatch(SERVICE_NAMES);
    expect(actions(mock)).toEqual(["resume-state"]);

    await dialog(page).getByRole("button", { name: "Pas maintenant" }).click();
    expect(actions(mock)).toEqual(["resume-state"]);

    await studio.getByRole("button", { name: /^Reprendre/ }).click();
    await dialog(page).getByRole("button", { name: "Reprendre", exact: true }).click();
    await expect.poll(() => actions(mock)).toEqual(["resume-state", "resume-state", "generate"]);
    const sent = mock.posts[2];
    expect(sent).toMatchObject({ id: FAILED, confirmedCredits: 4200 });
    // The yes to paying a block again is only ever sent when the learner was told it may happen.
    expect(sent.payAgain).toBe(payAgain ? true : undefined);
  });

test("a free recording that stopped is retried without a question", async ({ page }) => {
  const mock = await openStudio(page, {
    versions: [version(FAILED, "failed", { provider: "local-natural", estimatedCredits: 0, error: "Moteur indisponible." })],
  });
  await page.goto(url);
  const studio = studioOf(page);
  await studio.getByRole("button", { name: "Studio audio", exact: true }).click();
  await studio.getByRole("button", { name: "Enregistrements conservés", exact: true }).click();
  await studio.getByRole("button", { name: /^Reprendre/ }).click();
  await expect.poll(() => actions(mock)).toEqual(["generate"]);
  await expect(dialog(page)).toHaveCount(0);
  expect(mock.posts[0].confirmedCredits).toBeUndefined();
});

test("Réglages sets the voice an activity starts on, and an activity can still choose the other", async ({ page }) => {
  await openStudio(page);
  await page.addInitScript(() => localStorage.setItem("frenchprep:audio-default-voice", "premium"));
  await page.goto(url);
  const studio = studioOf(page);
  await studio.getByRole("button", { name: "Studio audio", exact: true }).click();
  await studio.getByRole("button", { name: "Réglages audio et voix", exact: true }).click();
  const engines = studio.getByRole("group", { name: "Moteur audio" });
  await expect(engines.getByRole("button", { name: /Voix premium/ })).toHaveAttribute("aria-pressed", "true");
  // This activity's own choice wins from now on.
  await engines.getByRole("button", { name: /Local · Naturel/ }).click();
  await page.reload();
  await studio.getByRole("button", { name: "Studio audio", exact: true }).click();
  await studio.getByRole("button", { name: "Réglages audio et voix", exact: true }).click();
  await expect(engines.getByRole("button", { name: /Local · Naturel/ })).toHaveAttribute("aria-pressed", "true");
});

test("Réglages holds the credits, the default voice and how a version is prepared", async ({ page }) => {
  await openStudio(page, { remaining: 10739 });
  await page.goto("/settings?tab=audio");
  const section = page.locator("[data-premium-voice-settings]");
  await expect(section).toContainText("10 739 crédits disponibles");
  await expect(section).toContainText("Interprétation.");
  await expect(section).toContainText("Coût.");
  await expect(section).toContainText("Audio.");
  await expect(section.getByRole("button", { name: /Voix gratuite/ })).toHaveAttribute("aria-pressed", "true");
  await section.getByRole("button", { name: /Voix premium/ }).click();
  expect(await page.evaluate(() => localStorage.getItem("frenchprep:audio-default-voice"))).toBe("premium");
  await section.getByRole("button", { name: /Voix gratuite/ }).click();
  expect(await page.evaluate(() => localStorage.getItem("frenchprep:audio-default-voice"))).toBe("free");
});

const shots = process.env.FRENCHPREP_PREMIUM_SHOTS;
test("shots for review", async ({ page }) => {
  test.skip(!shots, "Only when FRENCHPREP_PREMIUM_SHOTS names a folder.");
  test.setTimeout(300000);
  mkdirSync(shots!, { recursive: true });
  const mock = await openStudio(page, { remaining: 10739 });
  mock.resume = { received: 2, total: 5, payAgain: "may-be-paid" };
  const running = version("33333333-3333-4333-8333-333333333333", "running", {
    stage: "Voix premium · dialogue 2/5",
    completed: 1,
  });
  const failed = version(FAILED, "failed", {
    stage: "Voix premium · dialogue 3/5",
    completed: 2,
    error: "Le service de voix n’a pas répondu. Du crédit a peut-être été utilisé : consultez votre solde avant de relancer.",
  });
  const studio = studioOf(page);
  // Panels fade and rise in; a shot is taken once they have settled.
  const shoot = async (name: string, width: number, theme: string) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${shots}/${name}-${width}-${theme}.png` });
  };
  for (const theme of ["light", "dark"]) {
    await page.addInitScript(
      (value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value })),
      theme,
    );
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const sideways = async (name: string) => {
        const wide = await page.evaluate(() => {
          const over = document.documentElement.scrollWidth - window.innerWidth;
          const wider = [...document.querySelectorAll("body *")]
            .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
            .slice(0, 5)
            .map((element) => `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 40)}`);
          return { over, wider };
        });
        expect(wide.over, `${name} at ${width} scrolls sideways: ${wide.wider.join(" | ")}`).toBeLessThanOrEqual(0);
      };

      // 1. The choice of voice, with the premium one picked.
      mock.versions = [];
      await page.goto(url);
      await studio.getByRole("button", { name: "Studio audio", exact: true }).click();
      await studio.getByRole("button", { name: "Réglages audio et voix", exact: true }).click();
      await studio.getByRole("button", { name: /Voix premium/ }).first().click();
      await shoot("1-choice", width, theme);
      // 2. The cost, in plain words.
      await studio.getByRole("button", { name: "Retour au studio audio", exact: true }).click();
      await studio.getByRole("button", { name: "Nouvelle version audio", exact: true }).click();
      await expect(page.getByRole("region", { name: "Préparation audio" })).toContainText("≈ 4 200");
      await shoot("2-cost", width, theme);
      // 3. The confirmation.
      await page.getByRole("button", { name: "Générer cette version audio" }).click();
      await expect(dialog(page)).toBeVisible();
      await page.waitForTimeout(500);
      await shoot("3-confirm", width, theme);
      await dialog(page).getByRole("button", { name: "Pas maintenant" }).click();
      // 4. Working, then 5. stopped, with the retry asking first.
      mock.versions = [running];
      await page.goto(url);
      await studio.getByRole("button", { name: "Studio audio", exact: true }).click();
      await studio.getByRole("button", { name: "Enregistrements conservés", exact: true }).click();
      await expect(page.getByRole("region", { name: "Versions audio conservées" })).toContainText("dialogue 2/5");
      await shoot("4-working", width, theme);
      mock.versions = [failed];
      await page.goto(url);
      await studio.getByRole("button", { name: "Studio audio", exact: true }).click();
      await studio.getByRole("button", { name: "Enregistrements conservés", exact: true }).click();
      await expect(studio.getByRole("button", { name: /^Reprendre/ })).toBeVisible();
      await shoot("5a-stopped", width, theme);
      await studio.getByRole("button", { name: /^Reprendre/ }).click();
      await expect(dialog(page)).toBeVisible();
      await page.waitForTimeout(500);
      await shoot("5b-retry-asks-first", width, theme);
      await dialog(page).getByRole("button", { name: "Pas maintenant" }).click();
      // 6. Réglages.
      await page.goto("/settings?tab=audio");
      const section = page.locator("[data-premium-voice-settings]");
      await expect(section).toContainText("10 739 crédits disponibles");
      await section.scrollIntoViewIfNeeded();
      await sideways("settings");
      await shoot("6-settings", width, theme);
    }
  }
});
