// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { createHash } from "node:crypto";
import {
  listeningActivity,
  listeningExercise,
} from "../fixtures/listening-activity";
import { listeningWav } from "../../src/lib/server/listening-audio";
import { modernListeningExercise } from "../fixtures/listening-modern";
import { listeningExerciseSchema } from "../../src/lib/schedule/listening-content";
import { publicListeningTask } from "../../src/lib/listening-tasks";

async function setup(
  page: Page,
  single = false,
  long = false,
  modern = false,
  group = false,
  femaleCast = false,
  recordedVoices?: Record<string, string>,
) {
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.fulfill({ json: { configured: false } }),
  );
  // Written for the full player: open the docked bar (12.3) unfolded, as the learner can leave it.
  await page.addInitScript(() => localStorage.setItem("frenchprep:listening:dock-open", "1"));
  await page.route("**/api/listening-ambience", (route) =>
    route.fulfill({ json: {} }),
  );
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
  const base = modern ? modernListeningExercise : listeningExercise;
  const exercise = listeningExerciseSchema.parse(
    single
      ? {
          ...base,
          speakers: [base.speakers[0]],
          turns: base.turns.map((turn) => ({
            ...turn,
            speakerId: "lea",
          })),
        }
      : { ...base, turns: [...base.turns] },
  );
  if (group) {
    exercise.speakers = [
      { id: "lea", name: "Léa", gender: "female", channel: "direct" },
      { id: "marc", name: "Marc", gender: "male", channel: "phone" },
      { id: "nora", name: "Nora", gender: "female", channel: "direct" },
      { id: "hugo", name: "Hugo", gender: "male", channel: "direct" },
    ];
    exercise.turns = exercise.turns.map((turn, index) => ({
      ...turn,
      speakerId: exercise.speakers[index % 4].id,
    }));
  }
  if (long)
    exercise.turns = Array.from({ length: 12 }, (_, index) => ({
      ...listeningExercise.turns[index % 4],
    }));
  if (femaleCast)
    exercise.speakers = exercise.speakers.map((speaker) => ({
      ...speaker,
      gender: "female" as const,
    }));
  const attempt = {
    id: "player-test",
    requestId: "req-player",
    scheduleId: "player-plan",
    activityId: listeningActivity.id,
    activity: listeningActivity,
    status: "in_progress",
    provider: "gemini",
    responses: {} as Record<string, string>,
    revision: 0,
    feedback: null,
    helpUsed: false,
    error: null,
    createdAt: "2026-10-22T06:00:00Z",
    writingPrompt: null,
    submissions: [],
    exercise: {
      ...exercise,
      scene: {
        setting: "cafe",
        description: "Une discussion autour d’un café",
      },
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
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      if (body.action === "save") {
        attempt.responses = body.responses;
        attempt.revision++;
      }
      if (body.action === "help") attempt.helpUsed = true;
      return route.fulfill({ json: { revision: attempt.revision } });
    }
    return route.fulfill({
      json: {
        task: {
          scheduleId: attempt.scheduleId,
          dateKey: "2026-10-22",
          activity: listeningActivity,
        },
        resources: null,
        history: [
          {
            id: attempt.id,
            format: "listening",
            status: "in_progress",
            createdAt: attempt.createdAt,
          },
        ],
        attempt,
      },
    });
  });
  const requests: Array<Record<string, string>> = [];
  const channelRequests: Array<Record<string, string>> = [];
  let assets = 0,
    failed = false;
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/scheduled-activities/audio", async (route) => {
    const input = route.request().postDataJSON();
    requests.push(input.voices);
    channelRequests.push(input.channels || {});
    await gate;
    if (failed)
      return route.fulfill({
        status: 503,
        json: { error: "Voix indisponible. Réessayez." },
      });
    return route.fulfill({
      json: {
        id:
          Object.keys(input.voices || {}).length ||
          Object.keys(input.channels || {}).length
            ? `mock-${createHash("sha256")
                .update(
                  JSON.stringify([input.voices || {}, input.channels || {}]),
                )
                .digest("hex")
                .slice(0, 12)}`
            : "mock",
        ...(recordedVoices ? { voices: recordedVoices } : {}),
        url: "/api/scheduled-activities/audio/mock-wav",
        duration: exercise.turns.length,
        segments: exercise.turns.map((turn, index) => ({
          turnIndex: index,
          speakerId: turn.speakerId,
          start: index,
          end: index + 1,
        })),
      },
    });
  });
  await page.route("**/api/scheduled-activities/audio/mock-wav", (route) => {
    assets++;
    return route.fulfill({
      contentType: "audio/wav",
      body: listeningWav(Buffer.alloc(exercise.turns.length * 48000)),
    });
  });
  return {
    attempt,
    requests,
    channelRequests,
    get assets() {
      return assets;
    },
    release: () => release!(),
    fail: () => {
      failed = true;
    },
    recover: () => {
      failed = false;
    },
  };
}
const url =
  "/flashcards?tab=activities&schedule=player-plan&activity=listening-mission";

