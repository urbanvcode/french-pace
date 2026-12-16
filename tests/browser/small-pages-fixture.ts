// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { expect, type Page } from "./fixtures";
import {
  creationSuggestions,
  NAVIGATION_ITEMS,
  rankSearch,
  searchIntent,
  type SearchCategory,
  type SearchItem,
} from "../../src/lib/spotlight";

/** Shared by the 12.18 audit and spec: the search's saved content, its mocks, and the states. */
export const saved: SearchItem[] = [
  { id: "word:exchange", kind: "word", title: "un échange", description: "an exchange; a swap · nom · B1", wordId: "exchange" },
  { id: "grammar:travel", kind: "grammar", title: "Le passé composé", description: "B1 · Raconter un voyage", href: "/grammar/travel" },
  { id: "activity:travel", kind: "activity", title: "Préparer un voyage", skill: "reading", description: "15 min · lecture", href: "/flashcards?tab=activities" },
  { id: "lesson:travel", kind: "lesson", title: "Un voyage au Québec", skill: "reading", description: "B1 · reading", href: "/study/travel" },
  { id: "list:travel", kind: "list", title: "Mon prochain voyage", description: "12 mots · Liste personnelle", href: "/vocabulary?mode=dictionary&list=travel" },
];

export type SearchMode = "ok" | "slow" | "error";

export async function mockApp(page: Page, theme: string, mode: { search: SearchMode } = { search: "ok" }) {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
    localStorage.setItem(
      "frenchprep:experiments:v1",
      JSON.stringify({ spotlight: { enabled: true, shortcut: "mod+k", showTrigger: true } }),
    );
  }, theme);
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "gemini", configured: true }] }));
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: false } } }),
  );
  await page.route("**/api/vocabulary/translate", (route) =>
    route.fulfill({ json: { translation: "This page cannot be found." } }),
  );
  await page.route("**/api/search?**", async (route) => {
    if (mode.search === "error") return route.fulfill({ status: 500, json: {} });
    if (mode.search === "slow") await new Promise((done) => setTimeout(done, 20_000));
    const url = new URL(route.request().url());
    const { query, category } = searchIntent(url.searchParams.get("q") || "", url.searchParams.get("category") as SearchCategory);
    const skill = url.searchParams.get("skill");
    const results = rankSearch([...saved, ...NAVIGATION_ITEMS], query, category).filter((item) => !skill || item.skill === skill);
    return route.fulfill({
      json: { results: results.slice(0, 12), total: results.length, query, suggestions: creationSuggestions(query, category, saved) },
    }).catch(() => {});
  });
}

export async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher], nextjs-portal { display: none !important; }" });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(700);
}

export const palette = (page: Page) =>
  page.getByRole("dialog", { name: "Recherche universelle Expérimental", exact: true });

export async function openSearch(page: Page) {
  await page.getByRole("button", { name: "Recherche universelle", exact: true }).click();
  await expect(palette(page)).toBeVisible();
}

export async function closeSearch(page: Page) {
  await page.keyboard.press("Escape");
  await expect(palette(page)).not.toBeVisible();
}

/** Selects a paragraph's text the way a learner's mouse does, so the toolbar appears. */
export async function selectText(page: Page, selector: string) {
  await page.locator(selector).first().evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    node.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
  await expect(page.getByRole("toolbar", { name: "Actions pour le texte sélectionné" })).toBeVisible();
}
