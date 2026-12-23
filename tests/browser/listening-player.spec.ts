// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { recommendedListeningSpeed } from "../../src/lib/listening-audio";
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
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.fulfill({ json: { configured: false } }),
  );
  await page.route(
    /\/api\/scheduled-activities\/audio\/versions(?:\?|$)/,
    async (route) => {
      await gate;
      const audio = {
        id: "mock",
        ...(recordedVoices ? { voices: recordedVoices } : {}),
        url: "/api/scheduled-activities/audio/mock-wav",
        duration: exercise.turns.length,
        segments: exercise.turns.map((turn, index) => ({
          turnIndex: index,
          speakerId: turn.speakerId,
          start: index,
          end: index + 1,
        })),
      };
      return route.fulfill({
        json: {
          versions: [
            {
              id: "saved",
              provider: "legacy",
              status: "ready",
              createdAt: "",
              stage: "Prêt à écouter",
              completed: 1,
              total: 1,
              estimatedCredits: 0,
              voiceNames: {},
              cues: [],
              audio,
            },
          ],
        },
      });
    },
  );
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
/** The player's menu: speed, loop, notes, the background sound. */
async function menu(page: Page) {
  const popover = page.getByRole("dialog", { name: "Réglages de l’écoute", exact: true });
  const trigger = page.getByRole("region", { name: "Document sonore" }).getByRole("button", { name: "Réglages", exact: true });
  // Closing plays out first: a menu on its way out is not one to use.
  await expect(async () => expect((await trigger.getAttribute("aria-expanded")) === "true" || !(await popover.count())).toBe(true)).toPass();
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
  await expect(popover).toBeVisible();
  return popover;
}
/** The scene and its sound have a dialog of their own. */
async function sceneDialog(page: Page) {
  await (await menu(page)).getByRole("button", { name: "Décor et ambiance", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Décor et ambiance", exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}
const conversation = (page: Page) => page.getByRole("region", { name: "Transcription de la conversation", exact: true });

test("returning from another page or refreshing restores the saved recording position without autoplay", async ({
  page,
}) => {
  const state = await setup(page, false, true);
  state.release();
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  await expect(
    player.getByRole("button", { name: "Écouter le document", exact: true }),
  ).toBeEnabled();
  await player
    .getByRole("slider", { name: "Position d’écoute", exact: true })
    .fill("5.2");
  await expect
    .poll(() =>
      page.evaluate(() =>
        Number(
          localStorage.getItem(
            "frenchprep:listening:position:player-test:mock",
          ),
        ),
      ),
    )
    .toBe(5.2);
  await page.reload();
  await expect(
    player.getByRole("button", { name: "Continuer l’écoute", exact: true }),
  ).toBeEnabled();
  await expect(
    player.getByRole("slider", { name: "Position d’écoute" }),
  ).toHaveValue("5.2");
  await expect(
    player.getByRole("button", { name: "Pause", exact: true }),
  ).toHaveCount(0);
  await page.goto("/flashcards?tab=activities");
  await page.goto(url);
  await expect(
    player.getByRole("button", { name: "Continuer l’écoute", exact: true }),
  ).toBeEnabled();
  await expect(
    player.getByRole("slider", { name: "Position d’écoute" }),
  ).toHaveValue("5.2");
  expect(
    state.requests.every((voices) => Object.keys(voices).length === 0),
  ).toBe(true);
});

test("a retained expressive recording identifies its engine without initiating synthesis", async ({
  page,
}) => {
  const voices = { lea: "qwen-design-claire", marc: "qwen-design-thomas" };
  const state = await setup(page, false, false, false, false, false, voices);
  state.release();
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  await expect(player.locator('[data-speaker-id="lea"]')).toContainText("Léa");
  await expect(player.locator('[data-speaker-id="marc"]')).toContainText(
    "Marc",
  );
  await expect(await menu(page)).toContainText("Voix françaises expressives locales");
  expect(state.requests).toEqual([]);
});

test("speaker gender controls avatars in the stage, transcript and settings regardless of position", async ({
  page,
}) => {
  const state = await setup(page, false, false, false, false, true);
  state.release();
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  await expect(
    player.getByRole("button", { name: "Écouter le document", exact: true }),
  ).toBeEnabled();
  // The scene's portraits (the docked bar's small ones are counted apart).
  const portraits = player.locator('[data-speaker-id] svg[data-speaker-gender="female"]');
  await expect(portraits).toHaveCount(2);
  // Gender picks the portrait set; appearance (hairstyle included) now comes from the person,
  // so two women in one scene are drawn as two different people.
  const appearances = await portraits.evaluateAll((nodes) =>
    nodes.map((svg) => svg.getAttribute("data-appearance")),
  );
  expect(new Set(appearances).size).toBe(2);
  await player
    .getByRole("button", { name: "Afficher la transcription", exact: true })
    .click();
  await expect(conversation(page).locator('svg[data-speaker-gender="female"]')).toHaveCount(state.attempt.exercise.turns.length);
  await expect((await sceneDialog(page)).locator('svg[data-speaker-gender="female"]')).toHaveCount(0);
  await expect(page.locator('svg[data-speaker-gender="male"]')).toHaveCount(0);
});

test("audio is fully prepared before play and one recording drives both speakers without further requests", async ({
  page,
}, info) => {
  const state = await setup(page);
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  // Until the recording is in, there is nothing to press.
  await expect(player.getByRole("button", { name: "Écouter le document", exact: true }).and(page.locator(":enabled"))).toHaveCount(0);
  state.release();
  const play = player.getByRole("button", {
    name: "Écouter le document",
    exact: true,
  });
  await expect(play).toBeEnabled();
  expect(state.assets).toBe(1);
  await expect(player.locator("select")).toHaveCount(0);
  await expect(player.getByText(listeningExercise.turns[0].text)).toHaveCount(
    0,
  );
  await play.click();
  await expect(
    player.locator('[data-speaker-id="lea"] [data-talking]'),
  ).toHaveAttribute("data-talking", "true");
  await expect(player.locator('[data-speaker-id="marc"]')).toBeVisible();
  await player.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(
    player.getByRole("button", { name: "Continuer l’écoute" }),
  ).toBeVisible();
  await player.getByRole("button", { name: "Afficher la transcription", exact: true }).click();
  await expect(conversation(page)).toContainText(listeningExercise.turns[0].text);
  expect(state.attempt.helpUsed).toBe(true);
  // A click anywhere on a reply goes there, on a word too: with a mouse its meaning is on hover.
  await conversation(page).locator('[data-turn="2"] p .interactive-word').first().click();
  await expect(page.locator(".global-word-menu")).toHaveCount(0);
  await expect.poll(async () => Number(await player.getByRole("slider", { name: "Position d’écoute" }).inputValue())).toBeGreaterThanOrEqual(2);
  await expect(
    player.locator('[data-speaker-id="lea"] [data-talking]'),
  ).toHaveAttribute("data-talking", "true");
  await player.getByRole("button", { name: "Pause", exact: true }).click();
  expect(state.assets).toBe(1);
  expect(state.requests).toHaveLength(0);
  await player.screenshot({
    path: info.outputPath("animated-listening-desktop.png"),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() =>
    page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await player.screenshot({
    path: info.outputPath("animated-listening-mobile.png"),
  });
});

test("the menu changes the speed at once and keeps notes; the scene has its own dialog", async ({ page }) => {
  const state = await setup(page);
  state.release();
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  await expect(player.getByRole("button", { name: "Écouter le document", exact: true })).toBeEnabled();
  await (await menu(page)).getByRole("button", { name: "Vitesse 1.15×", exact: true }).click();
  await expect((await menu(page)).getByRole("button", { name: "Vitesse 1.15×", exact: true })).toHaveAttribute("aria-pressed", "true");
  await (await menu(page)).getByRole("button", { name: "Mes notes d’écoute", exact: true }).click();
  await player.getByRole("textbox", { name: "Mes notes d’écoute", exact: true }).fill("Budget, horaires, choix, réservation.");
  const dialog = await sceneDialog(page);
  await expect(dialog.getByRole("button", { name: "Activer le fond de scène", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "Appliquer les réglages", exact: true }).click();
  await page.getByRole("radio", { name: /Le budget/ }).click();
  await expect.poll(() => state.attempt.responses.q1).toBe("Le budget");
  expect(state.requests).toHaveLength(0);
  await page.reload();
  await expect((await menu(page)).getByRole("button", { name: "Vitesse 1.15×", exact: true })).toHaveAttribute("aria-pressed", "true");
  await (await menu(page)).getByRole("button", { name: "Mes notes d’écoute", exact: true }).click();
  await expect(player.getByRole("textbox", { name: "Mes notes d’écoute", exact: true })).toHaveValue("Budget, horaires, choix, réservation.");
  await expect(page.getByRole("radio", { name: /Le budget/ })).toHaveAttribute("aria-checked", "true");
});

test("U.7: the sound popup and this screen are one player, and the transcript stays hidden until it's revealed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addInitScript(() => {
    const seen = window as unknown as { __audios: HTMLAudioElement[] };
    seen.__audios = [];
    const Real = window.Audio;
    window.Audio = function (src?: string) {
      const audio = new Real(src);
      seen.__audios.push(audio);
      return audio;
    } as unknown as typeof Audio;
  });
  const state = await setup(page, false, true);
  state.release();
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  const listen = player.getByRole("button", { name: "Écouter le document", exact: true });
  await expect(listen).toBeEnabled();
  const pill = page.locator("[data-sound]");
  await expect(pill, "a screen waiting to be played doesn't take the popup").toHaveCount(0);
  await listen.click();
  await expect(pill).toBeVisible();
  await page.locator("[data-sound-entry]:visible").click();
  const panel = page.locator('[data-shelf-panel="sound"]');
  await expect(panel.locator("[data-sound-title]")).toHaveText(listeningExercise.title);
  await expect(panel.locator("[data-sentence]"), "the text is what's being tested").toHaveCount(0);

  // The popup moves the screen.
  const slider = player.getByRole("slider", { name: "Position d’écoute" });
  const bar = panel.getByRole("slider", { name: /Position/ });
  const forward = panel.getByRole("button", { name: "Avancer de 10 secondes" });
  await forward.click();
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(8);
  await expect.poll(async () => Math.abs(Number(await slider.inputValue()) - Number(await bar.inputValue()))).toBeLessThan(1);
  const back = Number(await slider.inputValue());
  await panel.getByRole("button", { name: "Reculer de 10 secondes" }).click();
  await expect.poll(async () => Number(await slider.inputValue())).toBeLessThan(back - 5);

  // What the screen says it's playing at is what the file really plays at, from the first.
  const screenRate = recommendedListeningSpeed(listeningActivity.cefrLevel || "B1");
  expect(screenRate, "a speed other than the browser's default, or this proves nothing").not.toBe(1);
  const realRate = () => page.evaluate(() => (window as unknown as { __audios: HTMLAudioElement[] }).__audios.at(-1)?.playbackRate);
  expect(await realRate()).toBe(screenRate);
  // Speed from the popup is the screen's speed, saved where the screen keeps it.
  // One button goes through the speeds.
  const speed = panel.getByRole("button", { name: /^Vitesse : / });
  for (let press = 0; press < 6 && !/^Vitesse : 1,15/.test((await speed.getAttribute("aria-label")) ?? ""); press++) {
    const before = await speed.getAttribute("aria-label");
    await speed.click();
    await expect(speed).not.toHaveAttribute("aria-label", before!);
  }
  await expect.poll(realRate).toBe(1.15);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("frenchprep:listening:player-test") || "{}").speed)).toBe(1.15);

  // The screen moves the popup.
  await slider.press("Home");
  await expect.poll(async () => Number(await bar.inputValue())).toBeLessThan(2);

  // Its pause is the screen's pause.
  await panel.getByRole("button", { name: "Mettre en pause la lecture audio" }).click();
  await expect(player.getByRole("button", { name: "Continuer l’écoute", exact: true })).toBeVisible();

  // Revealed here, the sentence shows there too.
  await player.getByRole("button", { name: "Afficher la transcription", exact: true }).click();
  // A press on the page closes the row's window.
  await page.locator("[data-sound-entry]:visible").click();
  await expect(panel.locator("[data-sentence]")).toContainText(listeningExercise.turns[0].text.slice(0, 20));

  // Stop leaves the popup and the screen paused where it was.
  await panel.getByRole("button", { name: /Arrêter/ }).click();
  await expect(pill).toHaveCount(0);
});

