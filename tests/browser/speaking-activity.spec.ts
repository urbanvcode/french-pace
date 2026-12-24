// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Locator, type Page } from "./fixtures";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";
import { db } from "../../src/lib/db";
import {
  speakingActivity,
  tcfSpeakingExercise,
  tefSpeakingExercise,
} from "../fixtures/speaking-activity";
import {
  checkedSpeakingProgress,
  chosenOption,
  emptySpeakingProgress,
  mergeSpeakingProgress,
  modelOptionIndex,
  scoreSpeakingExercise,
  type SpeakingExercise,
  type SpeakingProgress,
} from "../../src/lib/schedule/speaking-content";

const shots = ".tmp-ui/speaking-rebuild";

async function mockSpeaking(
  page: Page,
  {
    readyAudio = false,
    optionClips = false,
    built = false,
    finished = false,
    start = tcfSpeakingExercise,
  }: { readyAudio?: boolean; optionClips?: boolean; built?: boolean; finished?: boolean; start?: SpeakingExercise } = {},
) {
  const wave = Buffer.alloc(3244);
  wave.write("RIFF", 0);
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.write("WAVEfmt ", 8);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(16000, 24);
  wave.writeUInt32LE(32000, 28);
  wave.writeUInt16LE(2, 32);
  wave.writeUInt16LE(16, 34);
  wave.write("data", 36);
  wave.writeUInt32LE(3200, 40);
  let exercise = start;
  let progress = emptySpeakingProgress(exercise),
    revision = 0,
    completed = false;
  // 12.6: open with every moment settled (all four stages open), or finished (the Bilan).
  if (built || finished)
    progress = {
      ...progress,
      turns: exercise.turns.map((turn, index) => ({
        ...progress.turns[index],
        tried: [modelOptionIndex(turn)],
        revealed: true,
        spoken: true,
        ...(turn.keyPhrase2 ? { second: { tiles: [], tilesCorrect: false, tilesChecked: false, revealed: true } } : {}),
      })),
    };
  if (finished) completed = true;
  let created: Record<string, unknown> | null = null;
  let saves = 0,
    audioRequests = 0,
    evaluations = 0;
  // Mirrors the server: open moments hide fit, notes and the key phrase.
  function view() {
    return {
      id: "oral-attempt",
      requestId: "00000000-0000-4000-8000-000000000002",
      scheduleId: "oral-plan",
      activityId: speakingActivity.id,
      activity: { ...speakingActivity, speakingTask: exercise.task },
      status: completed ? "completed" : "in_progress",
      provider: "gemini",
      revision,
      responses: {},
      speakingProgress: progress,
      exercise: {
        ...exercise,
        turns: exercise.turns.map((turn, index) => {
          const answer = progress.turns[index];
          if (completed || chosenOption(turn, answer) !== null) return turn;
          const { keyPhrase, keyPhrase2, sayIt, ...rest } = turn;
          void keyPhrase;
          void keyPhrase2;
          void sayIt;
          return {
            ...rest,
            options: turn.options.map((option, position) =>
              answer.tried.includes(position)
                ? option
                : { french: option.french, english: option.english },
            ),
          };
        }),
      },
      feedback: completed ? scoreSpeakingExercise(exercise, progress) : null,
      helpUsed: false,
      error: null,
      createdAt: "2026-11-02T12:00:00Z",
      completedAt: null,
      writingPrompt: null,
      submissions: [],
    };
  }
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = function () {
      this.dispatchEvent(new Event("play"));
      const media = this;
      setTimeout(() => media.dispatchEvent(new Event("ended")), 500);
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {
      this.dispatchEvent(new Event("pause"));
    };
    HTMLMediaElement.prototype.load = function () {
      this.dispatchEvent(new Event("loadedmetadata"));
    };
  });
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
  await page.route("**/api/vocabulary/audio?**", (route) => {
    audioRequests++;
    return route.fulfill({ body: wave, contentType: "audio/wav" });
  });
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.fulfill({ json: { configured: false, remaining: 0, voices: [] } }),
  );
  let notesRequests = 0;
  const addedWords: string[] = [];
  await page.route("**/api/vocabulary/search", (route) => {
    addedWords.push(route.request().postDataJSON().query);
    return route.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/scheduled-activities/speaking-notes**", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { notes: null } });
    notesRequests++;
    return route.fulfill({
      json: {
        notes: {
          grammar: [
            {
              text: "Pourriez-vous",
              title: "Le conditionnel de politesse",
              explanation: "Pouvoir au conditionnel adoucit une demande.",
            },
            {
              text: "Combien coûte",
              title: "La question avec combien",
              explanation: "Combien + verbe pour demander un prix.",
            },
          ],
          vocabulary: [
            { french: "horaires", english: "timetable" },
            {
              french: "atelier",
              english: "workshop",
              definition: "Un cours pratique en petit groupe.",
            },
            { french: "renseignements", english: "information" },
            { french: "inscription", english: "registration" },
          ],
        },
      },
    });
  });
  let clipRequests = 0;
  await page.route("**/mock-speaking.wav", (route) => {
    clipRequests++;
    return route.fulfill({ body: wave, contentType: "audio/wav" });
  });
  // A version already generated with credits: partner and model lines in
  // script order, one second each.
  const ready = {
    id: "00000000-0000-4000-8000-000000000001",
    attemptId: "oral-attempt",
    provider: "elevenlabs",
    status: "ready",
    createdAt: "2026-11-03T12:00:00Z",
    stage: "Prêt",
    completed: 12,
    total: 12,
    estimatedCredits: 120,
    voiceNames: { partner: "Camille", you: "Marc" },
    cues: [],
    audio: {
      id: "cached-oral",
      url: "/mock-speaking.wav",
      duration: 12,
      segments: Array.from({ length: 12 }, (_, index) => ({
        turnIndex: index,
        speakerId: index % 2 ? "you" : "partner",
        start: index,
        end: index + 1,
      })),
    },
  };
  let optionClipRequests = 0;
  await page.route("**/mock-option.wav", (route) => {
    optionClipRequests++;
    return route.fulfill({ body: wave, contentType: "audio/wav" });
  });
  if (optionClips)
    // A version made with the premium voice holds every way of answering, traps included.
    (ready.audio as Record<string, unknown>).extras = Array.from(
      new Set(
        tcfSpeakingExercise.turns.flatMap((turn) =>
          turn.options.map((option) => option.french.trim()),
        ),
      ),
    ).map((text) => ({
      speakerId: "you",
      text,
      url: "/mock-option.wav",
      duration: 1,
    }));
  let recordedLines: string[] = [];
  let recordedConfirmed: unknown;
  await page.route("**/api/scheduled-activities/audio/versions**", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      if (body.action === "record-lines") {
        // Requests add up, as the server's extras do (ten lines at most per request).
        const lines = body.lines as { speakerId: string; text: string }[];
        expect(lines.length).toBeLessThanOrEqual(10);
        recordedLines = [...recordedLines, ...lines.map((line) => line.text)];
        recordedConfirmed = body.confirmedCredits;
        const extras = (ready.audio as { extras?: unknown[] }).extras || [];
        ready.audio = {
          ...ready.audio,
          extras: [
            ...extras,
            ...lines.map((line) => ({
              speakerId: line.speakerId,
              text: line.text,
              url: "/mock-speaking.wav",
              duration: 1,
            })),
          ],
        } as typeof ready.audio;
        return route.fulfill({ json: { version: ready } });
      }
    }
    return route.fulfill({ json: { versions: readyAudio ? [ready] : [] } });
  });
  await page.route("**/api/scheduled-activities/on-demand", (route) => {
    created = route.request().postDataJSON();
    expect(created?.skill).toBe("speaking");
    expect(created?.format).toBe("speaking");
    exercise =
      created?.speakingExam === "tef"
        ? tefSpeakingExercise
        : tcfSpeakingExercise;
    progress = emptySpeakingProgress(exercise);
    return route.fulfill({
      json: { scheduleId: "oral-plan", activityId: speakingActivity.id },
    });
  });
  await page.route(/\/api\/scheduled-activities(?:\?|$)/, (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      if (body.action === "save") {
        expect(body.revision).toBe(revision);
        progress = mergeSpeakingProgress(
          exercise,
          progress,
          checkedSpeakingProgress(exercise, body.responses as SpeakingProgress),
        );
        revision++;
        saves++;
        return route.fulfill({ json: { revision } });
      }
      if (body.action === "evaluate") {
        expect(body.provider).toBe("manual");
        evaluations++;
        completed = true;
      }
      return route.fulfill({ json: { attempt: view() } });
    }
    if (url.searchParams.has("attempt"))
      return route.fulfill({ json: { attempt: view() } });
    if (!url.searchParams.has("activity"))
      return route.fulfill({
        json: {
          tasks: [
            {
              scheduleId: "oral-plan",
              dateKey: "2026-11-02",
              activity: { ...speakingActivity, speakingTask: exercise.task },
            },
          ],
        },
      });
    return route.fulfill({
      json: {
        task: {
          scheduleId: "oral-plan",
          dateKey: "2026-11-02",
          activity: { ...speakingActivity, speakingTask: exercise.task },
        },
        resources: null,
        history: [],
        attempt: view(),
      },
    });
  });
  // The swapped role's record, and the model lines later steps ask for before « Apprendre » is done.
  let modelRequests = 0;
  await page.route("**/api/scheduled-activities/speaking-swap**", (route) =>
    route.fulfill({ json: { adaptation: null, progress: null } }),
  );
  await page.route("**/api/scheduled-activities/speaking-model**", (route) => {
    modelRequests++;
    return route.fulfill({
      json: {
        lines: exercise.turns.map((turn) => {
          const { french, english, parts } = turn.options[modelOptionIndex(turn)];
          return { french, english, ...(parts ? { parts } : {}) };
        }),
      },
    });
  });
  const forbidden: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/(speaking\/evaluate|audio\/transcribe)/.test(request.url()))
      forbidden.push(request.url());
  });
  return {
    state: () => ({
      created,
      progress,
      saves,
      audioRequests,
      evaluations,
      forbidden,
      modelRequests,
      notesRequests,
      addedWords,
      clipRequests,
      optionClipRequests,
      recordedLines,
      recordedConfirmed,
    }),
  };
}

