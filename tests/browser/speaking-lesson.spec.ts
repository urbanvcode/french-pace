// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";

/**
 * 12.8: the saved speaking lesson (rail of sections, preparation clock), the recorder, « Audio et
 * voix » and the conversation (three columns, suggestions on their own panel, the floating message
 * bar). The microphone is Chrome's fake device; transcription, evaluation and the partner are routed.
 */
test.use({
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
  permissions: ["microphone"],
});

const reply = (title: string, scenario: string) => ({
  title,
  scenario,
  level: "B2",
  tips: ["Annoncez votre position.", "Donnez un exemple concret.", "Nuancez avant de conclure."],
  continuationTopics: ["Un exemple de votre quotidien", "Une limite de votre position", "Une conclusion"],
  coachActions: Array.from({ length: 5 }, (_, at) => ({ label: `Approche ${at + 1}`, intent: `Une intention ${at + 1}` })),
  responseStructure: [
    { step: "Introduction", purpose: "Reformulez la question et annoncez votre avis." },
    { step: "Deux arguments", purpose: "Un argument par idée, avec un exemple." },
    { step: "Conclusion", purpose: "Rappelez votre position." },
  ],
  tags: ["société"],
  openingLine: "Bonjour, je vous écoute : qu’en pensez-vous ?",
  openingSuggestions: Array.from({ length: 3 }, (_, at) => ({
    french: `Je pense que le télétravail aide, exemple numéro ${at + 1}.`,
    english: `I think remote work helps, example ${at + 1}.`,
    tags: ["argument"],
  })),
});

async function savePrompt(page: Page, task: "task3" | "task2", title: string) {
  const exam = "tcf";
  const response = await page.request.post("/api/speaking/generate", {
    data: {
      exam,
      task,
      level: "B2",
      provider: "manual",
      response: JSON.stringify(reply(title, "« Le télétravail améliore la qualité de vie des salariés. » Qu’en pensez-vous ? Donnez votre opinion avec des arguments et des exemples.")),
    },
  });
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { id: string }).id;
}

async function routes(page: Page) {
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
  await page.route("**/api/audio/transcribe", (route) =>
    route.fulfill({ json: { success: true, text: "Je pense que le télétravail rend plus heureux, surtout pour les familles.", model: "test" } }),
  );
  await page.route("**/api/speaking/evaluate", (route) =>
    route.fulfill({
      json: {
        evaluation: {
          cefrEstimated: "B2",
          score: 7,
          verdict: "Une réponse claire et bien construite.",
          strengths: ["Votre position est nette."],
          weaknesses: ["Ajoutez un exemple plus précis."],
          connectorsUsed: ["surtout"],
          suggestedConnectors: ["en revanche", "par conséquent"],
          nativeModelResponse: "À mon avis, le télétravail améliore la vie de beaucoup de salariés.",
          pedagogicalAdvice: "Reliez vos idées avec un connecteur.",
        },
      },
    }),
  );
  await page.route("**/api/speaking/conversation", (route) =>
    route.fulfill({
      json: { success: true, turn: { reply: "Très bien ! Pouvez-vous donner un exemple ?", suggestedReplies: ["Oui, par exemple chez moi."] } },
    }),
  );
}

async function show(page: Page, url: string, mode: "light" | "dark" = "light", width = 1440) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await routes(page);
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, mode);
  await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
  await page.addStyleTag({ content: "[data-tutor-launcher], nextjs-portal { display: none !important; }" });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1200);
  return errors;
}

const LESSON = '[data-page="speaking-lesson"]';
// TCF Tâche 3 (the monologue) has no preparation time; Tâche 2 (the dialogue) has some.
const TALK = '[data-part="conversation"]';
let monologue = "";
let dialogue = "";

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  monologue = await savePrompt(page, "task3", "Le télétravail rend-il plus heureux ?");
  dialogue = await savePrompt(page, "task2", "Réserver une salle pour un atelier");
  await page.close();
});

const lessonURL = (id: string) => `/speaking?mode=lesson&promptId=${id}`;

