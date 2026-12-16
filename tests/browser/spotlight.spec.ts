// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { card } from "../fixtures/vocabulary-card";
import {
  creationSuggestions,
  NAVIGATION_ITEMS,
  rankSearch,
  searchIntent,
  type SearchCategory,
  type SearchItem,
} from "../../src/lib/spotlight";

const saved: SearchItem[] = [
  {
    id: "word:exchange",
    kind: "word",
    title: "un échange",
    description: "an exchange; a swap · nom · B1",
    wordId: "exchange",
  },
  {
    id: "grammar:travel",
    kind: "grammar",
    title: "Le passé composé",
    description: "B1 · Raconter un voyage",
    href: "/grammar/travel",
  },
  {
    id: "activity:travel",
    kind: "activity",
    title: "Préparer un voyage",
    skill: "reading",
    description: "15 min · lecture",
    href: "/flashcards?tab=activities&schedule=test&activity=travel",
  },
  {
    id: "pack:travel",
    kind: "series",
    title: "Voyage et découvertes",
    description: "B1 · Série thématique",
    href: "/vocabulary?mode=daily&pack=travel",
  },
  {
    id: "lesson:travel",
    kind: "lesson",
    title: "Un voyage au Québec",
    skill: "reading",
    description: "B1 · reading",
    href: "/study/travel",
  },
  {
    id: "list:travel",
    kind: "list",
    title: "Mon prochain voyage",
    description: "12 mots · Liste personnelle",
    href: "/vocabulary?mode=dictionary&list=travel",
  },
];
async function setup(page: Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem("frenchprep:experiments:v1"))
      localStorage.setItem(
        "frenchprep:experiments:v1",
        JSON.stringify({
          spotlight: { enabled: true, shortcut: "mod+k", showTrigger: true },
        }),
      );
  });
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.route("**/api/search?**", (route) => {
    const url = new URL(route.request().url());
    const { query, category } = searchIntent(
      url.searchParams.get("q") || "",
      url.searchParams.get("category") as SearchCategory,
    );
    const skill = url.searchParams.get("skill");
    const results = rankSearch(
      [...saved, ...NAVIGATION_ITEMS],
      query,
      category,
    ).filter((item) => !skill || item.skill === skill);
    return route.fulfill({
      json: {
        results: results.slice(0, 12),
        total: results.length,
        query,
        suggestions: creationSuggestions(query, category, saved),
      },
    });
  });
}
const palette = (page: Page) =>
  page.getByRole("dialog", {
    name: "Recherche universelle Expérimental",
    exact: true,
  });

test("the header button can be hidden independently without disabling search", async ({
  page,
}) => {
  await setup(page);
  await page.addInitScript(() =>
    localStorage.setItem(
      "frenchprep:experiments:v1",
      JSON.stringify({
        spotlight: { enabled: true, shortcut: "mod+k", showTrigger: false },
      }),
    ),
  );
  await page.goto("/settings?tab=experimental");
  const visibleToggle = page.getByRole("switch", {
    name: "Afficher le bouton de recherche",
    exact: true,
  });
  await expect(visibleToggle).toBeEnabled();
  await expect(visibleToggle).not.toBeChecked();
  await expect(
    page.getByRole("button", { name: "Recherche universelle", exact: true }),
  ).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await expect(palette(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await visibleToggle.click();
  await expect(
    page.getByRole("button", { name: "Recherche universelle", exact: true }),
  ).toBeVisible();
  await visibleToggle.click();
  await expect(
    page.getByRole("button", { name: "Recherche universelle", exact: true }),
  ).toHaveCount(0);
  // 12.10 (9b35200b): the shortcut is chosen from Tabs, no longer a native select.
  await page
    .getByRole("tablist", { name: "Raccourci de recherche" })
    .getByRole("tab", { name: "Aucun", exact: true })
    .click();
  await expect(visibleToggle).toBeChecked();
  await expect(visibleToggle).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Recherche universelle", exact: true }),
  ).toBeVisible();
});

// 12.18: the categories are labelled chips now (their names show), so no tooltip is needed.
test("categories are named chips and activities can be filtered by competency", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/settings?tab=experimental");
  await page
    .getByRole("button", { name: "Recherche universelle", exact: true })
    .click();
  const categories = palette(page).getByRole("navigation", {
    name: "Filtrer la recherche",
  });
  await expect(
    categories.getByRole("button", { name: "Grammaire", exact: true }),
  ).toHaveText("Grammaire");
  await categories
    .getByRole("button", { name: "Activités", exact: true })
    .click();
  const skills = palette(page).getByRole("navigation", {
    name: "Filtrer par compétence",
  });
  await expect(skills.getByRole("button")).toHaveCount(7);
  await palette(page).getByRole("combobox").fill("voyage");
  const activity = palette(page)
    .getByRole("option")
    .filter({ hasText: "Préparer un voyage" });
  await expect(activity).toBeVisible();
  expect(
    await activity
      .locator("svg")
      .first()
      .evaluate((element) => getComputedStyle(element).color),
  ).toBe("rgb(21, 113, 145)");
  await skills.getByRole("button", { name: "Écoute", exact: true }).click();
  await expect(palette(page).getByRole("option")).toHaveCount(1);
  await expect(
    palette(page).getByText("Aucun contenu enregistré trouvé"),
  ).toBeVisible();
  await categories.getByRole("button", { name: "Leçons", exact: true }).click();
  await expect(skills.getByRole("button")).toHaveCount(5);
  await expect(
    palette(page)
      .getByRole("option")
      .filter({ hasText: "Un voyage au Québec" }),
  ).toBeVisible();
  expect(
    await palette(page).evaluate(
      (element) => getComputedStyle(element).animationName,
    ),
  ).not.toBe("none");
  await palette(page)
    .getByRole("button", { name: "Effacer la recherche" })
    .click();
  await expect(palette(page)).toBeVisible();
  await expect(palette(page).getByRole("combobox")).toHaveValue("");
});

