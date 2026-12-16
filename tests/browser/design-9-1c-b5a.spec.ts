// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { dailyFrenchSchema } from "../../src/lib/daily-french";
import { localNewsDateKey } from "../../src/lib/easy-news";
import { segmentAnalysis } from "../../src/lib/text-analysis";
import { analysisSentence } from "../fixtures/text-analysis";
import { attributeColours, lowContrast, pixelContrast, settle } from "./capture-helpers";

/**
 * Evidence for 9.1c batch 5, round 1 (Daily French, Actualités with the broadcast, Analyse de
 * texte). Runs only when FRENCHPREP_DESIGN_CAPTURE_DIR is set. Writes <dir>/<name>-<theme>.png and
 * <dir>/measures5a-<theme>.json.
 */
const dir = process.env.FRENCHPREP_DESIGN_CAPTURE_DIR;
const measures: Record<string, unknown> = {};
const prefix = `b5a-${Date.now()}`;
const today = localNewsDateKey();
const archived = "2026-10-30";
const dailyIds: string[] = [];
const newsIds: string[] = [];

const dailyTitles = ["Le café du matin", "Un appartement pour la rentrée", "Une réunion à préparer", "Au marché du samedi", "Un billet pour Lyon", "Une table pour quatre"];
const dailyCategories = ["Sorties", "Logement", "Travail", "Vie quotidienne", "Déplacements", "Sorties"];
const lines = ["Bonjour ! Vous voulez une table près de la fenêtre ?", "Bien sûr. Vous souhaitez un café ou plutôt un thé ?", "Le café vient d’un petit torréfacteur de la région.", "Vous pouvez aussi goûter notre gâteau du jour.", "Je vous apporte cela tout de suite.", "Merci de votre visite, à bientôt !"];
const conversation = dailyFrenchSchema.parse({
  titleFrench: "Le café du matin",
  settingFrench: "Vous entrez dans un café de quartier. Camille vous accueille et vous aide à choisir.",
  objectiveFrench: "Commander au café et échanger quelques mots avec votre interlocuteur.",
  turns: lines.map((partnerFrench, i) => ({
    speaker: "Camille",
    partnerFrench,
    partnerEnglish: `A friendly line from Camille, turn ${i + 1}.`,
    promptFrench: ["Comment accepter la proposition poliment ?", "Comment commander votre boisson ?", "Comment montrer votre intérêt ?", "Comment demander le prix ?", "Comment remercier votre interlocuteur ?", "Comment prendre congé naturellement ?"][i],
    promptEnglish: `Choose the most natural reply for turn ${i + 1}.`,
    correctIndex: 0,
    options: [
      { french: ["Oui, avec plaisir. Merci !", "Un café, s’il vous plaît.", "Ah oui ? Il est torréfié tout près ?", "Combien coûte une part ?", "Merci beaucoup, c’est très gentil.", "Merci, bonne journée à vous aussi !"][i], english: "A natural and polite reply.", feedbackFrench: "Cette formulation convient au contexte et garde un ton naturel." },
      { french: "Je ne comprends pas cette proposition.", english: "I don't understand this suggestion.", feedbackFrench: "Vous pouvez répondre plus directement à la question." },
      { french: "Je vais réfléchir à votre demande.", english: "I will consider your request.", feedbackFrench: "Le ton est un peu trop formel dans cette scène." },
    ],
    coach: [
      { type: "word", target: i === 0 ? "Bonjour" : partnerFrench.split(" ")[0], title: "Une salutation naturelle", explanationFrench: "Bonjour ouvre l’échange avec une formule simple et polie.", explanationEnglish: "A simple greeting starts the conversation politely.", english: "Hello", definitionFrench: "Une salutation.", simplifiedPronunciation: "bon-zhoor" },
      ...(i === 0 ? [{ type: "grammar", target: "voulez", title: "Le vouvoiement", explanationFrench: "Le vouvoiement garde une distance polie avec une personne que l’on ne connaît pas.", explanationEnglish: "Use vous to be polite with someone you don't know." }] : []),
    ],
  })),
});