function cachedVersion(id: string, provider = "elevenlabs") {
  return {
    id,
    provider,
    status: "ready",
    createdAt: "2026-10-23T08:00:00Z",
    stage: "Prêt à écouter",
    completed: 1,
    total: 1,
    estimatedCredits: 100,
    voiceNames: { lea: "Aurore", marc: "Steve" },
    cues: [],
    audio: {
      id,
      url: "/api/scheduled-activities/audio/mock-wav",
      duration: 4,
      segments: listeningExercise.turns.map((turn, index) => ({
        turnIndex: index,
        speakerId: turn.speakerId,
        start: index,
        end: index + 1,
      })),
    },
  };
}
test("new activities stay silent and persona-free until explicit audio generation; quotes do not synthesize", async ({
  page,
}, info) => {
  const state = await setup(page);
  state.release();
  const calls: string[] = [];
  let releaseQuote!: () => void;
  const quoteReady = new Promise<void>((resolve) => {
    releaseQuote = resolve;
  });
  let versions: ReturnType<typeof cachedVersion>[] = [];
  await page.route(
    /\/api\/scheduled-activities\/audio\/versions(?:\?|$)/,
    async (route) => {
      if (route.request().method() === "GET")
        return route.fulfill({ json: { versions } });
      const input = route.request().postDataJSON();
      calls.push(input.action);
      if (input.action === "quote") {
        await quoteReady;
        return route.fulfill({
          json: {
            version: {
              ...cachedVersion("quoted", "local-design"),
              status: "quoted",
              estimatedCredits: 0,
            },
          },
        });
      }
      const version = cachedVersion("saved-local", "local-design");
      versions = [version];
      return route.fulfill({ json: { version } });
    },
  );
  await page.goto(url);
  const studio = page.getByRole("region", { name: "Document sonore" });
  await expect(
    studio.getByRole("button", { name: "Studio audio", exact: true }),
  ).toBeVisible();
  await expect(studio.locator("[data-speaker-id]")).toHaveCount(0);
  expect(state.requests).toHaveLength(0);
  expect(calls).toEqual([]);
  await expect(studio.locator("select")).toHaveCount(0);
  await studio
    .getByRole("button", { name: "Studio audio", exact: true })
    .click();
  await studio
    .getByRole("button", { name: "Réglages audio et voix", exact: true })
    .click();
  await studio.getByRole("button", { name: /Local · Voix décrites/ }).click();
  await studio
    .getByRole("button", { name: "Retour au studio audio", exact: true })
    .click();
  await studio
    .getByRole("button", { name: "Nouvelle version audio", exact: true })
    .click();
  await expect(
    studio.getByText("Préparation de la nouvelle version…", { exact: true }),
  ).toBeVisible();
  await studio
    .getByRole("button", { name: "Studio audio", exact: true })
    .click();
  await studio
    .getByRole("button", { name: "Studio audio", exact: true })
    .click();
  await expect(
    studio.getByText("Préparation de la nouvelle version…", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("region", { name: "Préparation audio", exact: true })
    .screenshot({ path: info.outputPath("preparation-waiting.png") });
  releaseQuote();
  await expect(
    studio.getByText("Sans crédit premium · 1 passage", { exact: true }),
  ).toBeVisible();
  await studio
    .getByRole("button", { name: "Studio audio", exact: true })
    .click();
  await studio
    .getByRole("button", { name: "Studio audio", exact: true })
    .click();
  await expect(
    studio.getByRole("button", {
      name: "Générer cette version audio",
      exact: true,
    }),
  ).toContainText("Générer l’audio");
  expect(calls).toEqual(["quote"]);
  expect(state.requests).toHaveLength(0);
  await page
    .locator('[aria-label="Studio audio de l’activité"]')
    .screenshot({ path: info.outputPath("manual-audio-studio.png") });
  await studio
    .getByRole("button", { name: "Générer cette version audio", exact: true })
    .click();
  await expect(
    studio.getByRole("button", { name: "Écouter le document", exact: true }),
  ).toBeEnabled();
  expect(calls).toEqual(["quote", "generate"]);
  await page.reload();
  await expect(
    studio.getByRole("button", { name: "Écouter le document", exact: true }),
  ).toBeEnabled();
  expect(calls).toEqual(["quote", "generate"]);
  expect(state.requests).toHaveLength(0);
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
test("saved ElevenLabs versions switch and survive refresh without any generation request", async ({
  page,
}) => {
  const state = await setup(page);
  state.release();
  let posts = 0;
  const versions = [
    cachedVersion("eleven-first"),
    { ...cachedVersion("eleven-second"), createdAt: "2026-10-23T09:00:00Z" },
  ];
  await page.route(
    /\/api\/scheduled-activities\/audio\/versions(?:\?|$)/,
    (route) => {
      if (route.request().method() !== "GET") posts++;
      return route.fulfill({ json: { versions } });
    },
  );
  await page.goto(url);
  const saved = page.getByRole("generic", {
    name: "Versions audio conservées",
  });
  await page.getByRole("button", { name: "Studio audio", exact: true }).click();
  await page
    .getByRole("button", { name: "Enregistrements conservés", exact: true })
    .click();
  const buttons = page.getByRole("button", {
    name: /^Écouter l’enregistrement/,
  });
  await expect(buttons).toHaveCount(2);
  await buttons.nth(1).click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        localStorage.getItem("frenchprep:audio-version:player-test"),
      ),
    )
    .toBe("eleven-second");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Écouter le document", exact: true }),
  ).toBeEnabled();
  expect(posts).toBe(0);
  expect(state.requests).toHaveLength(0);
});

test("deleting a selected take selects a retained recording without generating speech", async ({
  page,
}, info) => {
  const state = await setup(page);
  state.release();
  let versions = [cachedVersion("delete-first"), cachedVersion("keep-second")];
  const actions: string[] = [];
  await page.route(
    /\/api\/scheduled-activities\/audio\/versions(?:\?|$)/,
    async (route) => {
      if (route.request().method() === "GET")
        return route.fulfill({ json: { versions } });
      const input = route.request().postDataJSON();
      actions.push(input.action);
      if (input.action === "delete") {
        versions = versions.filter((v) => v.id !== input.id);
        return route.fulfill({ json: { ok: true } });
      }
      throw new Error("Unexpected paid generation");
    },
  );
  await page.goto(url);
  await page.getByRole("button", { name: "Studio audio", exact: true }).click();
  await page
    .getByRole("button", { name: "Enregistrements conservés", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Supprimer cet enregistrement", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", {
      name: "Supprimer cet enregistrement",
      exact: true,
    }),
  ).toHaveCount(1);
  await expect
    .poll(() =>
      page.evaluate(() =>
        localStorage.getItem("frenchprep:audio-version:player-test"),
      ),
    )
    .toBe("keep-second");
  expect(actions).toEqual(["delete"]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: info.outputPath("compact-history-mobile.png"),
    fullPage: true,
  });
  // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
});

