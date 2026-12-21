// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import vocabularyFive from "../fixtures/vocabulary-five-formats.json";
import grammarFive from "../fixtures/grammar-si-five-formats.json";
import { test, expect, type Page } from "./fixtures";
import { card } from "../fixtures/vocabulary-card";
import { db } from "../../src/lib/db";
import { normalizeWord } from "../../src/lib/vocabulary";
import { fromActivityQuestion, type ActivityQuestion } from "../../src/lib/quiz/activity-adapter";
import { analyseItem } from "../../src/lib/quiz/answer-analysis";
import { activityResultsFrom } from "../../src/lib/schedule/activity-results";

const activity = {
  id: "browser-mission",
  skill: "grammar",
  title: "Introduction au subjonctif présent",
  grammarTopicId: "subjonctif-present",
  minutes: 15,
  learningStage: "recall",
  cefrLevel: "B2",
  guidance:
    "Sans notes, complétez les phrases exprimant la volonté et la nécessité.",
  focusItems: ["il faut que", "bien que"],
  steps: [
    "Identifier les déclencheurs.",
    "Répondre sans notes.",
    "Vérifier la conjugaison.",
  ],
  deliverable: "Des phrases correctes au subjonctif.",
};
const task = {
  scheduleId: "browser-schedule",
  dateKey: "2026-10-13",
  activity,
};

test("all five grammar questions separate scenarios, tasks and long answer clauses", async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: {
    task, resources: null, history: [],
    attempt: { ...attempt(), exercise: { ...exercise, questions: grammarFive } },
  } }));
  // The compact menu, from its setting (since 12.20 the hide button is only a phone drawer's), so the
  // question has the window's width as it had before.
  await page.addInitScript(() => localStorage.setItem("frenchprep:sidebar-hidden", "true"));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  await expect(page.locator("[data-menu-circle]")).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await expect(count(page)).toHaveText(`Question ${i + 1} sur 5`);
    if (i === 1 || i === 2) {
      const context = page.locator("[data-choice-situation]");
      await expect(context).toBeVisible();
      await expect(context).not.toContainText("Quelle phrase");
      await page.screenshot({ path: test.info().outputPath(`grammar-question-${i + 1}.png`), fullPage: true });
    }
    if (i === 4) {
      const option = page.getByRole("radio").first();
      // Two parallel rules, one line each.
      await expect(option.locator("[data-choice-option-text] > *")).not.toHaveCount(0);
      // The whole row is the target, from a corner. The far one: in compact mode the menu's strip
      // covers the page's left 16 px down to y 658 (12.20 layout, reported in 12.15), and this
      // option sits within it.
      const corner = (await option.boundingBox())!;
      await option.click({ position: { x: corner.width - 10, y: 10 } });
      await expect(option).toHaveAttribute("aria-checked", "true");
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: test.info().outputPath("grammar-rules-mobile.png"), fullPage: true });
    } else await nextQuestion(page);
  }
});
test("a story made of notes and a message shows each in its own box, the message as a message", async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 1440, height: 1050 });
  const vocabulary = { ...activity, skill: "vocabulary", learningStage: "recognition", brief: undefined, focusItems: ["une caution", "déménager", "louer"] };
  const questions = [0, 1, 2].map((i) => ({ id: `q${i}`, question: `Selon les documents, que doit faire Léo ? (${i + 1})`, practiceFormat: "choice", responseType: "choice", options: ["louer", "déménager", "économiser", "recycler"] }));
  // As generated today: two documents written into one text with labels.
  const labelled = {
    title: "Deux messages pour Léo",
    text: "Texte A — Les notes de Léo : La colocation est meublée et coûte 540 euros par mois, avec l’eau et le chauffage. Il doit déménager le 15 et voudrait louer un logement à cette date. Texte B — Le message de la gestionnaire : Pour réserver la colocation, chaque locataire verse une caution de 540 euros à la signature. Si le dossier de Léo est complet lundi, il pourra prendre les clés du studio le 15.",
  };
  let story: Record<string, unknown> = labelled;
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: {
    task: { ...task, activity: vocabulary }, resources: null, history: [],
    attempt: { ...attempt(), activity: vocabulary, exercise: { ...exercise, story, questions } },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const passage = page.getByRole("region", { name: "Le récit" });
  await expect(passage.getByRole("article", { name: "Les notes de Léo" })).toContainText("La colocation est meublée");
  const message = passage.getByRole("article", { name: "Le message de la gestionnaire" });
  await expect(message).not.toContainText("De la gestionnaire");
  await expect(message).toContainText("chaque locataire verse une caution");
  await expect(passage.getByText("Texte A —")).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("story-documents-labelled.png") });
  // With room, the two documents sit side by side; on a phone they stack.
  const notesBox = await passage.getByRole("article", { name: "Les notes de Léo" }).boundingBox();
  const messageBox = await message.boundingBox();
  expect(Math.abs(notesBox!.y - messageBox!.y)).toBeLessThan(4);
  expect(messageBox!.x).toBeGreaterThan(notesBox!.x + notesBox!.width - 1);
  // Side by side, both boxes have the same height.
  expect(Math.abs(notesBox!.height - messageBox!.height)).toBeLessThan(2);
  await page.setViewportSize({ width: 390, height: 844 });
  const stackedNotes = await passage.getByRole("article", { name: "Les notes de Léo" }).boundingBox();
  const stackedMessage = await message.boundingBox();
  expect(stackedMessage!.y).toBeGreaterThan(stackedNotes!.y + stackedNotes!.height - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("story-documents-mobile.png") });
  await page.setViewportSize({ width: 1440, height: 1050 });
  // As generated from now on: structured documents with sender and recipient.
  story = {
    title: "Deux messages pour Léo",
    text: labelled.text,
    documents: [
      { kind: "note", title: "Les notes de Léo", text: "La colocation est meublée et coûte 540 euros par mois. Il doit déménager le 15." },
      { kind: "message", title: "Réservation de la colocation", from: "Mme Martin", to: "Léo", text: "Bonjour Léo, pour réserver la chambre, versez une caution de 540 euros à la signature. Bien cordialement." },
    ],
  };
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const structured = passage.getByRole("article", { name: "Réservation de la colocation" });
  await expect(structured).toContainText("De Mme Martin");
  await expect(structured).toContainText("À Léo");
  await page.screenshot({ path: test.info().outputPath("story-documents-structured.png") });
});
test("a vocabulary question with a situation shows it in a box and asks its real question as the heading", async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 1440, height: 1050 });
  const vocabulary = { ...activity, skill: "vocabulary", learningStage: "recall" };
  const questions = [
    { id: "q6", question: "Pour financer ses projets futurs sans emprunter, Sarah met systématiquement une partie de son salaire de côté chaque mois. Quel verbe décrit son action ?", practiceFormat: "choice", responseType: "choice", options: ["recycler", "économiser", "louer", "préserver"] },
    { id: "q7", question: "Quelle mesure est durable ?", practiceFormat: "choice", responseType: "choice", options: ["Réutiliser les tasses", "Tout jeter", "Augmenter les déchets", "Gaspiller l’eau"] },
  ];
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: {
    task: { ...task, activity: vocabulary }, resources: null, history: [],
    attempt: { ...attempt(), activity: vocabulary, exercise: { ...exercise, questions } },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  await expect(page.locator("[data-choice-situation]")).toContainText("Sarah met systématiquement une partie de son salaire de côté");
  await expect(page.getByRole("heading", { name: "Quel verbe décrit son action ?", exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("vocabulary-situation.png") });
  // A question without a situation is its own heading, with no box.
  await nextQuestion(page);
  await expect(page.getByRole("heading", { name: "Quelle mesure est durable ?", exact: true })).toBeVisible();
  await expect(page.locator("[data-choice-situation]")).toHaveCount(0);
});
test("a message and a text to complete show as a message and a titled text, with named people", async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 1440, height: 1050 });
  const gap = (id: string, options: string[]) => ({ id, options });
  const texts = {
    ...exercise,
    title: "Conseiller selon une condition",
    instructions: "2 parties : Le message, L’annonce.",
    questions: [
      {
        id: "s1-q1", section: "Le message", questionType: "phrase_completion", question: "Complétez le message.",
        practiceFormat: "conversation_gaps", responseType: "conversation", textLayout: "message", options: [],
        speakerNames: { A: "Léo", B: "Mme Martin" },
        turns: [
          { speaker: "A", french: "Bonjour Madame Martin,", english: "Hello Mrs Martin," },
          { speaker: "A", french: "Si le studio {{g1}} encore libre lundi, je viendrai le visiter à 18 h.", english: "If the studio is still free on Monday, I will come and see it at 6 pm." },
          { speaker: "A", french: "Si vous acceptiez une caution plus basse, je {{g2}} le bail dès cette semaine.", english: "If you accepted a lower deposit, I would sign the lease this week." },
          { speaker: "A", french: "Bien cordialement, Léo", english: "Kind regards, Léo" },
        ],
        gaps: [gap("g1", ["est", "était", "sera", "serait"]), gap("g2", ["signerais", "signerai", "signais", "signe"])],
      },
      {
        id: "s2-q1", section: "L’annonce", questionType: "phrase_completion", question: "Complétez l’annonce.",
        practiceFormat: "conversation_gaps", responseType: "conversation", textLayout: "text", options: [],
        textTitle: "Chambre à louer — quartier de la gare",
        turns: [
          { speaker: "A", french: "Chambre meublée de 14 m² dans une colocation calme, à cinq minutes de la gare.", english: "Furnished 14 m² room in a quiet flatshare." },
          { speaker: "A", french: "Si votre dossier {{g1}} complet avant vendredi, vous pourrez emménager le 1er du mois.", english: "If your file is complete before Friday, you can move in on the 1st." },
          { speaker: "A", french: "Si vous aviez un animal, il {{g2}} demander l’accord des colocataires.", english: "If you had a pet, you would have to ask the flatmates." },
        ],
        gaps: [gap("g1", ["est", "était", "sera", "serait"]), gap("g2", ["faudrait", "faudra", "fallait", "faut"])],
      },
    ],
  };
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: {
    task, resources: null, history: [], attempt: { ...attempt(), exercise: texts },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const message = page.getByRole("article", { name: "Le message" });
  await expect(message).toBeVisible();
  await expect(message.getByText("Mme Martin")).toBeVisible();
  await expect(page.getByText("Interlocuteur A")).toHaveCount(0);
  await page.locator("[data-gap-panel]").getByRole("radio", { name: /était/ }).click();
  await expect(message.getByRole("button", { name: "Lacune 1 : était" })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("grammar-message.png"), fullPage: true });
  await nextQuestion(page);
  const notice = page.getByRole("article", { name: "Chambre à louer — quartier de la gare" });
  await expect(notice.getByRole("heading", { name: "Chambre à louer — quartier de la gare" })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("grammar-notice.png"), fullPage: true });
});
test("a grammar activity in parts labels each part, keeps the story to its part and plays listening sentences", async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 1440, height: 1050 });
  const mcq = (id: string, section: string, question: string, extra: Record<string, unknown> = {}) => ({
    id, section, question, questionType: "form_choice", practiceFormat: "choice", responseType: "choice",
    options: ["choisirait", "choisira", "choisissait", "a choisi"], ...extra,
  });
  const parts = {
    ...exercise,
    title: "Conseiller Léo selon une condition",
    instructions: "3 parties : Le récit, Choisir la forme, Écouter et distinguer.",
    story: { title: "Le choix de Léo", text: "Léo hésite encore entre deux logements. Si le studio coûtait moins cher, il le choisirait sans attendre. S’il garde la colocation, il économisera de l’argent." },
    questions: [
      mcq("s1-q1", "Le récit", "Que révèle « il le choisirait » sur le prix du studio ?"),
      mcq("s2-q1", "Choisir la forme", "Si Léo trouvait un garant, il ___ le studio."),
      mcq("s3-q1", "Écouter et distinguer", "Écoutez Léo et choisissez la phrase entendue.", {
        audioText: "Il choisirait le studio.",
        options: ["Il choisirait le studio.", "Il choisira le studio.", "Il choisissait le studio.", "Il a choisi le studio."],
      }),
    ],
  };
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: {
    task, resources: null, history: [], attempt: { ...attempt(), exercise: parts },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  await expect(page.getByText("Partie 1 · Le récit")).toBeVisible();
  await expect(page.getByText("Si le studio coûtait moins cher")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("grammar-part-story.png"), fullPage: true });
  await nextQuestion(page);
  await expect(page.getByText("Partie 2 · Choisir la forme")).toBeVisible();
  // The story belongs to its own part only.
  await expect(page.getByText("Si le studio coûtait moins cher")).toHaveCount(0);
  await nextQuestion(page);
  await expect(page.getByText("Partie 3 · Écouter et distinguer")).toBeVisible();
  await expect(page.locator("[data-choice-listen]")).toBeVisible();
  // Hearing each option would give the answer away.
  await expect(page.getByRole("button", { name: /Écouter la réponse/ })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("grammar-part-listen.png"), fullPage: true });
});
const exercise = {
  format: "interactive",
  title: "Préparer une sortie",
  instructions: "Complétez les trois phrases.",
  hints: ["Le subjonctif suit la nécessité."],
  questions: [0, 1, 2].map((i) => ({
    id: `q${i}`,
    question: `Il faut que tu ___ prêt (${i + 1}).`,
    practiceFormat: "typed_gap",
    responseType: "text",
    options: [],
  })),
};
function attempt(id = "attempt-1") {
  return {
    id,
    requestId: "0b1cc982-3a2f-44a0-a03d-b6897a10a402",
    scheduleId: task.scheduleId,
    activityId: activity.id,
    activity,
    status: "in_progress",
    provider: "gemini",
    exercise,
    responses: {},
    revision: 0,
    feedback: null,
    helpUsed: false,
    error: null,
    createdAt: "2026-10-13T06:00:00Z",
    completedAt: null,
    writingPrompt: null,
    submissions: [],
  };
}
const count = (page: Page) => page.locator("[data-quiz-count]");
const nextQuestion = (page: Page) => page.getByRole("button", { name: "Question suivante", exact: true }).click();
/** What the server sends with a corrected attempt, made by the same code from the same stored shapes. */
function resultsOf(
  questions: unknown[],
  responses: Record<string, string>,
  feedback: { answers: { questionId: string; verdict: string; correction?: string; explanation?: string }[] },
) {
  const list = questions as ActivityQuestion[];
  const analysed = list.map((question, index) => {
    const stored = feedback.answers.find((answer) => answer.questionId === question.id);
    return analyseItem({
      item: fromActivityQuestion(question),
      number: index + 1,
      raw: { text: responses[question.id] },
      graded: (stored?.verdict ?? null) as "correct" | "partial" | "incorrect" | null,
      stored: stored as never,
    });
  });
  return activityResultsFrom(list, analysed);
}
/** The activity brief (instructions, focus tags, help, resources) starts folded. */
async function openBrief(page: Page) {
  const toggle = page.getByRole("button", { name: "Consigne et objectifs" });
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
}
async function setup(page: Page) {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
}