const newsTitles = ["La ville fait une place aux nouvelles mobilités", "Un théâtre ouvre ses portes à tous", "Des chercheurs observent les étoiles", "Une rencontre culturelle à Montréal", "Le prix des livres au cœur des discussions", "Un nouveau musée pour découvrir l’histoire"];
const newsCategories = ["Société", "Culture", "Sciences & technologie", "International", "Économie", "Culture"];
const original = "La ville prépare de nouveaux espaces pour les habitants. Les équipes travaillent ensemble pour améliorer les déplacements du quotidien. Les associations participent aux discussions et proposent des idées concrètes. Ce projet doit permettre à chacun de se déplacer plus facilement.";
const easy = "La ville veut aider ses habitants à se déplacer. Elle prépare de nouveaux espaces. Les habitants peuvent proposer leurs idées.\n\nLes équipes vont travailler ensemble. Le projet commencera l’année prochaine.";
const pack = {
  keyVocabulary: [{ french: "déplacement", cefrLevel: "B1", sourceVersion: "both", english: "journey", definitionFrench: "Le fait d’aller d’un lieu à un autre.", partOfSpeech: "nom", context: "Les déplacements du quotidien sont importants." }],
  connectors: [{ connector: "pour", cefrLevel: "A2", sourceVersion: "original", category: "But", explanation: "Ce mot introduit un objectif.", quote: "pour améliorer les déplacements" }],
  keyPhrases: [{ phrase: "travailler ensemble", cefrLevel: "A2", sourceVersion: "both", explanation: "Plusieurs personnes participent à un projet commun." }],
  verbs: [{ verb: "préparer", cefrLevel: "A2", sourceVersion: "original", tense: "Présent", explanation: "Une action en cours.", quote: "La ville prépare de nouveaux espaces." }],
  grammarPoints: [{ point: "Exprimer un objectif", highlight: "pour améliorer", cefrLevel: "B1", sourceVersion: "original", explanation: "Pour suivi d’un infinitif indique le but.", quote: "pour améliorer les déplacements" }],
  questions: [{ questionFrench: "Que prépare la ville ?", sourceVersion: "both", options: ["De nouveaux espaces", "Une compétition", "Un voyage", "Une émission"], correctIndex: 0, explanation: "La ville prépare de nouveaux espaces pour les habitants.", evidenceQuote: "La ville prépare de nouveaux espaces." }],
};

const analysisSources = segmentAnalysis("Je lis un livre.\n\nJe lis encore.");
const analysisRecord = {
  id: "analysis-fixture", requestId: "fixture", title: "Une lecture quotidienne", source: "Je lis un livre.\n\nJe lis encore.",
  provider: "gemini", status: "complete", error: null, vocabularyJobId: null, createdAt: "2026-10-13T10:00:00.000Z",
  chunks: [
    { id: "chunk", position: 0, kind: "passage", sourceJson: JSON.stringify(analysisSources), resultJson: JSON.stringify({ sentences: analysisSources.map(analysisSentence) }) },
    { id: "summary", position: 1, kind: "summary", sourceJson: "[]", resultJson: JSON.stringify({ title: "Une lecture quotidienne", translation: "I read a book.\n\nI read again.", meaning: { fr: "Une personne lit et recommence.", en: "Someone reads and reads again." } }) },
  ],
};

