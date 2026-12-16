// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { expectControlRowsMatch } from "./control-rows";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";
import { db } from "../../src/lib/db";
import { dailyFrenchSchema } from "../../src/lib/daily-french";

const prefix = `daily-studio-${Date.now()}`;
const ids: string[] = [];
const titles = [
  "Un appartement pour la rentrée",
  "Une réunion à préparer",
  "Le café du matin",
  "Retrouvailles autour d’un café",
  "Un nouveau quartier",
  "L’arrivée à l’hôtel",
  "À la recherche d’un appartement",
  "Un délai à négocier",
  "Le menu du jour",
  "Présentations dans l’équipe",
  "Un billet pour Lyon",
  "Les nouvelles de la famille",
  "Au marché du samedi",
  "Une table pour quatre",
  "Une visite à organiser",
];
const categories = [
  "Logement",
  "Travail",
  "Sorties",
  "Rencontres",
  "Vie quotidienne",
  "Voyages",
  "Logement",
  "Travail",
  "Sorties",
  "Travail",
  "Déplacements",
  "Vie personnelle",
  "Vie quotidienne",
  "Sorties",
  "Logement",
];
const lines = [
  "Bonjour ! Vous voulez une table près de la fenêtre ?",
  "Bien sûr. Vous souhaitez un café ou plutôt un thé ?",
  "Le café vient d’un petit torréfacteur de la région.",
  "Vous pouvez aussi goûter notre gâteau du jour.",
  "Je vous apporte cela tout de suite.",
  "Merci de votre visite, à bientôt !",
];
const prompts = [
  "Comment accepter la proposition poliment ?",
  "Comment commander votre boisson ?",
  "Comment montrer votre intérêt ?",
  "Comment demander le prix ?",
  "Comment remercier votre interlocuteur ?",
  "Comment prendre congé naturellement ?",
];
const content = dailyFrenchSchema.parse({
  titleFrench: "Le café du matin",
  settingFrench:
    "Vous entrez dans un café de quartier. Camille vous accueille et vous aide à choisir.",
  objectiveFrench:
    "Commander au café et échanger quelques mots avec votre interlocuteur.",
  turns: lines.map((partnerFrench, i) => ({
    speaker: "Camille",
    partnerFrench,
    partnerEnglish: `A friendly line from Camille, turn ${i + 1}.`,
    promptFrench: prompts[i],
    promptEnglish: `Choose the most natural reply for turn ${i + 1}.`,
    correctIndex: 0,
    options: [
      {
        french: [
          "Oui, avec plaisir. Merci !",
          "Un café, s’il vous plaît.",
          "Ah oui ? Il est torréfié tout près ?",
          "Combien coûte une part ?",
          "Merci beaucoup, c’est très gentil.",
          "Merci, bonne journée à vous aussi !",
        ][i],
        english: "A natural and polite reply.",
        feedbackFrench:
          "Cette formulation convient au contexte et garde un ton naturel.",
      },
      {
        french: "Je ne comprends pas cette proposition.",
        english: "I don't understand this suggestion.",
        feedbackFrench: "Vous pouvez répondre plus directement à la question.",
      },
      {
        french: "Je vais réfléchir à votre demande.",
        english: "I will consider your request.",
        feedbackFrench: "Le ton est un peu trop formel dans cette scène.",
      },
    ],
    coach: [
      {
        type: "word",
        target: i === 0 ? "Bonjour" : partnerFrench.split(" ")[0],
        title: "Une salutation naturelle",
        explanationFrench:
          "Bonjour ouvre l’échange avec une formule simple et polie.",
        explanationEnglish:
          "A simple greeting starts the conversation politely.",
        english: "Hello",
        definitionFrench: "Une salutation.",
        simplifiedPronunciation: "bon-zhoor",
      },
      ...(i === 0
        ? [
            {
              type: "grammar",
              target: "voulez",
              title: "Le vouvoiement",
              explanationFrench:
                "Le vouvoiement garde une distance polie avec une personne que l’on ne connaît pas.",
              explanationEnglish:
                "Use vous to be polite with someone you don't know.",
            },
          ]
        : []),
    ],
  })),
});