test("unpaid refinements survive refresh and reopen with their saved estimate and credit balance", async ({
  page,
}, info) => {
  const state = await setup(page);
  state.release();
  const prepared = {
    ...cachedVersion("saved-refinement"),
    status: "quoted",
    audio: undefined,
    estimatedCredits: 1702,
    stage: "Prêt à générer",
    cues: [
      {
        turn: 0,
        tag: "warmly",
        before: "Bonjour",
        reason: "Une ouverture amicale adaptée aux deux amis.",
      },
      {
        turn: 1,
        tag: "thoughtfully",
        before: "Ensuite",
        reason: "Prendre en compte les contraintes de la sortie.",
      },
      {
        turn: 2,
        tag: "pause",
        before: "Alors",
        reason: "Un instant de réflexion avant la décision.",
      },
    ],
  };
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.fulfill({ json: { configured: true, remaining: 10739, voices: [] } }),
  );
  const posts: string[] = [];
  await page.route(
    /\/api\/scheduled-activities\/audio\/versions(?:\?|$)/,
    (route) => {
      if (route.request().method() !== "GET")
        posts.push(route.request().postDataJSON().action);
      return route.fulfill({
        json: { versions: [prepared, cachedVersion("playable-take")] },
      });
    },
  );
  await page.goto(url);
  await page.reload();
  await page.getByRole("button", { name: "Studio audio", exact: true }).click();
  await page
    .getByRole("button", { name: "Enregistrements conservés", exact: true })
    .click();
  await expect(
    page.getByRole("region", {
      name: "Interprétations sans audio",
      exact: true,
    }),
  ).toBeVisible();
  const history = page.getByRole("region", {
    name: "Versions audio conservées",
    exact: true,
  });
  await expect(history.locator('button[aria-pressed="true"]')).toHaveCount(1);
  await expect(
    history.getByRole("button", { name: /^Écouter l’enregistrement/ }),
  ).toHaveCount(1);
  await expect(
    history
      .getByRole("region", { name: "Interprétations sans audio", exact: true })
      .locator("[aria-pressed]"),
  ).toHaveCount(0);
  await history.screenshot({
    path: info.outputPath("separate-audio-and-preparations.png"),
  });
  const selectedBeforeReview = await page.evaluate(() =>
    localStorage.getItem("frenchprep:audio-version:player-test"),
  );
  await page.getByRole("button", { name: /^Examiner la préparation/ }).click();
  const panel = page.getByRole("region", {
    name: "Préparation audio",
    exact: true,
  });
  await expect(panel.getByText("≈ 1 702", { exact: true })).toBeVisible();
  await expect(panel).toContainText("Il vous restera environ 9 037 crédits.");
  await expect(
    panel.getByRole("button", {
      name: "Générer cette version audio",
      exact: true,
    }),
  ).toBeEnabled();
  await panel.screenshot({ path: info.outputPath("refinement-ready.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await panel.screenshot({
    path: info.outputPath("refinement-ready-mobile.png"),
  });
  // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("frenchprep:audio-version:player-test"),
    ),
  ).toBe(selectedBeforeReview);
  expect(posts).toEqual([]);
});