test("transcript follows playback and paused waveform seeks inside its own scroll container", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await setup(page, false, true);
  state.release();
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  await expect(
    player.getByRole("button", { name: "Écouter le document", exact: true }),
  ).toBeEnabled();
  await player
    .getByRole("button", { name: "Afficher la transcription", exact: true })
    .click();
  const transcript = conversation(page);
  const slider = player.getByRole("slider", { name: "Position d’écoute" });
  await slider.scrollIntoViewIfNeeded();
  const pageTop = await page.evaluate(() => window.scrollY);
  const track = await slider.boundingBox();
  await slider.click({
    position: { x: track!.width * 0.84, y: track!.height / 2 },
  });
  await expect
    .poll(async () =>
      Number(
        await transcript
          .locator('[aria-current="true"]')
          .getAttribute("data-turn"),
      ),
    )
    .toBeGreaterThanOrEqual(9);
  await expect
    .poll(() => transcript.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(400);
  // The transcript scrolls smoothly, so it is past 400 px well before it arrives: wait for the
  // reply to settle inside the list.
  await expect
    .poll(() =>
      transcript.evaluate((element) => {
        const item = element.querySelector('[aria-current="true"]')!;
        const offset =
          item.getBoundingClientRect().top - element.getBoundingClientRect().top;
        return offset >= -1 && offset < 300;
      }),
    )
    .toBe(true);
  expect(await page.evaluate(() => window.scrollY)).toBe(pageTop);
  await slider.press("Home");
  await expect(transcript.locator('[data-turn="0"]')).toHaveAttribute(
    "aria-current",
    "true",
  );
  await expect
    .poll(() => transcript.evaluate((element) => element.scrollTop))
    .toBeLessThan(5);
  await player
    .getByRole("button", { name: "Écouter le document", exact: true })
    .click();
  await expect(transcript.locator('[data-turn="2"]')).toHaveAttribute(
    "aria-current",
    "true",
    { timeout: 7000 },
  );
  await expect
    .poll(() => transcript.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(100);
  await player.getByRole("button", { name: "Pause", exact: true }).click();
});

test("a loop repeats cached replies and its ends are set on the conversation", async ({ page }) => {
  const state = await setup(page);
  state.release();
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  await expect(player.getByRole("button", { name: "Écouter le document", exact: true })).toBeEnabled();
  await player.getByRole("button", { name: "Afficher la transcription", exact: true }).click();
  await (await menu(page)).getByRole("button", { name: "Boucler cet échange", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(player).toContainText(/Boucle · 0:00 – 0:0[12]/);
  await conversation(page).locator('[data-turn="0"]').getByRole("button", { name: "Fin de la boucle ici", exact: true }).click();
  await player.getByRole("button", { name: "Écouter le document", exact: true }).click();
  // Longer than the complete four-second recording: a one-reply loop must still play the first reply.
  await page.waitForTimeout(4600);
  await expect(player.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect(conversation(page).locator('[aria-current="true"]')).toHaveAttribute("data-turn", "0");
  expect(state.requests).toHaveLength(0);
  expect(state.assets).toBe(1);
  await (await menu(page)).getByRole("button", { name: "Désactiver la boucle", exact: true }).click();
  await expect(conversation(page).locator('[data-turn="2"]')).toHaveAttribute("aria-current", "true", { timeout: 6000 });
  await expect(conversation(page).locator("[data-turn]")).toHaveCount(4);
});

test("mission-specific ordering, classification and summary tasks save and resume with complete-answer gating", async ({
  page,
}, info) => {
  const state = await setup(page, false, false, true);
  state.release();
  await page.goto(url);
  const count = page.locator("[data-quiz-count]");
  const next = () => page.getByRole("button", { name: "Question suivante", exact: true }).click();
  // The path under the player goes to any question.
  await expect(page.locator("[data-quiz-path] button")).toHaveCount(7);
  await expect(count).toHaveText("Question 1 sur 7");
  for (const label of [/Le budget/, /Vingt euros/, /Choisir le cinéma du centre/, /Réserver les billets/, /Ils vérifient le budget et les horaires, choisissent le cinéma puis réservent/]) {
    await page.getByRole("radio", { name: label }).click();
    await next();
  }
  const ordering = page.locator('[data-format="order"]');
  await expect(ordering.getByRole("listitem")).toHaveCount(4);
  await ordering.getByRole("button", { name: "Descendre l’étape 1", exact: true }).click();
  await next();
  const sorting = page.locator('[data-format="classify"]');
  const statement = (text: string) => sorting.locator("[data-statement]").filter({ hasText: text });
  await statement("Ne pas dépasser vingt euros").getByRole("button", { name: "Obligation", exact: true }).click();
  await statement("Rentrer avant vingt-deux heures").getByRole("button", { name: "Obligation", exact: true }).click();
  // One still open: the main action leads to it, and says so.
  await page.locator('[data-quiz-primary]').click();
  await expect(page.locator("[data-quiz-note]")).toContainText("Il reste 1 question");
  await statement("Aller au cinéma du centre").getByRole("button", { name: "Recommandation", exact: true }).click();
  await expect(page.locator('[data-quiz-primary="finish"]')).toBeVisible();
  await expect.poll(() => Object.keys(state.attempt.responses).length).toBe(7);
  await page.screenshot({
    path: info.outputPath("listening-mission-tasks.png"),
    fullPage: true,
  });
  await page.reload();
  await expect(statement("Aller au cinéma du centre").getByRole("button", { name: "Recommandation", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-quiz-primary="finish"]')).toBeVisible();
});

test("a retained solo recording shows its character without initiating synthesis", async ({
  page,
}) => {
  const state = await setup(page, true);
  state.release();
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  await expect(
    player.getByRole("button", { name: "Écouter le document", exact: true }),
  ).toBeEnabled();
  await expect(player.locator('[data-speaker-id="lea"]')).toBeVisible();
  expect(state.requests).toHaveLength(0);
});

test("loop controls stay centered while cached playback is toggled", async ({
  page,
}) => {
  const state = await setup(page);
  state.release();
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  const play = player.getByRole("button", {
    name: "Écouter le document",
    exact: true,
  });
  await expect(play).toBeEnabled();
  const before = await play.boundingBox();
  await play.click();
  const pause = player.getByRole("button", { name: "Pause", exact: true });
  await expect(pause).toBeEnabled();
  const after = await pause.boundingBox();
  expect(
    Math.abs(before!.x + before!.width / 2 - (after!.x + after!.width / 2)),
  ).toBeLessThan(2);
  expect(state.requests).toHaveLength(0);
});

test("chronology steps move by button, keep their numbers, and save and come back", async ({
  page,
}, info) => {
  const state = await setup(page, false, false, true);
  state.release();
  await page.goto(url);
  const next = () => page.getByRole("button", { name: "Question suivante", exact: true }).click();
  await expect(page.locator("[data-quiz-count]")).toContainText("Question 1");
  for (let index = 0; index < 5; index++) await next();
  const task = page.locator('[data-format="order"]');
  const steps = task.locator("[data-step]");
  const ids = await steps.evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-step")));
  await task.getByRole("button", { name: "Descendre l’étape 1", exact: true }).click();
  await expect(steps.nth(0)).toHaveAttribute("data-step", ids[1]!);
  await expect(steps.nth(1)).toHaveAttribute("data-step", ids[0]!);
  await expect(task.locator('[draggable="true"]')).toHaveCount(0);
  await expect
    .poll(() => JSON.parse(state.attempt.responses.order || "{}").order?.[0])
    .toBe(ids[1]);
  await page.reload();
  await expect(steps.nth(0)).toHaveAttribute("data-step", ids[1]!);
  await task.screenshot({
    path: info.outputPath("chronology-fixed-slots.png"),
  });
});

test("recorded scene loops are optional, keep steady volume and persist explicit selection", async ({
  page,
}) => {
  const state = await setup(page);
  await page.route("**/api/listening-ambience", (route) =>
    route.fulfill({ json: { rain: "/audio/ambience/rain.wav" } }),
  );
  await page.route("**/audio/ambience/rain.wav", (route) =>
    route.fulfill({
      contentType: "audio/wav",
      body: listeningWav(Buffer.alloc(24000 * 2 * 8)),
    }),
  );
  await page.addInitScript(() => {
    const tracks: HTMLAudioElement[] = [];
    (
      window as unknown as { ambienceTracks: HTMLAudioElement[] }
    ).ambienceTracks = tracks;
    const OriginalAudio = window.Audio;
    window.Audio = class extends OriginalAudio {
      constructor(src?: string) {
        super(src);
        if (src?.includes("/audio/ambience/")) tracks.push(this);
      }
    };
  });
  state.release();
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  await expect((await menu(page)).getByRole("button", { name: "Activer le fond sonore", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  await player
    .getByRole("button", { name: "Écouter le document", exact: true })
    .click();
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { ambienceTracks: HTMLAudioElement[] })
          .ambienceTracks.length,
    ),
  ).toBe(0);
  const dialog = await sceneDialog(page);
  await expect(
    dialog.getByText("Aucune ambiance enregistrée", { exact: false }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Sous la pluie", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Fond immersif", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Écouter le décor sonore", exact: true })
    .click();
  const snapshot = () =>
    page.evaluate(() => {
      const tracks = (
        window as unknown as { ambienceTracks: HTMLAudioElement[] }
      ).ambienceTracks;
      const audio = tracks.at(-1)!;
      return { volume: audio.volume, loop: audio.loop, paused: audio.paused };
    });
  await expect
    .poll(snapshot)
    .toEqual({ volume: 0.55, loop: true, paused: false });
  await dialog
    .getByRole("button", { name: "Appliquer les réglages", exact: true })
    .click();
  expect(state.requests).toHaveLength(0);
  await page.reload();
  await expect((await menu(page)).getByRole("button", { name: "Couper le fond sonore", exact: true })).toBeEnabled();
  await page.keyboard.press("Escape");
  await player
    .getByRole("button", { name: /^(Écouter le document|Continuer l’écoute)$/ })
    .click();
  await expect
    .poll(snapshot)
    .toEqual({ volume: 0.55, loop: true, paused: false });
  await player.getByRole("button", { name: "Pause", exact: true }).click();
  await expect
    .poll(snapshot)
    .toEqual({ volume: 0.55, loop: true, paused: true });
});

test("four speakers keep individual avatars and remote-phone identity in a retained recording", async ({
  page,
}) => {
  const state = await setup(page, false, false, false, true);
  state.release();
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  await expect(
    player.getByRole("button", { name: "Écouter le document", exact: true }),
  ).toBeEnabled();
  await expect(player.locator("[data-speaker-id]")).toHaveCount(4);
  await expect(
    player.locator('[data-speaker-id="marc"] svg.lucide-phone'),
  ).toBeVisible();
  expect(state.requests).toHaveLength(0);
});

test("supplied busy ambience is preloaded and plays automatically for its scene, with all 27 choices available", async ({
  page,
}) => {
  const state = await setup(page);
  state.attempt.exercise.scene = {
    setting: "busycafe",
    description: "Une conversation dans un café animé",
  };
  await page.route("**/api/listening-ambience", (route) =>
    route.fulfill({ json: { busycafe: "/audio/ambience/busycafe.wav" } }),
  );
  await page.route("**/audio/ambience/busycafe.wav", (route) =>
    route.fulfill({
      contentType: "audio/wav",
      body: listeningWav(Buffer.alloc(24000 * 2 * 8)),
    }),
  );
  await page.addInitScript(() => {
    const tracks: HTMLAudioElement[] = [];
    (
      window as unknown as { ambienceTracks: HTMLAudioElement[] }
    ).ambienceTracks = tracks;
    const OriginalAudio = window.Audio;
    window.Audio = class extends OriginalAudio {
      constructor(src?: string) {
        super(src);
        if (src?.includes("/audio/ambience/")) tracks.push(this);
      }
    };
  });
  const trackState = () =>
    page.evaluate(() => {
      const track = (
        window as unknown as { ambienceTracks: HTMLAudioElement[] }
      ).ambienceTracks.at(-1);
      return track
        ? { loop: track.loop, paused: track.paused, volume: track.volume }
        : null;
    });
  state.release();
  await page.goto(url);
  const player = page.getByRole("region", { name: "Document sonore" });
  await expect((await menu(page)).getByRole("button", { name: "Couper le fond sonore", exact: true })).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect
    .poll(trackState)
    .toEqual({ loop: true, paused: true, volume: 0.49500000000000005 });
  await player
    .getByRole("button", { name: "Écouter le document", exact: true })
    .click();
  await expect
    .poll(trackState)
    .toEqual({ loop: true, paused: false, volume: 0.49500000000000005 });
  await player.getByRole("button", { name: "Pause", exact: true }).click();
  await expect
    .poll(trackState)
    .toEqual({ loop: true, paused: true, volume: 0.49500000000000005 });
  const dialog = await sceneDialog(page);
  await expect(
    dialog.getByRole("group", { name: "Décor sonore" }).getByRole("button"),
  ).toHaveCount(27);
  await expect(
    dialog.getByRole("button", { name: "Café animé", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog
    .getByRole("button", { name: "Sans fond sonore", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Appliquer les réglages", exact: true })
    .click();
  await page.reload();
  await expect((await menu(page)).getByRole("button", { name: "Activer le fond sonore", exact: true })).toBeEnabled();
});

test("an existing audio interpretation reports completed blocks without starting another generation", async ({
  page,
}) => {
  const state = await setup(page);
  state.release();
  let complete = false;
  await page.route(
    /\/api\/scheduled-activities\/audio\/versions(?:\?|$)/,
    (route) =>
      route.fulfill({
        json: {
          versions: [
            {
              id: "existing",
              attemptId: "player-test",
              provider: "standard",
              status: complete ? "ready" : "running",
              createdAt: "2026-10-22T06:00:00Z",
              stage: "Dialogue 2/3",
              completed: 1,
              total: 3,
              estimatedCredits: 0,
              voiceNames: {},
              cues: [],
              ...(complete
                ? {
                    audio: {
                      id: "mock",
                      url: "/api/scheduled-activities/audio/mock-wav",
                      duration: 4,
                      segments: listeningExercise.turns.map((turn, index) => ({
                        turnIndex: index,
                        speakerId: turn.speakerId,
                        start: index,
                        end: index + 1,
                      })),
                    },
                  }
                : {}),
            },
          ],
        },
      }),
  );
  await page.goto(url);
  await expect(
    page.getByRole("status").filter({ hasText: "Génération en cours…" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Studio audio", exact: true }).click();
  await page
    .getByRole("button", { name: "Enregistrements conservés", exact: true })
    .click();
  await expect(
    page.getByRole("progressbar", { name: "1 blocs audio préparés sur 3" }),
  ).toHaveAttribute("value", "1");
  expect(state.requests).toHaveLength(0);
  complete = true;
  await expect(
    page.getByRole("button", { name: "Écouter le document", exact: true }),
  ).toBeEnabled();
  expect(state.requests).toHaveLength(0);
});

test("activity preparation popup follows content checks and real audio progress on the same generation", async ({
  page,
}, info) => {
  const state = await setup(page);
  state.release();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let generationCalls = 0;
  let progressReads = 0;
  let current: Record<string, unknown> = {
    stage: "content",
    startedAt: Date.now(),
  };
  await page.route(/\/api\/scheduled-activities(?:\?|$)/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.searchParams.has("progress")) {
      progressReads++;
      return route.fulfill({ json: { preparation: current } });
    }
    if (
      request.method() === "POST" &&
      request.postDataJSON().action === "generate"
    ) {
      generationCalls++;
      await gate;
      return route.fulfill({ json: { attempt: state.attempt } });
    }
    return route.fallback();
  });
  await page.goto(url);
  await page
    .getByRole("button", { name: "Nouvelle pratique", exact: true })
    .click();
  const popup = page.getByRole("dialog", {
    name: "Préparation de votre activité",
    exact: true,
  });
  await expect(popup.getByRole("status")).toContainText(
    "Création de votre activité",
  );
  current = { stage: "checking", startedAt: Date.now() - 30000 };
  await expect(popup.getByRole("status")).toContainText(
    "Vérification des consignes et des réponses",
  );
  current = {
    stage: "audio",
    startedAt: Date.now() - 45000,
    audio: {
      stage: "synthesizing",
      completed: 3,
      total: 12,
      cachedTurns: 1,
      startedAt: Date.now() - 12000,
      speakerName: "Léa",
      engine: "qwen-1.7b",
      device: "gpu",
      deviceName: "NVIDIA GeForce RTX 5090",
    },
  };
  // During the audio stage the exercise itself is ready; the voices are still being made.
  await expect(popup.getByRole("status")).toContainText(
    "Exercice prêt · préparation des voix",
  );
  await expect(popup.getByRole("progressbar")).toHaveCount(0);
  await expect(popup.getByText("Prêt", { exact: true })).toBeVisible();
  await expect(popup.locator('li[data-complete="true"]')).toHaveCount(2);
  await popup.screenshot({
    path: info.outputPath("activity-preparation-audio-desktop.png"),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await popup.screenshot({
    path: info.outputPath("activity-preparation-audio-mobile.png"),
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  release();
  await expect(popup).toHaveCount(0);
  expect(generationCalls).toBe(1);
  expect(progressReads).toBeGreaterThan(1);
});