test.beforeAll(async () => {
  for (let i = 0; i < dailyTitles.length; i++) {
    const row = await db.dailyConversation.create({
      data: {
        seriesKey: prefix, titleFrench: dailyTitles[i], topic: dailyTitles[i], category: dailyCategories[i], level: i % 2 ? "B2" : "B1", version: 1,
        settingFrench: conversation.settingFrench, objectiveFrench: conversation.objectiveFrench,
        conversationJson: JSON.stringify({ ...conversation, titleFrench: dailyTitles[i] }),
        createdAt: new Date(Date.UTC(2026, 9, 31, 12, 30 - i)),
      },
    });
    dailyIds.push(row.id);
    if (i < 3)
      await db.dailyConversationAttempt.create({
        data: { conversationId: row.id, answersJson: i === 1 ? JSON.stringify(Object.fromEntries(lines.map((_, n) => [n, 0]))) : '{"0":0,"1":1}', currentTurn: i === 1 ? 5 : 2, completedAt: i === 1 ? new Date() : null },
      });
  }
  const edition = await db.newsEdition.upsert({
    where: { dateKey: today },
    create: { dateKey: today, lastFetchedAt: new Date(), lastAttemptAt: new Date() },
    update: { lastFetchedAt: new Date(), lastAttemptAt: new Date(), lastError: null },
  });
  await db.newsStory.deleteMany({});
  const archive = await db.newsEdition.upsert({ where: { dateKey: archived }, create: { dateKey: archived }, update: {} });
  for (let i = 0; i < newsTitles.length; i++) {
    const row = await db.newsStory.create({
      data: {
        sourceKey: "franceinfo", sourceName: i % 3 ? "franceinfo" : "RFI", sourceUrl: `https://www.franceinfo.fr/${prefix}-${i}.html`,
        title: newsTitles[i], category: newsCategories[i], excerpt: original.slice(0, 180), rawText: original,
        publishedAt: new Date(`${today}T09:00:00Z`), imageUrl: `/test-news/${i}.svg`,
        editions: { create: [{ editionId: edition.id, position: i }, ...(i < 2 ? [{ editionId: archive.id, position: i }] : [])] },
        ...(i % 3 === 0 ? { progress: { create: { completedAt: new Date() } } } : {}),
      },
    });
    newsIds.push(row.id);
  }
});
test.afterAll(async () => {
  await db.dailyConversation.deleteMany({ where: { seriesKey: prefix } });
  await db.newsStory.deleteMany({ where: { sourceUrl: { contains: prefix } } });
  await db.newsEdition.deleteMany({ where: { dateKey: { in: [today, archived] } } });
});

async function stubs(page: Page) {
  await page.route("**/api/providers", (r) => r.fulfill({ json: [{ id: "gemini", configured: true }] }));
  await page.route("**/api/ai/queue", (r) => r.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
  await page.route("**/api/vocabulary/search?**", (r) => r.fulfill({ json: { word: null, matches: [], formAnalysis: null } }));
  await page.route("**/api/vocabulary/audio?**", (r) => r.fulfill({ status: 200, contentType: "audio/wav", body: "fake" }));
  await page.route("**/api/easy-news/image?**", (r) => {
    const thumbnail = new URL(r.request().url()).searchParams.get("thumbnail")!;
    return r.fulfill({ json: { url: `${thumbnail}?quality=large`, width: 1800, height: 1012 } });
  });
  await page.route(/\/test-news\/\d+\.svg(?:\?.*)?$/u, (r) => {
    const colors = ["#9ba9b9", "#ae9aaf", "#95a8b6", "#b49d8b"];
    const index = Number(new URL(r.request().url()).pathname.match(/(\d+)\.svg/)?.[1] || 0);
    return r.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="900" viewBox="0 0 900 450"><rect width="900" height="450" fill="${colors[index % 4]}"/><circle cx="640" cy="130" r="170" fill="#ffffff25"/><path d="M0 400 L220 190 L400 320 L590 150 L900 450H0" fill="#33374730"/></svg>` });
  });
  await page.route("**/api/easy-news/*/simplification", (r) => r.fulfill({ json: { text: easy, cached: true } }));
  await page.route("**/api/easy-news/*/study-pack", (r) => r.fulfill({ json: { pack, cached: true } }));
  await page.route("**/api/easy-news/daily-digest", (r) =>
    r.fulfill({
      json: {
        dateKey: today, storyCount: 2,
        sources: newsIds.slice(0, 2).map((_, i) => ({ title: newsTitles[i], source: "franceinfo", category: newsCategories[i], sourceUrl: `https://www.franceinfo.fr/${prefix}-${i}.html`, imageUrl: `/test-news/${i}.svg` })),
        digest: { headline: "Les idées qui font avancer la ville", subtitle: "Un regard sur les projets du quotidien.", introduction: "Bonjour, voici les nouvelles du jour.", sections: [{ sourceIndex: 1, summary: original }, { sourceIndex: 2, summary: "Un théâtre accueille de nouveaux publics." }], closing: "À demain pour une nouvelle découverte." },
      },
    }),
  );
  await page.route("**/api/text-analysis**", async (route) => {
    const url = new URL(route.request().url()), method = route.request().method();
    if (url.pathname === "/api/text-analysis/word")
      return route.fulfill({ json: method === "GET" ? { gloss: { french: "lecture", english: "reading", explanation: "Le fait de lire.", pronunciationSimple: "lek-toor" } } : { french: "lecture", english: "reading", explanation: "Le fait de lire.", pronunciationSimple: "lek-toor" } });
    if (url.pathname.endsWith("/advance")) return route.fulfill({ json: analysisRecord });
    if (url.pathname.endsWith("/vocabulary")) return route.fulfill({ json: { jobId: "cards", ready: true, total: 1, completed: 1, skipped: 0, failed: 0, failures: [] } });
    if (method === "POST") return route.fulfill({ json: analysisRecord });
    if (url.pathname === "/api/text-analysis") return route.fulfill({ json: { items: [analysisRecord], total: 1, page: 1 } });
    return route.fulfill({ json: analysisRecord });
  });
  await page.route("**/api/text-workspace/history?**", (r) =>
    r.fulfill({ json: { items: [{ id: analysisRecord.id, title: analysisRecord.title, mode: "reading", status: "complete", date: analysisRecord.createdAt }], total: 1 } }),
  );
}