test("search opens a word over the current draft and Escape preserves the source", async ({
  page,
}) => {
  await setup(page);
  const detail = card("un échange");
  await page.route("**/api/vocabulary/exchange", (route) =>
    route.fulfill({
      json: {
        id: "exchange",
        french: detail.french,
        english: "an exchange",
        cefrLevel: "B1",
        partOfSpeech: "nom",
        saved: true,
        status: "learning",
        detailsJson: JSON.stringify(detail),
        createdAt: new Date().toISOString(),
      },
    }),
  );
  await page.goto("/text-analysis");
  const draft = page.getByRole("textbox", {
    name: "Texte français à analyser",
  });
  await draft.fill("Je garde mon texte pendant la recherche.");
  await page.keyboard.press("Control+k");
  await expect(palette(page)).toBeVisible();
  await palette(page).getByRole("combobox").fill("echange");
  await expect(
    palette(page).getByRole("option").filter({ hasText: "un échange" }),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(palette(page)).not.toBeVisible();
  const word = page.getByRole("dialog", { name: "un échange", exact: true });
  await expect(word).toBeVisible();
  await expect(page).toHaveURL(/\/text-analysis$/);
  await page.keyboard.press("Control+k");
  await expect(palette(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(word).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(word).not.toBeVisible();
  await expect(draft).toHaveValue("Je garde mon texte pendant la recherche.");
  await draft.focus();
  await page.keyboard.press("Control+k");
  await page.keyboard.press("Escape");
  await expect(draft).toBeFocused();
});

test("grammar, series and activity suggestions review their parameters before using existing creators", async ({
  page,
}) => {
  await setup(page);
  // The server saves the connection on first load from its own real status (a Gemini key
  // gives "gemini", a folder without one gives "gemini-cli"), which the route mock above
  // does not change. Save the one this case asserts.
  await page.request.post("/api/settings/ai-provider", {
    data: { action: "change", provider: "gemini" },
  });
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  for (const [url, result] of [
    ["/api/grammar/generate", { id: "new-grammar" }],
    ["/api/vocabulary/pack", { id: "new-pack" }],
    [
      "/api/scheduled-activities/on-demand",
      { scheduleId: "new-schedule", activityId: "new-activity" },
    ],
  ] as const) {
    await page.route(`**${url}`, (route) => {
      calls.push({ url, body: route.request().postDataJSON() });
      return route.fulfill({ json: result });
    });
  }
  await page.goto("/settings?tab=experimental");
  await page
    .getByRole("button", { name: "Recherche universelle", exact: true })
    .click();
  for (const [query, name, submit] of [
    [
      "grammar: conditionnel",
      "Créer une leçon de grammaire",
      "Générer et enregistrer",
    ],
    ["série: jardinage", "Créer une série de mots", "Générer et enregistrer"],
    ["activité: au marché", "Préparer une activité", "Préparer l’activité"],
  ]) {
    await palette(page).getByRole("combobox").fill(query);
    await palette(page).getByRole("option").filter({ hasText: name }).click();
    const before = calls.length;
    // 12.18: chips replace the native selects.
    await palette(page)
      .getByRole("group", { name: "Niveau", exact: true })
      .getByRole("button", { name: "A2", exact: true })
      .click();
    if (query.startsWith("activité"))
      await palette(page)
        .getByRole("group", { name: "Compétence" })
        .getByRole("button", { name: "Lecture", exact: true })
        .click();
    if (query.startsWith("série"))
      await palette(page)
        .getByRole("group", { name: "Nombre de mots" })
        .getByRole("button", { name: "3", exact: true })
        .click();
    expect(calls.length).toBe(before);
    await palette(page)
      .getByRole("button", { name: submit, exact: true })
      .click();
    await expect(palette(page).getByRole("status")).toContainText(
      /enregistrée|prête/,
    );
    expect(calls.length).toBe(before + 1);
    await palette(page)
      .getByRole("button", { name: "Résultats", exact: true })
      .click();
  }
  expect(calls[0].body).toMatchObject({
    concept: "conditionnel",
    level: "A2",
    provider: "gemini",
  });
  expect(calls[1].body).toMatchObject({
    focus: "theme",
    theme: "jardinage",
    count: 3,
    level: "A2",
  });
  expect(calls[2].body).toMatchObject({
    topic: "au marché",
    skill: "reading",
    format: "reading",
    minutes: 15,
  });
  await palette(page).getByRole("combobox").fill("leçon: les transports");
  await palette(page)
    .getByRole("option")
    .filter({ hasText: "Créer une leçon" })
    .click();
  await palette(page)
    .getByRole("button", { name: "Ouvrir le créateur" })
    .click();
  await expect(palette(page)).not.toBeVisible();
  await expect(
    page.getByRole("dialog", {
      name: "Créer une séance de lecture",
      exact: true,
    }),
  ).toBeVisible();
  expect(calls.length).toBe(3);
});

test("navigation commands switch a settings tab even when already on settings", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/settings?tab=appearance");
  await expect(
    page.getByRole("button", { name: "Recherche universelle", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Control+k");
  await palette(page).getByRole("combobox").fill("> keybind");
  await expect(palette(page).getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/tab=experimental/);
  await expect(
    page.getByRole("switch", { name: "Recherche universelle" }),
  ).toBeVisible();
});

test("creation is explicit, queued words stay in place and completed cards open here", async ({
  page,
}) => {
  await setup(page);
  let posts = 0;
  await page.route("**/api/vocabulary/queue", async (route) => {
    if (route.request().method() !== "POST")
      return route.fulfill({ json: { jobs: [] } });
    posts++;
    expect(route.request().postDataJSON().query).toBe("imprimeur");
    return route.fulfill({
      json: {
        job: {
          id: "search-word",
          word: "imprimeur",
          status: "queued",
          createdAt: new Date().toISOString(),
        },
      },
    });
  });
  await page.goto("/settings?tab=experimental");
  await page
    .getByRole("button", { name: "Recherche universelle", exact: true })
    .click();
  await palette(page).getByRole("combobox").fill("mot: imprimeur");
  await palette(page)
    .getByRole("option")
    .filter({ hasText: "Ajouter un mot" })
    .click();
  await expect(palette(page).getByLabel("Mot ou expression")).toHaveValue(
    "imprimeur",
  );
  expect(posts).toBe(0);
  // 12.18: the search uses the word save's shared control (« Enregistrer le mot »).
  await palette(page)
    .getByRole("button", { name: "Enregistrer le mot" })
    .click();
  await expect(palette(page).getByRole("status")).toContainText(
    "Fiche en préparation",
  );
  await expect(palette(page)).toBeVisible();
  expect(posts).toBe(1);
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("frenchprep:word-queue-status", {
        detail: [
          {
            id: "search-word",
            word: "imprimeur",
            status: "completed",
            createdAt: new Date().toISOString(),
            saved: { id: "printer", french: "imprimeur" },
          },
        ],
      }),
    ),
  );
  await expect(
    palette(page).getByRole("button", { name: "Ouvrir la fiche ici" }),
  ).toBeVisible();
  expect(posts).toBe(1);
  await expect(page).toHaveURL(/\/settings\?tab=experimental$/);
});

test("experimental toggle and shortcut changes persist and take effect immediately", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/settings?tab=experimental");
  const toggle = page.getByRole("switch", {
    name: "Recherche universelle",
    exact: true,
  });
  // 12.10 (9b35200b): the shortcut is chosen from Tabs, no longer a native select.
  const shortcut = page.getByRole("tablist", {
    name: "Raccourci de recherche",
  });
  const shortcutTab = (name: string) => shortcut.getByRole("tab", { name, exact: true });
  await expect(toggle).toBeChecked();
  await shortcutTab("Ctrl / ⌘ + Maj + K").click();
  await page.keyboard.press("Control+k");
  await expect(palette(page)).not.toBeVisible();
  await page.keyboard.press("Control+Shift+k");
  await expect(palette(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await toggle.click();
  await expect(
    page.getByRole("button", { name: "Recherche universelle", exact: true }),
  ).toHaveCount(0);
  await page.keyboard.press("Control+Shift+k");
  await expect(palette(page)).not.toBeVisible();
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(shortcutTab("Ctrl / ⌘ + Maj + K")).toHaveAttribute("aria-selected", "true");
  await shortcutTab("Aucun").click();
  await page.keyboard.press("Control+Shift+k");
  await expect(palette(page)).not.toBeVisible();
  await page
    .getByRole("button", { name: "Recherche universelle", exact: true })
    .click();
  await expect(palette(page)).toBeVisible();
  // A cross-tab change disables an already-open palette as well.
  await page.evaluate(() => {
    localStorage.setItem(
      "frenchprep:experiments:v1",
      JSON.stringify({ spotlight: { enabled: false, shortcut: "none" } }),
    );
    window.dispatchEvent(
      new StorageEvent("storage", { key: "frenchprep:experiments:v1" }),
    );
  });
  await expect(palette(page)).not.toBeVisible();
});

test("categories, keyboard navigation and transient errors work on a small dark screen", async ({
  page,
}) => {
  await setup(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      "frenchprep:appearance",
      JSON.stringify({ theme: "dark" }),
    );
    localStorage.setItem(
      "frenchprep:learning-preferences",
      JSON.stringify({ reducedMotion: true }),
    );
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings?tab=experimental");
  await page
    .getByRole("button", { name: "Recherche universelle", exact: true })
    .click();
  await palette(page).getByRole("combobox").fill("voyage");
  await expect(
    palette(page).getByRole("option").filter({ hasText: "Préparer un voyage" }),
  ).toBeVisible();
  await palette(page)
    .getByRole("button", { name: "Séries", exact: true })
    .click();
  await expect(palette(page).getByRole("option")).toHaveCount(2);
  await expect(palette(page).getByRole("option").first()).toContainText(
    "Voyage et découvertes",
  );
  const bounds = await palette(page).boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await palette(page).getByRole("combobox").focus();
  await page.keyboard.press("ArrowDown");
  await expect(palette(page).getByRole("option").last()).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.screenshot({
    path: "test-results/spotlight-mobile-dark.png",
    animations: "disabled",
  });
  await page.route("**/api/search?**", (route) =>
    route.fulfill({ status: 503, json: { error: "Unavailable" } }),
  );
  await palette(page).getByRole("combobox").fill("inconnu");
  await expect(palette(page).getByRole("alert")).toContainText("indisponible");
  await expect(palette(page).getByRole("option")).toHaveCount(0);
  await page.unroute("**/api/search?**");
  await setup(page);
  await palette(page).getByRole("button", { name: "Réessayer" }).click();
  await expect(
    palette(page).getByRole("option").filter({ hasText: "Créer une série" }),
  ).toBeVisible();
});

test("saved results stay separate from configurable creation and no generation runs while typing", async ({
  page,
}) => {
  await setup(page);
  let generation = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      /\/(generate|pack|on-demand|queue)$/.test(new URL(request.url()).pathname)
    )
      generation++;
  });
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.goto("/settings?tab=experimental");
  // The shortcut is listened to from an effect that runs after the saved preferences are read, a
  // moment after the header button is drawn, so a key pressed as soon as the page loads is lost
  // (the other tests press it after other steps, and cover it). This test is about what the search
  // shows, so it opens it with the button, which works as soon as it is there.
  await page
    .getByRole("button", { name: "Recherche universelle", exact: true })
    .click();
  await palette(page).getByRole("combobox").fill("voyage");
  await expect(
    palette(page)
      .getByRole("option")
      .filter({ hasText: "Un voyage au Québec" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/spotlight-desktop.png",
    animations: "disabled",
  });
  expect(generation).toBe(0);
  await palette(page)
    .getByRole("option")
    .filter({ hasText: "Créer une liste personnelle" })
    .click();
  await expect(palette(page).getByLabel("Nom de la liste")).toHaveValue(
    "voyage",
  );
  expect(generation).toBe(0);
  await page.route("**/api/vocabulary/lists", (route) => {
    expect(route.request().postDataJSON()).toEqual({ name: "voyage" });
    return route.fulfill({
      json: { list: { id: "new-list", name: "voyage" } },
    });
  });
  await palette(page)
    .getByRole("button", { name: "Créer la liste", exact: true })
    .click();
  await expect(palette(page).getByRole("status")).toContainText(
    "Liste personnelle créée",
  );
  await expect(page).toHaveURL(/\/settings\?tab=experimental$/);
});
