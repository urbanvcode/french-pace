// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Locator } from "./fixtures";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";
import { expectControlRowsMatch } from "./control-rows";
import { db } from "../../src/lib/db";
import { easyNewsDailyDigestSpeechText } from "../../src/lib/easy-news-digest";
import {
  newsEstimatedWords,
  newsWordRange,
} from "../../src/lib/news-broadcast";
import { localNewsDateKey } from "../../src/lib/easy-news";

/** The story pictures in the broadcast. The FrenchPace logo in its header is also an image role; it is not one. */
const storyImages = (broadcast: Locator) =>
  broadcast.getByRole("img").and(broadcast.page().locator(":not([data-brand])"));

const prefix = `news-studio-${Date.now()}`;
const today = localNewsDateKey();
const archived = "2026-10-30";
const ids: string[] = [];
const titles = [
  "La ville fait une place aux nouvelles mobilités",
  "Un théâtre ouvre ses portes à tous",
  "Des chercheurs observent les étoiles",
  "Une rencontre culturelle à Montréal",
  "Le prix des livres au cœur des discussions",
  "Un nouveau musée pour découvrir l’histoire",
  "Les jeunes imaginent la ville de demain",
  "Un concert pour réunir les générations",
  "Le sport se partage dans les quartiers",
  "Une exposition invite à regarder autrement",
  "Des échanges qui rapprochent les pays",
  "La vie du quartier se raconte au théâtre",
  "Un projet pour mieux comprendre les océans",
];
const categories = [
  "Société",
  "Culture",
  "Sciences & technologie",
  "International",
  "Économie",
  "Culture",
  "Environnement",
  "Culture",
  "Sports",
  "Culture",
  "International",
  "Culture",
  "Environnement",
];
const original =
  "La ville prépare de nouveaux espaces pour les habitants. Les équipes travaillent ensemble pour améliorer les déplacements du quotidien. Les associations participent aux discussions et proposent des idées concrètes. Ce projet doit permettre à chacun de se déplacer plus facilement. Les premières transformations sont annoncées pour l’année prochaine.";
const easy =
  "La ville veut aider ses habitants à se déplacer. Elle prépare de nouveaux espaces. Les habitants peuvent proposer leurs idées.\n\nLes équipes vont travailler ensemble. Le projet commencera l’année prochaine.";
const pack = {
  keyVocabulary: [
    {
      french: "déplacement",
      cefrLevel: "B1",
      sourceVersion: "both",
      english: "journey",
      definitionFrench: "Le fait d’aller d’un lieu à un autre.",
      partOfSpeech: "nom",
      context: "Les déplacements du quotidien sont importants.",
    },
  ],
  connectors: [
    {
      connector: "pour",
      cefrLevel: "A2",
      sourceVersion: "original",
      category: "But",
      explanation: "Ce mot introduit un objectif.",
      quote: "pour améliorer les déplacements",
    },
  ],
  keyPhrases: [
    {
      phrase: "travailler ensemble",
      cefrLevel: "A2",
      sourceVersion: "both",
      explanation: "Plusieurs personnes participent à un projet commun.",
    },
  ],
  verbs: [
    {
      verb: "préparer",
      cefrLevel: "A2",
      sourceVersion: "original",
      tense: "Présent",
      explanation: "Une action en cours.",
      quote: "La ville prépare de nouveaux espaces.",
    },
  ],
  grammarPoints: [
    {
      point: "Exprimer un objectif",
      highlight: "pour améliorer",
      cefrLevel: "B1",
      sourceVersion: "original",
      explanation: "Pour suivi d’un infinitif indique le but.",
      quote: "pour améliorer les déplacements",
    },
  ],
  questions: [
    {
      questionFrench: "Que prépare la ville ?",
      sourceVersion: "both",
      options: [
        "De nouveaux espaces",
        "Une compétition",
        "Un voyage",
        "Une émission",
      ],
      correctIndex: 0,
      explanation: "La ville prépare de nouveaux espaces pour les habitants.",
      evidenceQuote: "La ville prépare de nouveaux espaces.",
    },
  ],
};

