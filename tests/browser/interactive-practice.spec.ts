import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import { normalizeWord } from "../../src/lib/vocabulary";

// The isolated database starts empty; word practice needs one saved word.
let seededWordId = "";
test.beforeAll(async () => {
  const word = await db.vocabularyItem.create({
    data: {
      french: "campagne",
      english: "countryside",
      partOfSpeech: "nom",
      saved: true,
      normalizedKey: normalizeWord("campagne"),
    },
  });
  seededWordId = word.id;
});
// The seeded word has no full card; opening it must not start real AI completion.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/vocabulary/enrich", (route) =>
    route.fulfill({ json: { reused: true } }),
  );
});
test.afterAll(async () => {
  if (seededWordId)
    await db.vocabularyItem
      .delete({ where: { id: seededWordId } })
      .catch(() => undefined);
});

test("word-card formats retain selections across families and alternate generated exercises", async ({
  page,
}) => {
  const requested: string[] = [];
  await page.route("**/api/vocabulary/exercise", async (route) => {
    const body = route.request().postDataJSON();
    requested.push(body.type);
    return route.fulfill({
      json: {
        exercise: {
          type: body.type,
          title: "Exercice",
          question: "Pratique ciblée",
          questionEnglish: "Focused practice",
          choices: [],
          answer: "un logement",
          answerEnglish: "a home",
          explanation: "Explication",
          explanationEnglish: "Explanation",
          targetWord: "maison",
          audioText: "",
          pairs: [
            { left: "une maison", right: "un logement" },
            { left: "vite", right: "rapidement" },
          ],
        },
      },
    });
  });
  await page.goto("/vocabulary");
  await page.locator(".word-tile").first().click();
  await page.getByRole("tab", { name: "Pratiquer", exact: true }).click();
  await page
    .getByRole("button", { name: "Formats interactifs", exact: true })
    .click();
  const formats = page.getByRole("group", { name: "Exercice", exact: true });
  await formats
    .getByRole("checkbox", { name: "Associer les paires", exact: true })
    .click();
  await formats
    .getByRole("checkbox", { name: "Choisir le mot", exact: true })
    .click();
  await page.getByRole("button", { name: "Écrire", exact: true }).click();
  await formats
    .getByRole("checkbox", { name: "Construire la phrase", exact: true })
    .click();
  await page.getByRole("button", { name: /Reconnaître/, exact: false }).click();
  await expect(
    formats.getByRole("checkbox", { name: "Associer les paires", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("button", { name: "Créer un exercice IA", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Nouvel exercice IA", exact: true })
    .click();
  expect(requested).toEqual(["matching", "order"]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page
      .locator(".exercise-studio")
      .evaluate((e) => e.scrollWidth <= e.clientWidth),
  ).toBe(true);
});

test("repeat practice confirms one phrase and French matching audio never selects an answer", async ({
  page,
}) => {
  const questions = [
    {
      id: "repeat",
      responseType: "repeat",
      question:
        "Écoutez la phrase et répétez-la à haute voix : À mon avis, c’est une excuse.",
      audioText: "À mon avis, c’est une excuse.",
      questionEnglish: "In my opinion, it is an excuse.",
    },
    {
      id: "fr-match",
      responseType: "matching",
      question: "Associez les synonymes.",
      matchLeftLanguage: "fr",
      matchRightLanguage: "fr",
      matchLeft: ["une maison", "vite"],
      matchRight: ["rapidement", "un logement"],
    },
  ].map((q) => ({
    ...q,
    kind: "grammar",
    title: "Pratique",
    options: [],
    answer: null as any,
  }));
  const session = {
    id: "mock-repeat",
    kind: "grammar",
    status: "in_progress",
    createdAt: new Date().toISOString(),
    questionCount: 2,
    score: 0,
    durationSeconds: null,
    meta: {
      mode: "grammar",
      targetMode: "count",
      targetValue: 2,
      topicTitles: [],
    },
    questions,
  };
  await page.route("**/api/practice**", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: route.request().url().includes("sessionId=")
          ? { session }
          : {
              savedCount: 2,
              dueCount: 2,
              active: session,
              history: { items: [], page: 1, total: 0, pageCount: 1 },
            },
      });
    const body = route.request().postDataJSON();
    expect(body.responseText).toBe("repeated");
    questions[0].answer = {
      selected: -1,
      responseText: "repeated",
      correct: true,
      verdict: "correct",
      revealed: false,
    };
    return route.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/vocabulary/audio?**", async (route) =>
    route.fulfill({ status: 503, body: "Mock audio unavailable" }),
  );
  await page.goto("/flashcards?tab=revision");
  await page.getByRole("button", { name: "Reprendre", exact: true }).click();
  await expect(
    page.locator(".revision-question-main .practice-audio-control"),
  ).toHaveCount(1);
  const confirm = page.getByRole("button", {
    name: "Valider la pratique",
    exact: true,
  });
  await expect(confirm).toBeDisabled();
  await page
    .getByRole("button", { name: "J’ai répété la phrase", exact: true })
    .click();
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(
    page.getByText("Phrase répétée", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Suivante", exact: true }).click();
  const audioRequest = page.waitForRequest(
    (request) =>
      request.url().includes("/api/vocabulary/audio?") &&
      new URL(request.url()).searchParams.get("text") === "un logement",
  );
  await page
    .getByRole("button", { name: "Écouter : un logement", exact: true })
    .click();
  const request = await audioRequest;
  expect(new URL(request.url()).searchParams.get("lang") || "fr").toBe("fr");
  await expect(
    page.getByRole("button", { name: "Vérifier ma réponse", exact: true }),
  ).toBeDisabled();
  await expect(page.getByText("0 / 2", { exact: true })).toBeVisible();
  await page.screenshot({
    path: "test-results/french-matching-audio.png",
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
});

test("revision sends the selected format and precise focus to its generator", async ({
  page,
}) => {
  let generated: { practiceFormat?: string; focus?: string } | undefined;
  await page.route("**/api/practice**", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: {
          savedCount: 100,
          dueCount: 100,
          active: null,
          history: { items: [], page: 1, total: 0, pageCount: 1 },
        },
      });
    const body = route.request().postDataJSON();
    if (body.action === "startRevision") generated = body;
    return route.fulfill({
      status: 503,
      json: { error: "Génération simulée." },
    });
  });
  await page.goto("/flashcards?tab=revision");
  await page.locator(".revision-extra-settings > summary").click();
  const formats = page.getByRole("group", {
    name: "Type de réponse",
    exact: true,
  });
  await formats
    .getByRole("checkbox", { name: "Formats variés", exact: true })
    .focus();
  await formats
    .getByRole("checkbox", { name: "Formats variés", exact: true })
    .press("End");
  await expect(
    formats.getByRole("checkbox", {
      name: "Construire la conversation",
      exact: true,
    }),
  ).toBeFocused();
  await formats
    .getByRole("checkbox", { name: "Construire la phrase", exact: true })
    .click();
  await formats
    .getByRole("checkbox", { name: "Associer les paires", exact: true })
    .click();
  await expect(
    formats.getByRole("checkbox", { name: "Construire la phrase", exact: true }),
  ).toBeChecked();
  await expect(
    formats.getByRole("checkbox", { name: "Associer les paires", exact: true }),
  ).toBeChecked();
  const heights = await formats
    .getByRole("checkbox")
    .evaluateAll((items) =>
      items.map((item) => Math.round(item.getBoundingClientRect().height)),
    );
  expect(new Set(heights).size).toBe(1);
  await expect(page.locator("select")).toHaveCount(0);
  await page.screenshot({
    path: "test-results/practice-visible-options.png",
    fullPage: true,
  });
  await page
    .getByLabel("Point précis à travailler", { exact: true })
    .fill("négation avec jamais et plus");
  await page
    .getByRole("button", { name: "Générer ma révision avec l’IA", exact: true })
    .click();
  await expect
    .poll(() => generated?.practiceFormat)
    .toBe("sentence_builder,matching");
  expect(generated?.focus).toBe("négation avec jamais et plus");
});

test("revision supports tile removal, typed and matched answers without modifying live data", async ({
  page,
}) => {
  const history = { items: [], page: 1, pageSize: 20, total: 0, pageCount: 1 };
  const questions = [
    {
      id: "tiles",
      responseType: "tiles",
      question: "Construisez la phrase.",
      questionEnglish: "I will never live here again.",
      tokens: ["plus", "ici", "jamais", "je", "ne", "vivrai"],
      expectedAnswer: "je ne vivrai plus jamais ici",
    },
    {
      id: "text",
      responseType: "text",
      question:
        "Il faut que nous ____ (prendre) le train de 8h pour arriver à l'heure.",
      expectedAnswer: "prenions",
    },
    {
      id: "matching",
      responseType: "matching",
      question: "Associez les mots.",
      matchLeft: ["un chat", "un chien"],
      matchRight: ["a dog", "a cat"],
      expectedAnswer: "un chat → a cat ; un chien → a dog",
    },
  ].map((q) => ({
    ...q,
    kind: "grammar",
    title: "Pratique ciblée",
    options: [],
    explanation: "Explication de la règle.",
    answer: null as null | {
      selected: number;
      responseText: string;
      correct: boolean;
      revealed: boolean;
    },
  }));
  const session = {
    id: "mock-only",
    kind: "grammar",
    status: "in_progress",
    createdAt: new Date().toISOString(),
    questionCount: 3,
    score: 0,
    durationSeconds: null,
    meta: {
      mode: "grammar",
      targetMode: "count",
      targetValue: 5,
      topicTitles: [],
    },
    questions,
  };
  const submissions: string[] = [];
  await page.route("**/api/practice**", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: route.request().url().includes("sessionId=")
          ? { session }
          : { savedCount: 10, dueCount: 10, active: session, history },
      });
    const body = route.request().postDataJSON();
    if (body.action === "answerRevision") {
      submissions.push(body.responseText);
      const q = questions.find((q) => q.id === body.questionId)!;
      q.answer = {
        selected: -1,
        responseText: body.responseText,
        correct: true,
        revealed: false,
      };
    }
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/flashcards?tab=revision");
  await page.getByRole("button", { name: "Reprendre", exact: true }).click();
  for (const token of ["je", "ne", "vivrai", "plus", "jamais", "ici"])
    await page
      .getByRole("button", { name: token, exact: true })
      .filter({ visible: true })
      .last()
      .click();
  await page.getByRole("button", { name: "ici", exact: true }).first().click();
  await page.getByRole("button", { name: "ici", exact: true }).last().click();
  await page
    .getByRole("button", { name: "Vérifier ma réponse", exact: true })
    .click();
  await expect(page.getByText("Bonne réponse", { exact: true })).toBeVisible();
  expect(submissions[0]).toBe("je ne vivrai plus jamais ici");
  await page.getByRole("button", { name: /Suivante/ }).click();
  await page.getByLabel("Votre réponse en français").fill("prenions");
  await page
    .getByRole("button", { name: "Vérifier ma réponse", exact: true })
    .click();
  expect(submissions[1]).toBe("prenions");
  await page.getByRole("button", { name: /Suivante/ }).click();
  await page
    .getByRole("button", { name: "Associer a cat", exact: true })
    .click();
  const leftColumn = page.getByRole("group", { name: "Mots à associer" });
  const rightColumn = page.getByRole("group", {
    name: "Partenaires à associer",
  });
  await expect(leftColumn).toContainText("un chat");
  await expect(leftColumn).toContainText("un chien");
  await expect(
    rightColumn.locator('[aria-label^="Associer"]').nth(0),
  ).toContainText("a cat");
  await expect(
    rightColumn.locator('[aria-label^="Associer"]').nth(1),
  ).toContainText("a dog");
  expect(
    await page
      .locator('[class*="columns"]')
      .evaluate(
        (element) =>
          getComputedStyle(element).gridTemplateColumns.split(" ").length,
      ),
  ).toBe(2);
  await page
    .getByRole("button", { name: "Associer a dog", exact: true })
    .click();
  await page.screenshot({
    path: "test-results/interactive-practice-desktop.png",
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
  await page
    .getByRole("button", { name: "Vérifier ma réponse", exact: true })
    .click();
  expect(JSON.parse(submissions[2])).toHaveLength(2);
});

test("word practice generates prompts for every interactive format with an exact word and focus", async ({
  request,
}) => {
  for (const type of ["typed", "repair", "transform", "translation", "dialogue", "listening_gaps", "sentence", "listen"]) {
    const refused = await request.post("/api/vocabulary/exercise", {
      data: { action: "generate", provider: "manual", source: "saved", type, targetWord: "campagne" },
    });
    expect(refused.ok(), type).toBeFalsy();
  }
  for (const type of [
    "order",
    "matching",
    "listen_repeat",
    "listen_order",
    "conversation_gaps",
  ]) {
    const response = await request.post("/api/vocabulary/exercise", {
      data: {
        action: "generate",
        provider: "manual",
        source: "saved",
        type,
        targetWord: "campagne",
        focus: "négation avec jamais et plus",
      },
    });
    expect(
      response.ok(),
      type + ": " + (await response.text()).slice(0, 300),
    ).toBeTruthy();
    const { prompt } = await response.json();
    expect(prompt).toContain("campagne");
    expect(prompt).toContain("négation avec jamais et plus");
    expect(prompt).toContain("Type " + type);
  }
});

test("conversation gaps progress one at a time on both sides and can be revised", async ({
  page,
}) => {
  const question = {
    id: "conversation",
    kind: "grammar",
    title: "Habiter",
    responseType: "conversation",
    question: "Deux amis parlent de leur logement.",
    questionEnglish: "Two friends discuss where they live.",
    options: [],
    explanation: "Une conversation en contexte.",
    answer: null as any,
    turns: [
      {
        speaker: "A",
        french: "Je veux {{g1}} ensemble.",
        english: "I want to move in together.",
      },
      {
        speaker: "B",
        french: "Tu préfères vivre {{g2}} ?",
        english: "Do you prefer to live in the city?",
      },
      { speaker: "A", french: "Oui, {{g3}} !", english: "Yes, of course!" },
    ],
    gaps: [
      { id: "g1", options: ["emménager", "déménagé"] },
      { id: "g2", options: ["en ville", "dans une ferme"] },
      { id: "g3", options: ["bien sûr", "jamais"] },
    ],
  };
  const session = {
    id: "mock-conversation",
    kind: "grammar",
    status: "in_progress",
    createdAt: new Date().toISOString(),
    questionCount: 1,
    score: 0,
    durationSeconds: null,
    meta: {
      mode: "grammar",
      targetMode: "count",
      targetValue: 1,
      topicTitles: [],
    },
    questions: [question],
  };
  await page.route("**/api/practice**", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: route.request().url().includes("sessionId=")
          ? { session }
          : {
              savedCount: 1,
              dueCount: 1,
              active: session,
              history: { items: [], page: 1, total: 0, pageCount: 1 },
            },
      });
    const body = route.request().postDataJSON();
    if (body.action === "answerRevision") {
      const answers = JSON.parse(body.responseText);
      expect(answers).toHaveLength(3);
      expect(answers.find((a: any) => a.id === "g2").answer).toBe("en ville");
      question.answer = {
        selected: -1,
        responseText: body.responseText,
        correct: true,
        revealed: false,
      };
    }
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/flashcards?tab=revision");
  await page.getByRole("button", { name: "Reprendre", exact: true }).click();
  const verify = page.getByRole("button", {
    name: "Vérifier ma réponse",
    exact: true,
  });
  await expect(verify).toBeDisabled();
  await page.getByRole("button", { name: "1 emménager", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Lacune 1 : emménager" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Lacune 2", exact: true }),
  ).toHaveAttribute("aria-current", "step");
  await page
    .getByRole("button", { name: "2 dans une ferme", exact: true })
    .click();
  await page.getByRole("button", { name: "1 bien sûr", exact: true }).click();
  await expect(verify).toBeEnabled();
  await page.getByRole("button", { name: "Lacune 2 : dans une ferme" }).click();
  await page.getByRole("button", { name: "1 en ville", exact: true }).click();
  await page.screenshot({
    path: "test-results/conversation-practice.png",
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
  await verify.click();
  await expect(page.getByText("Bonne réponse", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Lacune 2 : en ville" }),
  ).toBeVisible();
});

test("listening practice displays separate inline blanks and almost-correct feedback", async ({
  page,
}) => {
  const question = {
    id: "listening",
    kind: "grammar",
    title: "Écoute",
    responseType: "listening_gaps",
    question: "Écoutez et complétez.",
    questionEnglish:
      "I grew up in the country, but got used to living in the city.",
    sentenceTemplate:
      "J’ai {{b1}} à la campagne, mais je me suis habituée à vivre {{b2}}.",
    audioText:
      "J’ai grandi à la campagne, mais je me suis habituée à vivre en ville.",
    blanks: [{ id: "b1" }, { id: "b2" }],
    options: [],
    explanation: "Reprenez exactement les mots entendus.",
    expectedAnswer: "1. grandi · 2. en ville",
    answer: null as any,
  };
  const session = {
    id: "mock-listening",
    kind: "grammar",
    status: "in_progress",
    createdAt: new Date().toISOString(),
    questionCount: 1,
    score: 0,
    durationSeconds: null,
    meta: {
      mode: "grammar",
      targetMode: "count",
      targetValue: 1,
      topicTitles: [],
    },
    questions: [question],
  };
  await page.route("**/api/practice**", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: route.request().url().includes("sessionId=")
          ? { session }
          : {
              savedCount: 1,
              dueCount: 1,
              active: session,
              history: { items: [], page: 1, total: 0, pageCount: 1 },
            },
      });
    const body = route.request().postDataJSON();
    expect(JSON.parse(body.responseText)).toHaveLength(2);
    question.answer = {
      selected: -1,
      responseText: body.responseText,
      correct: true,
      revealed: false,
      verdict: "partial",
      correctionNote: "Une petite faute d’orthographe reste à corriger.",
    };
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/flashcards?tab=revision");
  await page.getByRole("button", { name: "Reprendre", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /^Écouter la phrase/ }),
  ).toBeVisible();
  const verify = page.getByRole("button", {
    name: "Vérifier ma réponse",
    exact: true,
  });
  await page
    .getByRole("textbox", { name: "Lacune 1", exact: true })
    .fill("grnadi");
  await expect(verify).toBeDisabled();
  await page
    .getByRole("textbox", { name: "Lacune 2", exact: true })
    .fill("en ville");
  await verify.click();
  await expect(
    page.getByText("Presque correct · Points accordés", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Une petite faute d’orthographe reste à corriger."),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Lacune 1", exact: true }),
  ).toHaveValue("grnadi");
  await page.screenshot({
    path: "test-results/listening-gaps-partial.png",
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
});