test.beforeAll(async () => {
  for (let i = 0; i < titles.length; i++) {
    const row = await db.dailyConversation.create({
      data: {
        seriesKey: prefix,
        titleFrench: titles[i],
        topic: i === 2 ? "Commander au café" : titles[i],
        category: categories[i],
        level: i % 2 ? "B2" : "B1",
        version: (i % 3) + 1,
        settingFrench: content.settingFrench,
        objectiveFrench: content.objectiveFrench,
        conversationJson: JSON.stringify({
          ...content,
          titleFrench: titles[i],
        }),
        createdAt: new Date(Date.UTC(2026, 9, 31, 12, 30 - i)),
      },
    });
    ids.push(row.id);
    if (i < 4)
      await db.dailyConversationAttempt.create({
        data: {
          conversationId: row.id,
          answersJson:
            i === 1
              ? JSON.stringify(
                  Object.fromEntries(lines.map((_, index) => [index, 0])),
                )
              : '{"0":0,"1":1}',
          currentTurn: i === 1 ? 5 : 2,
          completedAt: i === 1 ? new Date() : null,
        },
      });
  }
});
test.afterAll(async () => {
  await db.dailyConversation.deleteMany({ where: { seriesKey: prefix } });
});
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:sidebar-hidden", "true"),
  );
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: true },
      },
    }),
  );
});

