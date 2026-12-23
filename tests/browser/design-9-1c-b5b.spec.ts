// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { card } from "../fixtures/vocabulary-card";
import { creationSuggestions, NAVIGATION_ITEMS, rankSearch, searchIntent, type SearchCategory, type SearchItem } from "../../src/lib/spotlight";
import { attributeColours, lowContrast, pixelContrast, settle } from "./capture-helpers";

/**
 * Evidence for 9.1c batch 5, round 2 (Search, the audio pill, the job bar and word queue, the word
 * card, the help panels, the speaking home). Runs only when FRENCHPREP_DESIGN_CAPTURE_DIR is set.
 * Writes <dir>/<name>-<theme>.png and <dir>/measures5b-<theme>.json.
 */
const dir = process.env.FRENCHPREP_DESIGN_CAPTURE_DIR;
const measures: Record<string, unknown> = {};

const saved: SearchItem[] = [
  { id: "word:exchange", kind: "word", title: "un échange", description: "an exchange; a swap · nom · B1", wordId: "exchange" },
  { id: "grammar:travel", kind: "grammar", title: "Le passé composé", description: "B1 · Raconter un voyage", href: "/grammar/travel" },
  { id: "activity:travel", kind: "activity", title: "Préparer un voyage", skill: "reading", description: "15 min · lecture", href: "/flashcards?tab=activities&schedule=test&activity=travel" },
  { id: "pack:travel", kind: "series", title: "Voyage et découvertes", description: "B1 · Série thématique", href: "/vocabulary?mode=daily&pack=travel" },
  { id: "lesson:travel", kind: "lesson", title: "Un voyage au Québec", skill: "reading", description: "B1 · reading", href: "/study/travel" },
  { id: "list:travel", kind: "list", title: "Mon prochain voyage", description: "12 mots · Liste personnelle", href: "/vocabulary?mode=dictionary&list=travel" },
];
const original = "Pourtant, nous avons décidé de continuer la promenade.";
const helpResults = {
  explain: { kind: "explain", explanation: "Pourtant exprime une opposition avec l’idée précédente.", grammar: "Adverbe de liaison, généralement placé en début de phrase.", example: { french: "Le chemin est long. Pourtant, nous continuons.", english: "The path is long. Yet we keep going." } },
  examples: { kind: "examples", examples: [
    { french: "Il était tard. Pourtant, elle est restée.", english: "It was late. Yet she stayed.", note: "Opposition à ce qu’on attendait." },
    { french: "Ce livre est court. Pourtant, il est difficile.", english: "This book is short. Yet it is difficult.", note: "Contraste entre deux caractéristiques." },
    { french: "Nous étions fatigués. Pourtant, nous avons continué.", english: "We were tired. Yet we continued.", note: "Une décision malgré une difficulté." },
  ] },
};

async function stubs(page: Page, queue: unknown = { jobs: [], words: [], settings: { paused: false, autoClose: false } }) {
  await page.addInitScript(() => {
    localStorage.setItem("frenchprep:experiments:v1", JSON.stringify({ spotlight: { enabled: true, shortcut: "mod+k", showTrigger: true } }));
  });
  await page.route("**/api/providers", (r) => r.fulfill({ json: [{ id: "gemini", configured: true }] }));
  await page.route("**/api/ai/queue", (r) => r.fulfill({ json: queue }));
  await page.route("**/api/generation/jobs", (r) => r.fulfill({ json: { jobs: [] } }));
  await page.route("**/api/vocabulary/queue", (r) => r.fulfill({ json: { jobs: [] } }));
  await page.route("**/api/search?**", (route) => {
    const url = new URL(route.request().url());
    const { query, category } = searchIntent(url.searchParams.get("q") || "", url.searchParams.get("category") as SearchCategory);
    const skill = url.searchParams.get("skill");
    const results = rankSearch([...saved, ...NAVIGATION_ITEMS], query, category).filter((item) => !skill || item.skill === skill);
    return route.fulfill({ json: { results: results.slice(0, 12), total: results.length, query, suggestions: creationSuggestions(query, category, saved) } });
  });
  await page.route("**/api/vocabulary/search*", (route) =>
    route.fulfill({
      json:
        route.request().method() === "POST"
          ? { preview: { french: "la promenade", english: "walk", cefrLevel: "B1", definitionFrench: original, examples: [] } }
          : { word: { id: "pourtant-direct-help", saved: true, detailsJson: JSON.stringify({ ...card("pourtant", "adverbe"), english: "however; yet" }), french: "pourtant", partOfSpeech: "adverbe", english: "however; yet", definitionFrench: "Marque une opposition entre deux idées.", cefrLevel: "B1" }, matches: [] },
    }),
  );
  await page.route("**/api/vocabulary/context", (route) =>
    route.fulfill({ json: { help: { construction: "Pourtant", role: "adverbe de liaison", meaning: "however; yet", explanation: "La décision contraste avec ce qui précède." } } }),
  );
  await page.route("**/api/learning-help", (route) => {
    const input = route.request().postDataJSON();
    return route.fulfill({ json: { help: helpResults[input.action as keyof typeof helpResults] ?? helpResults.explain, cached: false } });
  });
}