async function theme(page: Page, value: "light" | "dark") {
  await page.addInitScript((value) => {
    localStorage.setItem(
      "frenchprep:appearance",
      JSON.stringify({ theme: value, accent: "green" }),
    );
    // The compact menu, for the room: since 12.20 a computer has no « Masquer la barre latérale »
    // (that button is the phone drawer's); the choice lives in Réglages and in this key.
    localStorage.setItem("frenchprep:sidebar-hidden", "true");
  }, value);
}

test.use({ actionTimeout: 8000 });
const PLAYER = "/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2";
const shop = (page: Page) => page.getByRole("region", { name: "Atelier d’expression orale" });
/** A stop of the path: its name says how far it is, « Répéter : à faire ». */
const step = (page: Page, name: string) =>
  shop(page).getByRole("list", { name: "Le déroulement de l’atelier" }).getByRole("button", { name: new RegExp(`^${name} : `) });
const press = (oral: Locator, name: string) => oral.getByRole("button", { name, exact: true }).last().click();
const model = (index: number, exercise = tcfSpeakingExercise) => exercise.turns[index].options[modelOptionIndex(exercise.turns[index])].french;
const waysOf = (oral: Locator) => oral.getByRole("radiogroup", { name: "Comment le dire ?" });
/** One way of saying it, by its text: the tile itself, not the marks inside it. */
const way = (oral: Locator, french: string) => waysOf(oral).locator(":is(button, [role=radio])").filter({ hasText: french }).first();