test("Daily French explores icon scenes, category surfaces and custom generation with the selected level", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  let generation:
    { topic: string; category: string; level: string } | undefined;
  await page.route("**/api/daily-french/generate", (route) => {
    generation = route.request().postDataJSON();
    return route.fulfill({ json: { id: ids[0] } });
  });
  await page.goto("/daily-french");
  await expect(
    page.getByRole("heading", { name: "Daily French." }),
  ).toBeVisible();
  expect(
    (await page.locator("main").innerText()).match(
      /\p{Extended_Pictographic}/u,
    ),
  ).toBeNull();
  await page.mouse.move(1400, 60);
  await page.screenshot({
    path: "test-results/ui-shots/daily-french-redesign/explore-light.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Voir plus de situations" }).click();
  await expect(
    page.getByRole("button", { name: /Demander un délai supplémentaire/ }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Filtrer les situations" })
    .getByRole("button", { name: /Travail/ })
    .click({ position: { x: 90, y: 18 } });
  await expect(
    page.getByRole("button", { name: /Chercher un appartement/ }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: /Discuter d’un projet avec un collègue/ })
    .click();
  await expect(
    page.getByRole("searchbox", { name: "Situation ou idée" }),
  ).toHaveValue("Discuter d’un projet avec un collègue");
  await expect(
    page.getByRole("button", { name: /Demander un délai supplémentaire/ }),
  ).toBeVisible();
  await page
    .getByRole("tablist", { name: "Niveau de la scène" })
    .getByRole("tab", { name: "B2", exact: true })
    .click();
  await page.getByRole("button", { name: "Créer cette scène B2" }).click();
  await expect
    .poll(() => generation)
    .toMatchObject({
      category: "Travail",
      topic: "Discuter d’un projet avec un collègue",
      level: "B2",
    });
  await expect(page).toHaveURL(new RegExp(`/daily-french/${ids[0]}$`));
});

test("Daily French library preserves pagination, filters, list view and confirmed bulk deletion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.goto("/daily-french#historique");
  const library = page.getByRole("region", {
    name: "Historique des conversations",
  });
  await expect(library.locator("article")).toHaveCount(12);
  // Controls in one row share one height: the card actions match their capsule.
  await expectControlRowsMatch(page, 3);
  await page.mouse.move(1400, 60);
  await page.screenshot({
    path: "test-results/ui-shots/daily-french-redesign/library-light.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("link", { name: "Plus ancien", exact: true }).click();
  await expect(library.locator("article")).toHaveCount(3);
  await page.getByRole("link", { name: "Plus récent", exact: true }).click();
  await expect(library.locator("article")).toHaveCount(12);
  await page.getByRole("button", { name: "Vue liste", exact: true }).click();
  await page
    .getByRole("button", { name: "Filtres de la bibliothèque" })
    .click();
  await page
    .getByRole("group", { name: "Filtrer l’historique par niveau" })
    .getByRole("button", { name: "B1", exact: true })
    .click();
  await page
    .getByRole("group", { name: "Filtrer l’historique par catégorie" })
    .getByRole("button", { name: "Logement", exact: true })
    .click();
  await expect(library.locator("article")).toHaveCount(3);
  await page
    .getByRole("searchbox", { name: "Rechercher dans l’historique" })
    .fill("rentrée");
  await page
    .getByRole("button", { name: "Rechercher dans l’historique", exact: true })
    .click();
  await expect(library.locator("article")).toHaveCount(1);
  await expect(library.getByRole("heading", { name: titles[0] })).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Rechercher dans l’historique" })
    .fill("");
  await page
    .getByRole("button", { name: "Rechercher dans l’historique", exact: true })
    .click();
  await expect(library.locator("article")).toHaveCount(3);
  await page
    .getByRole("button", { name: "Sélectionner des conversations" })
    .click();
  await page
    .getByRole("button", { name: `Sélectionner ${titles[0]}`, exact: true })
    .click();
  await page
    .getByRole("button", { name: `Sélectionner ${titles[6]}`, exact: true })
    .click();
  await page.getByRole("button", { name: "Supprimer la sélection" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Annuler", exact: true })
    .click();
  await expect(library.locator("article")).toHaveCount(3);
  await page.getByRole("button", { name: "Supprimer la sélection" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Supprimer 2 éléments", exact: true })
    .click();
  await expect(library.locator("article")).toHaveCount(1);
  expect(
    await db.dailyConversation.count({
      where: { id: { in: [ids[0], ids[6]] } },
    }),
  ).toBe(0);
  await page
    .getByRole("searchbox", { name: "Rechercher dans l’historique" })
    .fill("introuvable-xyz");
  await page
    .getByRole("button", { name: "Rechercher dans l’historique", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Aucune conversation trouvée." }),
  ).toBeVisible();
});

test("Daily French practice keeps translations, contextual coaching, saved attempts, review and responsive dark layouts", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.route("**/api/vocabulary/search", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ json: { word: { id: "daily-word" } } })
      : route.fulfill({
          json: { word: null, matches: [], formAnalysis: null },
        }),
  );
  await page.goto(`/daily-french/${ids[2]}?restart=1`);
  const session = page.getByRole("main", { name: "Conversation en cours" });
  await expect(
    session.getByRole("heading", { name: prompts[0] }),
  ).toBeVisible();
  await expectControlRowsMatch(page, 1);
  await expect(page).toHaveURL(/attemptId=/);
  const attemptId = new URL(page.url()).searchParams.get("attemptId")!;
  await page
    .getByRole("tablist", { name: "Notions de cette réplique" })
    .getByRole("tab", { name: "Grammaire", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Le vouvoiement" }),
  ).toBeVisible();
  const firstLine = session.locator('[data-passage="réplique 1"]');
  await firstLine
    .locator(".interactive-word")
    .filter({ hasText: /^Bonjour$/ })
    .hover();
  await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible();
  await firstLine
    .locator(".interactive-word")
    .filter({ hasText: /^Bonjour$/ })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Actions pour Bonjour" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Ajouter au vocabulaire", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Enregistré · voir la fiche" }),
  ).toBeVisible();
  for (const label of [
    "titre de la scène",
    "mise en situation",
    "rôle du personnage",
    "objectif",
    "notion du coach",
    "expression à retenir",
    "explication du coach",
    "définition",
  ]) {
    await expect(
      page
        .locator(`[data-passage="${label}"]`)
        .getByRole("group", { name: /^Outils :/ }),
    ).toHaveCount(0);
  }
  await expect(
    session.getByText("A friendly line from Camille, turn 1."),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole("group", { name: "Réglages de la conversation" })
      .getByRole("button"),
  ).toHaveCount(2);
  await firstLine
    .getByRole("button", { name: "Traduire : réplique 1", exact: true })
    .click();
  await expect(
    firstLine.getByText("A friendly line from Camille, turn 1."),
  ).toBeVisible();
  // The three replies are the shell's answer rows, each with its own translation.
  const answers = session.locator("[data-quiz-question]");
  await expect(answers.getByRole("radio")).toHaveCount(3);
  await expect(answers.getByText("A natural and polite reply.")).toHaveCount(0);
  await answers
    .getByRole("button", {
      name: "Afficher la traduction de la réponse 1",
      exact: true,
    })
    .click();
  await expect(answers.getByText("A natural and polite reply.")).toBeVisible();
  await expect(
    answers.getByText("I don't understand this suggestion."),
  ).toHaveCount(0);
  const option = answers.getByRole("radio").first();
  await option
    .locator(".interactive-word")
    .filter({ hasText: /^plaisir$/ })
    .hover();
  await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible();
  // Looking at a word chooses nothing.
  expect(
    (
      await db.dailyConversationAttempt.findUniqueOrThrow({
        where: { id: attemptId },
      })
    ).answersJson,
  ).toBe("{}");
  await option.click();
  await expect
    .poll(
      async () =>
        (
          await db.dailyConversationAttempt.findUniqueOrThrow({
            where: { id: attemptId },
          })
        ).answersJson,
    )
    .toBe('{"0":0}');
  await expect(session.locator("[data-conversation-feedback]")).toContainText(
    "Bien dans la conversation",
  );
  await page.mouse.move(1400, 60);
  await page.screenshot({
    path: "test-results/ui-shots/daily-french-redesign/practice-light.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.locator('[data-quiz-primary="next"]').click();
  await expect(
    session.getByRole("heading", { name: prompts[1] }),
  ).toBeVisible();
  await page.reload();
  await expect(
    session.getByRole("heading", { name: prompts[1] }),
  ).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem(
      "frenchprep:appearance",
      JSON.stringify({ theme: "dark", accent: "green" }),
    );
    window.dispatchEvent(new Event("frenchprep:appearance"));
  });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: "test-results/ui-shots/daily-french-redesign/practice-dark-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  for (let i = 1; i < lines.length; i++) {
    await answers.getByRole("radio").first().click();
    await expect(session.locator("[data-quiz-feedback]")).toBeVisible();
    await page
      .locator(
        i === lines.length - 1
          ? '[data-quiz-primary="finish"]'
          : '[data-quiz-primary="next"]',
      )
      .click();
  }
  await expect(page.locator("[data-quiz-results]")).toBeVisible();
  await expect(page.locator("[data-quiz-results]")).toContainText("6 sur 6");
  await expect(
    page
      .getByRole("region", { name: "Conversation complète" })
      .getByRole("article", { name: /^Échange / }),
  ).toHaveCount(6);
  expect(
    (
      await db.dailyConversationAttempt.findUniqueOrThrow({
        where: { id: attemptId },
      })
    ).completedAt,
  ).not.toBeNull();
  await page
    .getByRole("link", { name: "Enregistrer et quitter", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Vos conversations", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: "test-results/ui-shots/daily-french-redesign/library-dark-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  await page
    .getByRole("tablist", { name: "Espace Daily French" })
    .getByRole("tab", { name: /Explorer les situations/ })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: "test-results/ui-shots/daily-french-redesign/explore-dark-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
});

test("Daily French message audio animates the persona and a failed save keeps the reply and can be tried again", async ({
  page,
}) => {
  await page.addInitScript(() => {
    class TestAudio extends EventTarget {
      preload = "";
      playbackRate = 1;
      src = "";
      paused = true;
      ended = false;
      duration = 20;
      currentTime = 0;
      async play() {
        this.paused = false;
        this.dispatchEvent(new Event("play"));
      }
      pause() {
        this.paused = true;
        this.dispatchEvent(new Event("pause"));
      }
      removeAttribute() {}
      load() {}
    }
    window.Audio = TestAudio as unknown as typeof Audio;
  });
  await page.route("**/api/vocabulary/audio?**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "audio/wav",
      body: "test-audio",
    }),
  );
  let translationRequests = 0;
  await page.route("**/api/vocabulary/translate", (route) => {
    translationRequests++;
    return route.fulfill({
      json: { translation: "This phrasing fits the conversation." },
    });
  });
  let failSend = true;
  await page.route("**/api/daily-french/attempts/*", (route) => {
    if (route.request().method() === "PATCH" && failSend) {
      failSend = false;
      return route.fulfill({
        status: 503,
        json: { error: "Enregistrement indisponible." },
      });
    }
    return route.continue();
  });
  await page.goto(`/daily-french/${ids[4]}?restart=1`);
  const session = page.getByRole("main", { name: "Conversation en cours" });
  await expect(
    session.getByRole("heading", { name: prompts[0] }),
  ).toBeVisible();
  await expect(page).toHaveURL(/attemptId=/);
  const attemptId = new URL(page.url()).searchParams.get("attemptId")!;
  const persona = page.getByRole("region", { name: "Personnage : Camille" });
  const appearance = await persona
    .locator("svg[data-appearance]")
    .getAttribute("data-appearance");
  await session
    .getByRole("button", { name: "Écouter : réplique 1", exact: true })
    .click();
  await expect(persona.locator('svg[data-talking="true"]')).toBeVisible();
  await session
    .getByRole("button", { name: "Arrêter : réplique 1", exact: true })
    .click();
  await expect(persona.locator('svg[data-talking="true"]')).toHaveCount(0);
  const choices = session.locator("[data-quiz-question]");
  await choices
    .getByRole("button", { name: "Écouter la réponse 1", exact: true })
    .click();
  await expect(
    choices.getByRole("button", { name: "Arrêter : la réponse 1", exact: true }),
  ).toBeVisible();
  await expect(persona.locator('svg[data-talking="true"]')).toHaveCount(0);
  await choices
    .getByRole("button", { name: "Arrêter : la réponse 1", exact: true })
    .click();
  expect(
    (
      await db.dailyConversationAttempt.findUniqueOrThrow({
        where: { id: attemptId },
      })
    ).answersJson,
  ).toBe("{}");
  await choices.getByRole("radio").first().click();
  // The save failed: the shell says so, keeps the reply and offers another try.
  const alert = page.locator('[data-quiz-alert="save"]');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("Votre réponse n’a pas été enregistrée");
  expect(
    (
      await db.dailyConversationAttempt.findUniqueOrThrow({
        where: { id: attemptId },
      })
    ).answersJson,
  ).toBe("{}");
  await alert.getByRole("button", { name: "Réessayer" }).click();
  await expect(alert).toHaveCount(0);
  await expect
    .poll(
      async () =>
        (
          await db.dailyConversationAttempt.findUniqueOrThrow({
            where: { id: attemptId },
          })
        ).answersJson,
    )
    .toBe('{"0":0}');
  await expect(
    session.locator('[data-passage="votre message 1"]'),
  ).toBeVisible();
  expect(translationRequests).toBe(0);
  await session
    .getByRole("button", { name: "Traduire : conseil du tour 1", exact: true })
    .click();
  await expect(
    session.getByText("This phrasing fits the conversation."),
  ).toBeVisible();
  await session
    .getByRole("button", {
      name: "Masquer la traduction : conseil du tour 1",
      exact: true,
    })
    .click();
  await session
    .getByRole("button", { name: "Traduire : conseil du tour 1", exact: true })
    .click();
  expect(translationRequests).toBe(1);
  await page.reload();
  await expect(persona.locator("svg[data-appearance]")).toHaveAttribute(
    "data-appearance",
    appearance!,
  );
  await expect(
    session.getByText("This phrasing fits the conversation."),
  ).toHaveCount(0);
});

test("Daily French custom scene generation preserves the draft and recovers from provider errors", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/api/daily-french/generate", (route) => {
    const body = route.request().postDataJSON();
    requests++;
    expect(body.topic).toBe("Une scène improvisée chez le fleuriste");
    expect(body.category).toBe("Sujet personnalisé");
    expect(body.level).toBe(requests === 1 ? "B1" : "C1");
    if (requests === 1)
      return route.fulfill({
        status: 503,
        json: { error: "Génération indisponible, réessayez." },
      });
    return route.fulfill({ json: { id: ids[2] } });
  });
  await page.goto("/daily-french");
  const input = page.getByRole("searchbox", { name: "Situation ou idée" });
  await input.fill("Une scène improvisée chez le fleuriste");
  await expect(
    page.getByRole("heading", { name: "Votre idée mérite sa propre scène." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Créer cette scène B1" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Génération indisponible" }),
  ).toContainText("Génération indisponible, réessayez.");
  await expect(input).toHaveValue("Une scène improvisée chez le fleuriste");
  await page
    .getByRole("tablist", { name: "Niveau de la scène" })
    .getByRole("tab", { name: "C1", exact: true })
    .click();
  await page.getByRole("button", { name: "Créer cette scène C1" }).click();
  await expect(page).toHaveURL(new RegExp(`/daily-french/${ids[2]}$`));
  expect(requests).toBe(2);
});