const palette = (page: Page) => page.getByRole("dialog", { name: "Recherche universelle Expérimental", exact: true });
const now = () => new Date().toISOString();

test.describe("design 9.1c batch 5 round 2", () => {
  test.skip(!dir, "Set FRENCHPREP_DESIGN_CAPTURE_DIR to capture");
  for (const theme of ["light", "dark"] as const) {
    test.describe(theme, () => {
      const shot = async (page: Page, name: string, fullPage = false) => {
        fs.mkdirSync(dir!, { recursive: true });
        await page.screenshot({ path: path.join(dir!, `${name}-${theme}.png`), fullPage, animations: "disabled" });
      };
      const save = () => fs.writeFileSync(path.join(dir!, `measures5b-${theme}.json`), JSON.stringify(measures, null, 2));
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
      });

      test("search", async ({ page }) => {
        await stubs(page);
        await page.goto("/settings?tab=experimental");
        await expect(page.getByRole("button", { name: "Recherche universelle", exact: true })).toBeVisible();
        await settle(page, theme);
        await page.getByRole("button", { name: "Recherche universelle", exact: true }).click();
        await expect(palette(page)).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-search-empty");
        await scan(page, "search empty");
        await palette(page).getByRole("combobox").fill("voyage");
        await expect(palette(page).getByRole("option").first()).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-search-results");
        await scan(page, "search results");
        measures["search palette"] = await pixelContrast(palette(page));
        await palette(page).getByRole("navigation", { name: "Filtrer la recherche" }).getByRole("button", { name: "Activités", exact: true }).click();
        await settle(page, theme);
        await shot(page, "b5b-search-activities");
        await palette(page).getByRole("combobox").fill("grammar: conditionnel");
        await palette(page).getByRole("option").filter({ hasText: "Créer une leçon de grammaire" }).click();
        await settle(page, theme);
        await shot(page, "b5b-search-create");
        await scan(page, "search create");
        save();
      });

      test("audio pill", async ({ page }) => {
        await stubs(page);
        await page.goto("/");
        await settle(page, theme);
        const fire = (name: string, detail: unknown) => page.evaluate(([n, d]) => window.dispatchEvent(new CustomEvent(n as string, { detail: d })), [name, detail]);
        await fire("frenchprep_audio_state_changed", { playing: true, paused: false, text: "Pourtant, nous avons décidé de continuer la promenade.", modelName: "Neural voice", engine: "edge" });
        await expect(page.locator("[data-sound]")).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-audio-playing");
        measures["audio pill playing"] = await pixelContrast(page.locator("[data-sound]"));
        await scan(page, "audio playing");
        await fire("frenchprep_audio_state_changed", { playing: true, paused: true, text: "Pourtant, nous avons décidé de continuer.", modelName: "Neural voice", fallbackMessage: "Voix de secours utilisée." });
        await settle(page, theme);
        await shot(page, "b5b-audio-paused");
        await fire("frenchprep_audio_state_changed", { playing: false });
        await fire("frenchprep_recording_state_changed", { recording: true, modelName: "Whisper" });
        await expect(page.getByRole("status", { name: "Enregistrement vocal en cours" })).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-audio-recording");
        await fire("frenchprep_recording_state_changed", { recording: false, analyzing: true, modelName: "Whisper" });
        await expect(page.getByRole("status", { name: "Analyse vocale en cours" })).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-audio-analyzing");
        measures["audio pill analyzing"] = await pixelContrast(page.getByRole("status", { name: "Analyse vocale en cours" }));
        save();
      });

      test("job bar and word queue", async ({ page }) => {
        const queue = {
          jobs: [
            { id: "j1", label: "Activité de lecture", status: "processing", createdAt: now(), startedAt: Date.now() - 12000, provider: "gemini", model: "gemini-pro" },
            { id: "j2", label: "Leçon de grammaire", status: "failed", createdAt: now(), error: "Connexion interrompue. Réessayez." },
            { id: "j3", label: "Série de mots", status: "completed", createdAt: now(), href: "/vocabulary" },
          ],
          words: [
            { id: "w1", word: "la promenade", status: "queued", createdAt: now() },
            { id: "w2", word: "pourtant", status: "completed", createdAt: now(), saved: { id: "s2", french: "pourtant" } },
          ],
          settings: { paused: false, autoClose: false },
        };
        await stubs(page, queue);
        await page.goto("/writing");
        const bar = page.locator("[data-shelf-button='queue']");
        await expect(bar).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-queue-expanded");
        await scan(page, "queue expanded");
        measures["job bar"] = await pixelContrast(bar);
        await bar.locator("button").first().click().catch(() => {});
        await settle(page, theme);
        await shot(page, "b5b-queue-after-click");
        save();
      });

      test("queue collapsed", async ({ page }) => {
        await stubs(page, { jobs: [{ id: "j3", label: "Série de mots", status: "completed", createdAt: now() }], words: [], settings: { paused: false, autoClose: false } });
        await page.goto("/writing");
        await expect(page.locator("[data-shelf-button='queue']")).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-queue-collapsed");
        measures["job bar collapsed"] = await pixelContrast(page.locator("[data-shelf-button='queue']"));
        save();
      });

      test("word card and help panels", async ({ page }) => {
        await stubs(page);
        await page.goto("/vocabulary?mode=dictionary");
        await expect(page.getByRole("searchbox", { name: "Mot à chercher", exact: true })).toBeVisible();
        await settle(page, theme);
        await page.getByRole("searchbox", { name: "Mot à chercher", exact: true }).fill("pourtant");
        await page.getByRole("button", { name: "Rechercher", exact: true }).click();
        await expect(page.locator("dialog[open]").first()).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-wordcard-saved");
        await scan(page, "word card saved");
        measures["word card saved"] = await pixelContrast(page.locator("dialog[open]").first());
        await page.keyboard.press("Escape");
        await page.getByRole("searchbox", { name: "Mot à chercher", exact: true }).fill("promenade");
        await page.getByRole("button", { name: "Rechercher", exact: true }).click();
        const paragraph = page.locator("dialog .interactive-text-container").filter({ hasText: original }).first();
        await expect(paragraph).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-wordcard-preview");
        const word = paragraph.locator(".interactive-word").filter({ hasText: /^Pourtant$/ });
        await word.click();
        const menu = page.getByRole("dialog", { name: "Actions pour pourtant", exact: true });
        await expect(menu).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-wordmenu");
        await scan(page, "word menu");
        await menu.getByRole("button", { name: "Dans cette phrase", exact: true }).click();
        const panel = page.locator("[data-learning-help-panel]");
        await expect(panel).toHaveCount(1);
        await settle(page, theme);
        await shot(page, "b5b-help-context");
        measures["help panel"] = await pixelContrast(panel);
        await scan(page, "help panel");
        await page.keyboard.press("Escape");
        await expect(panel).toHaveCount(0);
        await expect(menu).toBeVisible();
        await menu.getByRole("button", { name: "Exemples", exact: true }).click();
        await expect(panel).toContainText("Il était tard.");
        await settle(page, theme);
        await shot(page, "b5b-help-examples");
        save();
      });

      test("real word card", async ({ page }) => {
        await page.route("**/api/providers", (r) => r.fulfill({ json: [{ id: "gemini", configured: true }] }));
        await page.route("**/api/ai/queue", (r) => r.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: false } } }));
        await page.goto("/vocabulary?q=aller");
        const tile = page.locator(".word-tile").filter({ has: page.getByRole("heading", { name: "aller", exact: true }) }).first();
        await expect(tile).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-tiles");
        measures["word tile"] = await pixelContrast(tile);
        await scan(page, "word tiles");
        await tile.click();
        const dialog = page.getByRole("dialog");
        await expect(dialog.getByRole("tab", { name: "Sens", exact: true })).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-card-sens");
        measures["word card sens"] = await pixelContrast(page.locator(".lexical-modal"));
        await scan(page, "word card sens");
        await dialog.getByRole("tab", { name: "Exemples", exact: true }).click();
        await settle(page, theme);
        await shot(page, "b5b-card-exemples");
        await dialog.getByRole("tab", { name: "Relations", exact: true }).click();
        await settle(page, theme);
        await shot(page, "b5b-card-relations");
        await dialog.getByRole("tab", { name: "Pratiquer", exact: true }).click();
        await settle(page, theme);
        await shot(page, "b5b-card-pratiquer");
        await dialog.getByRole("button", { name: "Agrandir la fiche", exact: true }).click();
        await settle(page, theme);
        await shot(page, "b5b-card-expanded");
        await dialog.getByRole("button", { name: "Fermer la fiche" }).hover();
        await page.waitForTimeout(700);
        await shot(page, "b5b-card-tooltip");
        save();
      });

      test("speaking home", async ({ page }) => {
        await stubs(page);
        await page.goto("/speaking");
        await expect(page.locator("main h1").first()).toBeVisible();
        await settle(page, theme);
        await shot(page, "b5b-speaking-home", true);
        await scan(page, "speaking home");
        save();
      });
    });
  }
});
