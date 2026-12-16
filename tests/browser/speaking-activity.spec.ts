// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";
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

test.describe("speaking workshop in Épuré", () => {
  test.use({ readingStyle: "focus" });

  for (const mode of ["light", "dark"] as const)
    test(`learn, repeat, play the scene and simulate in ${mode}`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const mock = await mockSpeaking(page);
      await theme(page, mode);
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(
        "/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2",
      );
      await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
      const oral = page.getByRole("region", {
        name: "Atelier d’expression orale",
      });
      await expect(oral).toBeVisible();
      await expect(oral.getByRole("textbox")).toHaveCount(0);
      await expect(oral.getByRole("checkbox")).toHaveCount(0);
      await expect(oral.locator("select")).toHaveCount(0);
      const ways = oral.getByRole("group", { name: "Comment le dire ?" });

      // Locked steps say why; useful expressions open beside the moment.
      await expect(
        oral.getByRole("button", { name: "2 Répéter", exact: true }),
      ).toBeDisabled();
      await expect(oral.getByText(/s’ouvrent quand/)).toContainText("0/");
      await expect(
        oral.getByRole("button", { name: "Studio audio", exact: true }),
      ).toHaveCount(0);
      // ElevenLabs is optional but always reachable for the conversation.
      await oral
        .getByRole("button", {
          name: "Voix premium pour la conversation et les choix",
          exact: true,
        })
        .click();
      await expect(
        oral.getByRole("button", { name: "Studio audio", exact: true }),
      ).toBeVisible();
      await oral
        .getByRole("button", {
          name: "Voix de l’application (gratuite)",
          exact: true,
        })
        .click();
      await expect(
        oral.getByRole("button", {
          name: "Voix de l’application (gratuite)",
          exact: true,
        }),
      ).toHaveAttribute("aria-pressed", "true");
      // Mission and expressions share one card with tabs.
      await expect(
        oral.getByRole("button", { name: "Votre mission", exact: true }),
      ).toHaveAttribute("aria-expanded", "true");
      await expect(oral.getByText("Votre objectif", { exact: true })).toBeVisible();
      await oral
        .getByRole("complementary", { name: "Repères de la scène" })
        .screenshot({ path: `${shots}/rail-mission-${mode}.png` });
      await oral.getByRole("button", { name: "Expressions de la scène", exact: true }).click();
      await oral
        .getByRole("complementary", { name: "Repères de la scène" })
        .screenshot({ path: `${shots}/rail-expressions-${mode}.png` });
      await oral
        .getByRole("button", { name: "Expressions utiles", exact: true })
        .click();
      const inline = oral.getByRole("region", { name: "Expressions utiles" });
      await expect(
        inline.getByText("Pourriez-vous préciser", { exact: true }),
      ).toBeVisible();
      await page.screenshot({ path: `${shots}/expressions-inline-${mode}.png` });
      await oral
        .getByRole("button", {
          name: "Masquer les expressions utiles",
          exact: true,
        })
        .click();
      await expect(inline).toHaveCount(0);
      await oral
        .getByRole("button", { name: "Traduire : expression 1", exact: true })
        .click();
      await expect(
        oral.getByText("Could you clarify", { exact: true }),
      ).toBeVisible();

      // Every way to say it can be heard and translated.
      await ways
        .getByRole("button", { name: "Traduire : façon 1", exact: true })
        .click();
      await expect(
        ways.getByText("I would like to suggest another workshop.", {
          exact: true,
        }),
      ).toBeVisible();
      await ways
        .getByRole("button", { name: "Écouter : façon 2", exact: true })
        .click();
      await expect.poll(() => mock.state().audioRequests).toBeGreaterThan(0);

      // The trap explains itself, then a natural way settles the moment.
      const trap = tcfSpeakingExercise.turns[0].options.findIndex(
        (option) => !option.fits,
      );
      await ways
        .getByRole("button", {
          name: `Dire de cette façon (${trap + 1})`,
          exact: true,
        })
        .click();
      await expect(ways.getByText("Piège", { exact: true })).toBeVisible();
      await expect(
        ways.getByText(/Vous changez de sujet/),
      ).toBeVisible();
      await page.screenshot({
        fullPage: true,
        path: `${shots}/learn-trap-${mode}.png`,
      });
      const model = modelOptionIndex(tcfSpeakingExercise.turns[0]);
      await ways
        .getByRole("button", {
          name: `Dire de cette façon (${model + 1})`,
          exact: true,
        })
        .click();
      // While the key expression is rebuilt from memory, the replies hide.
      await expect(
        oral.getByText(/masquée le temps de reconstruire/),
      ).toBeVisible();
      await expect(ways).toHaveCount(0);
      await page.screenshot({ path: `${shots}/learn-recall-${mode}.png` });
      const keep = oral.getByRole("region", { name: "Retenir l’expression" });
      const bank = keep.getByLabel("Mots disponibles");
      for (const word of tcfSpeakingExercise.turns[0].keyPhrase.tiles)
        await bank.getByRole("button", { name: word, exact: true }).click();
      await keep.getByRole("button", { name: "Vérifier", exact: true }).click();
      await expect(ways.getByText("Bien dit", { exact: true })).toBeVisible();
      await expect(ways.getByText("Aussi naturel", { exact: true })).toBeVisible();
      // Useful expressions are marked in the conversation once chosen, and
      // the tab's marker turns that off.
      await expect(ways.locator("mark.word-highlight").first()).toBeVisible();
      const marker = oral.getByRole("switch", {
        name: "Marquer dans l’activité",
      });
      await expect(marker).toHaveAttribute("aria-checked", "true");
      await marker.click();
      await expect(ways.locator("mark.word-highlight")).toHaveCount(0);
      await expect(
        oral.getByText("Non marqué dans l’activité", { exact: true }),
      ).toBeVisible();
      await marker.click();
      await expect(oral.getByText(/Marqué dans l’activité · \d+ endroit/)).toBeVisible();
      await expect(ways.locator("mark.word-highlight").first()).toBeVisible();

      // Grammar and vocabulary come from one AI call on request, each with
      // its own mark in the activity.
      const side = oral.getByRole("complementary", {
        name: "Repères de la scène",
      });
      await side.getByRole("button", { name: "Grammaire", exact: true }).click();
      await side
        .getByRole("button", { name: "Analyser l’activité", exact: true })
        .click();
      await expect(
        side.getByText("Le conditionnel de politesse", { exact: true }),
      ).toBeVisible();
      await expect(oral.locator("mark.grammar-highlight").first()).toBeVisible();
      await side.screenshot({ path: `${shots}/rail-grammar-${mode}.png` });
      await side.getByRole("button", { name: "Vocabulaire", exact: true }).click();
      // One translation (on request), a short French explanation, and + to
      // save the word with a full card.
      await expect(side.getByText("workshop", { exact: true })).toHaveCount(0);
      await expect(
        side.getByText("Un cours pratique en petit groupe.", { exact: true }),
      ).toBeVisible();
      await side
        .getByRole("button", {
          name: "Ajouter « atelier » au vocabulaire",
          exact: true,
        })
        .click();
      await expect(
        side.getByRole("button", { name: "Ajouté au vocabulaire", exact: true }),
      ).toBeVisible();
      expect(mock.state().addedWords).toEqual(["atelier"]);
      await expect(oral.locator("mark.keyword-highlight").first()).toBeVisible();
      await side.screenshot({ path: `${shots}/rail-vocabulary-${mode}.png` });
      await page.screenshot({
        fullPage: true,
        path: `${shots}/learn-marks-${mode}.png`,
      });
      await side
        .getByRole("switch", { name: "Marquer dans l’activité" })
        .click();
      await expect(oral.locator("mark.keyword-highlight")).toHaveCount(0);
      await expect(oral.locator("mark.grammar-highlight").first()).toBeVisible();
      expect(mock.state().notesRequests).toBe(1);

      const aloud = oral.getByRole("region", { name: "Dites-le à voix haute" });
      await expect(aloud).toBeVisible();
      await expect(aloud.getByText(/monter la voix/)).toBeVisible();
      await aloud
        .getByRole("button", { name: "Je l’ai dit à voix haute", exact: true })
        .click();
      await expect(
        aloud.getByRole("button", { name: "Dit à voix haute", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await page.screenshot({
        fullPage: true,
        path: `${shots}/learn-settled-${mode}.png`,
      });

      // Settle the remaining moments quickly with the model and a reveal.
      for (let index = 1; index < tcfSpeakingExercise.turns.length; index++) {
        await oral
          .getByRole("button", { name: "Moment suivant", exact: true })
          .click();
        await ways
          .getByRole("button", {
            name: `Dire de cette façon (${modelOptionIndex(tcfSpeakingExercise.turns[index]) + 1})`,
            exact: true,
          })
          .click();
        await oral
          .getByRole("button", { name: "Voir l’expression", exact: true })
          .click();
        await expect(oral.getByRole("region", { name: "Dites-le à voix haute" })).toBeVisible();
      }
      await oral
        .getByRole("button", { name: "Passer à la répétition", exact: true })
        .click();
      await expect(oral.getByText(/s’ouvrent quand/)).toHaveCount(0);
      await expect(
        oral.getByRole("button", { name: "Studio audio", exact: true }),
      ).toHaveCount(0);
      await oral
        .getByRole("button", {
          name: "Voix premium pour la conversation et les choix",
          exact: true,
        })
        .click();
      await expect(
        oral.getByRole("button", { name: "Studio audio", exact: true }),
      ).toBeVisible();
      await page.screenshot({ path: `${shots}/voice-toggle-${mode}.png` });
      await oral
        .getByRole("button", {
          name: "Voix de l’application (gratuite)",
          exact: true,
        })
        .click();

      // Repeat: shadowing leaves a pause sized to the line.
      await oral
        .getByRole("button", { name: "Écouter et répéter", exact: true })
        .click();
      await expect(
        oral.getByText("À vous : répétez à voix haute", { exact: true }),
      ).toBeVisible({ timeout: 15_000 });
      await oral.getByRole("button", { name: "Pause", exact: true }).click();
      // Mute my own lines and jump to a later line by touching it.
      await oral.getByRole("button", { name: "Couper mes répliques : je les dis seul", exact: true }).click();
      await oral
        .getByLabel("Votre script")
        .locator(":scope > div")
        .nth(4)
        .click({ position: { x: 4, y: 4 } });
      await expect(
        oral.getByText("À vous : dites votre réplique", { exact: true }),
      ).toBeVisible({ timeout: 15_000 });
      await oral.getByRole("button", { name: "Pause", exact: true }).click();
      await oral.getByRole("button", { name: "Entendre mes répliques", exact: true }).click();
      await oral.getByRole("button", { name: "Mots clés", exact: true }).click();
      // Keep the pointer off the edge so the floating sidebar stays closed.
      await page.mouse.move(1300, 200);
      await page.screenshot({
        fullPage: true,
        path: `${shots}/repeat-${mode}.png`,
      });
      await oral
        .getByRole("button", { name: "Intention seule", exact: true })
        .click();
      await oral
        .getByRole("button", { name: "Vérifier la ligne", exact: true })
        .first()
        .click();
      await expect(
        oral.getByText("Pourriez-vous préciser les horaires ?", { exact: true }),
      ).toBeVisible();

      // Play the scene from the intention alone.
      await oral
        .getByRole("button", { name: "Jouer la scène", exact: true })
        .last()
        .click();
      await oral
        .getByRole("button", { name: "Commencer la scène", exact: true })
        .click();
      await expect(oral.getByRole("timer")).toBeVisible({ timeout: 15_000 });
      await page.screenshot({
        fullPage: true,
        path: `${shots}/scene-${mode}.png`,
      });
      await oral
        .getByRole("button", { name: "Comparer maintenant", exact: true })
        .click();
      await expect(oral.getByText(/Votre réplique ·/)).toBeVisible();

      // Simulate the exam, tick the self-check and finish without AI.
      await oral.getByRole("button", { name: "4 Simuler", exact: true }).click();
      await oral
        .getByRole("button", {
          name: tcfSpeakingExercise.checklist[0],
          exact: true,
        })
        .click();
      await expect
        .poll(() => mock.state().progress.selfChecks[0])
        .toBe(true);
      await page.screenshot({
        fullPage: true,
        path: `${shots}/simulate-${mode}.png`,
      });
      await oral
        .getByRole("button", { name: "Terminer l’activité", exact: true })
        .click();
      await expect(
        oral.getByText("moments trouvés du premier coup", { exact: true }),
      ).toBeVisible();
      const review = oral.getByRole("region", { name: "Expressions à revoir" });
      await expect(review.getByRole("button", { name: /^Ajouter « / })).toHaveCount(
        tcfSpeakingExercise.turns.length - 1,
      );
      await page.screenshot({
        fullPage: true,
        path: `${shots}/summary-${mode}.png`,
      });
      expect(mock.state().evaluations).toBe(1);
      expect(mock.state().progress.turns[0].tried).toEqual([trap, model]);
      expect(mock.state().progress.turns[0].spoken).toBe(true);
      expect(mock.state().forbidden).toEqual([]);
      expect(
        await oral.evaluate((element) => element.scrollWidth <= element.clientWidth),
      ).toBe(true);
    });

  test("U.7: a dialogue's line can't seek, says why, and its speed follows the screen's", async ({ page }) => {
    await mockSpeaking(page, { readyAudio: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2");
    const oral = page.getByRole("region", { name: "Atelier d’expression orale" });
    await oral.getByRole("button", { name: "Voix premium pour la conversation et les choix", exact: true }).click();
    await expect(oral.getByRole("button", { name: "Studio audio", exact: true })).toBeVisible();
    await oral.getByRole("button", { name: "Écouter : Camille, moment 1", exact: true }).click();
    // A recorded line lasts a second here, so all of it is read in one go, while it plays.
    const seen = await page.evaluate(
      () =>
        new Promise<Record<string, unknown>>((resolve, reject) => {
          const started = performance.now();
          const look = () => {
            if (performance.now() - started > 8000) return reject(new Error("no sound popup"));
            const entry = document.querySelector<HTMLElement>("[data-sound-entry]");
            const panel = document.querySelector("[data-panel=sound]");
            if (entry && !panel) entry.click();
            if (!panel) return requestAnimationFrame(look);
            const chip = [...panel.querySelectorAll("button")].find((button) => button.textContent === "1,25×")!;
            const before = chip.disabled;
            const facts = {
              title: panel.querySelector("[data-sound-title]")?.textContent,
              reason: panel.querySelector("[data-sound-reason]")?.textContent,
              seekOff: panel.querySelector<HTMLInputElement>("input[type=range]")?.disabled,
              forwardOff: panel.querySelector("[aria-label='Avancer de 10 secondes']")?.getAttribute("aria-disabled"),
              chipOff: before,
            };
            chip.click();
            // The popup hears the new rate from the element, a moment later.
            const pressedAt = performance.now();
            const settled = () => {
              if (chip.getAttribute("aria-pressed") === "true" || performance.now() - pressedAt > 3000)
                resolve({ ...facts, chipPressed: chip.getAttribute("aria-pressed") });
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
    expect(seen.chipOff).toBe(false);
    expect(seen.chipPressed).toBe("true");
  });

  test("with ElevenLabs chosen, conversation lines play the generated audio in Apprendre", async ({
    page,
  }) => {
    const mock = await mockSpeaking(page, { readyAudio: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(
      "/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2",
    );
    const oral = page.getByRole("region", {
      name: "Atelier d’expression orale",
    });
    const premium = oral.getByRole("button", {
      name: "Voix premium pour la conversation et les choix",
      exact: true,
    });
    // A click before React has taken over the page can be lost, leaving the free voice chosen.
    await whenHydrated(premium);
    await premium.click();
    await expect(
      oral.getByRole("button", { name: "Studio audio", exact: true }),
    ).toBeVisible();
    // The version is downloaded once to measure the pauses between voices.
    await expect.poll(() => mock.state().clipRequests).toBeGreaterThan(0);
    await page.waitForTimeout(300);
    const decoded = mock.state().clipRequests;
    // Reply options stay on the app voice.
    await oral
      .getByRole("button", { name: "Écouter : façon 1", exact: true })
      .click();
    await expect.poll(() => mock.state().audioRequests).toBeGreaterThan(0);
    expect(mock.state().clipRequests).toBe(decoded);
    // The partner's line is part of the conversation: it uses the version.
    await oral
      .getByRole("button", { name: "Écouter : Camille, moment 1", exact: true })
      .click();
    await expect.poll(() => mock.state().clipRequests).toBeGreaterThan(decoded);
    // Choosing the other natural way: the version lacks that line, so the
    // page offers to record it in the same voice.
    const variant = tcfSpeakingExercise.turns[0].options.findIndex(
      (option, index) =>
        option.fits && index !== modelOptionIndex(tcfSpeakingExercise.turns[0]),
    );
    await oral
      .getByRole("button", { name: `Dire de cette façon (${variant + 1})`, exact: true })
      .click();
    await oral.getByRole("button", { name: "Voir l’expression", exact: true }).click();
    const offer = oral.getByRole("button", { name: /^Les enregistrer/ });
    await expect(offer).toBeVisible();
    await offer.click();
    // These lines are paid for: the cost is asked first, and nothing is sent before the yes.
    const characters = tcfSpeakingExercise.turns[0].options[variant].french.length;
    const ask = page.getByRole("alertdialog");
    await expect(ask).toContainText(`environ ${characters} crédits`);
    expect(mock.state().recordedLines).toEqual([]);
    await ask.getByRole("button", { name: "Pas maintenant" }).click();
    expect(mock.state().recordedLines).toEqual([]);
    await offer.click();
    await ask.getByRole("button", { name: "Utiliser les crédits" }).click();
    await expect(offer).toHaveCount(0);
    expect(mock.state().recordedLines).toEqual([
      tcfSpeakingExercise.turns[0].options[variant].french,
    ]);
    expect(mock.state().recordedConfirmed).toBe(characters);
    await page.screenshot({ path: `${shots}/voice-eleven-learn.png` });
  });

  test("step 1 plays every way of answering, traps included, with the premium voice when the version holds them", async ({
    page,
  }) => {
    const mock = await mockSpeaking(page, { readyAudio: true, optionClips: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(
      "/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2",
    );
    const oral = page.getByRole("region", {
      name: "Atelier d’expression orale",
    });
    await oral
      .getByRole("button", {
        name: "Voix premium pour la conversation et les choix",
        exact: true,
      })
      .click();
    await expect.poll(() => mock.state().clipRequests).toBeGreaterThan(0);
    await page.waitForTimeout(300);
    // Nothing is missing, so the page offers nothing to record.
    await expect(oral.getByRole("button", { name: /^Les enregistrer/ })).toHaveCount(0);
    const turn = tcfSpeakingExercise.turns[0];
    const trap = turn.options.findIndex((option) => !option.fits);
    expect(trap).toBeGreaterThanOrEqual(0);
    for (const position of [0, trap]) {
      const before = mock.state().optionClipRequests;
      await oral
        .getByRole("button", { name: `Écouter : façon ${position + 1}`, exact: true })
        .click();
      await expect
        .poll(() => mock.state().optionClipRequests, { message: `option ${position + 1}` })
        .toBeGreaterThan(before);
    }
    // The app voice was never asked for an option.
    expect(mock.state().audioRequests).toBe(0);
  });

  test("phone layout keeps the moment readable", async ({ page }) => {
    await mockSpeaking(page);
    await page.setViewportSize({ width: 390, height: 860 });
    await page.goto(
      "/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2",
    );
    const oral = page.getByRole("region", {
      name: "Atelier d’expression orale",
    });
    await expect(oral).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
    ).toBe(true);
    await page.screenshot({
      fullPage: true,
      path: `${shots}/learn-mobile.png`,
    });
  });

  test("the scene rail holds its content at every width: a long task badge ends in an ellipsis with a tooltip", async ({ page }) => {
    await mockSpeaking(page);
    await page.goto("/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2");
    const rail = page.getByRole("complementary", { name: "Repères de la scène" });
    await expect(rail).toBeVisible();
    for (const width of [2000, 1440, 1024, 768, 664, 390]) {
      await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
      await page.waitForTimeout(150);
      // Nothing in the panel reaches past its edges, and it never scrolls sideways.
      const outside = await rail.evaluate((aside) => {
        const card = aside.firstElementChild as HTMLElement;
        const box = card.getBoundingClientRect();
        const cut = [...card.querySelectorAll<HTMLElement>("*")].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5);
        });
        return { cut: cut.length, scrolls: card.scrollWidth > card.clientWidth + 1 };
      });
      expect(outside, `at ${width}px`).toEqual({ cut: 0, scrolls: false });
    }
    // In the 300px rail the task badge is cut short, so its full text shows on hover.
    await page.setViewportSize({ width: 1440, height: 1000 });
    const badge = rail.getByText(/Tâche 2 · Exercice en interaction/).locator("..");
    await badge.hover();
    await expect(badge).toHaveAttribute("title", /Tâche 2 · Exercice en interaction/);
  });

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
    const speaking = dialog.getByRole("button", {
      name: /^Expression orale/,
    });
    await speaking.click();
    const writing = dialog.getByRole("button", { name: /^Écriture/ });
    expect((await speaking.boundingBox())!.y).toBeCloseTo(
      (await writing.boundingBox())!.y,
      0,
    );
    await dialog.getByRole("button", { name: "TCF Canada", exact: true }).click();
    await dialog
      .getByRole("button", { name: /^Tâche 2 · Exercice en interaction/ })
      .click();
    await page.screenshot({ path: `${shots}/custom-dialog.png` });
    await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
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

/* 12.6: the three speaking screens on the design language: the landing, « Préparer ce que je dis »
 * and the activity with its head, stage bar and scene rail. Conformance in light and dark, contrast at
 * 4.5, five widths with no sideways scroll, reduced motion. */
test.describe("Expression orale on the design language (12.6)", () => {
  const PLAYER = "/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2";
  const studio = '[aria-label="Mission planifiée"]';
  const screens: Array<{ name: string; url: string; scope: string[]; mock: { built?: boolean } }> = [
    { name: "landing", url: "/speaking", scope: ['[data-page="speaking-landing"]'], mock: {} },
    { name: "script mode", url: "/speaking?mode=script", scope: ['[data-page="speaking-script"]'], mock: {} },
    { name: "activity", url: PLAYER, scope: [studio], mock: { built: true } },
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
  const stage = (page: Page, name: string) =>
    page.getByRole("list", { name: "Étapes de l’atelier" }).getByRole("button", { name: new RegExp(name) });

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

    test(`the activity's head, stages and rail hold the design language in ${mode}`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors = await show(page, PLAYER, mode, 1440, { built: true });
      const oral = page.getByRole("region", { name: "Atelier d’expression orale" });
      await expect(oral).toBeVisible();
      const rail = oral.getByRole("complementary", { name: "Repères de la scène" });
      await expectConformance(page, [studio], [
        { name: "Apprendre" },
        {
          name: "the brief open in the head",
          open: (p) => p.getByRole("button", { name: "Consigne et objectifs" }).click(),
          close: (p) => p.getByRole("button", { name: "Consigne et objectifs" }).click(),
        },
        { name: "the expressions section", open: () => rail.getByRole("button", { name: "Expressions de la scène" }).click() },
        { name: "Répéter", open: (p) => stage(p, "Répéter").click() },
        { name: "Jouer la scène", open: (p) => stage(p, "Jouer la scène").click() },
        { name: "Simuler", open: (p) => stage(p, "Simuler").click() },
      ]);
      // A second click closes the open section: all four can be closed.
      const phrases = rail.getByRole("button", { name: "Expressions de la scène" });
      await expect(phrases).toHaveAttribute("aria-expanded", "true");
      await phrases.click();
      await expect(phrases).toHaveAttribute("aria-expanded", "false");
      await expect(rail.locator("#oral-tab-panel")).toHaveCount(0);
      await phrases.click();
      await expect(phrases).toHaveAttribute("aria-expanded", "true");
      // The brief unfolds inside the head, and nothing in the activity is uppercase.
      await page.getByRole("button", { name: "Consigne et objectifs" }).click();
      await expect(page.locator(`${studio} header`).first().getByText("La consigne")).toBeVisible();
      expect(
        await page
          .locator(studio)
          .evaluate(
            (root) =>
              [...root.querySelectorAll("*")].filter(
                (el) => getComputedStyle(el).textTransform === "uppercase" && el.textContent?.trim(),
              ).length,
          ),
      ).toBe(0);
      expect(errors).toEqual([]);
    });

    test(`the finished activity's Bilan in ${mode}`, async ({ page }) => {
      await show(page, PLAYER, mode, 1440, { finished: true });
      await stage(page, "Bilan").click();
      await expect(page.getByText("moments trouvés du premier coup")).toBeVisible();
      await expectConformance(page, [studio], [{ name: "Bilan" }]);
    });

    for (const width of [1440, 390])
      test(`contrast at 4.5 on the three screens, ${mode} ${width}`, async ({ page }) => {
        const low: string[] = [];
        for (const screen of screens) {
          await show(page, screen.url, mode, width, screen.mock);
          const readings = await measureTextContrast(page, screen.scope);
          expect(readings.length, screen.name).toBeGreaterThan(5);
          for (const reading of readings)
            if (reading.ratio < reading.needs) low.push(`${screen.name}: « ${reading.text} » ${reading.ratio}`);
        }
        expect(low).toEqual([]);
      });
  }

  for (const width of [1440, 1024, 768, 664, 390])
    test(`${width}: no sideways scroll on the three screens`, async ({ page }) => {
      for (const screen of screens) {
        await show(page, screen.url, "light", width, screen.mock);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(wide, screen.name).toBeLessThanOrEqual(0);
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

/* « Changer de rôle » in Répéter: the learner plays the partner. Sides swap, the pause and muting
 * follow the new side, the audio stays as recorded, and the choice is remembered per activity. */
test.describe("Répéter with roles swapped", () => {
  const PLAYER = "/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2";
  for (const mode of ["light", "dark"] as const)
    test(`the learner says the partner's lines in ${mode}`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await mockSpeaking(page, { built: true });
      await theme(page, mode);
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(PLAYER);
      const oral = page.getByRole("region", { name: "Atelier d’expression orale" });
      await expect(oral).toBeVisible();
      // Simuler keeps the exam's role: no swap there.
      await page
        .getByRole("list", { name: "Étapes de l’atelier" })
        .getByRole("button", { name: /Simuler/ })
        .click();
      await expect(oral.getByRole("button", { name: "Changer de rôle" })).toHaveCount(0);
      await page
        .getByRole("list", { name: "Étapes de l’atelier" })
        .getByRole("button", { name: /Répéter/ })
        .click();
      const swap = oral.getByRole("button", { name: "Changer de rôle" });
      await expect(swap).toHaveAttribute("aria-pressed", "false");
      const script = oral.getByLabel("Votre script");
      const first = tcfSpeakingExercise.turns[0];
      const firstLine = script.locator(":scope > div").nth(0);
      const secondLine = script.locator(":scope > div").nth(1);
      await expect(firstLine.getByText("Camille", { exact: true })).toBeVisible();
      await swap.click();
      await expect(swap).toHaveAttribute("aria-pressed", "true");
      // Camille's opening line is now the learner's, on the right; the learner's usual line is Camille's.
      await expect(firstLine.getByText("Vous", { exact: true })).toBeVisible();
      await expect(firstLine.getByText(first.partnerFrench!, { exact: true })).toBeVisible();
      await expect(secondLine.getByText("Camille", { exact: true })).toBeVisible();
      await expect(oral.getByText(/vous jouez Camille/)).toBeVisible();
      // The pause for « your » turn comes after the partner's old line, the first of the script.
      await oral.getByRole("button", { name: "Écouter et répéter", exact: true }).click();
      await expect(firstLine.getByText("À vous : répétez à voix haute", { exact: true })).toBeVisible({ timeout: 15_000 });
      await oral.getByRole("button", { name: "Pause", exact: true }).click();
      // Muting « my » lines mutes the new side: the first line waits without being spoken.
      await oral.getByRole("button", { name: "Couper mes répliques : je les dis seul", exact: true }).click();
      await oral.getByRole("button", { name: "Écouter et répéter", exact: true }).click();
      await expect(firstLine.getByText("À vous : dites votre réplique", { exact: true })).toBeVisible({ timeout: 15_000 });
      await oral.getByRole("button", { name: "Pause", exact: true }).click();
      await oral.getByRole("button", { name: "Entendre mes répliques", exact: true }).click();
      // Text levels hide the new side only.
      await oral.getByRole("button", { name: "Sans texte", exact: true }).click();
      await expect(firstLine.getByText("À vous", { exact: true })).toBeVisible();
      await expect(secondLine.getByText(first.options[modelOptionIndex(first)].french, { exact: true })).toBeVisible();
      await page.mouse.move(1300, 200);
      await page.screenshot({ fullPage: true, path: `${shots}/repeat-swapped-${mode}.png` });
      await oral.getByRole("button", { name: "Intention seule", exact: true }).click();
      await expect(firstLine.getByText(first.partnerEnglish!, { exact: true })).toBeVisible();
      // Remembered for this activity.
      await page.reload();
      await page
        .getByRole("list", { name: "Étapes de l’atelier" })
        .getByRole("button", { name: /Répéter/ })
        .click();
      await expect(oral.getByRole("button", { name: "Changer de rôle" })).toHaveAttribute("aria-pressed", "true");
      // Pressing again swaps back.
      await oral.getByRole("button", { name: "Changer de rôle" }).click();
      await expect(firstLine.getByText("Camille", { exact: true })).toBeVisible();
      await expect(oral.getByText(/vous jouez Camille/)).toHaveCount(0);
      expect(errors).toEqual([]);
    });
});

test("Répéter: the playback bar stays in view and the page follows the line being played", async ({ page }) => {
  test.setTimeout(90_000);
  await mockSpeaking(page, { built: true });
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto("/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2");
  const oral = page.getByRole("region", { name: "Atelier d’expression orale" });
  const play = oral.getByRole("button", { name: "Écouter et répéter", exact: true });
  await expect(play).toBeVisible();
  const lines = oral.getByLabel("Votre script").locator(":scope > div");
  // Muted, so each of « my » lines is a timed wait the test can see move down the script.
  await oral.getByRole("button", { name: "Couper mes répliques : je les dis seul", exact: true }).click();
  await play.click();
  const last = (await lines.count()) - 1;
  await expect(lines.nth(last).getByText("À vous : dites votre réplique", { exact: true })).toBeVisible({ timeout: 60_000 });
  // The page scrolled down with it: the line is on screen, and the bar is still at hand.
  await expect(lines.nth(last)).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY || document.scrollingElement!.scrollTop)).toBeGreaterThan(0);
  await expect(oral.getByRole("button", { name: "Pause", exact: true })).toBeInViewport();
  await page.screenshot({ path: `${shots}/repeat-follow.png` });
  await oral.getByRole("button", { name: "Pause", exact: true }).click();
});

/* The full « Changer de rôle »: Apprendre, Répéter and Jouer la scène follow the partner's side, with its
 * own progress; lines only without AI, then « Adapter avec l'IA » writes the extras once; the lines it
 * leaves without the premium voice are offered for recording at their cost, asked first. Simuler keeps
 * the exam's role. */
test.describe("the full role swap", () => {
  const PLAYER = "/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2";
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

  for (const mode of ["light", "dark"] as const)
    test(`Apprendre, Répéter and Jouer la scène from the partner's side in ${mode}`, async ({ page }) => {
      test.setTimeout(120_000);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const mock = await mockSpeaking(page, { built: true, readyAudio: true });
      let swapSaves: { turns: { tried: number[]; spoken: boolean }[]; stagesDone: string[] }[] = [];
      let adaptCalls = 0;
      await page.route("**/api/scheduled-activities/speaking-swap**", (route) => {
        if (route.request().method() === "GET")
          return route.fulfill({ json: { adaptation: null, progress: null } });
        const body = route.request().postDataJSON();
        if (body.action === "adapt") {
          adaptCalls++;
          return route.fulfill({ json: { adaptation } });
        }
        swapSaves = [...swapSaves, body.progress];
        return route.fulfill({ json: { progress: body.progress } });
      });
      await theme(page, mode);
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(PLAYER);
      const oral = page.getByRole("region", { name: "Atelier d’expression orale" });
      const stage = (name: string) =>
        page.getByRole("list", { name: "Étapes de l’atelier" }).getByRole("button", { name: new RegExp(name) });
      await stage("Apprendre").click();
      const savesBefore = mock.state().saves;
      await oral.getByRole("button", { name: "Changer de rôle" }).click();

      // Apprendre, lines only: the learner opens with Camille's first line, as written, nothing to choose.
      await expect(oral.getByText(/vous dites ses répliques telles qu’écrites/)).toBeVisible();
      await expect(page.getByRole("complementary", { name: "Repères de la scène" }).getByText("Vous jouez", { exact: true })).toBeVisible();
      await expect(oral.getByRole("heading", { name: "Dites la réplique de Camille" })).toBeVisible();
      await expect(oral.getByText(partnerLines[0], { exact: true })).toBeVisible();
      await expect(oral.getByRole("group", { name: "Comment le dire ?" })).toHaveCount(0);
      await oral.getByRole("button", { name: "Je l’ai dit à voix haute" }).click();
      await expect.poll(() => swapSaves.at(-1)?.turns[0].spoken).toBe(true);
      await oral.getByRole("button", { name: "Moment suivant", exact: true }).click();
      // Moment 2 is led by the learner's usual first line, now Camille's.
      await expect(oral.getByText(modelLine(0), { exact: true }).last()).toBeVisible();
      await expect(oral.getByText(partnerLines[1], { exact: true })).toBeVisible();
      await page.mouse.move(1300, 200);
      await page.screenshot({ fullPage: true, path: `${shots}/swap-learn-lines-${mode}.png` });

      // Jouer la scène: the learner speaks first, sees only what to say, then compares.
      await stage("Jouer la scène").click();
      await oral.getByRole("button", { name: "Commencer la scène" }).click();
      await expect(oral.getByRole("heading", { name: "Dites la réplique en français" })).toBeVisible();
      await expect(oral.getByText(turns[0].partnerEnglish!, { exact: true })).toBeVisible();
      for (let index = 0; index < turns.length; index++) {
        await oral.getByRole("button", { name: "Comparer maintenant" }).click();
        await expect(oral.getByText(partnerLines[index], { exact: true })).toBeVisible();
        if (index < turns.length - 1) {
          await oral.getByRole("button", { name: "Moment suivant", exact: true }).click();
          // The other side's line leads each later moment.
          await expect(oral.getByText(modelLine(index), { exact: true })).toBeVisible();
        }
      }
      // The learner's usual last line closes the scene: no moment lost or invented.
      await expect(oral.getByText("Camille · pour finir")).toBeVisible();
      await expect(oral.getByText(modelLine(turns.length - 1), { exact: true })).toBeVisible();
      await oral.getByRole("button", { name: "Passer à la simulation" }).click();
      // Simuler keeps the exam's role.
      await expect(oral.getByRole("button", { name: "Changer de rôle" })).toHaveCount(0);
      await expect(oral.getByText(/vous dites ses répliques/)).toHaveCount(0);
      await expect.poll(() => swapSaves.at(-1)?.stagesDone).toContain("roleplay");

      // « Adapter avec l'IA »: one call; the ways, the key phrase and the panel from Camille's side.
      await stage("Apprendre").click();
      await oral.getByRole("button", { name: "Adapter avec l’IA" }).click();
      await expect(oral.getByRole("group", { name: "Comment le dire ?" })).toBeVisible();
      await expect(oral.getByText(/vous dites ses répliques telles qu’écrites/)).toHaveCount(0);
      expect(adaptCalls).toBe(1);
      await expect(page.getByRole("complementary", { name: "Repères de la scène" }).getByText(adaptation.role)).toBeVisible();
      await oral.getByRole("button", { name: "Moment précédent" }).click();
      await oral.getByRole("button", { name: "Dire de cette façon (3)", exact: true }).click();
      await expect(oral.getByText("Piège")).toBeVisible();
      await oral.getByRole("button", { name: "Dire de cette façon (2)", exact: true }).click();
      await expect(oral.getByRole("region", { name: "Retenir l’expression" })).toBeVisible();
      await expect.poll(() => swapSaves.at(-1)?.turns[0].tried).toEqual([2, 1]);
      // None of this touched the original role's saved progress.
      expect(mock.state().saves).toBe(savesBefore);

      // The premium voice: the swap's new lines have none yet. Asked first, at their cost.
      await oral.getByRole("button", { name: "Voix premium pour la conversation et les choix", exact: true }).click();
      await expect(oral.getByText(/Cette adaptation demande de nouvelles voix/)).toBeVisible();
      const offer = oral.getByRole("button", { name: /^Les enregistrer/ });
      const missing = [
        ...new Set(adaptation.turns.flatMap((turn) => turn.options.slice(1).map((option) => option.french))),
      ];
      const credits = missing.reduce((sum, text) => sum + text.length, 0);
      await expect(offer).toContainText(`${credits} crédits`);
      await page.mouse.move(1300, 200);
      await page.screenshot({ fullPage: true, path: `${shots}/swap-learn-adapted-${mode}.png` });
      await offer.click();
      const ask = page.getByRole("alertdialog");
      await expect(ask).toContainText(`environ ${credits} crédits`);
      await ask.getByRole("button", { name: "Pas maintenant" }).click();
      expect(mock.state().recordedLines).toEqual([]);
      await offer.click();
      await ask.getByRole("button", { name: "Utiliser les crédits" }).click();
      await expect(offer).toHaveCount(0);
      expect([...mock.state().recordedLines].sort()).toEqual([...missing].sort());

      // Swapping back returns to the original role and its progress.
      await oral.getByRole("button", { name: "Changer de rôle" }).click();
      await expect(oral.getByText(partnerLines[0], { exact: true })).toBeVisible();
      await expect(oral.getByRole("heading", { name: turns[0].intent })).toBeVisible();
      expect(errors).toEqual([]);
    });
});

/* A long task develops each moment: Apprendre shows its labelled steps once chosen and asks for a
 * second expression; Répéter takes it a sentence at a time, then whole. */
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
  const PLAYER = "/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2";

  for (const mode of ["light", "dark"] as const)
    test(`Apprendre asks for both expressions, then shows the steps, in ${mode}`, async ({ page }) => {
      test.setTimeout(90_000);
      const mock = await mockSpeaking(page, { start: developed });
      await theme(page, mode);
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(PLAYER);
      const oral = page.getByRole("region", { name: "Atelier d’expression orale" });
      await oral.getByRole("button", { name: `Dire de cette façon (${at + 1})`, exact: true }).click();
      await expect(oral.getByText("Retenir la première expression", { exact: true })).toBeVisible();
      await oral.getByRole("button", { name: "Voir l’expression", exact: true }).click();
      const secondPart = oral.getByRole("region", { name: "Retenir la deuxième expression" });
      await expect(secondPart).toBeVisible();
      // The ways stay hidden until the second expression is rebuilt too.
      await expect(oral.getByText(/Votre façon de le dire est masquée/)).toBeVisible();
      for (const word of second.split(" ")) await secondPart.getByRole("button", { name: word, exact: true }).click();
      await secondPart.getByRole("button", { name: "Vérifier", exact: true }).click();
      const ways = oral.getByRole("group", { name: "Comment le dire ?" });
      await expect(ways.getByText("Proposition", { exact: true })).toBeVisible();
      await expect(ways.getByText("Réponse", { exact: true })).toBeVisible();
      await expect(oral.getByRole("button", { name: "Moment suivant", exact: true })).toBeEnabled();
      await expect.poll(() => mock.state().progress.turns[0].second?.tilesCorrect).toBe(true);
      await oral.screenshot({ path: `${shots}/developed-learn-${mode}.png` });
    });

  test("Répéter takes the long line a sentence at a time, then whole", async ({ page }) => {
    test.setTimeout(90_000);
    await mockSpeaking(page, { start: developed, built: true });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(PLAYER);
    const oral = page.getByRole("region", { name: "Atelier d’expression orale" });
    const play = oral.getByRole("button", { name: "Écouter et répéter", exact: true });
    await expect(play).toBeVisible();
    await oral.getByRole("button", { name: "Couper mes répliques : je les dis seul", exact: true }).click();
    const mine = oral.getByLabel("Votre script").locator(":scope > div").nth(1);
    await mine.click();
    await expect(mine.getByText("Phrase 1 sur 3 : dites-la à voix haute", { exact: true })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: `${shots}/developed-repeat.png` });
    await expect(mine.getByText("Phrase 2 sur 3 : dites-la à voix haute", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(mine.getByText("À vous : dites toute la réplique", { exact: true })).toBeVisible({ timeout: 60_000 });
    await oral.getByRole("button", { name: "Pause", exact: true }).click();
  });

  test("Jouer la scène: the partner cuts in halfway, then the learner takes back their point", async ({ page }) => {
    test.setTimeout(120_000);
    await mockSpeaking(page, { start: developed, built: true });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(PLAYER);
    const oral = page.getByRole("region", { name: "Atelier d’expression orale" });
    await oral.getByRole("button", { name: "3 Jouer la scène", exact: true }).click();
    await oral.getByRole("button", { name: "Commencer la scène", exact: true }).click();
    // Half of the 34 s this long line gets, then the interruption.
    await expect(oral.getByText("Répondez, puis reprenez votre fil", { exact: true })).toBeVisible({ timeout: 40_000 });
    await expect(oral.getByText(interruption.french)).toBeVisible();
    await page.screenshot({ path: `${shots}/pressure-cut.png` });
    await oral.getByRole("button", { name: "J’ai répondu, je reprends", exact: true }).click();
    await expect(oral.getByText("Reprenez votre fil")).toBeVisible();
    await expect(oral.getByText(interruption.recoveryFrench)).toBeVisible();
    await page.waitForTimeout(800);
    await oral.screenshot({ path: `${shots}/pressure-resume.png` });
    await oral.getByRole("button", { name: "Comparer maintenant", exact: true }).click();
    await expect(oral.getByText("Réponse possible à l’interruption", { exact: true })).toBeVisible();
    // It already happened: no second pressure after the moment.
    await expect(oral.getByRole("button", { name: "Moment suivant", exact: true })).toBeEnabled();
  });

  test("Simuler: the examiner cuts in while the clock keeps running; « Si vous bloquez » holds the rescue lines", async ({ page }) => {
    test.setTimeout(120_000);
    await mockSpeaking(page, { start: developed, built: true });
    // The task's two minutes of preparation and the speaking clock run on a test clock.
    await page.clock.install();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(PLAYER);
    const oral = page.getByRole("region", { name: "Atelier d’expression orale" });
    await oral.getByRole("button", { name: "Si vous bloquez", exact: true }).click();
    await expect(oral.getByText("Pour revenir à ce que je disais, …", { exact: true })).toBeVisible();
    await oral.getByRole("button", { name: "4 Simuler", exact: true }).click();
    const toggle = oral.getByRole("button", { name: /vous interrompt pendant le temps de parole/ });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await oral.getByRole("button", { name: /Démarrer/ }).click();
    await page.clock.runFor(121_000);
    await expect(oral.getByText("Temps de parole, comme à l’examen.").or(oral.getByText("Parlez sans regarder le script."))).toBeVisible();
    // The first moment's interruption falls about 19 s into the 3:30.
    await page.clock.runFor(22_000);
    await expect(oral.getByText(/vous coupe/)).toBeVisible();
    await expect(oral.getByText(interruption.french)).toBeVisible();
    await page.clock.runFor(1_000);
    await oral.getByRole("status").filter({ hasText: /vous coupe/ }).screenshot({ path: `${shots}/pressure-simulate.png` });
  });
});