test.beforeAll(async () => {
  const edition = await db.newsEdition.upsert({
    where: { dateKey: today },
    create: {
      dateKey: today,
      lastFetchedAt: new Date(),
      lastAttemptAt: new Date(),
    },
    update: {
      lastFetchedAt: new Date(),
      lastAttemptAt: new Date(),
      lastError: null,
    },
  });
  // An earlier page visit on this test server may have fetched today's real headlines.
  await db.newsStory.deleteMany({});
  const archive = await db.newsEdition.upsert({
    where: { dateKey: archived },
    create: { dateKey: archived },
    update: {},
  });
  for (let i = 0; i < titles.length; i++) {
    const row = await db.newsStory.create({
      data: {
        sourceKey: "franceinfo",
        sourceName: i % 3 ? "franceinfo" : "RFI",
        sourceUrl: `https://www.franceinfo.fr/${prefix}-${i}.html`,
        title: titles[i],
        category: categories[i],
        excerpt: original.slice(0, 180),
        rawText: original,
        publishedAt: new Date(`${today}T09:00:00Z`),
        imageUrl: i === 12 ? null : `/test-news/${i}.svg`,
        editions: {
          create: [
            { editionId: edition.id, position: i },
            ...(i < 2 ? [{ editionId: archive.id, position: i }] : []),
          ],
        },
        ...(i % 4 === 0
          ? { progress: { create: { completedAt: new Date() } } }
          : {}),
      },
    });
    ids.push(row.id);
  }
});
test.afterAll(async () => {
  await db.newsStory.deleteMany({ where: { sourceUrl: { contains: prefix } } });
  await db.newsEdition.deleteMany({
    where: { dateKey: { in: [today, archived] } },
  });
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
  await page.route("**/api/easy-news/image?**", (route) => {
    const thumbnail = new URL(route.request().url()).searchParams.get(
      "thumbnail",
    )!;
    return route.fulfill({
      json: { url: `${thumbnail}?quality=large`, width: 1800, height: 1012 },
    });
  });
  await page.route(/\/test-news\/\d+\.svg(?:\?.*)?$/u, (route) => {
    const colors = ["#9ba9b9", "#ae9aaf", "#95a8b6", "#b49d8b"];
    const index = Number(
      new URL(route.request().url()).pathname.match(/(\d+)\.svg/)?.[1] || 0,
    );
    return route.fulfill({
      contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="900" viewBox="0 0 900 450"><rect width="900" height="450" fill="${colors[index % 4]}"/><circle cx="640" cy="130" r="170" fill="#ffffff25"/><path d="M0 400 L220 190 L400 320 L590 150 L900 450H0" fill="#33374730"/><path d="M30 450V310h120v140M200 450V270h90v180M350 450V210h150v240M560 450V300h180v150" fill="#ffffff28"/></svg>`,
    });
  });
});

test("news edition has a featured story, searchable progress filters, categories, pagination and list controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto("/easy-news");
  await expect(
    page.locator('[data-screen="easy-news"] h1'),
  ).toBeVisible();
  // Controls in one row share one height: the edition pills, the library tools and the story
  // actions are as tall as the capsule beside them, on a desktop and on a phone.
  await expectControlRowsMatch(page, 4);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectControlRowsMatch(page, 4);
  await page.setViewportSize({ width: 1440, height: 1100 });
  await expect(
    page.locator("[data-lead]"),
  ).toHaveCount(1);
  await expect(page.getByRole("article")).toHaveCount(10);
  await page.getByRole("button", { name: /Voir plus d’articles/ }).click();
  await expect(page.getByRole("article")).toHaveCount(13);
  await page.screenshot({
    path: "test-results/ui-shots/news-redesign/edition-light.png",
    fullPage: true,
    animations: "disabled",
  });
  await page
    .getByRole("group", { name: "Filtrer par rubrique" })
    .getByRole("button", { name: /^Culture/ })
    .click({ position: { x: 45, y: 18 } });
  await expect(page.getByRole("article")).toHaveCount(5);
  await expect(
    page.getByRole("group", { name: "Filtrer par rubrique" }).getByRole("button", { name: /^Culture/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("searchbox", { name: "Rechercher dans les actualités" })
    .fill("théâtre");
  await expect(page.getByRole("article")).toHaveCount(2);
  await page
    .getByRole("button", { name: "Afficher en liste", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Afficher en liste", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("searchbox", { name: "Rechercher dans les actualités" })
    .fill("introuvable-xyz");
  await expect(
    page.getByRole("heading", { name: "Une autre curiosité ?" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Voir tous les articles", exact: true })
    .click();
  await page
    .getByRole("tablist", { name: "Filtrer par progression" })
    .getByRole("tab", { name: /Déjà étudiés/ })
    .click();
  await expect(page.getByRole("article")).toHaveCount(4);
  await page.route("**/api/easy-news", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "Sources temporairement indisponibles." },
    }),
  );
  await page
    .getByRole("button", { name: "Actualiser les actualités", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Sources temporairement" }),
  ).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: "test-results/ui-shots/news-redesign/edition-dark-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
});

test("news digest keeps independent reading tools, audio, keyboard containment and retry", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "frenchprep_audio_settings",
      JSON.stringify({
        engine: "edge",
        voice: "fr-FR-DeniseNeural",
        karaokeEnabled: false,
      }),
    );
    class TestAudio extends EventTarget {
      constructor() {
        super();
        (window as unknown as { newsTestAudio: TestAudio }).newsTestAudio =
          this;
      }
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
    route.fulfill({ status: 200, contentType: "audio/wav", body: "fake" }),
  );
  await page.route("**/api/vocabulary/search?**", (route) =>
    route.fulfill({ json: { word: null, matches: [], formAnalysis: null } }),
  );
  let requests = 0;
  await page.route("**/api/easy-news/daily-digest", (route) => {
    requests++;
    if (requests === 1)
      return route.fulfill({
        status: 503,
        json: { error: "Le résumé est indisponible." },
      });
    return route.fulfill({
      json: {
        dateKey: today,
        storyCount: 2,
        sources: ids.slice(0, 2).map((id, i) => ({
          title: titles[i],
          source: "franceinfo",
          category: categories[i],
          sourceUrl: `https://www.franceinfo.fr/${prefix}-${i}.html`,
          imageUrl: `/test-news/${i}.svg`,
        })),
        digest: {
          headline: "Les idées qui font avancer la ville",
          subtitle: "Un regard sur les projets du quotidien.",
          introduction: "Bonjour, voici les nouvelles du jour.",
          sections: [
            { sourceIndex: 1, summary: original },
            {
              sourceIndex: 2,
              summary: "Un théâtre accueille de nouveaux publics.",
            },
          ],
          closing: "À demain pour une nouvelle découverte.",
        },
      },
    });
  });
  await page.goto("/easy-news");
  const open = page.getByRole("button", { name: /Ouvrir le résumé/ });
  await open.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText(
    "Le résumé est indisponible.",
  );
  await dialog.getByRole("button", { name: "Réessayer", exact: true }).click();
  await expect(
    dialog.getByRole("heading", {
      name: "Les idées qui font avancer la ville",
    }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Écouter le résumé en français", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", {
      name: "Mettre en pause le résumé",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog
    .getByRole("button", { name: "Mettre en pause le résumé", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", {
      name: "Reprendre la lecture du résumé",
      exact: true,
    }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Regarder le journal", exact: true })
    .click();
  const broadcast = dialog.getByRole("region", {
    name: "Journal télévisé",
    exact: true,
  });
  await expect(broadcast).toBeVisible();
  await expect(page.locator(".easy-news-digest-body")).toBeHidden();
  await expect(
    broadcast.getByRole("button", {
      name: "Mettre le journal en pause",
      exact: true,
    }),
  ).toBeVisible();
  const chapters = broadcast.getByRole("navigation", {
    name: "Sujets du journal",
  });
  await chapters.getByRole("button").first().click();
  await expect(
    broadcast.getByRole("img", { name: titles[0], exact: true }),
  ).toBeVisible();
  await expect(broadcast.locator('[data-talking="true"]')).toHaveCount(1);
  await expect(broadcast.locator('[data-speaker-gender="female"]')).toHaveCount(
    1,
  );
  const subtitles = broadcast.getByRole("region", {
    name: "Sous-titres du journal",
  });
  await expect(subtitles).toContainText("La ville prépare");
  await page.evaluate(() => {
    const player = (window as unknown as { newsTestAudio: HTMLAudioElement })
      .newsTestAudio;
    player.currentTime = 10;
    player.dispatchEvent(new Event("timeupdate"));
  });
  await expect(subtitles).not.toContainText("La ville prépare");
  await dialog.screenshot({
    path: "test-results/ui-shots/news-broadcast/app-desktop.png",
    animations: "disabled",
  });
  await broadcast
    .getByRole("button", { name: "Mettre le journal en pause", exact: true })
    .click();
  await expect(broadcast.locator('[data-talking="true"]')).toHaveCount(0);
  await expect(broadcast).toHaveAttribute("data-playing", "false");
  const captionBox = await subtitles.boundingBox();
  const reportBox = await broadcast
    .getByRole("heading", { name: titles[0], exact: true })
    .boundingBox();
  expect(reportBox!.y + reportBox!.height).toBeLessThan(captionBox!.y);
  await broadcast
    .getByRole("button", { name: "Afficher les sous-titres", exact: true })
    .click();
  await expect(subtitles).toHaveText("");
  await broadcast
    .getByRole("button", { name: "Afficher les sous-titres", exact: true })
    .click();
  await chapters.getByRole("button").nth(1).click();
  await expect(
    broadcast.getByRole("heading", { name: titles[1], exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect
    .poll(() =>
      broadcast.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    )
    .toBe(true);
  await dialog.screenshot({
    path: "test-results/ui-shots/news-broadcast/app-mobile.png",
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await expect(broadcast).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Regarder le journal", exact: true }),
  ).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await dialog
    .getByRole("button", { name: "Mettre en pause le résumé", exact: true })
    .click();
  // Le journal parlé (12.17): the stage shows the subject being heard; any of its words has its hover.
  await dialog.locator(".easy-news-digest-body .interactive-word").first().hover();
  await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible();
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: "test-results/ui-shots/news-redesign/digest-light.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await open.click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  const heading = dialog.getByRole("heading", {
    name: "Les idées qui font avancer la ville",
    exact: true,
  });
  await expect(heading).toBeVisible();
  expect((await heading.boundingBox())!.width).toBeGreaterThan(280);
  await page.screenshot({
    path: "test-results/ui-shots/news-redesign/digest-dark-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  // Escape closes the innermost layer first: a word's hover card, then the window. The pointer is
  // placed on purpose, since one left where « Ouvrir le résumé » was clicked can rest on a word of
  // the reopened, centred window and open its card (12.17: that made this step depend on the order).
  await dialog.locator(".interactive-word").first().hover();
  await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".interactive-word-hover-tooltip")).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await page.mouse.move(0, 0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open.click();
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate((element) => element.getAnimations().length),
  ).toBe(0);
});

test("U.7: the digest is one sound in the popup, its parts crossed by seeking and the page's text following", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addInitScript(() => localStorage.removeItem("frenchprep_audio_settings"));
  // Real silence through the real player, the same length for every part.
  const rate = 4000;
  const samples = rate * 15;
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples, 40);
  const asked: string[] = [];
  await page.route("**/api/vocabulary/audio?**", (route) => {
    asked.push(new URL(route.request().url()).searchParams.get("text") || "");
    return route.fulfill({ contentType: "audio/wav", body: wav });
  });
  await page.route("**/api/vocabulary/search?**", (route) =>
    route.fulfill({ json: { word: null, matches: [], formAnalysis: null } }),
  );
  await page.route("**/api/easy-news/daily-digest", (route) =>
    route.fulfill({
      json: {
        dateKey: today,
        storyCount: 2,
        sources: ids.slice(0, 2).map((id, i) => ({
          title: titles[i],
          source: "franceinfo",
          category: categories[i],
          sourceUrl: `https://www.franceinfo.fr/${prefix}-${i}.html`,
          imageUrl: `/test-news/${i}.svg`,
        })),
        digest: {
          headline: "Les idées qui font avancer la ville",
          subtitle: "Un regard sur les projets du quotidien.",
          introduction: "Bonjour, voici les nouvelles du jour.",
          sections: [
            { sourceIndex: 1, summary: original },
            { sourceIndex: 2, summary: "Un théâtre accueille de nouveaux publics." },
          ],
          closing: "À demain pour une nouvelle découverte.",
        },
      },
    }),
  );
  await page.goto("/easy-news");
  await page.getByRole("button", { name: /Ouvrir le résumé/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Écouter le résumé en français", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Mettre en pause le résumé", exact: true })).toBeVisible();
  await expect(page.locator("[data-sound]")).toBeVisible();
  await page.locator("[data-sound-entry]:visible").click();
  const panel = page.locator("[data-shelf-panel=sound]");
  await expect(panel.locator("[data-sound-title]")).toHaveText("Journal du jour");
  const bar = panel.getByRole("slider", { name: /Position/ });
  await expect.poll(async () => Number(await bar.getAttribute("max"))).toBeGreaterThan(20);
  const first = asked.length;
  expect(first).toBe(1);
  await panel.getByRole("button", { name: "Avancer de 10 secondes" }).click();
  await panel.getByRole("button", { name: "Avancer de 10 secondes" }).click();
  await expect.poll(() => asked.length, { message: "the next part was asked for" }).toBe(2);
  expect(asked[1]).not.toBe(asked[0]);
  // The page's own button and the popup agree: the sound never stopped.
  await expect(dialog.getByRole("button", { name: "Mettre en pause le résumé", exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Mettre en pause la lecture audio" }).click();
  await expect(dialog.getByRole("button", { name: "Reprendre la lecture du résumé", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Reprendre la lecture du résumé", exact: true }).click();
  // A press on the page puts the window away: it opens again on the same sound.
  await page.locator("[data-sound-entry]:visible").click();
  await expect(panel.getByRole("button", { name: "Mettre en pause la lecture audio" })).toBeVisible();
  await panel.getByRole("button", { name: /Arrêter/ }).click();
  await expect(page.locator("[data-sound]")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Écouter le résumé en français", exact: true })).toBeVisible();
});

test("news reader keeps both versions, learning filters, word actions and saved quiz progress", async ({
  page,
}) => {
  await page.route("**/api/easy-news/*/simplification", (route) =>
    route.fulfill({ json: { text: easy, cached: true } }),
  );
  await page.route("**/api/easy-news/*/study-pack", (route) =>
    route.fulfill({ json: { pack, cached: true } }),
  );
  await page.route("**/api/vocabulary/search?**", (route) =>
    route.fulfill({ json: { word: null, matches: [], formAnalysis: null } }),
  );
  await page.route("**/api/vocabulary/search", (route) =>
    route.fulfill({ json: { word: { id: "news-word" } } }),
  );
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto(`/easy-news/${ids[1]}`);
  const versions = page.getByRole("tablist", { name: "Version de l’article" });
  await expect(
    page
      .getByText("Les habitants peuvent proposer leurs idées.", {
        exact: false,
      })
      .first(),
  ).toBeVisible();
  await versions.getByRole("tab", { name: "Original", exact: true }).click();
  await expect(versions.getByRole("tab", { name: "Original", exact: true })).toHaveAttribute("aria-selected", "true");
  // « Le bureau » (12.17): the tools wait on the rail; Mots opens its panel beside the text.
  const tabs = page.getByRole("toolbar", { name: "Outils de l’article" });
  await expect(tabs).toBeVisible();
  await tabs.getByRole("button", { name: /^Mots/ }).click();
  await page
    .getByRole("button", {
      name: "Créer une fiche complète pour déplacement",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Fiche complète créée pour déplacement",
      exact: true,
    }),
  ).toBeDisabled();
  await tabs.getByRole("button", { name: /Grammaire/ }).click();
  await expect(
    page.getByText("Exprimer un objectif", { exact: false }).first(),
  ).toBeVisible();
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: "test-results/ui-shots/news-redesign/reader-light.png",
    fullPage: true,
    animations: "disabled",
  });
  await tabs.getByRole("button", { name: /Questions/ }).click();
  await page.getByRole("radio", { name: /De nouveaux espaces/ }).click();
  await expect
    .poll(
      async () =>
        (
          await db.newsProgress.findUniqueOrThrow({
            where: { storyId: ids[1] },
          })
        ).answersJson,
    )
    .toBe('{"0":0}');
  // A choice is marked at once, with its reason and its proof, as before.
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Preuve");
  await page.locator('[data-quiz-primary="finish"]').click();
  await expect(page.locator("[data-quiz-results]")).toContainText("1 sur 1");
  const finished = await db.newsProgress.findUniqueOrThrow({
    where: { storyId: ids[1] },
  });
  expect(finished.completedAt).not.toBeNull();
  expect([finished.quizScore, finished.quizTotal]).toEqual([1, 1]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: "test-results/ui-shots/news-redesign/reader-dark-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
});

test("news archives preserve calendar navigation, article addition and confirmed edition deletion", async ({
  page,
}) => {
  await page.goto("/easy-news");
  await page.getByRole("button", { name: /Les éditions précédentes/ }).click();
  const archive = page.getByRole("dialog", {
    name: "Les éditions précédentes",
    exact: true,
  });
  await expect(archive).toBeVisible();
  await page.screenshot({
    path: "test-results/ui-shots/news-redesign/archives-light.png",
    fullPage: true,
    animations: "disabled",
  });
  await archive
    .getByRole("region", { name: "Éditions récentes" })
    .getByRole("button", { name: /30 oct./ })
    .click();
  await expect(page).toHaveURL(new RegExp(`date=${archived}`));
  await page
    .getByRole("button", { name: "Ajouter un article", exact: true })
    .click();
  const add = page.getByRole("dialog", {
    name: "Une nouvelle lecture",
    exact: true,
  });
  await page.route("**/api/easy-news/edition", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    return route.fulfill({
      status: 400,
      json: { error: "Ce lien n’est pas disponible." },
    });
  });
  await add
    .getByRole("textbox", { name: "Lien d’un article RFI ou franceinfo" })
    .fill("https://www.franceinfo.fr/exemple.html");
  await add
    .getByRole("button", { name: "Ajouter l’article", exact: true })
    .click();
  await expect(add.getByRole("alert")).toContainText(
    "Ce lien n’est pas disponible.",
  );
  await add.getByRole("button", { name: "Fermer" }).click();
  await page
    .getByRole("button", { name: "Supprimer cette édition", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Annuler", exact: true })
    .click();
  expect(
    await db.newsEdition.findUnique({ where: { dateKey: archived } }),
  ).not.toBeNull();
  await page
    .getByRole("button", { name: "Supprimer cette édition", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Supprimer l’édition", exact: true })
    .click();
  await expect(page).toHaveURL(/\/easy-news$/);
  await expect
    .poll(() => db.newsEdition.findUnique({ where: { dateKey: archived } }))
    .toBeNull();
  expect(
    await db.newsStory.findUnique({ where: { id: ids[0] } }),
  ).not.toBeNull();
});

test("the news signature is paid too: its cost is asked first and the amount goes to the server", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route("**/api/easy-news/daily-digest", (route) =>
    route.fulfill({
      json: {
        dateKey: today,
        storyCount: 1,
        sources: [],
        digest: {
          headline: "Un journal pour découvrir la ville",
          subtitle: "Les nouvelles du quartier.",
          introduction: "Bonjour, les habitants partagent leurs idées.",
          sections: [{ sourceIndex: 1, summary: original }],
          closing: "À demain pour une nouvelle édition.",
        },
      },
    }),
  );
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.fulfill({
      json: {
        configured: true,
        remaining: 2000,
        models: [{ id: "eleven_v4", name: "Eleven v4", rate: 1 }],
        voices: [{ id: "reporterFr", name: "Voix du journal", gender: "female", language: "fr", accent: "français" }],
      },
    }),
  );
  await page.route(/\/api\/easy-news\/audio(?:\?|$)/, (route) => route.fulfill({ json: { versions: [] } }));
  let identity: Record<string, unknown> | null = null;
  const posts: Record<string, unknown>[] = [];
  await page.route("**/api/easy-news/identity**", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { pack: identity } });
    const body = route.request().postDataJSON();
    posts.push(body);
    identity =
      body.action === "quote"
        ? { id: "22222222-2222-4222-8222-222222222222", dateKey: today, status: "quoted", estimatedCredits: 120, remaining: 2000, canGenerate: true }
        : { ...identity, status: "queued" };
    return route.fulfill({ json: { pack: identity } });
  });
  await page.goto("/easy-news");
  await page.getByRole("button", { name: /Ouvrir le résumé/ }).click();
  await page
    .getByRole("group", { name: "Audio du journal", exact: true })
    .getByRole("button", { name: "Voix premium", exact: true })
    .click();
  const audio = page.getByRole("complementary", { name: "Voix premium du journal", exact: true });
  await audio.getByText("Réglages du journal", { exact: true }).click();
  await audio.getByText("Accueil et conclusion", { exact: true }).click();
  await audio.getByRole("button", { name: /Vérifier le coût de la signature/ }).click();
  await audio.getByRole("button", { name: /Créer une seule fois/ }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("environ 120 crédits");
  await expect(ask).toContainText("la signature du journal");
  expect(posts.map((post) => post.action)).toEqual(["quote"]);
  await ask.getByRole("button", { name: "Pas maintenant" }).click();
  expect(posts.map((post) => post.action)).toEqual(["quote"]);
  await audio.getByRole("button", { name: /Créer une seule fois/ }).click();
  await ask.getByRole("button", { name: "Utiliser les crédits" }).click();
  await expect.poll(() => posts.map((post) => post.action)).toEqual(["quote", "generate"]);
  expect(posts[1].confirmedCredits).toBe(120);
});

test("news ElevenLabs offers direction, exact credit review, explicit generation and reusable recordings", async ({
  page,
}) => {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = async function () {
      this.dispatchEvent(new Event("play"));
    };
    HTMLMediaElement.prototype.pause = function () {
      this.dispatchEvent(new Event("pause"));
    };
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  const digest = {
    headline: "Un journal pour découvrir la ville",
    subtitle: "Les nouvelles du quartier.",
    introduction: "Bonjour, les habitants partagent leurs idées.",
    sections: [{ sourceIndex: 1, summary: original }],
    closing: "À demain pour une nouvelle édition.",
  };
  await page.route("**/api/easy-news/daily-digest", (route) =>
    route.fulfill({
      json: { dateKey: today, storyCount: 1, sources: [], digest },
    }),
  );
  let accountReads = 0,
    paidStarts = 0,
    directed = 0,
    quotes = 0;
  let generated = false;
  let currentQuote: import("../../src/lib/news-audio").NewsAudioVersion;
  await page.route("**/api/audio-lab/elevenlabs", (route) => {
    accountReads++;
    return route.fulfill({
      json: {
        configured: true,
        remaining: generated ? 1700 : 2000,
        models: [{ id: "eleven_v4", name: "Eleven v4", rate: 1 }],
        voices: [
          {
            id: "reporterFr",
            name: "Voix du journal",
            gender: "female",
            language: "fr",
            accent: "français",
          },
        ],
      },
    });
  });
  await page.route("**/api/easy-news/audio/direct", (route) => {
    directed++;
    const body = route.request().postDataJSON();
    expect(body.script).toContain("Une diction claire");
    expect(body.settings.delivery).toBe("measured");
    return route.fulfill({
      json: {
        direction: {
          cues: [
            {
              turn: 0,
              triggerTurn: -1,
              sceneReason: "Un journaliste présente les nouvelles.",
              tag: "emphasizes",
              before: "Une diction claire",
              reason: "Présenter clairement le sujet du journal.",
            },
          ],
        },
      },
    });
  });
  await page.route(/\/api\/easy-news\/audio(?:\?|$)/, (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: {
          versions: generated
            ? [
                {
                  ...currentQuote,
                  status: "ready",
                  chargedCredits: 300,
                  balanceAfter: 1700,
                  audio: {
                    url: "/test-news-recording.wav",
                    duration: 30,
                    segments: [
                      { text: currentQuote.script, start: 0, end: 30 },
                    ],
                  },
                },
              ]
            : [],
        },
      });
    const body = route.request().postDataJSON();
    if (body.action === "quote") {
      quotes++;
      currentQuote = {
        id: `11111111-1111-4111-8111-${String(quotes).padStart(12, "0")}`,
        dateKey: today,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 900000).toISOString(),
        status: "quoted",
        script: body.script,
        settings: body.settings,
        direction: body.direction,
        voiceName: "Voix du journal",
        characters: 321,
        estimatedCredits: 321,
        remaining: 2000,
        canGenerate: body.settings.maxCredits >= 321,
        blocker:
          body.settings.maxCredits < 321
            ? "Le coût dépasse votre plafond."
            : undefined,
      };
      return route.fulfill({ json: { quote: currentQuote } });
    }
    expect(body.action).toBe("generate");
    expect(body.id).toBe(currentQuote.id);
    // The amount the learner confirmed goes along; the server refuses a start without it.
    expect(body.confirmedCredits).toBe(321);
    expect(body.script).toBeUndefined();
    paidStarts++;
    generated = true;
    return route.fulfill({
      json: {
        version: {
          ...currentQuote,
          status: "queued",
          stage: "Préparation du journal",
        },
      },
    });
  });
  await page.goto("/easy-news");
  await page
    .getByRole("button", { name: /Ouvrir le résumé/ })
    .click();
  const toolbar = page.getByRole("group", {
    name: "Audio du journal",
    exact: true,
  });
  const audio = page.getByRole("complementary", {
    name: "Voix premium du journal",
    exact: true,
  });
  await expect(toolbar.getByRole("button")).toHaveCount(4);
  await expect(
    page.getByRole("region", { name: "Audio du journal", exact: true }),
  ).toHaveCount(0);
  const introduction = page.locator(".easy-news-digest-introduction");
  await page.getByRole("dialog").evaluate(async (element) => {
    await Promise.allSettled(
      element.getAnimations().map((animation) => animation.finished),
    );
  });
  // The window opens centred within the room the floating layer leaves (12.17, the user): equal
  // space above and below, ±2 px. Then it stays put as it grows (the assertion just below).
  const gaps = await page.getByRole("dialog").evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      above: rect.top - (parseFloat(style.top) || 0),
      below: innerHeight - (parseFloat(style.bottom) || 0) - rect.bottom,
    };
  });
  expect(Math.abs(gaps.above - gaps.below)).toBeLessThanOrEqual(2);
  const before = await introduction.boundingBox();
  await expect(
    toolbar.getByRole("button", { name: "Son de l’app", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(accountReads).toBe(0);
  expect(paidStarts).toBe(0);
  await toolbar
    .getByRole("button", { name: "Voix premium", exact: true })
    .click();
  await expect(audio.getByText(/2.?000 crédits disponibles/)).toBeVisible();
  await audio.getByText("Réglages du journal", { exact: true }).click();
  const after = await introduction.boundingBox();
  expect(after!.y).toBeCloseTo(before!.y, 0);
  expect(after!.width).toBeCloseTo(before!.width, 0);
  await expect(
    toolbar.getByRole("button", { name: "Voix premium", exact: true }),
  ).toHaveAttribute("aria-expanded", "true");
  await page.screenshot({
    path: "test-results/ui-shots/news-audio/sidebar-open.png",
    fullPage: true,
    animations: "disabled",
  });
  expect(paidStarts).toBe(0);
  const script = audio.getByRole("textbox", {
    name: "Script du journal",
    exact: true,
  });
  await script.fill(
    "Une diction claire pour présenter les nouvelles du jour. Les habitants partagent leurs idées.",
  );
  await audio.getByText("Voice Director", { exact: true }).click();
  await audio
    .getByRole("button", { name: "Préparer avec Voice Director", exact: true })
    .click();
  await expect(audio.getByText("Préparé", { exact: true })).toBeVisible();
  expect(directed).toBe(1);
  expect(paidStarts).toBe(0);
  await audio
    .getByRole("spinbutton", { name: "Plafond de crédits" })
    .fill("10");
  await audio
    .getByRole("button", { name: "Voir le coût", exact: true })
    .click();
  const generate = audio.getByRole("button", {
    name: "Créer l’audio",
  });
  await expect(generate).toBeDisabled();
  await expect(audio.getByText(/Le coût dépasse votre plafond/)).toBeVisible();
  const change = async () => {
    await audio.getByRole("button", { name: "Retour au studio audio", exact: true }).click();
    await audio.getByText("Réglages du journal", { exact: true }).click();
  };
  await change();
  await audio
    .getByRole("spinbutton", { name: "Plafond de crédits" })
    .fill("5000");
  await expect(generate).toHaveCount(0);
  await audio
    .getByRole("button", { name: "Voir le coût", exact: true })
    .click();
  await expect(generate).toBeEnabled();
  expect(paidStarts).toBe(0);
  await change();
  await script.fill(
    "Une diction claire pour présenter les nouvelles du jour. Voici un texte modifié avant validation.",
  );
  await expect(generate).toHaveCount(0);
  await expect(audio.getByText("Préparé", { exact: true })).toHaveCount(0);
  await audio
    .getByRole("button", { name: "Voir le coût", exact: true })
    .click();
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: "test-results/ui-shots/news-audio/credits-desktop.png",
    fullPage: true,
    animations: "disabled",
  });
  await generate.click();
  // The recording is paid: the cost is asked first, and nothing starts before the yes.
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("environ 321 crédits");
  await expect(ask).toContainText("Il vous en restera environ 1");
  expect(paidStarts).toBe(0);
  await ask.getByRole("button", { name: "Pas maintenant" }).click();
  expect(paidStarts).toBe(0);
  await generate.click();
  await ask.getByRole("button", { name: "Utiliser les crédits" }).click();
  await page.getByRole("button", { name: "Passer à l’écoute", exact: true }).click();
  await expect(
    audio.getByRole("region", {
      name: "Enregistrements du journal",
      exact: true,
    }),
  ).toBeVisible();
  await expect(toolbar.locator("audio")).toHaveAttribute(
    "src",
    "/test-news-recording.wav",
  );
  await expect(audio.getByText(/300 crédits facturés/)).toBeVisible();
  await expect(audio.getByText(/1.?700 crédits disponibles/)).toBeVisible();
  expect(paidStarts).toBe(1);
  await audio
    .getByRole("button", { name: "Fermer le panneau audio", exact: true })
    .click();
  await expect(audio).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await toolbar
    .getByRole("button", {
      name: "Écouter l’enregistrement en voix premium",
      exact: true,
    })
    .click();
  await expect(
    toolbar.getByRole("button", {
      name: "Mettre en pause l’enregistrement en voix premium",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await toolbar
    .getByRole("button", {
      name: "Mettre en pause l’enregistrement en voix premium",
      exact: true,
    })
    .click();
  await toolbar
    .getByRole("button", { name: "Voix premium", exact: true })
    .click();
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await expect
    .poll(() =>
      toolbar.evaluate((element) => {
        const buttons = element.querySelectorAll("button");
        const source = getComputedStyle(buttons[1]);
        const play = getComputedStyle(buttons[2]);
        return (
          // Both in the page's colour, never charcoal, and readable in dark.
          source.backgroundColor === play.backgroundColor &&
          source.color === play.color &&
          play.color !== play.backgroundColor
        );
      }),
    )
    .toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await audio
    .getByRole("region", { name: "Enregistrements du journal", exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "test-results/ui-shots/news-audio/generated-dark-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await expect(audio).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("button", { name: /Ouvrir le résumé/ })
    .click();
  await toolbar
    .getByRole("button", { name: "Voix premium", exact: true })
    .click();
  await expect(toolbar.locator("audio")).toHaveAttribute(
    "src",
    "/test-news-recording.wav",
  );
  await expect(toolbar.locator("audio")).not.toHaveAttribute("autoplay", "");
  expect(paidStarts).toBe(1);
});

test("broadcast recordings follow timestamps, switch presenter gender, seek and preserve playback when returning to text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addInitScript(() => {
    const positions = new WeakMap<HTMLMediaElement, number>();
    Object.defineProperty(HTMLMediaElement.prototype, "currentTime", {
      get() {
        return positions.get(this) || 0;
      },
      set(value: number) {
        positions.set(this, value);
      },
    });
    HTMLMediaElement.prototype.play = async function () {
      this.dispatchEvent(new Event("play"));
    };
    HTMLMediaElement.prototype.pause = function () {
      this.dispatchEvent(new Event("pause"));
    };
  });
  const digest = {
    headline: "La ville prépare les transports de demain",
    subtitle: "Le théâtre accueille aussi de nouveaux publics.",
    introduction:
      "Bonjour à toutes et à tous. Voici les informations de cette édition.",
    sections: [
      {
        sourceIndex: 1,
        headline: "De nouveaux espaces pour se déplacer",
        summary: original,
      },
      {
        sourceIndex: 2,
        headline: "Le théâtre ouvre ses portes",
        summary:
          "Un théâtre accueille de nouveaux publics. Les habitants découvrent de nouveaux spectacles.",
      },
    ],
    closing: "Merci de votre attention. Voilà les principaux faits à retenir.",
  };
  const recordedDigest = {
    ...digest,
    headline: "Les changements du quotidien dans la ville",
    subtitle: "Une édition enregistrée avant la réécriture du bulletin.",
    introduction:
      "Bonjour à toutes et à tous. Voici les principales informations de notre journal.",
    sections: [
      {
        ...digest.sections[0],
        summary: `${original} Les ventes ont augmenté de 7,5 % en octobre.`,
      },
      digest.sections[1],
    ],
  };
  const script = easyNewsDailyDigestSpeechText(recordedDigest);
  const words = newsEstimatedWords(script, 0, 120);
  const versions = (["male", "female"] as const).map((gender, index) => ({
    id: `broadcast-${gender}`,
    dateKey: today,
    createdAt: new Date().toISOString(),
    expiresAt: new Date().toISOString(),
    status: "ready",
    script,
    settings: {
      voiceId: gender,
      stability: 1,
      delivery: "measured",
      maxCredits: 5000,
    },
    direction: { cues: [] },
    voiceName: gender === "male" ? "Frédéric" : "Claire",
    voiceGender: gender,
    characters: script.length,
    estimatedCredits: script.length,
    remaining: 2000,
    canGenerate: true,
    chargedCredits: 300,
    matchesCurrentDigest: false,
    audio: {
      url: `/test-broadcast-${index}.wav`,
      duration: 120,
      segments: [{ text: script, start: 0, end: 120 }],
      words,
    },
  }));
  let paidStarts = 0;
  await page.route("**/api/easy-news/daily-digest", (route) =>
    route.fulfill({
      json: {
        dateKey: today,
        storyCount: 2,
        digest,
        sources: ids.slice(0, 2).map((_, index) => ({
          title: titles[index],
          source: "franceinfo",
          category: categories[index],
          sourceUrl: "https://www.franceinfo.fr/test",
          imageUrl: `/test-news/${index}.svg`,
        })),
      },
    }),
  );
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.fulfill({
      json: {
        configured: true,
        remaining: 2000,
        models: [{ id: "eleven_v4", name: "Eleven v4", rate: 1 }],
        voices: versions.map((item) => ({
          id: item.settings.voiceId,
          name: item.voiceName,
          gender: item.voiceGender,
          language: "fr",
          accent: "parisian",
        })),
      },
    }),
  );
  await page.route(/\/api\/easy-news\/audio(?:\?|$)/, (route) => {
    if (route.request().method() !== "GET") paidStarts++;
    return route.fulfill({ json: { versions } });
  });
  await page.goto("/easy-news");
  await page
    .getByRole("button", { name: /Ouvrir le résumé/ })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Voix premium", exact: true }).click();
  const panel = page.getByRole("complementary", {
    name: "Voix premium du journal",
  });
  await expect(
    panel.getByRole("region", { name: "Enregistrements du journal" }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Regarder le journal", exact: true })
    .click();
  const broadcast = page.getByRole("region", {
    name: "Journal télévisé",
    exact: true,
  });
  await expect(broadcast).toBeVisible();
  await expect(panel).toHaveCount(0);
  await expect(broadcast.locator('[data-speaker-gender="male"]')).toHaveCount(
    1,
  );
  await expect(broadcast.locator('[data-talking="true"]')).toHaveCount(1);
  const setPlaybackTime = async (time: number) => {
    await page
      .locator('audio[aria-label^="Journal enregistré"]')
      .evaluate((element: HTMLAudioElement, value) => {
        element.currentTime = value;
        element.dispatchEvent(new Event("timeupdate"));
      }, time);
    await expect
      .poll(async () =>
        Math.abs(
          time -
            Number(
              await broadcast
                .getByRole("slider", {
                  name: "Position dans le journal télévisé",
                })
                .inputValue(),
            ),
        ),
      )
      .toBeLessThanOrEqual(0.05);
  };
  for (const paragraph of [
    recordedDigest.headline,
    recordedDigest.subtitle,
    recordedDigest.introduction,
  ]) {
    const range = newsWordRange(paragraph, words)!;
    await setPlaybackTime(words[range.first].start + 0.01);
    await expect(storyImages(broadcast)).toHaveCount(0);
    await expect(broadcast.locator('[data-presenter-only="true"]')).toHaveCount(
      1,
    );
    await expect(
      broadcast.getByRole("heading", {
        name: recordedDigest.headline,
        exact: true,
      }),
    ).toBeVisible();
  }
  await dialog.screenshot({
    path: "test-results/ui-shots/news-broadcast/presenter-opening-desktop.png",
    animations: "disabled",
  });
  const firstRange = newsWordRange(recordedDigest.sections[0].summary, words)!;
  const secondRange = newsWordRange(recordedDigest.sections[1].summary, words)!;
  await setPlaybackTime(words[firstRange.first].start + 0.01);
  await expect(
    broadcast.getByRole("heading", {
      name: digest.sections[0].headline,
      exact: true,
    }),
  ).toBeVisible();
  await expect(storyImages(broadcast)).toHaveAttribute(
    "src",
    /quality=large/u,
  );
  await expect(
    broadcast.getByRole("region", { name: "Sous-titres du journal" }),
  ).toContainText("La ville prépare");
  await setPlaybackTime(words[secondRange.first].start + 0.01);
  await expect(
    broadcast.getByRole("heading", {
      name: digest.sections[1].headline,
      exact: true,
    }),
  ).toBeVisible();
  await setPlaybackTime(0);
  await expect(storyImages(broadcast)).toHaveCount(0);
  await broadcast
    .getByRole("navigation", { name: "Sujets du journal" })
    .getByRole("button")
    .first()
    .click();
  await expect(
    broadcast.getByRole("heading", {
      name: digest.sections[0].headline,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    broadcast.getByRole("region", { name: "Sous-titres du journal" }),
  ).toContainText("La ville prépare");
  await dialog.screenshot({
    path: "test-results/ui-shots/news-broadcast/elevenlabs-desktop.png",
    animations: "disabled",
  });
  await broadcast
    .getByRole("button", { name: "Sujet suivant", exact: true })
    .click();
  await expect(
    broadcast.getByRole("heading", {
      name: digest.sections[1].headline,
      exact: true,
    }),
  ).toBeVisible();
  // U.7: the sound popup moves this recording, and the journal's own bar follows.
  await expect(page.locator("[data-sound]")).toBeVisible();
  await page.locator("[data-sound-entry]:visible").click();
  const soundPanel = page.locator("[data-shelf-panel=sound]");
  await expect(soundPanel.locator("[data-sound-title]")).toHaveText("Journal du jour");
  await expect(soundPanel.locator("[data-sentence]")).toHaveCount(0);
  const ownBar = broadcast.getByRole("slider", { name: "Position dans le journal télévisé" });
  // The element's own time: the bar rounds it, which could land just before this story's start.
  const before = await page.locator('audio[aria-label^="Journal enregistré"]').evaluate((element: HTMLAudioElement) => element.currentTime);
  await soundPanel.getByRole("button", { name: "Reculer de 10 secondes" }).click();
  await expect.poll(async () => Number(await ownBar.inputValue())).toBeLessThan(before);
  await soundPanel.getByRole("button", { name: "1,25×" }).click();
  expect(
    await page.locator('audio[aria-label^="Journal enregistré"]').evaluate((element: HTMLAudioElement) => element.playbackRate),
  ).toBe(1.25);
  await soundPanel.getByRole("button", { name: "Fermer" }).click();
  await setPlaybackTime(before);
  await broadcast
    .getByRole("button", { name: "Mettre le journal en pause", exact: true })
    .click();
  await expect(broadcast.locator('[data-talking="true"]')).toHaveCount(0);
  await broadcast
    .getByRole("button", { name: "Sujet précédent", exact: true })
    .click();
  await expect(
    broadcast.getByRole("heading", {
      name: digest.sections[0].headline,
      exact: true,
    }),
  ).toBeVisible();
  await expect(broadcast.locator("img").first().locator("..")).toHaveCSS(
    "opacity",
    "1",
  );
  await broadcast
    .getByRole("button", { name: "Revenir au texte", exact: true })
    .click();
  await expect(page.locator(".easy-news-digest-body")).toBeVisible();
  await dialog.getByRole("button", { name: "Voix premium", exact: true }).click();
  await panel
    .getByRole("region", { name: "Enregistrements du journal" })
    .getByRole("button")
    .filter({ hasText: "Claire" })
    .click();
  await dialog
    .getByRole("button", { name: "Regarder le journal", exact: true })
    .click();
  await expect(broadcast.locator('[data-speaker-gender="female"]')).toHaveCount(
    1,
  );
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await broadcast
    .getByRole("navigation", { name: "Sujets du journal" })
    .getByRole("button")
    .first()
    .click();
  await expect
    .poll(() =>
      broadcast.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    )
    .toBe(true);
  await dialog.screenshot({
    path: "test-results/ui-shots/news-broadcast/elevenlabs-mobile.png",
    animations: "disabled",
  });
  await page
    .locator('audio[aria-label^="Journal enregistré"]')
    .evaluate((element: HTMLAudioElement) => {
      element.currentTime = 120;
      element.dispatchEvent(new Event("ended"));
    });
  await expect(broadcast).toHaveAttribute("data-ended", "true");
  // The end screen keeps its labelled "Revoir le journal"; the transport button restarts
  // the programme under its own accessible label.
  await expect(
    broadcast.getByRole("button", { name: "Revoir le journal", exact: true }),
  ).toHaveCount(1);
  await expect(
    broadcast.getByRole("button", { name: "Relancer la lecture", exact: true }),
  ).toHaveCount(1);
  const replay = broadcast
    .getByRole("button", { name: "Revoir le journal", exact: true })
    .filter({ hasText: "Revoir le journal" });
  await expect(replay).toBeVisible();
  await replay.click();
  await expect(broadcast).toHaveAttribute("data-ended", "false");
  await page.keyboard.press("Escape");
  await expect(broadcast).toHaveCount(0);
  await expect(
    dialog.getByRole("button", {
      name: "Mettre en pause l’enregistrement en voix premium",
      exact: true,
    }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(paidStarts).toBe(0);
});

test("redesigned filter hover contrast and focus rings remain readable in light and dark themes", async ({
  page,
}) => {
  async function check(button: import("./fixtures").Locator) {
    await button.hover();
    await expect
      .poll(() =>
        button.evaluate((element) => {
          const css = getComputedStyle(element);
          const luminance = (value: string) => {
            // color(srgb …) (a color-mix result) gives 0–1 channels; rgb() gives 0–255.
            const unit = value.startsWith("color(") ? 1 : 255;
            const parts = (value.replace(/^color\(srgb/, "").match(/[\d.]+/g) || [])
              .slice(0, 3)
              .map(Number)
              .map((v) => {
                v /= unit;
                return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
              });
            return parts[0] * 0.2126 + parts[1] * 0.7152 + parts[2] * 0.0722;
          };
          const a = luminance(css.color),
            b = luminance(css.backgroundColor);
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        }),
      )
      .toBeGreaterThanOrEqual(4.5);
    await button.focus();
    expect(
      await button.evaluate((element) =>
        parseFloat(getComputedStyle(element).outlineOffset),
      ),
    ).toBeLessThanOrEqual(0);
  }
  await page.goto("/easy-news");
  const environment = page
    .getByRole("group", { name: "Filtrer par rubrique" })
    .getByRole("button", { name: /^Environnement/ });
  await environment.click();
  await check(environment);
  await page.screenshot({
    path: "test-results/ui-shots/news-audio/hover-light.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await check(environment);
  // Daily French's category rail is tinted with a see-through fill, which this computed-colour check
  // can't composite; its text is measured on the real pixels by the 12.17 contrast test instead.
  await page.goto("/text-analysis");
  const modes = page.getByRole("tablist", { name: "Mode de texte" });
  await check(modes.getByRole("tab", { name: "Comprendre un texte", exact: true }));
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await check(modes.getByRole("tab", { name: "Comprendre un texte", exact: true }));
});

// Chunk 8.5: shots of the news recording's cost question. Only when FRENCHPREP_PREMIUM_SHOTS names a folder.
const newsShots = process.env.FRENCHPREP_PREMIUM_SHOTS;
test("shots: the news recording asks its cost first", async ({ page }) => {
  test.skip(!newsShots, "Only when FRENCHPREP_PREMIUM_SHOTS names a folder.");
  test.setTimeout(240000);
  await page.route("**/api/easy-news/daily-digest", (route) =>
    route.fulfill({
      json: {
        dateKey: today,
        storyCount: 1,
        sources: [],
        digest: {
          headline: "Un journal pour découvrir la ville",
          subtitle: "Les nouvelles du quartier.",
          introduction: "Bonjour, les habitants partagent leurs idées.",
          sections: [{ sourceIndex: 1, summary: original }],
          closing: "À demain pour une nouvelle édition.",
        },
      },
    }),
  );
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.fulfill({
      json: {
        configured: true,
        remaining: 2000,
        models: [{ id: "eleven_v4", name: "Eleven v4", rate: 1 }],
        voices: [{ id: "reporterFr", name: "Voix du journal", gender: "female", language: "fr", accent: "français" }],
      },
    }),
  );
  await page.route("**/api/easy-news/identity**", (route) => route.fulfill({ json: { pack: null } }));
  await page.route(/\/api\/easy-news\/audio(?:\?|$)/, (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { versions: [] } });
    const body = route.request().postDataJSON();
    return route.fulfill({
      json: {
        quote: {
          id: "11111111-1111-4111-8111-000000000001",
          dateKey: today,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 900000).toISOString(),
          status: "quoted",
          script: body.script,
          settings: body.settings,
          direction: body.direction,
          voiceName: "Voix du journal",
          characters: 321,
          estimatedCredits: 321,
          remaining: 2000,
          canGenerate: true,
        },
      },
    });
  });
  for (const theme of ["light", "dark"]) {
    await page.addInitScript(
      (value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value })),
      theme,
    );
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/easy-news");
      await page.getByRole("button", { name: /Ouvrir le résumé/ }).click();
      await page
        .getByRole("group", { name: "Audio du journal", exact: true })
        .getByRole("button", { name: "Voix premium", exact: true })
        .click();
      const audio = page.getByRole("complementary", { name: "Voix premium du journal", exact: true });
      await audio.getByRole("button", { name: "Voir le coût", exact: true }).click();
      await audio.getByRole("button", { name: "Créer l’audio" }).click();
      await expect(page.getByRole("alertdialog")).toContainText("environ 321 crédits");
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${newsShots}/news-confirm-${width}-${theme}.png` });
    }
  }
});

test("12.17: easy-news holds the design language in light and dark", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  for (const theme of ["light", "dark"] as const) {
    for (const path of ["/easy-news", `/easy-news/${ids[1]}`]) {
      await page.goto(path);
      if (theme === "dark") await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
      await page.mouse.move(2, 2);
      await page.waitForFunction(() =>
        document
          .getAnimations()
          .every((animation) => animation.playState !== "running" || animation.effect?.getTiming().iterations === Infinity),
      );
      await page.waitForTimeout(400);
      await expectConformance(page, ['[data-screen="easy-news"]'], [{ name: `${theme} ${path}` }]);
      // The app's floating bottom row lies over what scrolls under it and has its own checks.
      const shelf = await page.addStyleTag({ content: "[data-shelf], [data-floating-piece] { visibility: hidden !important; }" });
      const low = (await measureTextContrast(page, ['[data-screen="easy-news"]'])).filter((reading) => reading.ratio < reading.needs);
      await shelf.evaluate((element) => (element as Element).remove());
      expect(low, `${theme} ${path}`).toEqual([]);
    }
  }
});

test("12.17: le journal parlé opens centred at every width and stays inside the screen", async ({ page }) => {
  await page.route("**/api/easy-news/daily-digest", (route) =>
    route.fulfill({
      json: {
        dateKey: today,
        storyCount: 2,
        sources: ids.slice(0, 2).map((id, i) => ({
          title: titles[i],
          source: "franceinfo",
          category: categories[i],
          sourceUrl: `https://www.franceinfo.fr/${prefix}-${i}.html`,
          imageUrl: `/test-news/${i}.svg`,
        })),
        digest: {
          headline: "Les idées qui font avancer la ville",
          subtitle: "Un regard sur les projets du quotidien.",
          introduction: "Bonjour, voici les nouvelles du jour.",
          sections: [
            { sourceIndex: 1, summary: original },
            { sourceIndex: 2, summary: "Un théâtre accueille de nouveaux publics." },
          ],
          closing: "À demain pour une nouvelle découverte.",
        },
      },
    }),
  );
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 1440, height: 560 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/easy-news");
    await page.getByRole("button", { name: /Ouvrir le résumé/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Les idées qui font avancer la ville" })).toBeVisible();
    await dialog.evaluate(async (element) => {
      await Promise.allSettled(element.getAnimations().map((animation) => animation.finished));
    });
    const measure = () => dialog.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const top = parseFloat(style.top) || 0;
      const bottom = innerHeight - (parseFloat(style.bottom) || 0);
      return { above: rect.top - top, below: bottom - rect.bottom };
    });
    const label = `${size.width}×${size.height}`;
    // The room is measured again once the row at the foot is in place.
    await expect.poll(async () => { const { above, below } = await measure(); return Math.abs(above - below); }, { message: label }).toBeLessThanOrEqual(2);
    const box = await measure();
    // Inside the room the floating layer leaves, and centred in it (±2 px).
    expect(box.above, label).toBeGreaterThanOrEqual(-1);
    expect(box.below, label).toBeGreaterThanOrEqual(-1);
    expect(Math.abs(box.above - box.below), label).toBeLessThanOrEqual(2);
    // Changing subject keeps the window where it is: nothing already read moves.
    const top = (await dialog.boundingBox())!.y;
    await dialog.getByRole("button", { name: "Sujet suivant" }).click();
    await page.waitForTimeout(300);
    const after = (await dialog.boundingBox())!.y;
    expect(after, label).toBeLessThanOrEqual(top + 1);
  }
});