async function openOral(page: Page, options: Parameters<typeof mockSpeaking>[1] = {}, mode: "light" | "dark" = "light") {
  const mock = await mockSpeaking(page, options);
  await theme(page, mode);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(PLAYER);
  const oral = shop(page);
  await expect(oral).toBeVisible();
  await whenHydrated(step(page, "Mission"));
  return { mock, oral };
}

test.describe("the speaking activity", () => {
  test("mission, learn, repeat, play the scene, simulate, then the end", async ({ page }) => {
    test.setTimeout(100_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const { mock, oral } = await openOral(page);
    const turns = tcfSpeakingExercise.turns;
    // Exam-like: nothing to type.
    await expect(oral.getByRole("textbox")).toHaveCount(0);
    // The mission first: what you want, who you are, the voices.
    await expect(oral.getByRole("heading", { name: tcfSpeakingExercise.goal })).toBeVisible();
    await expect(oral.getByText(/TCF Canada · Tâche 2/)).toBeVisible();
    await expect(oral.getByRole("radio", { name: /Voix de l’app/ })).toHaveAttribute("aria-checked", "true");
    await press(oral, "Commencer");

    // Every way can be heard and translated before one is chosen.
    const trap = turns[0].options.findIndex((option) => !option.fits), right = modelOptionIndex(turns[0]);
    await waysOf(oral).getByRole("button", { name: /^En anglais/ }).nth(trap).click();
    await expect(waysOf(oral).getByText(turns[0].options[trap].english, { exact: true })).toBeVisible();
    await waysOf(oral).getByRole("button", { name: /^Écouter/ }).first().click();
    await expect.poll(() => mock.state().audioRequests).toBeGreaterThan(0);
    // The trap explains itself, then a natural way settles the moment.
    await way(oral, turns[0].options[trap].french).click();
    await expect(oral.getByText("C’était un piège")).toBeVisible();
    await expect(oral.getByText(/Vous changez de sujet/)).toBeVisible();
    await way(oral, turns[0].options[right].french).click();
    await expect(oral.getByText("Votre façon, bien dit")).toBeVisible();
    await expect(oral.getByText("Naturel aussi")).toBeVisible();

    // The expression from memory: its words in order, right as soon as the last one is in place.
    await press(oral, "Retenir l’expression");
    await expect(waysOf(oral)).toHaveCount(0);
    for (const word of turns[0].keyPhrase.tiles)
      await oral.getByRole("group", { name: "Mots disponibles" }).getByRole("button", { name: word, exact: true }).click();
    await expect(oral.getByText("Retrouvée")).toBeVisible();
    await expect.poll(() => mock.state().progress.turns[0].tilesCorrect).toBe(true);
    // Said three times, with less and less of the text.
    await press(oral, "Le dire");
    for (let round = 0; round < 3; round++) await press(oral, "Je l’ai dit");
    await expect.poll(() => mock.state().progress.turns[0].spoken).toBe(true);
    expect(mock.state().progress.turns[0].tried).toEqual([trap, right]);

    for (let index = 1; index < turns.length; index++) {
      await press(oral, "Moment suivant");
      await way(oral, model(index)).click();
      await press(oral, "Retenir l’expression");
      await press(oral, "Voir l’expression");
      await press(oral, "Le dire");
      for (let round = 0; round < 3; round++) await press(oral, "Je l’ai dit");
    }
    await press(oral, "Passer à la répétition");
    await expect.poll(() => mock.state().progress.stagesDone).toContain("build");
    await expect(step(page, "Apprendre")).toHaveAccessibleName(/terminé/);

    // The scene from memory, to its end.
    await step(page, "Jouer la scène").click();
    await press(oral, "Commencer");
    for (let index = 0; index < turns.length; index++) {
      await press(oral, "C’est dit, comparer");
      await expect(oral.getByText(/^Votre réplique/).first()).toBeVisible();
      const reply = oral.getByRole("button", { name: /^Camille (relance|objecte|demande une précision)/ });
      if (await reply.count()) {
        await reply.click();
        await press(oral, "Voir une réponse");
      }
      await press(oral, index + 1 < turns.length ? "Moment suivant" : "Terminer la scène");
    }
    await expect.poll(() => mock.state().progress.stagesDone).toContain("roleplay");

    // Simulate: the review is yours alone, then the activity ends without AI.
    await step(page, "Simuler").click();
    await press(oral, "Commencer la préparation");
    await press(oral, "Je suis prêt");
    await press(oral, "J’ai terminé");
    await oral.getByRole("button", { name: tcfSpeakingExercise.checklist[0] }).click();
    await expect.poll(() => mock.state().progress.selfChecks[0]).toBe(true);
    await press(oral, "Terminer l’activité");
    await expect(oral.getByRole("heading", { name: "Votre activité est finie" })).toBeVisible();
    await expect(oral.getByText("moments trouvés du premier coup")).toBeVisible();
    // Expressions shown rather than rebuilt are offered for the vocabulary.
    const review = oral.getByRole("region", { name: "Expressions à revoir" });
    await expect(review.getByRole("button", { name: /^Ajouter à mon vocabulaire/ })).toHaveCount(turns.length - 1);
    await expect(step(page, "Bilan")).toBeVisible();
    expect(mock.state().evaluations).toBe(1);
    expect(mock.state().forbidden).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("every step opens from the start, and the end says what is left to prepare", async ({ page }) => {
    const { mock, oral } = await openOral(page);
    // Nothing is asked of the server until a later step needs the model lines.
    expect(mock.state().modelRequests).toBe(0);
    await step(page, "Répéter").click();
    await expect(oral.getByText(model(0)).first()).toBeVisible();
    expect(mock.state().modelRequests).toBe(1);
    await step(page, "Simuler").click();
    await press(oral, "Commencer la préparation");
    await press(oral, "Je suis prêt");
    await press(oral, "J’ai terminé");
    await expect(oral.getByText(`${tcfSpeakingExercise.turns.length} répliques restent à préparer avant de terminer`)).toBeVisible();
    await expect(oral.getByRole("button", { name: "Terminer l’activité" })).toHaveCount(0);
    await oral.locator("footer, [class*=foot]").getByRole("button", { name: "Apprendre", exact: true }).last().click();
    await expect(waysOf(oral)).toBeVisible();
    expect(mock.state().evaluations).toBe(0);
  });

  test("help: expressions, rescue lines, grammar and vocabulary, each marked in the scene", async ({ page }) => {
    const { mock, oral } = await openOral(page, { built: true });
    await step(page, "Répéter").click();
    const help = (name: string) => oral.getByRole("navigation", { name: "La scène et les aides" }).getByRole("button", { name, exact: true }).click();
    await help("Expressions");
    const marker = oral.getByRole("switch", { name: "Marquer dans l’activité" });
    await expect(marker).toHaveAttribute("aria-checked", "true");
    await marker.click();
    await expect(marker).toHaveAttribute("aria-checked", "false");
    await help("Secours");
    await expect(oral.getByText("Pour revenir à ce que je disais, …")).toBeVisible();
    await help("Grammaire");
    await press(oral, "Analyser l’activité");
    await expect(oral.getByText("Le conditionnel de politesse")).toBeVisible();
    await help("Vocabulaire");
    await oral.getByRole("button", { name: "Ajouter à mon vocabulaire : atelier", exact: true }).click();
    await expect(oral.getByRole("button", { name: "Ajouté au vocabulaire" })).toBeVisible();
    expect(mock.state().addedWords).toEqual(["atelier"]);
    // One analysis gives both, each with its own mark.
    expect(mock.state().notesRequests).toBe(1);
    await expect(oral.locator("mark.grammar-highlight").first()).toBeVisible();
    await expect(oral.locator("mark.keyword-highlight").first()).toBeVisible();
    await oral.getByRole("switch", { name: "Marquer dans l’activité" }).click();
    await expect(oral.locator("mark.keyword-highlight")).toHaveCount(0);
  });

  test("the look is chosen once: in the mission, in a step, or in Réglages", async ({ page }) => {
    const { oral } = await openOral(page, { built: true });
    await oral.getByRole("button", { name: "Affichage" }).click();
    await page.getByRole("radiogroup", { name: "L’affichage de Répéter" }).getByRole("radio", { name: /Deux côtés/ }).click();
    await page.keyboard.press("Escape");
    await step(page, "Répéter").click();
    await expect(oral.getByRole("region", { name: "Scène" })).toBeVisible();
    await step(page, "Apprendre").click();
    await expect(oral.getByRole("region", { name: "Apprendre" })).toBeVisible();
    await page.goto("/settings?tab=appearance");
    const setting = page.locator("[data-speaking-look-setting]");
    await expect(setting.getByRole("tablist", { name: "Répéter" }).getByRole("tab", { name: "Deux côtés" })).toHaveAttribute("aria-selected", "true");
    await setting.getByRole("tablist", { name: "Apprendre" }).getByRole("tab", { name: "Deux côtés" }).click();
    await page.goto(PLAYER);
    await whenHydrated(step(page, "Mission"));
    await step(page, "Apprendre").click();
    await expect(shop(page).getByRole("region", { name: "Scène" })).toBeVisible();
  });
});

test.describe("the voices", () => {
  const premium = async (oral: Locator) => { await oral.getByRole("radio", { name: /Voix premium/ }).click(); };

  test("a dialogue's line can't seek, says why, and its speed follows the screen's", async ({ page }) => {
    const { oral } = await openOral(page, { readyAudio: true });
    await premium(oral);
    await press(oral, "Commencer");
    await oral.getByRole("button", { name: `Écouter : ${tcfSpeakingExercise.turns[0].partnerFrench!.slice(0, 60)}`, exact: true }).first().click();
    // A recorded line lasts a second here, so all of it is read in one go, while it plays.
    const seen = await page.evaluate(
      () =>
        new Promise<Record<string, unknown>>((resolve, reject) => {
          const started = performance.now();
          const look = () => {
            if (performance.now() - started > 8000) return reject(new Error("no sound popup"));
            const entry = document.querySelector<HTMLElement>("[data-sound-entry]");
            const panel = document.querySelector("[data-window=sound] [role=dialog]");
            if (entry && !panel) entry.click();
            const speed = panel?.querySelector<HTMLButtonElement>("[data-sound-speed]");
            if (!panel || !speed) return requestAnimationFrame(look);
            const facts = {
              title: panel.querySelector("[data-sound-title]")?.textContent,
              reason: panel.querySelector("[data-sound-reason]")?.textContent,
              seekOff: panel.querySelector<HTMLInputElement>("input[type=range]")?.disabled,
              forwardOff: panel.querySelector("[aria-label='Avancer de 10 secondes']")?.getAttribute("aria-disabled"),
              speedOff: speed.getAttribute("aria-disabled"),
            };
            const before = speed.textContent;
            speed.click();
            // The window hears the new rate from the element, a moment later.
            const pressedAt = performance.now();
            const settled = () => {
              if (speed.textContent !== before || performance.now() - pressedAt > 3000)
                resolve({ ...facts, changed: speed.textContent !== before });
              else requestAnimationFrame(settled);
            };
            settled();
          };
          look();
        }),
    );
    expect(seen.title).toBe(tcfSpeakingExercise.title);
    expect(seen.reason).toContain("réplique par réplique");
    expect(seen.seekOff).toBe(true);
    expect(seen.forwardOff).toBe("true");
    expect(seen.speedOff).toBeNull();
    expect(seen.changed).toBe(true);
  });

  test("the chosen version speaks the scene, and a way it lacks is recorded only at its confirmed cost", async ({ page }) => {
    const { mock, oral } = await openOral(page, { readyAudio: true });
    await premium(oral);
    // The version is downloaded once to measure the pauses between voices.
    await expect.poll(() => mock.state().clipRequests).toBeGreaterThan(0);
    await page.waitForTimeout(300);
    const decoded = mock.state().clipRequests, turn = tcfSpeakingExercise.turns[0];
    await press(oral, "Commencer");
    // This version holds no ways of answering: they stay on the app voice.
    await waysOf(oral).getByRole("button", { name: /^Écouter/ }).first().click();
    await expect.poll(() => mock.state().audioRequests).toBeGreaterThan(0);
    expect(mock.state().clipRequests).toBe(decoded);
    await oral.getByRole("button", { name: `Écouter : ${turn.partnerFrench!.slice(0, 60)}`, exact: true }).first().click();
    await expect.poll(() => mock.state().clipRequests).toBeGreaterThan(decoded);
    const variant = turn.options.findIndex((option, index) => option.fits && index !== modelOptionIndex(turn));
    await way(oral, turn.options[variant].french).click();
    await expect(oral.getByText("Votre façon, bien dit")).toBeVisible();
    await step(page, "Mission").click();
    await oral.getByRole("button", { name: /^Vos versions/ }).click();
    const offer = oral.getByRole("button", { name: /^Les enregistrer/ }), ask = page.getByRole("alertdialog"), characters = turn.options[variant].french.length;
    await offer.click();
    await expect(ask).toContainText(`environ ${characters} crédits`);
    await ask.getByRole("button", { name: "Pas maintenant" }).click();
    expect(mock.state().recordedLines).toEqual([]);
    await offer.click();
    await ask.getByRole("button", { name: "Utiliser les crédits" }).click();
    await expect(offer).toHaveCount(0);
    expect(mock.state().recordedLines).toEqual([turn.options[variant].french]);
    expect(mock.state().recordedConfirmed).toBe(characters);
  });

  test("every way of answering, traps included, has the premium voice when the version holds it", async ({ page }) => {
    const { mock, oral } = await openOral(page, { readyAudio: true, optionClips: true });
    await premium(oral);
    await expect.poll(() => mock.state().clipRequests).toBeGreaterThan(0);
    await press(oral, "Commencer");
    const trap = tcfSpeakingExercise.turns[0].options.findIndex((option) => !option.fits);
    for (const position of [...new Set([trap, modelOptionIndex(tcfSpeakingExercise.turns[0])])]) {
      const before = mock.state().optionClipRequests;
      await waysOf(oral).getByRole("button", { name: /^Écouter/ }).first().waitFor();
      await waysOf(oral).getByRole("listitem").nth(position).getByRole("button", { name: /^Écouter/ }).click();
      await expect.poll(() => mock.state().optionClipRequests, { message: `option ${position + 1}` }).toBeGreaterThan(before);
      await page.waitForTimeout(700);
    }
    // The app voice was never asked for an option.
    expect(mock.state().audioRequests).toBe(0);
  });
});

/* « Mon rôle »: Apprendre, Répéter and Jouer la scène follow the partner's side, with its own progress;
 * lines only without AI, then « Adapter avec l'IA » once. Simuler keeps the exam's role. */
test.describe("the other role", () => {
  const turns = tcfSpeakingExercise.turns;
  const partnerLines = turns.map((turn) => turn.partnerFrench!);
  const modelLine = (index: number) => turns[index].options[modelOptionIndex(turns[index])].french;
  const adaptation = {
    role: "Vous êtes Camille, à l’accueil de l’association.",
    goal: "Renseigner la personne qui appelle sur l’atelier.",
    activityMission: "Répondre aux questions sur l’atelier de cuisine.",
    turns: partnerLines.map((line, index) => {
      const key = line.split(" ").slice(0, 3);
      return {
        intent: `Répondre ${index + 1}`,
        cueEnglish: "Answer the caller politely.",
        options: [
          { french: line, english: "As written.", fits: true, note: "Simple et direct." },
          { french: `Alors, ${line.charAt(0).toLocaleLowerCase("fr")}${line.slice(1)}`, english: "So…", fits: true, note: "Plus familier." },
          { french: "Je ne travaille pas ici.", english: "I don’t work here.", fits: false, note: "Vous refusez d’aider." },
        ],
        keyPhrase: { french: key.join(" "), english: "Key", tiles: key, distractors: ["xylophone", "zèbre"] },
        sayIt: "Souriez en le disant.",
        ...(index === 0
          ? { followUp: { french: "Et c’est loin ?", english: "Is it far?", answerFrench: "Non, c’est tout près.", answerEnglish: "No, it’s close." } }
          : {}),
      };
    }),
    phraseBank: Array.from({ length: 6 }, (_, index) => ({ french: `Bienvenue ${index + 1}`, english: `Welcome ${index + 1}`, use: "Pour accueillir." })),
  };

  test("learn, repeat and play from the partner's side, adapted once, its progress apart", async ({ page }) => {
    test.setTimeout(100_000);
    let saves: { turns: { tried: number[]; spoken: boolean }[]; stagesDone: string[] }[] = [], adaptCalls = 0;
    const { mock, oral } = await openOral(page, { built: true, readyAudio: true });
    await page.route("**/api/scheduled-activities/speaking-swap**", (route) => {
      if (route.request().method() === "GET") return route.fulfill({ json: { adaptation: null, progress: null } });
      const body = route.request().postDataJSON();
      if (body.action === "adapt") { adaptCalls++; return route.fulfill({ json: { adaptation } }); }
      saves = [...saves, body.progress];
      return route.fulfill({ json: { progress: body.progress } });
    });
    await step(page, "Simuler").click();
    await expect(oral.getByRole("button", { name: /^Changer de rôle/ })).toHaveCount(0);
    await step(page, "Apprendre").click();
    const before = mock.state().saves;
    await oral.getByRole("button", { name: /^Changer de rôle/ }).click();
    // Lines as written, nothing to choose: you open with Camille's first line.
    await expect(oral.getByRole("heading", { name: /Dites la réplique de Camille/ })).toBeVisible();
    await expect(oral.getByText(partnerLines[0]).first()).toBeVisible();
    await expect(waysOf(oral)).toHaveCount(0);
    await press(oral, "Je l’ai dit");
    await expect.poll(() => saves.at(-1)?.turns[0].spoken).toBe(true);

    // The scene: each of your lines, then your usual last line closes it.
    await step(page, "Jouer la scène").click();
    await press(oral, "Commencer");
    for (let index = 0; index < turns.length; index++) {
      await press(oral, "C’est dit, comparer");
      await expect(oral.getByText(partnerLines[index]).first()).toBeVisible();
      if (index === turns.length - 1) await expect(oral.getByText(modelLine(index)).first()).toBeVisible();
      await press(oral, index + 1 < turns.length ? "Moment suivant" : "Terminer la scène");
    }
    await expect.poll(() => saves.at(-1)?.stagesDone).toContain("roleplay");

    await step(page, "Mission").click();
    await press(oral, "Adapter avec l’IA");
    await expect(oral.getByText(adaptation.goal)).toBeVisible();
    expect(adaptCalls).toBe(1);
    await step(page, "Apprendre").click();
    await way(oral, "Je ne travaille pas ici.").click();
    await expect(oral.getByText("C’était un piège")).toBeVisible();
    await way(oral, adaptation.turns[0].options[1].french).click();
    await expect.poll(() => saves.at(-1)?.turns[0].tried).toEqual([2, 1]);
    // None of this touched your own role.
    expect(mock.state().saves).toBe(before);

    // Adapted lines have no premium voice yet: offered at their cost.
    await step(page, "Mission").click();
    await oral.getByRole("radio", { name: /Voix premium/ }).click();
    await oral.getByRole("button", { name: /^Vos versions/ }).click();
    const credits = [...new Set(adaptation.turns.flatMap((turn) => turn.options.slice(1).map((option) => option.french)))].reduce((sum, text) => sum + text.length, 0);
    await expect(oral.getByRole("button", { name: /^Les enregistrer/ })).toContainText(`${credits} crédits`);

    // Remembered for this activity, then given back.
    await page.reload();
    await whenHydrated(step(page, "Mission"));
    await expect(oral.getByRole("radio", { name: /^Camille/ })).toHaveAttribute("aria-checked", "true");
    await oral.getByRole("radio", { name: /^Vous/ }).click();
    await expect(oral.getByRole("heading", { name: tcfSpeakingExercise.goal })).toBeVisible();
  });
});

/* A long task develops each moment: its labelled steps, a second expression, sentences to repeat one at
 * a time, and a partner who cuts in. */
test.describe("a developed moment", () => {
  const first = tcfSpeakingExercise.turns[0];
  const at = modelOptionIndex(first);
  const parts = [
    { role: "Réponse" as const, french: "Bonjour, merci pour ces informations sur l’atelier de cuisine du samedi." },
    { role: "Idée" as const, french: `${first.keyPhrase.french} Je travaille le matin et je voudrais savoir si je peux venir l’après-midi.` },
    { role: "Proposition" as const, french: "Si c’est possible, je voudrais aussi connaître le prix de l’atelier pour deux personnes." },
  ];
  const line = parts.map((part) => part.french).join(" ");
  const second = "connaître le prix de l’atelier";
  const interruption = {
    kind: "interrupt" as const,
    french: "Excusez-moi, vous travaillez le matin : tous les jours ?",
    english: "Sorry, you work mornings: every day?",
    answerFrench: "Oui, du lundi au vendredi.",
    answerEnglish: "Yes, Monday to Friday.",
    recoveryFrench: "Pour revenir à ma question, je voulais connaître le prix.",
    recoveryEnglish: "To get back to my question, I wanted to know the price.",
  };
  const developed: SpeakingExercise = {
    ...tcfSpeakingExercise,
    turns: tcfSpeakingExercise.turns.map((turn, index) =>
      index === 0
        ? {
            ...turn,
            options: turn.options.map((option, position) => (position === at ? { ...option, french: line, parts } : option)),
            keyPhrase2: { french: second, english: "find out the price of the workshop", tiles: second.split(" "), distractors: ["horaire", "coût"] },
            followUp: interruption,
          }
        : turn,
    ),
  };

  test("both expressions are asked for, and the steps of the line are named", async ({ page }) => {
    const { mock, oral } = await openOral(page, { start: developed });
    await press(oral, "Commencer");
    await way(oral, parts[2].french).click();
    await expect(oral.getByText("Proposition", { exact: true })).toBeVisible();
    await press(oral, "Retenir l’expression");
    await press(oral, "Voir l’expression");
    await press(oral, "L’expression suivante");
    for (const word of second.split(" ")) await oral.getByRole("group", { name: "Mots disponibles" }).getByRole("button", { name: word, exact: true }).click();
    await expect(oral.getByText("Retrouvée")).toBeVisible();
    await expect.poll(() => mock.state().progress.turns[0].second?.tilesCorrect).toBe(true);
  });

  test("Répéter takes the long line a sentence at a time, then whole", async ({ page }) => {
    test.setTimeout(90_000);
    const { oral } = await openOral(page, { start: developed, built: true });
    await step(page, "Répéter").click();
    await oral.getByRole("button", { name: "Avec modèle" }).click();
    await oral.getByRole("button", { name: "Vous : reprendre ici" }).first().click();
    const said = oral.getByRole("button", { name: /C’est dit/ });
    // Three sentences, then the whole line: four times yours before Camille goes on.
    for (let time = 0; time < 4; time++) {
      await expect(said).toBeVisible({ timeout: 15_000 });
      await said.click();
      await page.waitForTimeout(150);
    }
    await expect(oral.getByText(/^3 sur 12/)).toBeVisible({ timeout: 10_000 });
  });

  test("Jouer la scène: the partner cuts in halfway, then you take back your point", async ({ page }) => {
    test.setTimeout(90_000);
    await page.clock.install();
    const { oral } = await openOral(page, { start: developed, built: true });
    await step(page, "Jouer la scène").click();
    await press(oral, "Commencer");
    for (let second = 0; second < 60 && !(await oral.getByText(interruption.french).count()); second++) await page.clock.runFor(1_000);
    await expect(oral.getByText(interruption.french).first()).toBeVisible();
    await page.clock.runFor(1_500);
    await press(oral, "J’ai répondu, je reprends");
    await expect(oral.getByText(interruption.recoveryFrench).first()).toBeVisible();
    await press(oral, "C’est dit, comparer");
    await expect(oral.getByText("Une réponse à l’interruption").first()).toBeVisible();
    // It already happened: no second pressure after the moment.
    await expect(oral.getByRole("button", { name: "Moment suivant", exact: true }).last()).toBeEnabled();
  });

  test("Simuler: the partner cuts in while the clock keeps running", async ({ page }) => {
    test.setTimeout(90_000);
    // The two minutes of preparation and the speaking clock run on a test clock.
    await page.clock.install();
    const { oral } = await openOral(page, { start: developed, built: true });
    await step(page, "Simuler").click();
    await expect(oral.getByRole("button", { name: "Avec imprévus" })).toBeEnabled();
    await press(oral, "Commencer la préparation");
    await press(oral, "Je suis prêt");
    // The first moment's interruption falls about 19 s into the 3:30.
    for (let second = 0; second < 25; second++) await page.clock.runFor(1_000);
    await expect(oral.getByText(interruption.french).first()).toBeVisible();
    await expect(oral.getByText(/3:0\d/).first()).toBeVisible();
  });
});

test.describe("creating a speaking activity", () => {
  test("Nouvelle pratique offers speaking on the same row and creates it", async ({
    page,
  }) => {
    const mock = await mockSpeaking(page);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/flashcards?tab=activities");
    await page
      .getByRole("button", {
        name: "Créer une activité pour aujourd’hui",
        exact: true,
      })
      .first()
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Une activité pour aujourd’hui",
    });
    await dialog.getByRole("button", { name: "Parole", exact: true }).click();
    await dialog.getByRole("button", { name: "TCF Canada", exact: true }).click();
    await dialog
      .getByRole("button", { name: /^Tâche 2 · Exercice en interaction/ })
      .click();
    await page.screenshot({ path: `${shots}/custom-dialog.png` });
    await dialog
      .getByRole("button", { name: "Créer et commencer", exact: true })
      .click();
    await expect(
      page.getByRole("region", { name: "Atelier d’expression orale" }),
    ).toBeVisible();
    expect(mock.state().created?.speakingExam).toBe("tcf");
    expect(mock.state().created?.speakingTask).toBe("task2");
  });

  for (const mode of ["light", "dark"] as const)
    test(`Expression orale home shows the three modes in ${mode}`, async ({
      page,
    }) => {
      await mockSpeaking(page);
      await theme(page, mode);
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto("/speaking");
      await page.mouse.move(1300, 200);
      await expect(
        page.getByRole("link", { name: /Préparer ce que je dis/ }),
      ).toBeVisible();
      // Let the sidebar finish sliding away.
      await page.waitForTimeout(700);
      await page.screenshot({
        fullPage: true,
        path: `${shots}/speaking-home-${mode}.png`,
      });
    });

  for (const mode of ["light", "dark"] as const)
    test(`Expression orale prepare page follows the planner in ${mode}`, async ({
      page,
    }) => {
      const mock = await mockSpeaking(page);
      await theme(page, mode);
      await page.setViewportSize({ width: 1440, height: 1000 });
      const schedule = await db.studySchedule.create({
        data: {
          title: "Parcours TEF oral",
          track: "exam",
          examType: "tef",
          currentLevel: "B1",
          targetLevel: "B2",
          planMode: "pace",
          hoursPerDay: 1,
          startDate: "2026-11-02",
          endDate: "2026-11-02",
          profileJson: "{}",
          summaryJson: "{}",
        },
      });
      try {
        await page.goto("/speaking?mode=script");
        await expect(
          page.getByRole("heading", { name: "Préparer ce que je dis." }),
        ).toBeVisible();
        await expect(
          page.getByRole("tab", { name: "TEF Canada", exact: true }),
        ).toHaveAttribute("aria-selected", "true");
        await page
          .getByRole("button", { name: /^Section B · Présenter et convaincre/ })
          .click();
        await page.screenshot({
          fullPage: true,
          path: `${shots}/prepare-page-${mode}.png`,
        });
        await page
          .getByRole("button", { name: "Préparer mon atelier", exact: true })
          .click();
        await expect(
          page.getByRole("region", { name: "Atelier d’expression orale" }),
        ).toBeVisible();
        expect(mock.state().created?.speakingExam).toBe("tef");
        expect(mock.state().created?.speakingTask).toBe("sectionB");
      } finally {
        await db.studySchedule.delete({ where: { id: schedule.id } });
      }
    });
});

/* The speaking screens on the design language: conformance in light and dark, contrast at 4.5, no
 * sideways scroll on a computer, and reduced motion. */
test.describe("the speaking screens on the design language", () => {
  const ORAL = '[aria-label="Atelier d’expression orale"]';
  const screens: Array<{ name: string; url: string; scope: string[]; mock: { built?: boolean } }> = [
    { name: "landing", url: "/speaking", scope: ['[data-page="speaking-landing"]'], mock: {} },
    { name: "script mode", url: "/speaking?mode=script", scope: ['[data-page="speaking-script"]'], mock: {} },
    { name: "activity", url: PLAYER, scope: [ORAL], mock: { built: true } },
  ];

  async function show(page: Page, url: string, mode: "light" | "dark", width = 1440, mock = {}) {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await mockSpeaking(page, mock);
    await theme(page, mode);
    await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
    await page.goto(url);
    await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
    await page.addStyleTag({ content: "[data-tutor-launcher], nextjs-portal { display: none !important; }" });
    await page.mouse.move(0, 0);
    await page.waitForTimeout(1400);
    return errors;
  }

  for (const mode of ["light", "dark"] as const) {
    test(`landing and script mode hold the design language in ${mode}`, async ({ page }) => {
      const errors = await show(page, "/speaking", mode);
      await expect(page.getByRole("heading", { name: "Parler, dialoguer, progresser." })).toBeVisible();
      await expectConformance(page, screens[0].scope, [
        { name: "at rest" },
        { name: "a way to practise hovered", open: (p) => p.getByRole("link", { name: /Conversation libre/ }).hover() },
      ]);
      await page.goto("/speaking?mode=script");
      await page.waitForTimeout(1200);
      await expectConformance(page, screens[1].scope, [
        { name: "at rest" },
        { name: "TEF chosen", open: (p) => p.getByRole("tab", { name: "TEF Canada", exact: true }).click() },
        { name: "another task chosen", open: (p) => p.getByRole("button", { name: /^Section B/ }).click() },
        { name: "a theme typed", open: (p) => p.getByLabel("Un thème (facultatif)").fill("Un club de sport") },
      ]);
      expect(errors).toEqual([]);
    });

    test(`every step holds the design language, readable, in ${mode}`, async ({ page }) => {
      test.setTimeout(100_000);
      const errors = await show(page, PLAYER, mode, 1440, { built: true });
      const names = ["Apprendre", "Répéter", "Jouer la scène", "Simuler"];
      await expectConformance(page, [ORAL], [{ name: "Mission" }, ...names.map((name) => ({ name, open: (p: Page) => step(p, name).click() }))]);
      const low: string[] = [];
      for (const name of ["Mission", ...names]) {
        await step(page, name).click();
        await page.mouse.move(0, 0);
        await page.waitForTimeout(700);
        for (const reading of await measureTextContrast(page, [ORAL])) if (reading.ratio < reading.needs) low.push(`${name}: « ${reading.text} » ${reading.ratio}`);
        await page.screenshot({ path: `${shots}/${mode}-${name}.png`, fullPage: true });
      }
      expect(low).toEqual([]);
      expect(errors).toEqual([]);
    });
    test(`the end in ${mode}`, async ({ page }) => {
      await show(page, PLAYER, mode, 1440, { finished: true });
      await expect(page.getByText("moments trouvés du premier coup")).toBeVisible();
      await expectConformance(page, [ORAL], [{ name: "Bilan" }]);
      expect((await measureTextContrast(page, [ORAL])).filter((one) => one.ratio < one.needs).map((one) => `${one.text} ${one.ratio}`)).toEqual([]);
    });
  }

  for (const width of [1440, 1024])
    test(`${width}: no sideways scroll on the three screens`, async ({ page }) => {
      for (const screen of screens) {
        await show(page, screen.url, "light", width, screen.mock);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), screen.name).toBeLessThanOrEqual(0);
      }
    });

  test("reduced motion: the screens look finished", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const screen of screens) {
      await show(page, screen.url, "light", 1440, screen.mock);
      const faded = await page
        .locator(screen.scope[0])
        .evaluate(
          (root) =>
            [...root.querySelectorAll(".motion-enter, .motion-unfold")].filter(
              (el) => Number(getComputedStyle(el).opacity) < 1,
            ).length,
        );
      expect(faded, screen.name).toBe(0);
    }
  });
});