test("12.17: Daily French's home, library and conversation hold the design language in light and dark", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  for (const theme of ["light", "dark"] as const) {
    await page.addInitScript((value) => {
      try { localStorage.setItem("frenchprep-theme", value); } catch {}
    }, theme);
    for (const path of ["/daily-french", "/daily-french#historique", `/daily-french/${ids[2]}`]) {
      await page.goto(path);
      if (theme === "dark") await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
      await page.waitForTimeout(600);
      // A disabled control is exempt from contrast; type a scene so « Créer cette scène » is live.
      if (path === "/daily-french") await page.getByRole("searchbox", { name: "Situation ou idée" }).fill("Commander un café");
      // A card's date steps aside for its tools while pointed at; measure at rest.
      await page.mouse.move(2, 2);
      // Cards arrive with motion-enter; measure once every arrival has finished.
      await page.waitForFunction(() =>
        document
          .getAnimations()
          .every((animation) => animation.playState !== "running" || animation.effect?.getTiming().iterations === Infinity),
      );
      await page.waitForTimeout(300);
      await expectConformance(page, ['[data-screen="daily-french"]'], [{ name: `${theme} ${path}` }]);
      // The app's floating bottom row lies over what scrolls under it and has its own checks.
      const shelf = await page.addStyleTag({ content: "[data-shelf], [data-floating-piece] { visibility: hidden !important; }" });
      const low = (await measureTextContrast(page, ['[data-screen="daily-french"]'])).filter((reading) => reading.ratio < reading.needs);
      await shelf.evaluate((element) => (element as Element).remove());
      expect(low, `${theme} ${path}`).toEqual([]);
    }
  }
});