test.describe("design 9.1c batch 5 round 1", () => {
  test.skip(!dir, "Set FRENCHPREP_DESIGN_CAPTURE_DIR to capture");
  for (const theme of ["light", "dark"] as const) {
    test.describe(theme, () => {
      const shot = async (page: Page, name: string, fullPage = true) => {
        fs.mkdirSync(dir!, { recursive: true });
        await page.screenshot({ path: path.join(dir!, `${name}-${theme}.png`), fullPage, animations: "disabled" });
      };
      const save = () => fs.writeFileSync(path.join(dir!, `measures5a-${theme}.json`), JSON.stringify(measures, null, 2));
      const scan = async (page: Page, label: string) => {
        measures[`low contrast: ${label}`] = await lowContrast(page);
        measures[`attribute colours: ${label}`] = await attributeColours(page);
      };

      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        await page.clock.setFixedTime(new Date("2026-11-05T10:00:00"));
        await page.addInitScript((theme) => {
          localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
          localStorage.setItem("frenchprep:sidebar-hidden", "true");
        }, theme);
        await stubs(page);
      });

      test("daily french", async ({ page }) => {
        await page.goto("/daily-french");
        await expect(page.getByRole("heading", { name: "Daily French." })).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-daily-home");
        await scan(page, "daily home");
        await page.goto("/daily-french#historique");
        await expect(page.getByRole("heading", { name: "Vos conversations", exact: true })).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-daily-library");
        await page.getByRole("button", { name: "Vue liste", exact: true }).click();
        await settle(page, theme);
        await shot(page, "b5a-daily-library-list");
        await page.goto(`/daily-french/${dailyIds[0]}?restart=1`);
        const session = page.getByRole("main", { name: "Conversation en cours" });
        await expect(session.getByRole("heading", { name: "Comment accepter la proposition poliment ?" })).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-daily-conversation");
        await scan(page, "daily conversation");
        await page.getByRole("group", { name: "Notions de cette réplique" }).getByRole("button", { name: "Grammaire", exact: true }).click();
        await settle(page, theme);
        await shot(page, "b5a-daily-coach");
        const option = page.getByRole("region", { name: "Choisir votre réponse" }).getByRole("article").first();
        await option.getByRole("button", { name: /^Répondre :/ }).click();
        await settle(page, theme);
        await shot(page, "b5a-daily-answered");
        measures["daily answered"] = await pixelContrast(page.getByRole("region", { name: "Choisir votre réponse" }));
        await page.goto(`/daily-french/${dailyIds[1]}`);
        await settle(page, theme);
        await shot(page, "b5a-daily-finished");
        save();
      });

      test("easy news", async ({ page }) => {
        await page.goto("/easy-news");
        await expect(page.getByRole("heading", { name: "Le monde, à votre rythme." })).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-news-home");
        await scan(page, "news home");
        await page.getByRole("button", { name: "Afficher en liste", exact: true }).click();
        await settle(page, theme);
        await shot(page, "b5a-news-list");
        await page.goto(`/easy-news/${newsIds[1]}`);
        await expect(page.getByRole("group", { name: "Version de l’article" })).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-news-study");
        await scan(page, "news study");
        await page.getByRole("group", { name: "Version de l’article" }).getByRole("button", { name: "Original", exact: true }).click();
        await settle(page, theme);
        await shot(page, "b5a-news-original");
        save();
      });

      test("news digest and broadcast", async ({ page }) => {
        await page.addInitScript(() => {
          localStorage.setItem("frenchprep_audio_settings", JSON.stringify({ engine: "edge", voice: "fr-FR-DeniseNeural", karaokeEnabled: false }));
          class TestAudio extends EventTarget {
            preload = ""; playbackRate = 1; src = ""; paused = true; ended = false; duration = 20; currentTime = 0;
            async play() { this.paused = false; this.dispatchEvent(new Event("play")); }
            pause() { this.paused = true; this.dispatchEvent(new Event("pause")); }
            removeAttribute() {} load() {}
          }
          window.Audio = TestAudio as unknown as typeof Audio;
        });
        await page.goto("/easy-news");
        await expect(page.getByRole("heading", { name: "Le monde, à votre rythme." })).toBeVisible();
        await settle(page, theme);
        await page.getByRole("button", { name: "Résumé du jour", exact: true }).click();
        const dialog = page.getByRole("dialog");
        await expect(dialog.getByRole("heading", { name: "Les idées qui font avancer la ville" })).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-news-digest", false);
        await scan(page, "news digest");
        await dialog.getByRole("button", { name: "Regarder le journal", exact: true }).click();
        const broadcast = dialog.getByRole("region", { name: "Journal télévisé", exact: true });
        await expect(broadcast).toBeVisible();
        await broadcast.getByRole("navigation", { name: "Sujets du journal" }).getByRole("button").first().click();
        await settle(page, theme);
        await shot(page, "b5a-news-broadcast", false);
        await scan(page, "news broadcast");
        measures["broadcast"] = await pixelContrast(broadcast);
        save();
      });

      test("dialogs and tooltips", async ({ page }) => {
        await page.goto("/easy-news");
        await expect(page.getByRole("heading", { name: "Le monde, à votre rythme." })).toBeVisible();
        await settle(page, theme);
        await page.getByRole("button", { name: /^Archives/ }).click();
        const archive = page.getByRole("dialog", { name: "Les éditions précédentes", exact: true });
        await expect(archive).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-news-archives", false);
        await scan(page, "news archives");
        measures["archives dialog"] = await pixelContrast(archive);
        await archive.getByRole("region", { name: "Éditions récentes" }).getByRole("button", { name: /30 oct./ }).click();
        await page.getByRole("button", { name: "Ajouter un article", exact: true }).click();
        const add = page.getByRole("dialog", { name: "Une nouvelle lecture", exact: true });
        await expect(add).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-news-add", false);
        measures["add article dialog"] = await pixelContrast(add);
        await page.goto(`/easy-news/${newsIds[1]}`);
        await expect(page.getByRole("group", { name: "Version de l’article" })).toBeVisible();
        await settle(page, theme);
        await page.getByRole("button", { name: /Écouter l’article en français facile/ }).hover();
        await page.waitForTimeout(600);
        await shot(page, "b5a-news-tooltip", false);
        await page.goto("/daily-french#historique");
        await expect(page.getByRole("heading", { name: "Vos conversations", exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Sélectionner des conversations" }).click();
        await page.getByRole("checkbox", { name: `Sélectionner ${dailyTitles[0]}`, exact: true }).click();
        await page.getByRole("button", { name: "Supprimer la sélection" }).click();
        const confirm = page.getByRole("alertdialog");
        await expect(confirm).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-daily-confirm", false);
        save();
      });

      test("text analysis", async ({ page }) => {
        await page.goto("/text-analysis");
        await expect(page.getByRole("link", { name: "Analyse de texte" })).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-text-home");
        await scan(page, "text home");
        await page.getByRole("textbox", { name: "Texte français à analyser" }).fill(analysisRecord.source);
        await page.getByRole("button", { name: "Analyser le texte", exact: true }).click();
        await expect(page.getByRole("heading", { name: "Une lecture quotidienne" }).last()).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-text-result");
        await scan(page, "text result");
        await page.getByRole("button", { name: "Explorer le paragraphe 1", exact: true }).click();
        await expect(page.getByRole("heading", { name: "L’idée principale" })).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-text-explore");
        await page.getByRole("tab", { name: "Traduction", exact: true }).click();
        await settle(page, theme);
        await shot(page, "b5a-text-translation");
        await page.getByRole("button", { name: "Afficher ou masquer l’historique", exact: true }).click();
        await expect(page.getByRole("dialog", { name: "Historique des textes" })).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5a-text-history", false);
        await scan(page, "text history");
        save();
      });
    });
  }
});