test("vocabulary activities use the shared quiz cards and restore their question and answers", async ({ page }) => {
  await setup(page);
  const vocabulary = { ...activity, skill: "vocabulary", learningStage: "recognition" };
  const questions = [
    { id: "q1", question: "Dans « Nous voulons réduire les déchets », quelle est la fonction de « réduire » ?", practiceFormat: "choice", responseType: "choice", options: ["réduire", "budget", "durable", "économiser"] },
    { id: "q2", question: "Quelle mesure est durable ?", practiceFormat: "choice", responseType: "choice", options: ["Réutiliser les tasses", "Tout jeter", "Augmenter les déchets", "Gaspiller l’eau"] },
  ];
  let savedResponses: Record<string, string> = {};
  let savedRevision = 0;
  await page.route("**/api/scheduled-activities**", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      if (body.action === "save") { savedResponses = body.responses; savedRevision++; }
      return route.fulfill({ json: { revision: savedRevision } });
    }
    return route.fulfill({ json: { task: { ...task, activity: vocabulary }, resources: null,
      history: [{ id: "attempt-1", title: "Pratique du vocabulaire", status: "in_progress", format: "interactive", createdAt: "2026-10-13T06:00:00Z", helpUsed: false }],
      attempt: { ...attempt(), activity: vocabulary, responses: savedResponses, revision: savedRevision, exercise: { ...exercise, questions } },
    } });
  });
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  await expect(count(page)).toHaveText("Question 1 sur 2");
  const prompt = page.getByRole("heading", { name: /quelle est la fonction de/ });
  await expect(prompt).toHaveText("Dans Nous voulons réduire les déchets, quelle est la fonction de réduire ?");
  await expect(page.getByText(questions[1].question, { exact: true })).toHaveCount(0);
  const firstOption = page.getByRole("radio", { name: /réduire/ });
  await expect(page.getByRole("button", { name: /Écouter la question/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Écouter la réponse/ })).toHaveCount(4);
  await page.route("**/api/vocabulary/audio?**", (route) => route.fulfill({ status: 503, json: { error: "Audio indisponible" } }));
  await page.getByRole("button", { name: /Écouter la réponse/ }).first().click();
  await expect(firstOption).toHaveAttribute("aria-checked", "false");
  await firstOption.click();
  await expect(firstOption).toHaveAttribute("aria-checked", "true");
  await nextQuestion(page);
  await expect(page.locator("[data-quiz-primary]")).toBeVisible();
  await expect.poll(() => savedResponses.q1).toBe("réduire");
  await page.reload();
  await expect(count(page)).toHaveText("Question 2 sur 2");
  await page.getByRole("radio", { name: /Réutiliser les tasses/ }).click();
  await expect(page.locator('[data-quiz-primary="finish"]')).toHaveText(/Corriger mon quiz/);
  await page.getByRole("button", { name: "Question précédente", exact: true }).click();
  await expect(firstOption).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: test.info().outputPath("vocabulary-quiz.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.locator("body *").evaluateAll((elements) => elements.filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1 && !element.closest(".sr-only, .page-wash") && getComputedStyle(element).position !== "fixed").map((element) => ({ tag: element.tagName, class: String(element.className) })).slice(0, 20))).toEqual([]);
});
test("activity focus tags support expression hover and click actions", async ({ page }) => {
  await setup(page);
  await page.route("**/api/scheduled-activities?**", (route) => route.fulfill({ json: {
    task, resources: null,
    history: [{ id: "attempt-1", title: exercise.title, status: "in_progress", format: "interactive", createdAt: "2026-10-13T06:00:00Z", helpUsed: true }],
    attempt: { ...attempt(), helpUsed: true },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  await openBrief(page);
  const tag = page.getByRole("button", { name: "bien que", exact: true });
  await tag.hover();
  await expect(page.locator(".interactive-word-hover-box")).toBeVisible();
  await tag.click();
  await expect(page.getByRole("dialog", { name: "Actions pour bien que" })).toBeVisible();
});

test("activity timer pauses, resumes and restores saved time without counting time away", async ({ page }) => {
  await setup(page);
  await page.clock.install();
  await page.route("**/api/scheduled-activities?**", (route) => route.fulfill({ json: {
    task, resources: null, history: [{ id: "attempt-1", title: exercise.title, status: "in_progress", format: "interactive", createdAt: "2026-10-13T06:00:00Z", helpUsed: false }], attempt: attempt(),
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const timer = page.getByRole("timer", { name: "Temps écoulé" });
  const pause = page.getByRole("button", { name: "Mettre le chronomètre en pause" });
  const resume = page.getByRole("button", { name: "Reprendre le chronomètre" });
  await expect(pause).toBeVisible();
  await page.clock.fastForward(5000);
  await pause.click();
  const paused = await timer.innerText();
  expect(paused).not.toBe("00:00");
  await page.clock.fastForward(10000);
  await expect(timer).toHaveText(paused);
  await resume.click();
  await page.clock.fastForward(5000);
  await pause.click();
  const saved = await timer.innerText();
  expect(saved).not.toBe(paused);
  await page.reload();
  await expect(resume).toBeVisible();
  await expect(timer).toHaveText(saved);
  await page.clock.fastForward(10000);
  await expect(timer).toHaveText(saved);
  await page.route("**/api/scheduled-activities?**", (route) => route.fulfill({ json: {
    task, resources: null, history: [{ id: "attempt-1", title: exercise.title, status: "completed", format: "interactive", createdAt: "2026-10-13T06:00:00Z", helpUsed: false }], attempt: { ...attempt(), status: "completed" },
  } }));
  await page.reload();
  const timerGroup = page.getByRole("group", { name: "Chronomètre de l’activité" });
  await expect(timerGroup).toContainText("Temps passé");
  await expect(timerGroup.getByRole("button")).toHaveCount(0);
  await page.clock.fastForward(5000);
  await expect(timer).toHaveText(saved);
});

test("reading mission shows its two texts and quiz inside Activities", async ({ page }) => {
  await setup(page);
  const reading = {
    ...activity,
    id: "reading-mission",
    skill: "reading",
    category: "reading",
    title: "Distinguer faits et opinions",
    guidance: "Comparez deux avis sur le transport.",
    learningStage: "recognition",
    focusItems: [],
  };
  const readingExercise = {
    format: "reading",
    title: "Deux avis sur le trajet",
    instructions: "Lisez les deux textes puis répondez aux questions.",
    passages: [
      { title: "Texte A — Un trajet partagé", text: "Le trajet coûte dix euros. Camille estime que c'est pratique." },
      { title: "Texte B — Un trajet en bus", text: "Le bus part à huit heures. Alex préfère ce moyen de transport." },
    ],
    questions: [{
      id: "q1",
      question: "Quel fait est vérifiable dans le texte A ?",
      practiceFormat: "choice",
      responseType: "choice",
      options: ["Le prix du trajet", "Le confort ressenti", "La préférence de Camille", "Le goût d'Alex"],
    }, {
      id: "q2",
      question: "À quelle heure part le bus dans le texte B ?",
      practiceFormat: "choice",
      responseType: "choice",
      options: ["À sept heures", "À huit heures", "À neuf heures", "À dix heures"],
    }],
    hints: [],
  };
  await page.route("**/api/scheduled-activities**", (route) => route.request().method() === "POST" ? route.fulfill({ json: { revision: 1 } }) : route.fulfill({ json: {
    task: { ...task, activity: reading },
    resources: null,
    history: [{ id: "attempt-1", title: readingExercise.title, status: "in_progress", format: "reading", createdAt: "2026-10-13T06:00:00Z", helpUsed: false }],
    attempt: { ...attempt(), activity: reading, activityId: reading.id, exercise: readingExercise },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=reading-mission");
  await expect(page.getByText("Texte A — Un trajet partagé")).toBeVisible();
  await expect(page.getByText("Texte B — Un trajet en bus")).toBeVisible();
  await expect(page.getByText("Quel fait est vérifiable dans le texte A ?")).toBeVisible();
  await expect(page.getByText("À quelle heure part le bus dans le texte B ?")).toHaveCount(0);
  const firstOption = page.getByRole("radio", { name: /Le prix du trajet/ });
  await expect(firstOption).toBeVisible();
  await firstOption.locator(".interactive-word", { hasText: "prix" }).hover();
  await expect(page.locator(".interactive-word-hover-box")).toBeVisible();
  await page.getByRole("radio", { name: /Le confort ressenti/ }).click();
  await expect(page.getByRole("radio", { name: /Le confort ressenti/ })).toHaveAttribute("aria-checked", "true");
  await firstOption.click();
  await nextQuestion(page);
  await expect(page.getByText("À quelle heure part le bus dans le texte B ?")).toBeVisible();
  await expect(page.getByText("Quel fait est vérifiable dans le texte A ?")).toHaveCount(0);
  // The texts stay beside every question.
  await expect(page.getByText("Texte A — Un trajet partagé")).toBeVisible();
  await page.getByRole("button", { name: "Question précédente", exact: true }).click();
  await expect(firstOption).toHaveAttribute("aria-checked", "true");
});
test("reading correction separates the chosen and correct answers", async ({ page }) => {
  await setup(page);
  const reading = { ...activity, skill: "reading", category: "reading", id: "reading-review", focusItems: [] };
  const question = {
    id: "q1", question: "Quel conseil donne le syndic ?", responseType: "choice", practiceFormat: "choice",
    options: ["Installer soi-même", "Ignorer l'aide", "Demander un devis", "Attendre"], correctIndex: 2, explanation: "Le texte B recommande un devis détaillé.",
  };
  const feedback = {
    summary: "À revoir.", nextStep: "Repérez le conseil dans le texte B.",
    answers: [{ questionId: "q1", verdict: "incorrect", correction: "Demander un devis", explanation: "Le texte B recommande un devis détaillé.", alternatives: [] }],
  };
  const responses = { q1: "Installer soi-même" };
  await page.route("**/api/scheduled-activities?**", (route) => route.fulfill({ json: {
    task: { ...task, activity: reading }, resources: null,
    history: [{ id: "attempt-1", title: "Lecture", status: "completed", format: "reading", createdAt: "2026-10-13T06:00:00Z", helpUsed: false }],
    attempt: { ...attempt(), activity: reading, activityId: reading.id, status: "completed", exercise: {
      format: "reading", title: "Lecture", instructions: "Lisez les deux textes puis répondez aux questions.",
      passages: [{ title: "Texte A", text: "Un texte de lecture." }, { title: "Texte B", text: "Le syndic recommande un devis détaillé." }],
      questions: [question], hints: [],
    }, responses, feedback, results: resultsOf([question], responses, feedback) },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=reading-review");
  const results = page.locator("[data-quiz-results]");
  await expect(results.locator('[data-review-cell="Votre réponse"]')).toContainText("Installer soi-même");
  await expect(results.locator('[data-review-cell="Bonne réponse"]')).toContainText("Demander un devis");
  await expect(results.locator("[data-review-why]")).toContainText("Le texte B recommande un devis détaillé.");
  await expect(results.locator("[data-results-next]")).toContainText("Repérez le conseil dans le texte B.");
  // The texts leave the results, and come back with the questions.
  await expect(page.getByText("Un texte de lecture.")).toHaveCount(0);
  await page.locator("[data-results-open]").click();
  await expect(page.getByText("Un texte de lecture.")).toBeVisible();
  const correctedOption = page.getByRole("radio", { name: /Demander un devis/ });
  await expect(correctedOption).toContainText("Bonne réponse");
  await expect(page.getByRole("radio", { name: /Installer soi-même/ })).toContainText("Votre réponse");
  // The row is locked, but its words still explain themselves.
  await correctedOption.locator(".interactive-word", { hasText: "devis" }).hover();
  await expect(page.locator(".interactive-word-hover-box")).toBeVisible();
  await expect(correctedOption).toHaveAttribute("aria-checked", "false");
});
test("reading activity keeps its current question and unsaved answer after an immediate refresh", async ({ page }) => {
  await setup(page);
  const value = {
    ...attempt(),
    exercise: {
      format: "reading", title: "Lecture à reprendre", instructions: "Comparez les deux textes.", hints: [],
      passages: [{ title: "Texte A", text: "Le bus arrive à huit heures." }, { title: "Texte B", text: "Le tram arrive à neuf heures." }],
      questions: [1, 2].map((i) => ({ id: `q${i}`, question: `Question de lecture ${i}`, practiceFormat: "choice", responseType: "choice", options: ["Le bus", "Le tram", "Le train", "Le vélo"] })),
    },
  };
  await page.route("**/api/scheduled-activities**", (route) => route.request().method() === "GET"
    ? route.fulfill({ json: { task, resources: null, history: [{ id: value.id, status: "in_progress" }], attempt: value } })
    : route.fulfill({ status: 503, json: { error: "Offline save test" } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  await expect(page.getByText("Question de lecture 1", { exact: true })).toBeVisible();
  await nextQuestion(page);
  await page.getByRole("radio", { name: /Le tram/ }).click();
  // Refused by the server, so the answer stays here and says so.
  await expect(page.locator('[data-quiz-alert="save"]')).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.evaluate(() => { window.onbeforeunload = null; });
  await page.reload();
  await expect(page.getByText("Question de lecture 2", { exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Le tram/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Copie locale récupérée.")).toBeVisible();
});
test("a newer local writing draft resumes automatically before the server can save it", async ({ page }) => {
  await setup(page);
  const prompt = {
    id: "refresh-writing", lessonId: null, promptType: "scheduled_activity", title: "Un texte à reprendre",
    instructions: "Décrivez votre trajet.", englishInstructions: null, examType: "general", minWords: null,
    maxWords: null, tagsJson: "[]", generated: false, suggestedWords: 60, targetCefr: "B1", createdAt: "2026-10-14T06:00:00Z",
  };
  const value = { ...attempt(), exercise: { format: "writing", title: prompt.title, instructions: prompt.instructions, suggestedWords: 60, hints: [] }, writingPrompt: prompt };
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: { task, resources: null, history: [{ id: value.id, status: "in_progress" }], attempt: value } }));
  await page.route("**/api/writing/draft**", (route) => route.request().method() === "GET"
    ? route.fulfill({ json: { draft: { text: "Ancien texte.", revision: 2, snapshotsJson: "[]", updatedAt: "2026-10-14T06:00:00Z" } } })
    : route.fulfill({ status: 503, json: { error: "Offline save test" } }));
  await page.route("**/api/writing/history**", (route) => route.fulfill({ json: { items: [], total: 0 } }));
  await page.route("**/api/writing/learning**", (route) => route.fulfill({ json: { versions: [] } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const editor = page.getByLabel("Votre réponse", { exact: true });
  await expect(editor).toHaveValue("Ancien texte.");
  await editor.fill("Mon nouveau texte contient déjà des idées précises.");
  await page.reload();
  await expect(editor).toHaveValue("Mon nouveau texte contient déjà des idées précises.");
});

test("collection resumes the saved attempt and toggles completion from cards and lists", async ({
  page,
}) => {
  await setup(page);
  const tasks = [
    {
      ...task,
      activity: { ...activity, checked: false },
      resumeAttemptId: "attempt-1",
    },
  ];
  let writes = 0,
    generations = 0;
  await page.route("**/api/schedule/browser-schedule/day", (route) => {
    const body = route.request().postDataJSON();
    tasks[0].activity.checked = body.checked;
    writes++;
    return route.fulfill({ json: { day: {} } });
  });
  await page.route("**/api/scheduled-activities**", (route) => {
    if (route.request().method() === "POST") {
      generations++;
      return route.fulfill({ json: {} });
    }
    const url = new URL(route.request().url());
    if (url.searchParams.has("attempt"))
      return route.fulfill({ json: { attempt: attempt() } });
    if (url.searchParams.has("activity"))
      return route.fulfill({
        json: {
          task: tasks[0],
          resources: null,
          history: [
            {
              id: "attempt-1",
              status: "in_progress",
              title: exercise.title,
              createdAt: "2026-10-13T06:00:00Z",
            },
          ],
          attempt: attempt(),
        },
      });
    return route.fulfill({ json: { tasks } });
  });
  await page.goto("/flashcards?tab=activities");
  const collection = page.getByRole("region", { name: "Activités planifiées" });
  await collection
    .getByRole("tab", { name: "Toutes les activités", exact: true })
    .click();
  // 12.15: a card's one action is « Reprendre » (the list keeps « Reprendre l’activité »).
  await expect(
    collection.getByRole("button", { name: /^Reprendre : / }),
  ).toBeVisible();
  await collection
    .getByRole("button", { name: /^Marquer comme terminée :/ })
    .click();
  await expect(
    collection.getByRole("button", { name: /^Marquer comme non terminée :/ }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(writes).toBe(1);
  await collection
    .getByRole("tab", { name: "Vue liste", exact: true })
    .click();
  await collection
    .getByRole("button", { name: /^Marquer comme non terminée :/ })
    .click();
  await expect(
    collection.getByRole("button", { name: /^Marquer comme terminée :/ }),
  ).toHaveAttribute("aria-pressed", "false");
  expect(writes).toBe(2);
  await page.reload();
  // Filters reset to today's activities after a reload.
  await collection
    .getByRole("tab", { name: "Toutes les activités", exact: true })
    .click();
  await expect(
    collection.getByRole("button", { name: /^Reprendre l’activité :/ }),
  ).toBeVisible();
  await collection
    .getByRole("button", { name: /^Reprendre l’activité :/ })
    .click();
  await expect(page).toHaveURL(/attempt=attempt-1/);
  await expect(
    page.getByRole("heading", { name: exercise.title, exact: true }),
  ).toBeVisible();
  expect(generations).toBe(0);
});
test("recall mission generates, saves, explains, resumes history and starts fresh without auto-completion", async ({
  page,
}) => {
  await setup(page);
  let value: any = null,
    generation = 0,
    validations = 0;
  const history: any[] = [];
  const questions = [0, 1, 2].map((i) => ({
    id: `q${i}`,
    question: `Il faut que tu ___ prêt (${i + 1}).`,
    practiceFormat: "choice",
    responseType: "choice",
    options: ["sois", "es", "seras"],
    correctIndex: 0,
    explanation: "Il faut que exprime la nécessité et exige le subjonctif présent du verbe être.",
  }));
  await page.route("**/api/schedule/browser-schedule/day", async (route) => {
    validations++;
    await route.fulfill({ json: { day: {} } });
  });
  await page.route("**/api/scheduled-activities**", async (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "GET") {
      if (url.searchParams.has("attempt"))
        return route.fulfill({ json: { attempt: value } });
      return route.fulfill({
        json: {
          task,
          resources: {
            candidates: [],
            selected: null,
            createHref: "/grammar?topic=subjonctif-present",
            topicKey: "grammar:subjonctif-present",
          },
          history,
          attempt: value?.status === "completed" ? null : value,
        },
      });
    }
    const body = route.request().postDataJSON();
    if (body.action === "generate") {
      generation++;
      value = { ...attempt(`attempt-${generation}`), exercise: { ...exercise, questions } };
      history.unshift({
        id: value.id,
        status: value.status,
        format: "interactive",
        title: exercise.title,
        createdAt: value.createdAt,
        helpUsed: false,
      });
      return route.fulfill({ json: { attempt: value } });
    }
    if (body.action === "save") {
      value.responses = body.responses;
      value.revision++;
      return route.fulfill({ json: { revision: value.revision } });
    }
    if (body.action === "help") {
      value.helpUsed = true;
      return route.fulfill({ json: { ok: true } });
    }
    if (body.action === "evaluate") {
      value.status = "completed";
      history[0].status = "completed";
      value.feedback = {
        summary: "Vous avez correctement employé le subjonctif.",
        nextStep: "Exprimez maintenant votre volonté.",
        answers: questions.map((q) => ({
          questionId: q.id,
          verdict: "correct",
          correction: "sois",
          explanation:
            "Il faut que exprime la nécessité et exige le subjonctif présent du verbe être.",
          alternatives: [],
        })),
      };
      value.results = resultsOf(questions, value.responses, value.feedback);
      return route.fulfill({ json: { attempt: value } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto(
    "/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission",
  );
  await openBrief(page);
  const mission = page.getByRole("region", { name: "Mission planifiée" });
  await expect(
    mission.getByRole("heading", { name: "Préparer une sortie" }),
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("recall-mission.png"),
    fullPage: true,
  });
  expect(generation).toBe(1);
  await expect(
    mission.getByText("Le subjonctif suit la nécessité."),
  ).toHaveCount(0);
  await expect(
    mission.getByRole("button", { name: "Créer la leçon" }),
  ).toHaveCount(0);
  for (let i = 0; i < 3; i++) {
    await expect(count(page)).toHaveText(`Question ${i + 1} sur 3`);
    await mission.getByRole("radio", { name: /sois/ }).click();
    await expect(mission.getByRole("radio", { name: /sois/ })).toHaveAttribute("aria-checked", "true");
    if (i < 2) await nextQuestion(page);
  }
  await expect.poll(() => Object.keys(value.responses).length).toBe(3);
  await mission.locator('[data-quiz-primary="finish"]').click();
  await expect(mission.locator("[data-results-score]")).toContainText("3 sur 3");
  await expect(mission.locator("[data-results-next]")).toContainText("Exprimez maintenant votre volonté.");
  await page.screenshot({
    path: test.info().outputPath("ai-feedback.png"),
    fullPage: true,
  });
  expect(validations).toBe(0);
  await mission
    .getByRole("button", { name: "Valider l’activité", exact: true })
    .click();
  await expect.poll(() => validations).toBe(1);
  await mission
    .getByRole("button", { name: "Nouvelle pratique", exact: true })
    .click();
  await expect.poll(() => generation).toBe(2);
  expect(history).toHaveLength(2);
  // A new attempt starts on its own first question, with nothing chosen.
  await expect(count(page)).toHaveText("Question 1 sur 3");
  await expect(mission.getByRole("radio", { name: /sois/ })).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await expect(
    mission.getByRole("heading", { name: "Préparer une sortie" }),
  ).toBeVisible();
  expect(generation).toBe(2);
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
test("starting over explains the reset, removes every version and creates a fresh first one", async ({ page }) => {
  await setup(page);
  let value: any = null,
    generation = 0,
    resets = 0;
  let history: any[] = [];
  await page.route("**/api/scheduled-activities**", async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (method === "GET") {
      if (url.searchParams.has("attempt")) return route.fulfill({ json: { attempt: value } });
      return route.fulfill({
        json: {
          task,
          resources: { candidates: [], selected: null, createHref: "/grammar?topic=subjonctif-present", topicKey: "grammar:subjonctif-present" },
          history,
          attempt: value,
        },
      });
    }
    const body = route.request().postDataJSON();
    if (method === "DELETE") {
      expect(body).toMatchObject({ all: true, scheduleId: "browser-schedule", activityId: "browser-mission" });
      resets++;
      const deleted = history.map((item) => item.id);
      history = [];
      value = null;
      return route.fulfill({ json: { ok: true, deleted } });
    }
    if (body.action === "generate") {
      generation++;
      value = attempt(`attempt-${generation}`);
      history.unshift({ id: value.id, status: value.status, format: "interactive", title: exercise.title, createdAt: value.createdAt, helpUsed: false });
      return route.fulfill({ json: { attempt: value } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  await openBrief(page);
  const mission = page.getByRole("region", { name: "Mission planifiée" });
  await expect(mission.getByRole("heading", { name: "Préparer une sortie" })).toBeVisible();
  await expect.poll(() => generation).toBe(1);
  await mission.getByRole("button", { name: /^Historique/ }).click();
  await mission.getByRole("button", { name: "Nouvelle pratique", exact: true }).first().click();
  await expect.poll(() => generation).toBe(2);
  await mission.getByRole("button", { name: /^Historique/ }).click();
  await mission.getByRole("button", { name: "Recommencer à zéro" }).click();
  const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog"));
  await expect(dialog.getByText("Recommencer cette activité à zéro ?")).toBeVisible();
  await expect(dialog.getByText(/Toutes les pratiques de cette activité seront supprimées/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("restart-dialog.png"), animations: "disabled" });
  // Cancelling keeps everything.
  await dialog.getByRole("button", { name: "Annuler" }).click();
  expect(resets).toBe(0);
  await mission.getByRole("button", { name: /^Historique/ }).click();
  await mission.getByRole("button", { name: "Recommencer à zéro" }).click();
  // 12.15: « Vos pratiques » is the shared Popover, which fades out as the confirmation opens; the
  // confirmation is the alert dialog.
  await page.getByRole("alertdialog").getByRole("button", { name: "Recommencer à zéro" }).click();
  await expect.poll(() => resets).toBe(1);
  await expect.poll(() => generation).toBe(3);
  expect(history.map((item) => item.id)).toEqual(["attempt-3"]);
  await mission.getByRole("button", { name: /^Historique/ }).click();
  await expect(mission.getByRole("button", { name: "Historique (1)" })).toBeVisible();
});
test("discovery offers material first and remembers a selected matching resource", async ({
  page,
}) => {
  await setup(page);
  let generation = 0,
    selected = "";
  const resource = {
    id: "lesson-1",
    title: "Le subjonctif présent",
    href: "/grammar/lesson-1",
  };
  await page.route("**/api/scheduled-activities**", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: {
          task: {
            ...task,
            activity: {
              ...activity,
              learningStage: "discovery",
              guidance: "Découvrez le subjonctif présent.",
            },
          },
          resources: {
            candidates: [resource],
            selected: resource,
            createHref: "/grammar?topic=subjonctif-present",
          },
          history: [],
          attempt: null,
        },
      });
    const body = route.request().postDataJSON();
    if (body.action === "generate") generation++;
    if (body.action === "resource") {
      selected = body.resourceId;
      return route.fulfill({ json: { resource } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto(
    "/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission",
  );
  await openBrief(page);
  // Saved lessons are listed under « Leçon de référence ».
  await page.getByText("Leçon de référence", { exact: true }).click();
  const lesson = page.getByRole("button", { name: new RegExp(resource.title) });
  await expect(lesson).toBeVisible();
  expect(generation).toBe(0);
  await lesson.click();
  await expect.poll(() => selected).toBe(resource.id);
  await expect(page.getByRole("dialog", { name: resource.title })).toBeVisible();
  await expect(page).toHaveURL(/flashcards\?tab=activities/);
});

test("automatic AI generation opens a writing mission and preserves its draft with recall help hidden", async ({
  page,
}) => {
  await setup(page);
  let value: any = null;
  let draft = {
    text: "",
    revision: 0,
    snapshotsJson: "[]",
    updatedAt: "2026-10-13T06:00:00Z",
  };
  const writingExercise = {
    format: "writing",
    title: "Un dialogue avant la sortie",
    instructions:
      "Écrivez cinq répliques exprimant volonté et nécessité pour préparer une sortie de groupe.",
    suggestedWords: 60,
    hints: ["Il faut que est suivi du subjonctif."],
  };
  await page.route("**/api/scheduled-activities**", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: {
          task,
          resources: {
            candidates: [],
            selected: null,
            createHref: "/grammar?topic=subjonctif-present",
          },
          history: value
            ? [
                {
                  id: value.id,
                  status: value.status,
                  title: writingExercise.title,
                  createdAt: value.createdAt,
                },
              ]
            : [],
          attempt: value,
        },
      });
    const body = route.request().postDataJSON();
    if (body.action === "help") return route.fulfill({ json: { ok: true } });
    // Automatic provider: starting the practice returns the generated mission.
    value = {
      ...attempt(),
      exercise: writingExercise,
      writingPrompt: {
        id: "writing-activity",
        lessonId: null,
        promptType: "scheduled_activity",
        title: writingExercise.title,
        instructions: writingExercise.instructions,
        englishInstructions: null,
        examType: "general",
        minWords: null,
        maxWords: null,
        tagsJson: "[]",
        generated: false,
        suggestedWords: 60,
        targetCefr: "B2",
        createdAt: "2026-10-13T06:00:00Z",
      },
    };
    return route.fulfill({ json: { attempt: value } });
  });
  await page.route("**/api/writing/draft**", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { draft } });
    const body = route.request().postDataJSON();
    draft = { ...draft, text: body.text, revision: draft.revision + 1 };
    return route.fulfill({ json: { draft } });
  });
  await page.goto(
    "/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission",
  );
  const start = page.getByRole("button", { name: "Pratiquer", exact: true });
  if (await start.isVisible()) await start.click();
  await expect(
    page.getByText(writingExercise.instructions, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: writingExercise.title, exact: true }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("heading", {
      name: "Historique de vos essais",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "La consigne", exact: true }),
  ).toHaveCount(1);
  const historyControl = page.getByRole("button", {
    name: "Historique (1)",
    exact: true,
  });
  const newControl = page.getByRole("button", {
    name: "Nouvelle pratique",
    exact: true,
  });
  const completeControl = page.getByRole("button", {
    name: "Valider l’activité",
    exact: true,
  });
  expect(
    Math.abs(
      (await historyControl.boundingBox())!.y -
        (await newControl.boundingBox())!.y,
    ),
  ).toBeLessThan(2);
  expect(
    Math.abs(
      (await completeControl.boundingBox())!.y -
        (await newControl.boundingBox())!.y,
    ),
  ).toBeLessThan(2);
  expect(
    await newControl.evaluate((el) => getComputedStyle(el).borderRadius),
  ).toEqual(
    await historyControl.evaluate((el) => getComputedStyle(el).borderRadius),
  );
  await expect(
    page.getByRole("tab", { name: "Exemple", exact: true }),
  ).toHaveCount(0);
  await page
    .getByLabel("Votre réponse", { exact: true })
    .fill("Il faut que nous soyons prêts. Je veux que tu viennes avec nous.");
  await expect
    .poll(() => draft.text)
    .toContain("Il faut que nous soyons prêts");
  await page.reload();
  await expect(page.getByLabel("Votre réponse", { exact: true })).toHaveValue(
    draft.text,
  );
  await page.screenshot({
    path: test.info().outputPath("writing-mission.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Afficher l’aide", exact: true })
    .click();
  await expect(
    page.getByRole("tab", { name: "Exemple", exact: true }),
  ).toBeVisible();
});

test("activity collection scales through cards and sortable lists with shared filters and icon tooltips", async ({
  page,
}) => {
  await setup(page);
  const today = new Date();
  const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const tasks = Array.from({ length: 60 }, (_, i) => ({
    ...task,
    dateKey,
    activity: {
      ...activity,
      id: `collection-${i}`,
      title: `Mission ${String(i).padStart(2, "0")}`,
      skill: i % 2 ? "vocabulary" : "grammar",
      guidance:
        "Un objectif précis à travailler dans une situation quotidienne.",
      learningStage: i % 3 ? "application" : "recall",
      cefrLevel: i % 2 ? "B1" : "B2",
      minutes: 15 + i,
    },
  }));
  await page.route("**/api/scheduled-activities**", (route) =>
    route.fulfill({ json: { tasks } }),
  );
  await page.goto("/flashcards?tab=activities");
  const collection = page.getByRole("region", { name: "Activités planifiées" });
  await expect(collection.getByRole("heading", { level: 3 })).toHaveCount(12);
  await expect(
    collection.getByText("1–12 sur 60 activités", { exact: true }),
  ).toBeVisible();
  await collection
    .getByRole("button", { name: "Page suivante", exact: true })
    .click();
  await expect(
    collection.getByRole("heading", { name: "Mission 12", exact: true }),
  ).toBeVisible();
  // 12.15: competences are labelled Chips now, so the name is on the pill itself, not in a tooltip.
  await collection
    .getByRole("button", { name: "Grammaire", exact: true })
    .click();
  await expect(
    collection.getByRole("button", { name: "Grammaire", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    collection.getByText("1–12 sur 30 activités", { exact: true }),
  ).toBeVisible();
  await collection
    .getByRole("tab", { name: "Vue liste", exact: true })
    .click();
  await expect(collection.locator("tbody tr")).toHaveCount(25);
  await expect(
    collection.getByText("1–25 sur 30 activités", { exact: true }),
  ).toBeVisible();
  // 12.15: the shared DataTable's sort buttons are named by their column.
  await collection
    .getByRole("button", { name: "Durée", exact: true })
    .click();
  await collection
    .getByRole("button", { name: "Durée", exact: true })
    .click();
  await expect(collection.locator("tbody tr").first()).toContainText(
    "Mission 58",
  );
  await collection
    .getByRole("searchbox", { name: "Rechercher une activité", exact: true })
    .fill("mission 08");
  await expect(collection.locator("tbody tr")).toHaveCount(1);
  await collection
    .getByRole("button", { name: "Réinitialiser les filtres", exact: true })
    .click();
  await expect(collection.locator("tbody tr")).toHaveCount(25);
  await collection
    .getByRole("button", { name: "Filtres détaillés", exact: true })
    .click();
  // 12.15: the dates are the shared DateRangePicker (no native date input); the stages are chips
  // you can see and tap, with their counts, and more than one can be chosen.
  const dates = collection.getByRole("button", { name: /^Dates : / });
  await expect(dates).toBeVisible();
  // The shared row height (46 px), as every control in this row.
  expect((await dates.boundingBox())!.height).toBeLessThanOrEqual(48);
  await expect(collection.locator('input[type="date"]')).toHaveCount(0);
  const recall = collection.getByRole("group", { name: "Étape" }).getByRole("button", { name: /^Rappel espacé/ });
  await expect(recall).toContainText("20");
  await recall.click();
  await expect(recall).toHaveAttribute("aria-pressed", "true");
  await expect(collection.locator("tbody tr")).toHaveCount(20);
  await page.reload();
  await expect(
    collection.getByRole("tab", { name: "Vue liste", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
  await collection
    .getByRole("tab", { name: "Vue cartes", exact: true })
    .click();
  await expect(collection.getByRole("heading", { level: 3 })).toHaveCount(12);
  // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
  // 12.15: the view switch is the shared Tabs, with a short visible label.
  await expect(
    collection.getByRole("tab", { name: "Vue cartes", exact: true }),
  ).toHaveText("Cartes");
});

test("missed activities badge filters unfinished past activities in both views", async ({ page }) => {
  await setup(page);
  const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const tasks = [
    { ...task, dateKey: dateKey(yesterday), activity: { ...activity, id: "missed-one", title: "Mission manquée 1", checked: false } },
    { ...task, dateKey: dateKey(yesterday), activity: { ...activity, id: "missed-two", title: "Mission manquée 2", checked: false } },
    { ...task, dateKey: dateKey(yesterday), activity: { ...activity, id: "completed", title: "Mission terminée", checked: true } },
    { ...task, dateKey: dateKey(new Date()), activity: { ...activity, id: "today", title: "Mission du jour", checked: false } },
  ];
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: { tasks } }));
  await page.goto("/flashcards?tab=activities");
  const collection = page.getByRole("region", { name: "Activités planifiées" });
  const missed = collection.getByRole("tab", { name: "Activités manquées et non terminées" });
  await expect(missed).toContainText("2");
  await missed.click();
  await expect(missed).toHaveAttribute("aria-selected", "true");
  await expect(collection.getByRole("heading", { name: /Mission manquée/ })).toHaveCount(2);
  await expect(collection.getByRole("heading", { name: "Mission du jour" })).toHaveCount(0);
  await collection.getByRole("tab", { name: "Vue liste" }).click();
  await expect(collection.locator("tbody tr")).toHaveCount(2);
});


test("classification options show readable term rows without quotation marks", async ({ page }) => {
  await setup(page);
  const option = "« un billet » : nom ; « réserver » : verbe ; « découvrir » : verbe";
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: {
    task, resources: null, history: [], attempt: { ...attempt(), exercise: { ...exercise, questions: [{ id: "q1", question: "Classez les mots selon leur nature.", practiceFormat: "choice", responseType: "choice", options: [option, "Autre réponse"] }] } },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const answer = page.getByRole("radio", { name: /un billet/ });
  await expect(answer).toBeVisible();
  await expect(answer).not.toContainText("«");
  // Each rule keeps its « ; » at the end of its own row.
  const terms = answer.locator("em");
  await expect(terms).toHaveCount(3);
  const top = (index: number) => terms.nth(index).evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect().y;
  });
  await expect.poll(async () => (await top(1)) - (await top(0))).toBeGreaterThan(5);
  await answer.screenshot({ path: test.info().outputPath("classification-option.png") });
});
test("common short words have hover help without dictionary lookups or saved cards", async ({ page }) => {
  await setup(page);
  let lookups = 0;
  page.on("request", (request) => { if (request.url().includes("/api/vocabulary/search?")) lookups++; });
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: {
    task, resources: null, history: [], attempt: { ...attempt(), exercise: { ...exercise, questions: [{ id: "q1", question: "C’est sa place. Ce billet te permet de venir.", practiceFormat: "choice", responseType: "choice", options: ["Oui", "Non"] }] } },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const heading = page.getByText("C’est sa place. Ce billet te permet de venir.", { exact: true });
  const tooltip = page.locator(".interactive-word-hover-tooltip");
  for (const [word, label] of [["sa", "possessif"], ["te", "complément"], ["C’", "pronom démonstratif"]]) {
    await heading.locator(".interactive-word").filter({ hasText: new RegExp(`^${word}$`) }).hover();
    await expect(tooltip).toContainText(label);
    await expect(tooltip).not.toContainText("Cliquer pour le dictionnaire");
  }
  expect(lookups).toBe(0);
});


test("Dans cette phrase opens a saved contextual explanation inside the word menu", async ({ page }) => {
  await setup(page);
  let requests = 0;
  await page.route("**/api/vocabulary/context", (route) => {
    requests++;
    const body = route.request().postDataJSON();
    expect(body.word).toBe("achetant");
    expect(body.sentence).toContain("en achetant");
    return route.fulfill({ json: { cached: requests > 1, help: { construction: "en achetant", role: "gérondif présent", meaning: "by buying", explanation: "« en » suivi du participe présent « achetant » indique le moyen utilisé pour économiser." } } });
  });
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: {
    task, resources: null, history: [], attempt: { ...attempt(), exercise: { ...exercise, questions: [{ id: "q1", question: "Vous économisez en achetant votre billet en ligne.", practiceFormat: "choice", responseType: "choice", options: ["Oui", "Non"] }] } },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const word = page.getByText("Vous économisez en achetant votre billet en ligne.", { exact: true }).locator(".interactive-word", { hasText: /^achetant$/ });
  for (let step = 0; step < 2; step++) {
    await word.click();
    const menu = page.getByRole("dialog", { name: "Actions pour achetant", exact: true });
    const contextAction = menu.getByRole("button", { name: "Dans cette phrase", exact: true });
    await expect(contextAction).toHaveCSS("display", "flex");
    // 12.19: the card's actions use the shared type scale's small role (13 px).
    await expect(contextAction).toHaveCSS("font-size", "13px");
    await contextAction.click();
    const panel = menu.getByRole("region", { name: "Dans cette phrase", exact: true });
    await expect(panel).toContainText("gérondif présent");
    await expect(panel).toContainText("by buying");
    const panelBox = await panel.boundingBox();
    const menuBox = await menu.boundingBox();
    const side = await panel.getAttribute("data-side");
    expect(side).toMatch(/left|right/);
    if (side === "right") expect(panelBox!.x).toBeGreaterThanOrEqual(menuBox!.x + menuBox!.width);
    else expect(panelBox!.x + panelBox!.width).toBeLessThanOrEqual(menuBox!.x);
    await expect(panel).not.toContainText("«");
    await expect(panel).not.toContainText("»");
    if (step === 0) await menu.screenshot({ path: test.info().outputPath("context-word-menu.png") });
    await panel.getByRole("button", { name: "Fermer l’explication" }).click();
    await count(page).click();
  }
  // The explanation is remembered in the page: reopening it makes no second request.
  expect(requests).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await word.click();
  const mobileMenu = page.getByRole("dialog", { name: "Actions pour achetant", exact: true });
  await mobileMenu.getByRole("button", { name: "Dans cette phrase", exact: true }).click();
  const mobilePanel = mobileMenu.getByRole("region", { name: "Dans cette phrase", exact: true });
  await expect(mobilePanel).toContainText("gérondif présent");
  await expect(mobilePanel).toHaveAttribute("data-side", "overlay");
  const box = await mobilePanel.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  await page.keyboard.press("Escape");
  await expect(mobilePanel).toHaveCount(0);
  await expect(mobileMenu).toBeVisible();
});


test("completed quiz has a visual score, targeted review and formatted explanations", async ({ page }) => {
  await setup(page);
  const questions = Array.from({ length: 6 }, (_, index) => ({ id: `result-q${index}`, question: `Quelle formulation convient dans la situation ${index + 1} ?`, responseType: "choice", practiceFormat: "choice", options: ["Une première réponse", "Une autre réponse", "Une troisième réponse", "Une dernière réponse"], correctIndex: 0, explanation: "« Acheter une réservation » ne convient pas : on achète un billet et on réserve une place." }));
  const result = { summary: "Vous distinguez bien le billet, la réservation et la découverte dans les situations proposées.", nextStep: "Distinguez ce que l’on achète de ce que l’on réserve à l’avance.", answers: questions.map((q, i) => ({ questionId: q.id, verdict: i === 3 ? "incorrect" : "correct", correction: q.options[0], explanation: "« Acheter une réservation » ne convient pas : on achète un billet et on réserve une place.", alternatives: [] })) };
  const responses = Object.fromEntries(questions.map((q, i) => [q.id, q.options[i === 3 ? 1 : 0]]));
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: { task, resources: null, history: [], attempt: { ...attempt(), status: "completed", exercise: { ...exercise, questions }, responses, feedback: result, results: resultsOf(questions, responses, result) } } }));
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const results = page.locator("[data-quiz-results]");
  await expect(results.locator("[data-results-score]")).toContainText("5 sur 6");
  await expect(results.locator("[data-results-next]")).toContainText("Distinguez ce que l’on achète");
  // « Revoir le paquet »: a dot per question, and one card at a time, the mistakes first.
  const deck = results.locator("[data-results-deck]");
  const dots = deck.getByRole("group", { name: "Toutes les questions" }).getByRole("button");
  await expect(dots).toHaveCount(6);
  await expect(deck.getByRole("button", { name: "Question 4 : à revoir" })).toBeVisible();
  await expect(deck).toContainText("Erreur 1 sur 1");
  await deck.getByRole("tab", { name: /Tout/ }).click();
  await expect(deck).toContainText("Question 1 sur 6");
  await deck.getByRole("tab", { name: /Les erreurs/ }).click();
  await expect(deck).toContainText("Erreur 1 sur 1");
  await results.screenshot({ path: test.info().outputPath("quiz-results-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(results).toBeVisible();
  expect(await results.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(false);
  await results.screenshot({ path: test.info().outputPath("quiz-results-mobile.png") });
  await results.getByRole("button", { name: "Revoir la question 4" }).click();
  await expect(count(page)).toHaveText("Question 4 sur 6");
  const reason = page.locator("[data-quiz-feedback]");
  await expect(reason).toContainText("Acheter une réservation");
  await expect(reason).not.toContainText("«");
  await expect(reason.locator("em")).toHaveCount(1);
  // Back to the results, as they were left.
  await page.locator("[data-quiz-back-to-results]").click();
  await expect(deck).toContainText("Erreur 1 sur 1");
});
test("numbers use the shared word hover and pronunciation menu without an underline", async ({ page }) => {
  await setup(page);
  const reading = { ...activity, skill: "reading", id: "numeric-reading", focusItems: [] };
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: { task: { ...task, activity: reading }, resources: null, history: [], attempt: { ...attempt(), activity: reading, exercise: { format: "reading", title: "Visite", instructions: "Lisez le texte.", passages: [{ title: "Texte A", text: "Le musée ferme à 19 h. L’entrée coûte 8 euros par personne, et 6 euros pour un groupe." }], questions: [{ id: "q1", question: "Quel tarif convient ?", responseType: "choice", practiceFormat: "choice", options: ["8 euros", "10 euros"] }], hints: [] } } } }));
  let spoken = "";
  await page.route("**/api/vocabulary/audio?**", (route) => { spoken = new URL(route.request().url()).searchParams.get("text") || ""; return route.fulfill({ status: 503, json: { error: "No test audio" } }); });
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=numeric-reading");
  const time = page.locator(".interactive-word", { hasText: /^19 h$/ }).first();
  await expect(time).toHaveCSS("text-decoration-line", "none");
  await time.hover();
  await expect(page.locator(".interactive-word-hover-tooltip")).toContainText("dix-neuf heures");
  await time.click();
  const menu = page.getByRole("dialog", { name: "Actions pour 19 h", exact: true });
  await menu.getByRole("button", { name: "Écouter dix-neuf heures", exact: true }).click();
  await expect.poll(() => spoken).toBe("dix-neuf heures");
  await menu.getByRole("button", { name: "Fermer les actions du mot" }).click();
  const amount = page.locator(".interactive-word", { hasText: /^8 euros$/ }).first();
  await amount.hover();
  await expect(page.locator(".interactive-word-hover-tooltip")).toContainText("huit euros");
  await amount.click();
  await expect(page.getByRole("dialog", { name: "Actions pour 8 euros", exact: true }).getByRole("button", { name: "Écouter huit euros", exact: true })).toBeVisible();
});


for (const skill of ["grammar", "vocabulary", "writing"]) {
  test(`${skill} writing activities expose the suggestions toggle in their accent toolbar`, async ({ page }) => {
    await setup(page);
    await page.route("**/api/ai/queue", route => route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: false } } }));
    const writing = { ...activity, skill, title: `Une mission de ${skill}` };
    const series = { id: "size-check-series", title: "Culture et loisirs", wordCount: 10, levels: ["A1", "B1", "B2"], words: ["apprécier"] };
    let draft = { text: "", revision: 0, snapshotsJson: "[]", updatedAt: "2026-10-21T06:00:00Z" };
    await page.route("**/api/scheduled-activities**", route => route.fulfill({ json: { task: { ...task, activity: writing }, resources: skill === "vocabulary" ? { candidates: [series], selected: series } : null, history: [], attempt: { ...attempt(), helpUsed: skill === "vocabulary", activity: writing, exercise: { format: "writing", title: writing.title, instructions: "Rédigez quelques phrases.", suggestedWords: 80, hints: [] }, writingPrompt: { id: `activity-writing-${skill}`, lessonId: null, promptType: "scheduled_activity", title: writing.title, instructions: "Rédigez quelques phrases.", englishInstructions: null, examType: "general", minWords: null, maxWords: null, tagsJson: "[]", generated: false, suggestedWords: 80, targetCefr: "B2", createdAt: "2026-10-21T06:00:00Z" } } } }));
    await page.route("**/api/writing/draft**", route => {
      if (route.request().method() === "POST") draft = { ...draft, text: route.request().postDataJSON().text, revision: draft.revision+1 };
      return route.fulfill({ json: { draft } });
    });
    await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
    if (skill === "vocabulary") {
      const seriesPanel = page.getByRole("region", { name: "Série de vocabulaire", exact: true });
      const metadata = seriesPanel.locator("li small").first();
      await expect(metadata).toHaveText("10 mots · A1 · B1 · B2");
      await expect(metadata).toHaveCSS("font-size", "12px");
      await page.evaluate(() => { document.documentElement.dataset.textSize = "large"; });
      await expect(metadata).toHaveCSS("font-size", "14px");
      // The title is on the type scale (14.0), so it grows with the text size too: --type-sm is 14px at « large ».
      await expect(seriesPanel.locator("li strong").first()).toHaveCSS("font-size", "14px");
      await seriesPanel.screenshot({ path: "test-results/writing-series-metadata-size.png" });
      await page.evaluate(() => { document.documentElement.dataset.textSize = "default"; });
    }
    const toolbar = page.getByRole("group", { name: "Caractères accentués", exact: true });
    const toggle = toolbar.getByRole("button", { name: "Désactiver les suggestions", exact: true });
    await expect(toggle).toBeVisible();
    const lastAccent = toolbar.getByRole("button", { name: "Insérer ÿ", exact: true });
    const toggleRect = await toggle.boundingBox(), accentRect = await lastAccent.boundingBox();
    if (Math.abs(toggleRect!.y - accentRect!.y) < 2) expect(toggleRect!.x - accentRect!.x - accentRect!.width).toBeLessThan(40);
    await toggle.hover();
    await expect(page.getByRole("tooltip")).toContainText("Désactiver les suggestions");
    await toggle.click();
    const enable = toolbar.getByRole("button", { name: "Activer les suggestions", exact: true });
    await expect(enable).toHaveAttribute("aria-pressed", "false");
    await enable.click();
    const editor = page.getByRole("textbox", { name: "Votre réponse", exact: true });
    const suggestionRequest = page.waitForRequest(request => request.url().includes("/api/writing/suggestions") && request.method() === "POST");
    await editor.fill("j’ai bes");
    const context = (await suggestionRequest).postDataJSON().activity;
    expect(context.title).toBe(writing.title);
    expect(context.instructions).toContain("Rédigez quelques phrases.");
    expect(context.focusItems).toEqual(writing.focusItems);
    await expect(page.getByRole("listbox", { name: "Suggestions de mots et expressions" })).toBeVisible();
    await editor.press("Escape");
    await page.screenshot({ path: `test-results/activity-toggle-${skill}.png`, fullPage: true });
  });
}


test("activity word-series review is compact, keeps required words and opens the saved series", async ({ page }) => {
  await setup(page);
  await page.route("**/api/ai/queue", route => route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
  const vocabulary = { ...activity, skill: "vocabulary", learningStage: "recognition", focusItems: ["un festival", "la francophonie"] };
  const words = ["un festival", "la francophonie", "séance", "une projection", "une exposition", "un spectacle", "une association", "un atelier"].map((word) => ({
    ...card(word), english: `Meaning of ${word}`, definitionFrench: `Une définition de ${word}.`, examples: [{ french: `Voici ${word} dans une phrase.`, english: "Here is an example." }],
  }));
  let saved: any;
  let opened = "";
  await page.route("**/api/scheduled-activities**", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      if (body.action === "resource") {
        opened = body.resourceId;
        return route.fulfill({ json: { resource: { href: "/vocabulary?mode=daily", title: "Culture et loisirs" } } });
      }
      return route.fulfill({ json: { revision: 1 } });
    }
    return route.fulfill({ json: { task: { ...task, activity: vocabulary }, resources: { candidates: [], selected: null }, history: [{ id: "attempt-1", title: exercise.title, status: "in_progress", format: "interactive", createdAt: "2026-10-13T06:00:00Z", helpUsed: true }], attempt: { ...attempt(), activity: vocabulary, helpUsed: true } } });
  });
  await page.route("**/api/vocabulary/daily**", async (route) => {
    // Its window over the activity reads the series just made.
    if (route.request().method() === "GET") return route.fulfill({ json: { id: "activity-series-saved", heading: "Culture et loisirs", number: 1, createdAt: "2026-10-13T06:00:00Z", words: [] } });
    const body = route.request().postDataJSON();
    if (body.previewOnly) return route.fulfill({ json: { words, ready: true, total: 8, completed: 8 } });
    saved = body;
    return route.fulfill({ json: { id: "activity-series-saved" } });
  });
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  await openBrief(page);
  await page.getByRole("button", { name: "Créer une autre série", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Créer une série pour cette activité", exact: true });
  // 12.9: the sizes are the shared Tabs, named « 2 mots »…; the activity's own size stays offered.
  const size = (n: string) => dialog.getByRole("tab", { name: `${n} mots`, exact: true });
  const requiredSize = size("2");
  for (const n of ["5", "10", "8"]) {
    await size(n).click();
    await expect(requiredSize).toBeVisible();
    await expect(requiredSize).toBeEnabled();
    await requiredSize.click();
    await expect(requiredSize).toHaveAttribute("aria-selected", "true");
  }
  await size("8").click();
  await dialog.getByRole("button", { name: "Générer les mots", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: "Vos fiches sont prêtes" })).toBeVisible();
  expect((await dialog.boundingBox())!.width).toBeGreaterThan(700);
  await expect(dialog.locator(".daily-series-preview, .daily-series-preview-grid, .series-controls")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Préparation des fiches", exact: true })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Générer les mots", exact: true })).toHaveCount(0);
  const list = dialog.getByRole("list", { name: "Mots proposés" });
  await expect(list.getByRole("listitem")).toHaveCount(8);
  await expect(list.getByRole("checkbox")).toHaveCount(0);
  await expect(list.getByRole("button", { name: "un festival · mot de l’activité", exact: true })).toBeDisabled();
  await expect(list.getByRole("button", { name: "séance", exact: true })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Retirer les ajouts", exact: true }).click();
  await expect(dialog).toContainText("2 / 8 mots sélectionnés");
  await expect(list.getByRole("button", { name: "un festival · mot de l’activité", exact: true })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Tout garder", exact: true }).click();
  await list.getByRole("button", { name: "séance", exact: true }).click();
  await expect(dialog).toContainText("7 / 8 mots sélectionnés");
  await list.getByRole("button", { name: "Voir les détails : un festival", exact: true }).click();
  await expect(list).toContainText("Une définition de un festival.");
  await expect(list).toContainText("Voici un festival dans une phrase.");
  await list.getByRole("button", { name: "Masquer les détails : un festival", exact: true }).click();
  await list.evaluate((element) => { element.scrollTop = 0; });
  const save = dialog.getByRole("button", { name: "Enregistrer et ouvrir", exact: true });
  await expect(save).toBeInViewport();
  await dialog.screenshot({ path: test.info().outputPath("activity-series-review-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(save).toBeInViewport();
  expect(await dialog.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(false);
  await page.evaluate(() => document.documentElement.dataset.textSize = "large");
  await expect(save).toBeInViewport();
  await dialog.screenshot({ path: test.info().outputPath("activity-series-review-mobile.png") });
  await save.click();
  await expect.poll(() => opened).toBe("activity-series-saved");
  expect(saved.words.words.map((word: any) => word.french)).toEqual(words.filter((word) => word.french !== "séance").map((word) => word.french));
  expect(saved.requiredWords).toEqual(vocabulary.focusItems);
  await expect(dialog).toHaveCount(0);
  // It opens right there, over the activity.
  await expect(page.getByRole("dialog", { name: "Culture et loisirs", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/flashcards\?tab=activities/);
});


test("queue word cards preserve the current quiz and also open above an existing dialog", async ({ page }) => {
  await setup(page);
  const vocabulary = { ...activity, skill: "vocabulary", learningStage: "recognition" };
  const questions = [{ id: "q1", question: "Quelle mesure est durable ?", practiceFormat: "choice", responseType: "choice", options: ["Réutiliser les tasses", "Tout jeter", "Augmenter les déchets", "Gaspiller l’eau"] }];
  await page.route("**/api/scheduled-activities**", route => route.fulfill({ json: route.request().method() === "POST" ? { revision: 1 } : {
    task: { ...task, activity: vocabulary }, resources: null, history: [{ id: "attempt-1", status: "in_progress", format: "interactive", createdAt: "2026-10-22T06:00:00Z" }],
    attempt: { ...attempt(), activity: vocabulary, exercise: { ...exercise, questions } },
  } }));
  const details = card("ajouter", "verbe");
  await page.route("**/api/vocabulary/overlay-word", route => route.fulfill({ json: {
    id: "overlay-word", ...details, saved: true, repetitions: 0, detailsJson: JSON.stringify(details),
  } }));
  await page.route("**/api/ai/queue", route => route.fulfill({ json: {
    jobs: [{ id: "context-result-job", label: "Dans cette phrase", status: "completed", createdAt: new Date().toISOString(), contextResult: { word: "ajoute", sentence: "Elle ajoute une idée.", help: { construction: "ajouter quelque chose", role: "Verbe conjugué au présent.", meaning: "She adds an idea.", explanation: "Elle apporte une idée supplémentaire." } } }], words: [{ id: "overlay-job", word: "ajoute", status: "completed", createdAt: new Date().toISOString(), saved: { id: "overlay-word", french: "ajouter" } }], settings: { paused: false, autoClose: false },
  } }));
  const url = "/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission";
  await page.goto(url);
  const answer = page.getByRole("radio", { name: /Réutiliser les tasses/ });
  await answer.click();
  await expect(answer).toHaveAttribute("aria-checked", "true");
  const position = await page.evaluate(() => scrollY);
  // The generations dock starts as a pill; finished work sits in the collapsed "Terminées" group.
  const openFinished = async () => {
    const showQueue = page.locator(".ai-job-bar").getByRole("button", { name: "Afficher la file", exact: true });
    if (await showQueue.count()) await showQueue.click();
    const finished = page.locator(".ai-job-bar summary").filter({ hasText: "Terminées" });
    if ((await finished.count()) && !(await finished.evaluate((summary) => (summary.parentElement as HTMLDetailsElement).open)))
      await finished.click();
  };
  await openFinished();
  await page.getByRole("link", { name: "Ouvrir ajouter", exact: true }).click();
  const full = page.locator(".word-card-overlay-host .lexical-modal");
  await expect(full.getByRole("heading", { name: "ajouter", exact: true })).toBeVisible();
  await expect(page).toHaveURL(url);
  // Opening a result closes the list. Opened again over the card, it leaves the card's Close in reach.
  const bar = page.locator(".ai-job-bar");
  await expect(bar.getByRole("button", { name: "Afficher la file", exact: true })).toBeVisible();
  await bar.getByRole("button", { name: "Afficher la file", exact: true }).click();
  await expect(full.getByRole("button", { name: "Fermer la fiche", exact: true })).toBeInViewport({ ratio: 1 });
  await bar.getByRole("button", { name: "Réduire la file", exact: true }).click();
  await full.getByRole("button", { name: "Fermer la fiche", exact: true }).click();
  await expect(answer).toHaveAttribute("aria-checked", "true");
  expect(await page.evaluate(() => scrollY)).toBe(position);
  await expect(page).toHaveURL(url);
  await openFinished();
  await page.getByRole("button", { name: "Ouvrir Dans cette phrase", exact: true }).click();
  const explanation = page.getByRole("dialog", { name: "Dans cette phrase", exact: true });
  await expect(explanation).toContainText("Elle apporte une idée supplémentaire.");
  await expect(explanation).toContainText("Elle ajoute une idée.");
  await expect(page).toHaveURL(url);
  await explanation.getByRole("button", { name: "Fermer l’explication", exact: true }).click();
  await expect(answer).toHaveAttribute("aria-checked", "true");
  // Older feature links must use the same overlay even inside native quiz dialogs.
  await page.evaluate(() => {
    const parent = document.createElement("dialog"); parent.id = "parent-quiz";
    parent.innerHTML = '<input aria-label="Quiz draft" value="Ma réponse"><a href="/vocabulary?mode=dictionary&open=overlay-word">Saved card</a>';
    document.body.append(parent); parent.showModal();
  });
  await page.getByRole("link", { name: "Saved card", exact: true }).click();
  await expect(full).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(full).not.toBeVisible();
  await expect(page.locator("#parent-quiz")).toHaveAttribute("open", "");
  await expect(page.getByRole("textbox", { name: "Quiz draft" })).toHaveValue("Ma réponse");
  await expect(page).toHaveURL(url);
});


test("expense hover chooses the noun from its determiner without a meaning chooser", async ({ page }) => {
  await setup(page);
  const reading = { ...activity, skill: "reading" };
  await page.route("**/api/scheduled-activities**", route => route.fulfill({ json: {
    task: { ...task, activity: reading }, resources: null, history: [{ id: "attempt-1", status: "in_progress", format: "reading", createdAt: "2026-10-22T06:00:00Z" }],
    attempt: { ...attempt(), activity: reading, exercise: { format: "reading", title: "Organiser autrement", instructions: "Lisez le texte.", passages: [{ title: "Texte B", text: "Pour éviter des dépenses trop importantes, Marc propose de partager la salle." }], questions: [{ id: "q1", question: "Que propose Marc ?", practiceFormat: "choice", responseType: "choice", options: ["Partager la salle", "Fermer la salle"] }], hints: [] } },
  } }));
  // The isolated database starts empty; add the dictionary entry the hover looks up.
  const entry = await db.vocabularyItem.create({ data: { french: "dépense", english: "expense", partOfSpeech: "nom", saved: true, normalizedKey: normalizeWord("dépense") } });
  try {
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const term = page.locator(".interactive-word").filter({ hasText: /^dépenses$/ }).first();
  await term.hover();
  const tooltip = page.locator(".interactive-word-hover-box");
  await expect(tooltip).toContainText(/expense|spending/i);
  await expect(tooltip).toContainText("féminin pluriel");
  await expect(tooltip).not.toContainText("choisir le sens");
  await term.click();
  const menu = page.getByRole("dialog", { name: "Actions pour dépenses", exact: true });
  await expect(menu).not.toContainText("Plusieurs sens");
  await expect(menu.getByRole("button", { name: "Ouvrir la fiche", exact: true })).toBeVisible();
  // 12.19: the part of speech is a badge, « Nom ».
  await expect(menu).toContainText("Nom");
  } finally {
    await db.vocabularyItem.delete({ where: { id: entry.id } });
  }
});


test("question punctuation stays on the same line as its preceding word at narrow widths", async ({ page }) => {
  await setup(page);
  const vocabulary = { ...activity, skill: "vocabulary", learningStage: "recognition" };
  const question = "Quelle est la thèse principale de Nadia au sujet du projet ?";
  await page.route("**/api/scheduled-activities**", route => route.fulfill({ json: { task: { ...task, activity: vocabulary }, resources: null, history: [{ id: "attempt-1", status: "in_progress", format: "interactive", createdAt: "2026-10-22T06:00:00Z" }], attempt: { ...attempt(), activity: vocabulary, exercise: { ...exercise, questions: [{ id: "q1", question, practiceFormat: "choice", responseType: "choice", options: ["Le projet est utile", "Le projet est inutile"] }] } } } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const heading = page.getByText(question, { exact: true });
  await expect(heading).toBeVisible();
  const orphanWidths = await heading.evaluate(element => {
    const original = element.getAttribute("style");
    const bad: number[] = [];
    for(let width = 220; width <= 1200; width += 10) {
      (element as HTMLElement).style.width = width + "px";
      const word = [...element.querySelectorAll(".interactive-word")].find(node => node.textContent === "projet")!;
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while(node = walker.nextNode()) {
        const index = node.textContent!.indexOf("?");
        if(index < 0) continue;
        const range = document.createRange(); range.setStart(node,index); range.setEnd(node,index+1);
        if(Math.abs(range.getBoundingClientRect().top - word.getBoundingClientRect().top) > 3) bad.push(width);
      }
    }
    if(original === null) element.removeAttribute("style"); else element.setAttribute("style",original);
    return bad;
  });
  expect(orphanWidths).toEqual([]);
  await heading.locator(".interactive-word").filter({ hasText: /^projet$/ }).click();
  await expect(page.getByRole("dialog", { name: "Actions pour projet", exact: true })).toBeVisible();
});


test("grammar instructions, source sentences and correction highlights have separate presentation", async ({ page }) => {
  await setup(page);
  const questions = [
    { id: "format-gap", question: "Pour exprimer au plus-que-parfait un état des lieux achevé avant la remise des clés, complétez : Quand le propriétaire a remis les clés, nous ___ l’état des lieux.", responseType: "choice", practiceFormat: "choice", options: ["avions fait", "avons fait", "faisions", "ferons"] },
    { id: "format-correction", question: "Corrigez le passage surligné. Choisissez la phrase correcte : Les voisines avaient déballées leurs affaires avant la visite.", errorSpan: "déballées", responseType: "choice", practiceFormat: "choice", options: ["déballé", "déballées", "déballer", "déballez"] },
  ];
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: route.request().method() === "POST" ? { revision: 1 } : {
    task, resources: null, history: [{ id: "attempt-1", title: "Formatting", status: "in_progress", format: "interactive", createdAt: "2026-10-13T06:00:00Z", helpUsed: false }], attempt: { ...attempt(), exercise: { ...exercise, questions } },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const source = page.locator("[data-choice-sentence]");
  await expect(source).toBeVisible();
  await expect(source).toContainText("Quand le propriétaire");
  await expect(page.getByLabel("Partie à compléter", { exact: true })).toBeVisible();
  await expect(source).not.toContainText("Pour exprimer");
  await expect(page.getByRole("heading", { name: /Pour exprimer au plus-que-parfait/ })).toBeVisible();
  await nextQuestion(page);
  await expect(source.locator("mark")).toHaveText("déballées");
  await expect(source).not.toContainText("Corrigez");
});
test("elided pronouns and verbs are independent hover targets in grammar sources", async ({ page }) => {
  await setup(page);
  const queries: string[] = [];
  await page.route("**/api/vocabulary/search?**", (route) => {
    const query = new URL(route.request().url()).searchParams.get("query") || "";
    queries.push(query);
    return route.fulfill({ json: { word: null, matches: [], formAnalysis: { canonical: "avoir", label: "indicatif imparfait · 1re personne du singulier", form: query } } });
  });
  const questions = [{ id: "elision", question: "Interprétez : J’avais prévu de partir.", responseType: "choice", practiceFormat: "choice", options: ["A", "B", "C", "D"] }];
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: {
    task, resources: null, history: [{ id: "attempt-1", title: "Elision", status: "in_progress", format: "interactive", createdAt: "2026-10-13T06:00:00Z", helpUsed: false }],
    attempt: { ...attempt(), exercise: { ...exercise, questions } },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const source = page.locator("[data-choice-sentence] p");
  await expect(source).toHaveText("J’avais prévu de partir.");
  await source.locator(".interactive-word").filter({ hasText: /^J’$/ }).hover();
  await expect(page.getByRole("tooltip")).toContainText("je");
  await source.locator(".interactive-word").filter({ hasText: /^avais$/ }).hover();
  await expect(page.getByRole("tooltip")).toContainText("avoir");
  expect(queries).toContain("avais");
  expect(queries).not.toContain("j’avais");
});
test("reported speech shows speaker, quote and interpretation as separate blocks", async ({ page }) => {
  await setup(page);
  const questions = [{ id: "reported", question: "Mina raconte : « J’avais prévu de repeindre la cuisine. » Quelle interprétation est justifiée par la forme et le sens de la phrase ?", responseType: "choice", practiceFormat: "choice", options: ["A", "B", "C", "D"] }];
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: {
    task, resources: null, history: [{ id: "attempt-1", title: "Reported", status: "in_progress", format: "interactive", createdAt: "2026-10-13T06:00:00Z", helpUsed: false }],
    attempt: { ...attempt(), exercise: { ...exercise, questions } },
  } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const source = page.locator("[data-choice-sentence] p");
  await expect(source).toHaveText("J’avais prévu de repeindre la cuisine.");
  await expect(source).not.toContainText("interprétation");
  await expect(page.locator("[data-choice-sentence]")).toContainText("Mina raconte");
  await expect(page.getByRole("heading", { name: /Quelle interprétation est justifiée/ })).toBeVisible();
  await expect(source).not.toContainText("»");
});
test("answer correction uses the shared animated processing screen", async ({ page }) => {
  await setup(page);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const questions = [{ id: "correction-ui", question: "Complétez : Nous ___ terminé.", practiceFormat: "choice", responseType: "choice", options: ["avions", "sommes", "êtes", "a"] }];
  await page.route("**/api/scheduled-activities**", async (route) => {
    if (route.request().method() === "POST") {
      if (route.request().postDataJSON().action === "evaluate") await pending;
      return route.fulfill({ json: { revision: 1 } });
    }
    return route.fulfill({ json: { task, resources: null, history: [{ id: "attempt-1", status: "in_progress" }], attempt: { ...attempt(), exercise: { ...exercise, questions } } } });
  });
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  await page.getByRole("radio", { name: /avions/ }).click();
  await page.locator('[data-quiz-primary="finish"]').click();
  const dialog = page.getByRole("dialog", { name: "Correction de vos réponses", exact: true });
  await expect(dialog.getByRole("heading", { name: "Votre bilan prend forme" })).toBeVisible();
  await expect(dialog.locator('[data-variant="task"]')).toBeVisible();
  await expect(dialog.getByLabel("Votre bilan comprendra")).toBeVisible();
  await expect(dialog.locator(".spin")).toHaveCount(0);
  release();
});
test("all five vocabulary formats open by clicking, and their answers reach the server", async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route("**/api/vocabulary/search?**", (route) => route.fulfill({ json: { word: { french: "renouvelable", english: "renewable" }, matches: [] } }));
  const vocabulary = { ...activity, skill: "vocabulary", title: "Bilan du vocabulaire", learningStage: "recall" };
  let saved: Record<string, string> = {};
  await page.route("**/api/scheduled-activities**", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      if (body.action === "save") saved = body.responses;
      return route.fulfill({ json: { revision: 1 } });
    }
    return route.fulfill({ json: { task: { ...task, activity: vocabulary }, resources: null, history: [{ id: "attempt-1", status: "in_progress" }], attempt: { ...attempt(), activity: vocabulary, responses: saved, exercise: { ...exercise, questions: vocabularyFive } } } });
  });
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const match = page.locator('[data-format="match"]');
  await expect(match).toBeVisible();
  // Nothing is dragged any more: a clue, then its word.
  await expect(match.locator('[draggable="true"]')).toHaveCount(0);
  // A clue, then a word from the bank below: it settles beside the clue and can be taken back.
  await match.getByRole("group", { name: "Les associations" }).getByRole("button").first().click();
  await match.getByRole("group", { name: "Les mots à placer" }).getByRole("button").first().click();
  await expect(match.getByRole("button", { name: /^Retirer / })).toHaveCount(1);
  await expect.poll(() => saved.rappel_logement ?? "").toContain("\"left\"");
  await page.screenshot({ path: test.info().outputPath("vocabulary-matching-layout.png"), fullPage: true });
  await nextQuestion(page);
  await expect(page.locator("[data-format-situation]")).toContainText(/Nadia déballe/);
  await nextQuestion(page);
  await nextQuestion(page);
  await expect(page.getByRole("radio")).toHaveCount(4);
  await expect(page.locator("[data-choice-question]")).toContainText("Il compare");
  await page.screenshot({ path: test.info().outputPath("vocabulary-choice-layout.png"), fullPage: true });
  await nextQuestion(page);
  const sentence = page.locator("[data-build-sentence]");
  await expect(sentence).toBeVisible();
  await page.locator("[data-build-pool]").getByRole("button", { name: /L’électricité/ }).click();
  await expect(sentence).toContainText("L’électricité");
  await expect.poll(() => saved.phrase_renouvelable ?? "").toContain("L’électricité");
});
test("a vocabulary story sits beside its questions in its own Le récit block, without opening the brief", async ({ page }) => {
  await setup(page);
  const vocabulary = { ...activity, skill: "vocabulary", id: "story-vocabulary", grammarTopicId: undefined, focusItems: ["un bail", "un loyer", "les horaires"] };
  const storyExercise = {
    ...exercise,
    instructions: "Lisez le récit, puis répondez aux questions.",
    story: { title: "Un jour de déménagement compliqué", text: "Quand j’ai quitté mon T2 de Dijon pour Besançon, j’avais signé le bail du nouvel appartement en mars et donné mon préavis. Le loyer était de 690 euros, et 75 euros de charges couvraient l’eau et l’entretien des parties communes. La semaine précédente, j’avais préparé les cartons et réservé le camion pour samedi, de 8 h à 15 h. Mais le marché imposait des horaires fixes : le camion s’est arrêté à 200 mètres et, à 15 h, il restait deux meubles. J’ai appelé pour décaler l’état des lieux de trente minutes ; si je recommençais, je vérifierais le calendrier du quartier avant de choisir le jour." },
    questions: [0, 1, 2].map((i) => ({ id: `s${i}`, question: `Question sur le récit (${i + 1}) ?`, practiceFormat: "choice", responseType: "choice", options: ["le bail", "le loyer", "les charges", "la caution"] })),
  };
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: { task: { ...task, activity: vocabulary }, resources: null, history: [], attempt: { ...attempt(), activityId: vocabulary.id, activity: vocabulary, exercise: storyExercise } } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=story-vocabulary");
  const story = page.getByRole("region", { name: "Le récit" });
  await expect(story).toBeVisible();
  await expect(page.getByRole("button", { name: "Consigne et objectifs" })).toHaveAttribute("aria-expanded", "false");
  await expect(story).toContainText("Un jour de déménagement compliqué");
  await expect(story).toContainText("j’avais signé le bail du nouvel appartement");
  // One long paragraph is split into short reading paragraphs.
  await expect(story.locator("p")).toHaveCount(3);
  // The word is marked in the story and listed under « Mots du jour ».
  await expect(story.locator(".word-highlight", { hasText: /^bail$/ }).first()).toBeVisible();
  await expect(story.locator("p .word-highlight", { hasText: /^horaires$/ })).toBeVisible();
  // Icon-only actions, named for assistive technology.
  await expect(story.getByRole("button", { name: "Écouter le récit" })).toHaveText("");
  await expect(story.getByRole("button", { name: "Masquer le récit" })).toHaveText("");
  await story.getByRole("button", { name: "Masquer le récit" }).click();
  await expect(story).toContainText("Récit masqué : répondez de mémoire.");
  await story.getByRole("button", { name: "Afficher le récit" }).click();
  await expect(story).toContainText("Le loyer était de 690 euros");
  await story.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: process.env.FRENCHPREP_TEST_ROOT + "/story-block.png", fullPage: false });
});

test("a link to a deleted version opens the activity's current version instead of an error", async ({ page }) => {
  await setup(page);
  await page.route("**/api/scheduled-activities**", (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("attempt") === "deleted-attempt")
      return route.fulfill({ status: 404, json: { error: "Cet élément n’existe plus. Il a peut-être été supprimé ; rechargez la page." } });
    return route.fulfill({ json: { task, resources: null, history: [], attempt: attempt() } });
  });
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission&attempt=deleted-attempt");
  await expect(count(page)).toHaveText("Question 1 sur 3");
  await expect(page.getByText(/n’existe plus|prisma/i)).toHaveCount(0);
});
test("an écrit activity opens in Activités with its documents and the full writing help", async ({ page }) => {
  await setup(page);
  const writing = { ...activity, skill: "writing", category: "writing", title: "TCF · Tâche 3 · Deux documents", writingTask: { exam: "tcf", task: "task3" } };
  const documents = [
    { title: "La colocation", text: "Depuis mon déménagement, je loue un appartement avec deux autres personnes. Nous partageons le loyer et les factures, ce qui réduit les dépenses." },
    { title: "Vivre seul", text: "Je loue un petit studio depuis six mois. J’apprécie le calme, mais je paie seul le loyer et j’ai dû verser une caution importante." },
  ];
  const instructions = "Vous écrivez à un jeune collègue qui hésite entre la colocation et un logement seul. Lisez les deux documents, puis rédigez-lui un message de 120 à 180 mots.";
  const prompt = {
    id: "task3-writing", lessonId: null, promptType: "task3", title: "Colocation ou logement seul ?",
    instructions: `${instructions}\n\nDocument 1 — La colocation\n« ${documents[0].text} »\n\nDocument 2 — Vivre seul\n« ${documents[1].text} »`,
    englishInstructions: "You are writing to a young colleague.", examType: "tcf", minWords: 120, maxWords: 180,
    tagsJson: "[]", generated: false, suggestedWords: 150, targetCefr: "B1", createdAt: "2026-10-29T06:00:00Z",
  };
  const value = { ...attempt(), activity: writing, exercise: { format: "writing", title: prompt.title, instructions, documents, suggestedWords: 150, hints: [] }, writingPrompt: prompt };
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: { task: { ...task, activity: writing }, resources: null, history: [{ id: value.id, status: "in_progress" }], attempt: value } }));
  await page.route("**/api/writing/draft**", (route) => route.fulfill({ json: { draft: null } }));
  await page.route("**/api/writing/history**", (route) => route.fulfill({ json: { items: [], total: 0 } }));
  await page.route("**/api/writing/assist**", (route) => route.fulfill({ json: { versions: [] } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
  const docs = page.getByRole("region", { name: "Documents à lire" });
  await expect(docs.getByText("Document 1", { exact: true })).toBeVisible();
  await expect(docs.getByText("Vivre seul", { exact: true })).toBeVisible();
  await expect(page.getByText("120–180 mots").first()).toBeVisible();
  // Studio help, not the grammar-practice variants.
  for (const name of ["Idées", "Plan", "Exemple", "Formules"])
    await expect(page.getByRole("tab", { name, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Évaluer mon texte" })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("ecrit-activity.png"), fullPage: true });
});

/* 1.7.20+3: in « Pistes pour vous aider » a one-line hint is centred on its number. */
for (const theme of ["light", "dark"])
  test(`a hint's text sits centred on its number: ${theme}`, async ({ page }) => {
    await setup(page);
    await page.addInitScript((theme) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
    }, theme);
    const hints = ["Observez ce que chaque personne reçoit pour obtenir un poste.", "Vérifiez la place du pronom se avec le verbe former."];
    await page.route("**/api/scheduled-activities**", (route) =>
      route.fulfill({ json: { task, resources: null, history: [], attempt: { ...attempt(), helpUsed: true, exercise: { ...exercise, hints } } } }),
    );
    await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
    const brief = page.getByRole("button", { name: "Consigne et objectifs" });
    const help = page.locator("summary", { hasText: "Pistes pour vous aider" });
    // The activity has to be there before asking whether its brief is folded.
    await help.waitFor({ state: "attached" });
    if ((await brief.count()) && (await brief.getAttribute("aria-expanded")) !== "true") await brief.click();
    await help.click();
    const rows = help.locator("xpath=..").locator("li");
    await expect(rows).toHaveCount(2);
    for (const row of await rows.all()) {
      const [number, text] = await Promise.all([row.locator("span").first().boundingBox(), row.locator(":scope > span").last().evaluate((el) => {
        const line = el.getClientRects()[0];
        const style = getComputedStyle(el);
        const top = line.top + parseFloat(style.paddingTop);
        return { centre: top + parseFloat(style.lineHeight) / 2 };
      })]);
      expect(Math.abs(number!.y + number!.height / 2 - text.centre), "the text's first line centres on its number").toBeLessThan(1.5);
    }
    const shots = process.env.FRENCHPREP_ROW_SHOTS_DIR;
    if (shots) await help.locator("xpath=..").screenshot({ path: `${shots}/hints-${theme}.png`, animations: "disabled" });
  });

/* 1.7.20+3: every word of the day is marked in the story, a reflexive verb whole and a verb in its
 * conjugated form (the user: only « salaire » was marked). */
test("the story marks each word of the day, « se former » whole and « postuler » as « postulé »", async ({ page }) => {
  await setup(page);
  const vocabulary = { ...activity, skill: "vocabulary", id: "story-forms", grammarTopicId: undefined, focusItems: ["un salaire", "postuler", "se former"] };
  const storyExercise = {
    ...exercise,
    story: { title: "L’arrivée de Lina", text: "Lina rejoint l’équipe lundi. Nadia demande à Karim de lui présenter son poste et son salaire. Lina veut aussi se former à un nouvel outil. La semaine suivante, Lina raconte qu’elle a postulé à ce poste après avoir lu l’annonce." },
    questions: [0, 1].map((i) => ({ id: `f${i}`, question: `Question (${i + 1}) ?`, practiceFormat: "choice", responseType: "choice", options: ["un salaire", "postuler", "se former", "un poste"] })),
  };
  await page.route("**/api/scheduled-activities**", (route) => route.fulfill({ json: { task: { ...task, activity: vocabulary }, resources: null, history: [], attempt: { ...attempt(), activityId: vocabulary.id, activity: vocabulary, exercise: storyExercise } } }));
  await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=story-forms");
  const story = page.getByRole("region", { name: "Le récit" });
  await expect(story).toBeVisible();
  for (const form of [/^salaire$/, /^se former$/, /^postulé$/])
    await expect(story.locator(".word-highlight", { hasText: form }).first()).toBeVisible();
  // « poste » is a different word and stays plain.
  await expect(story.locator(".word-highlight", { hasText: /^poste$/ })).toHaveCount(0);
  const shots = process.env.FRENCHPREP_ROW_SHOTS_DIR;
  if (shots) await story.screenshot({ path: `${shots}/story-highlights.png`, animations: "disabled" });
});