test("running dialogue uses a slim waiting indicator until real blocks finish", async ({
  page,
}, info) => {
  const state = await setup(page);
  state.release();
  let completed = 0;
  await page.route(
    /\/api\/scheduled-activities\/audio\/versions(?:\?|$)/,
    (route) =>
      route.fulfill({
        json: {
          versions: [
            {
              ...cachedVersion("running-take"),
              status: "running",
              audio: undefined,
              completed,
              total: 2,
              stage: "Voix premium · dialogue 1/2",
            },
          ],
        },
      }),
  );
  await page.goto(url);
  await page.getByRole("button", { name: "Studio audio", exact: true }).click();
  await page
    .getByRole("button", { name: "Enregistrements conservés", exact: true })
    .click();
  const bar = page
    .getByRole("region", { name: "Versions audio conservées", exact: true })
    .getByRole("progressbar");
  await expect(bar).toHaveCount(1);
  await expect(bar).not.toHaveAttribute("value");
  // Layout height: the panel now enters with the shared scale-and-fade, which shrinks the drawn box for a moment.
  expect(await bar.evaluate((el) => (el as HTMLElement).offsetHeight)).toBe(3);
  await page
    .getByRole("region", { name: "Versions audio conservées", exact: true })
    .screenshot({ path: info.outputPath("running-dialogue.png") });
  completed = 1;
  await expect(bar).toHaveAttribute("value", "1");
  await expect(bar).toHaveAttribute("max", "2");
});