for (const mode of ["light", "dark"] as const) {
  test(`monologue lesson: rail, preparation, recorder and feedback in ${mode}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await show(page, lessonURL(monologue), mode);
    const lesson = page.locator(LESSON);
    await expect(lesson.getByRole("heading", { name: "Le télétravail rend-il plus heureux ?" })).toBeVisible();
    const rail = lesson.getByRole("complementary", { name: "Consigne et conseils" });
    await expect(rail).toBeVisible();

    // Sections open one at a time and close on a second click.
    const brief = rail.getByRole("button", { name: "Consigne" });
    await expect(brief).toHaveAttribute("aria-expanded", "true");
    const thread = rail.getByRole("button", { name: /Le fil de votre réponse/ });
    await thread.click();
    await expect(brief).toHaveAttribute("aria-expanded", "false");
    await expect(rail).toContainText("Deux arguments");
    await thread.click();
    await expect(thread).toHaveAttribute("aria-expanded", "false");

    await expect(rail.getByRole("button", { name: "Préparation" })).toHaveCount(0);
    await expectConformance(page, [LESSON], [
      { name: "at rest" },
      { name: "the tips open", open: (p) => p.getByRole("button", { name: /^Conseils/ }).click() },
    ]);

    // The recorder: record, pause, resume, finish; the transcript arrives and is evaluated.
    const record = lesson.getByRole("button", { name: "Commencer l’enregistrement" });
    await whenHydrated(record);
    await record.click();
    await expect(lesson.getByText("Enregistrement en cours")).toBeVisible();
    await expectConformance(page, [LESSON], [{ name: "recording" }]);
    await lesson.getByRole("button", { name: "Mettre l’enregistrement en pause" }).click();
    await expect(lesson.getByText("Enregistrement en pause")).toBeVisible();
    await lesson.getByRole("button", { name: "Reprendre l’enregistrement" }).click();
    await page.waitForTimeout(1200);
    await lesson.getByRole("button", { name: "Terminer et transcrire" }).first().click();
    const transcript = lesson.getByLabel("Transcription à évaluer");
    await expect(transcript).toHaveValue(/télétravail rend plus heureux/);
    // The recorded length comes through (it was always 0 before 12.8).
    await expect(lesson.getByText(/[1-9]\d* secondes enregistrées/)).toBeVisible();

    await lesson.getByRole("button", { name: "Évaluer ma réponse" }).click();
    await expect(lesson.getByText("Une réponse claire et bien construite.")).toBeVisible();
    await expectConformance(page, [LESSON], [{ name: "the feedback" }]);
    // Technical details stay in Réglages: no model name or log on a learning screen (9.5).
    await expect(lesson.getByRole("button", { name: /^Journal d’activité et de diagnostic/ })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test(`dialogue lesson: rail folded away, conversation in three columns in ${mode}`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await show(page, lessonURL(dialogue), mode);
    const lesson = page.locator(LESSON);
    await expect(lesson.getByRole("complementary", { name: "Consigne et conseils" })).toHaveCount(0);
    // The preparation clock waits in the title row while the rail is folded away; it runs and pauses.
    const head = lesson.locator("header").first();
    await whenHydrated(head.getByRole("button", { name: "Démarrer la préparation" }));
    await head.getByRole("button", { name: "Démarrer la préparation" }).click();
    await page.waitForTimeout(1300);
    await expect(head.getByRole("timer", { name: "Temps de préparation" })).not.toHaveText(/^\d+:00$/);
    await head.getByRole("button", { name: "Mettre la préparation en pause" }).click();
    const talk = page.locator(TALK);
    await expect(talk.getByRole("log", { name: "Conversation" })).toBeVisible();
    await expect(talk.getByRole("region", { name: "Un peu d’inspiration" })).toBeVisible();
    await expectConformance(page, [LESSON], [
      { name: "at rest" },
      { name: "the rail open", open: (p) => p.getByRole("button", { name: "Afficher la consigne et les conseils" }).click() },
      {
        name: "the preparation ring",
        open: (p) => p.getByRole("complementary", { name: "Consigne et conseils" }).getByRole("button", { name: "Préparation" }).click(),
      },
    ]);
    // The ring's own controls: reset brings the clock back.
    const rail = lesson.getByRole("complementary", { name: "Consigne et conseils" });
    await rail.getByRole("button", { name: "Réinitialiser le minuteur" }).click();
    await expect(rail.getByRole("timer", { name: "Temps de préparation" })).toHaveText(/^\d+:00$/);
    // Ending the exchange from the options menu shows the session's end, and it can resume.
    await whenHydrated(talk.getByRole("button", { name: "Options de l’échange" }));
    await talk.getByRole("button", { name: "Options de l’échange" }).click();
    await page.getByRole("menuitem", { name: "Terminer l’échange" }).click();
    await expect(lesson.getByText(/Séance terminée/)).toBeVisible();
    await expect(lesson.getByRole("button", { name: "Reprendre" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test(`conversation libre: room, suggestions, bar, coach, settings and audio in ${mode}`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await show(page, "/speaking?mode=conversation", mode);
    const talk = page.locator(TALK);
    const input = talk.getByRole("textbox", { name: "Votre message en français" });
    await whenHydrated(input);
    // A suggestion row puts its phrase in the message and shows as chosen.
    const first = talk.locator('[data-part="suggestion-text"]').first();
    await first.click({ position: { x: 4, y: 4 } });
    await expect(input).not.toHaveValue("");
    await expect(talk.locator('[data-part="suggestion"][data-chosen]')).toHaveCount(1);
    await expectConformance(page, ['[data-page="speaking-mode"]'], [
      { name: "at rest" },
      {
        name: "the coach",
        open: (p) => p.getByRole("button", { name: /^(Afficher|Masquer) le coach$/ }).click(),
      },
      {
        name: "session settings",
        open: (p) => p.getByRole("button", { name: "Réglages de la séance" }).click(),
        close: (p) => p.keyboard.press("Escape"),
      },
      {
        name: "Audio et voix",
        open: (p) => p.locator(TALK).getByRole("button", { name: "Audio et voix" }).click(),
        close: (p) => p.keyboard.press("Escape"),
      },
      {
        name: "the recorder opened from the bar",
        open: (p) => p.getByRole("button", { name: "Afficher l’enregistreur et les diagnostics" }).click(),
        close: (p) => p.getByRole("button", { name: "Réduire les commandes vocales" }).click(),
      },
    ]);
    // Sending a message: the partner answers and the field empties.
    await input.fill("Bonjour, je voudrais parler de mon travail.");
    await talk.getByRole("button", { name: "Envoyer", exact: true }).click();
    await expect(talk.getByRole("log")).toContainText("Pouvez-vous donner un exemple");
    await expect(input).toHaveValue("");
    // The new conversation dialog.
    await talk.getByRole("button", { name: "Nouvelle conversation" }).first().click();
    await expect(page.getByRole("dialog", { name: "On parle de quoi ?" })).toBeVisible();
    await expectConformance(page, ['[role="dialog"]'], [{ name: "On parle de quoi ?" }]);
    await page.getByRole("button", { name: "Commencer l’échange" }).click();
    expect(errors).toEqual([]);
  });

  test(`the microphone refused, in ${mode}`, async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
    });
    await show(page, lessonURL(monologue), mode);
    const lesson = page.locator(LESSON);
    const record = lesson.getByRole("button", { name: "Commencer l’enregistrement" });
    await whenHydrated(record);
    await record.click();
    await expect(lesson.getByRole("alert")).toContainText("Impossible d'accéder au microphone");
    await expectConformance(page, [LESSON], [{ name: "microphone refused" }]);
  });

  for (const width of [1440, 390])
    test(`contrast at 4.5, ${mode} ${width}`, async ({ page }) => {
      const low: string[] = [];
      for (const [name, url, scope] of [
        ["monologue", lessonURL(monologue), LESSON],
        ["dialogue", lessonURL(dialogue), LESSON],
        ["conversation", "/speaking?mode=conversation", '[data-page="speaking-mode"]'],
      ] as const) {
        await show(page, url, mode, width);
        // The app's floating bottom row lies over whatever scrolls under it and has its own checks (as 12.4).
        await page.addStyleTag({ content: "[data-shelf], [data-floating-piece] { visibility: hidden !important; }" });
        const readings = await measureTextContrast(page, [scope]);
        expect(readings.length, name).toBeGreaterThan(5);
        for (const reading of readings)
          if (reading.ratio < reading.needs) low.push(`${name}: « ${reading.text} » ${reading.ratio}`);
      }
      expect(low).toEqual([]);
    });
}

for (const width of [1440, 1024, 768, 664, 390])
  test(`${width}: no sideways scroll on the lesson and the conversation`, async ({ page }) => {
    for (const url of [lessonURL(monologue), lessonURL(dialogue), "/speaking?mode=conversation"]) {
      await show(page, url, "light", width);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(wide, url).toBeLessThanOrEqual(0);
    }
  });

test("reduced motion: the lesson and the conversation look finished", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const url of [lessonURL(monologue), "/speaking?mode=conversation"]) {
    await show(page, url, "light", 1440);
    const faded = await page.evaluate(
      () =>
        [...document.querySelectorAll('[data-page="speaking-mode"] .motion-enter, [data-page="speaking-mode"] .motion-unfold')].filter(
          (el) => Number(getComputedStyle(el).opacity) < 0.99,
        ).length,
    );
    expect(faded, url).toBe(0);
  }
});

test("the microphone test in Réglages still records", async ({ page }) => {
  await show(page, "/settings?tab=audio", "light", 1440);
  const tab = page.getByRole("tab", { name: "Reconnaissance vocale" });
  await whenHydrated(tab);
  await tab.click();
  await page.getByRole("button", { name: "Commencer l’essai" }).click();
  await page.getByRole("button", { name: "Commencer l’enregistrement" }).click();
  await expect(page.getByText("Enregistrement en cours")).toBeVisible();
  await page.getByRole("button", { name: "Terminer et transcrire" }).first().click();
  await expect(page.getByText(/télétravail rend plus heureux/)).toBeVisible();
  // Réglages keeps the model's name and the diagnostic log.
  await page.getByRole("button", { name: /^Journal d’activité et de diagnostic/ }).click();
  await expect(page.getByRole("list", { name: "Journal d’activité et de diagnostic" })).toContainText("Transcription terminée");
});