test("cast stays centered with stable appearances and only the active speaker talks", async ({
  page,
}, info) => {
  const state = await setup(page, false, false, false, true);
  state.release();
  await page.route(
    /\/api\/scheduled-activities\/audio\/versions(?:\?|$)/,
    (route) =>
      route.fulfill({ json: { versions: [cachedVersion("animated-cast")] } }),
  );
  await page.goto(url);
  const people = page.locator("[data-speaker-id]");
  await expect(people).toHaveCount(4);
  const appearances = await people
    .locator("svg[data-appearance]")
    .evaluateAll((elements) =>
      elements.map((el) => el.getAttribute("data-appearance")),
    );
  expect(new Set(appearances).size).toBe(4);
  const centered = () =>
    page.locator("[data-cast-count]").evaluate((el) => {
      const slots = [...el.querySelectorAll("[data-speaker-id]")].map(
        (person) =>
          person.querySelector("svg[data-appearance]")!.getBoundingClientRect(),
      );
      const box = el.parentElement!.getBoundingClientRect();
      return Math.abs(
        slots.reduce((sum, rect) => sum + rect.x + rect.width / 2, 0) /
          slots.length -
          (box.x + box.width / 2),
      );
    });
  expect(await centered()).toBeLessThan(1);
  const play = page.getByRole("button", {
    name: "Écouter le document",
    exact: true,
  });
  await expect(play).toBeEnabled();
  await play.click();
  await expect(people.locator('svg[data-talking="true"]')).toHaveCount(1);
  await page
    .locator("[data-cast-count]")
    .screenshot({ path: info.outputPath("cast-speaking.png") });
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(people.locator('svg[data-talking="true"]')).toHaveCount(0);
  await page.reload();
  await expect(people).toHaveCount(4);
  expect(
    await people
      .locator("svg[data-appearance]")
      .evaluateAll((elements) =>
        elements.map((el) => el.getAttribute("data-appearance")),
      ),
  ).toEqual(appearances);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await centered()).toBeLessThan(1);
  await page
    .locator("[data-cast-count]")
    .screenshot({ path: info.outputPath("cast-mobile.png") });
  expect(
    await people.evaluateAll((elements) => {
      const boxes = elements.map((el) => el.getBoundingClientRect());
      return Math.abs(boxes[0].y - boxes[1].y) < 1 && boxes[2].y > boxes[0].y;
    }),
  ).toBe(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page
    .getByRole("button", { name: /^(Continuer l’écoute|Écouter le document)$/ })
    .click();
  const speaking = people.locator('svg[data-talking="true"]');
  await expect(speaking).toHaveCount(1);
  expect(
    await speaking
      .locator("g")
      .evaluateAll((groups) =>
        groups.every((g) => getComputedStyle(g).animationName === "none"),
      ),
  ).toBe(true);
});

test("a new version waits for the voice account, so its quote is not dropped when the voices arrive", async ({
  page,
}) => {
  const state = await setup(page);
  state.release();
  let releaseAccount!: () => void;
  const accountReady = new Promise<void>((resolve) => {
    releaseAccount = resolve;
  });
  await page.route("**/api/audio-lab/elevenlabs", async (route) => {
    await accountReady;
    return route.fulfill({
      json: {
        configured: true,
        remaining: 10739,
        voices: [
          { id: "v-aurore", name: "Aurore", gender: "female", preview: "" },
          { id: "v-steve", name: "Steve", gender: "male", preview: "" },
        ],
      },
    });
  });
  const quotes: Array<Record<string, string>> = [];
  await page.route(
    /\/api\/scheduled-activities\/audio\/versions(?:\?|$)/,
    (route) => {
      if (route.request().method() === "GET")
        return route.fulfill({ json: { versions: [] } });
      const input = route.request().postDataJSON();
      quotes.push(input.choice.voices);
      return route.fulfill({
        json: { version: { ...cachedVersion("quoted"), status: "quoted" } },
      });
    },
  );
  await page.goto(url);
  await page.getByRole("button", { name: "Studio audio", exact: true }).click();
  const create = page.getByRole("button", {
    name: "Nouvelle version audio",
    exact: true,
  });
  // Before the account answers, the action is not available and nothing is sent.
  await expect(create).toBeDisabled();
  expect(quotes).toEqual([]);
  releaseAccount();
  await expect(create).toBeEnabled();
  await create.click();
  const panel = page.getByRole("region", {
    name: "Préparation audio",
    exact: true,
  });
  await expect(panel.getByText("Votre version est prête")).toBeVisible();
  // One quote, sent after the account loaded, and it is the one that is shown.
  expect(quotes).toHaveLength(1);
});
