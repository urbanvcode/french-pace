// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// The interactions timed by interaction-timings.mjs, grouped by page then tab. Each one: the page,
// an optional setup (done before timing, then the page settles), the action, and the result that
// must be on screen. `budget` is the response budget in ms (100 unless the result waits on a request).
// They only open, switch, filter, sort and search: nothing here writes to the database.

/** True once `selector` matches an element with a size; a page-side function for waitForFunction. */
export const shown = (selector) => ({
  result: (sel) => [...document.querySelectorAll(sel)].some((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden";
  }),
  arg: selector,
});
/** True once the text of `selector` differs from what the setup saved in window.__before. */
const changed = (selector) => ({
  result: (sel) => document.querySelector(sel)?.textContent !== window.__before,
  arg: selector,
});
const remember = (selector) => async (page) =>
  page.evaluate((sel) => { window.__before = document.querySelector(sel)?.textContent; }, selector);
const click = (selector) => async (page) => page.locator(`${selector} >> visible=true`).first().click();
const then = (...steps) => async (page) => {
  for (const step of steps) await step(page);
};

/** True once a selected tab's name or label includes `name`. */
const selectedTab = (name) => {
  const result = (n) => [...document.querySelectorAll("main [role=tab][aria-selected=true]")].some((t) => (t.getAttribute("aria-label") || "").includes(n) || t.textContent.includes(n));
  return Object.assign(result, { arg: name });
};
const selectedTabArg = (name) => ({ result: selectedTab(name), arg: name });
/** True once an expanded control's text includes `name`. */
const expanded = (name) => Object.assign((n) => [...document.querySelectorAll("[aria-expanded=true]")].some((b) => (b.getAttribute("aria-label") || "").includes(n) || b.textContent.includes(n)), { arg: name });

const listButton = "main button[aria-label='Toutes les activités']";
const listRows = "[data-part=activity-list] tbody tr";
const listCount = "[data-part=activity-list] header [role=status]";
const openList = then(click(listButton), async (page) => page.locator(listRows).first().waitFor());

export const interactions = [
  // Planifier
  { page: "Planifier", tab: "views", name: "open Toutes les activités (list view)", url: "/schedule", act: click(listButton), ...shown(listRows) , budget: 300 /* 40 rows drawn at once, the rest one frame after another */},
  { page: "Planifier", tab: "views", name: "switch to Semaine", url: "/schedule", act: click("main >> role=tab[name=/Semaine/]"), ...shown("[data-part=week-strip]") },
  { page: "Planifier", tab: "views", name: "switch to Mois", url: "/schedule", act: click("main >> role=tab[name=/Mois/]"), ...shown("[data-part=calendar] [data-part=month-day]") },
  { page: "Planifier", tab: "views", name: "switch to À rattraper", url: "/schedule", act: click("[data-part=catchup-button]"), ...shown("[data-part=main] .motion-step-forward") , budget: 150},
  { page: "Planifier", tab: "views", name: "back to Aujourd’hui from the list", url: "/schedule", setup: openList, act: click("main >> role=tab[name=/Aujourd/]"), ...shown("[data-part=day-glide]") , budget: 150},
  { page: "Planifier", tab: "Aujourd’hui", name: "open an activity's instructions", url: "/schedule", act: click("[data-part=day-glide] button[aria-label^='Voir les consignes']"), ...shown("[role=dialog]") , budget: 150},
  { page: "Planifier", tab: "Aujourd’hui", name: "pick another day in the week glance", url: "/schedule", act: async (page) => page.locator("[data-part=glance-day]").nth(1).click(), ...shown("[data-part=day-glide]") },
  { page: "Planifier", tab: "Toutes les activités", name: "open a row's instructions", url: "/schedule", setup: openList, act: click(`${listRows} button[aria-label^='Voir les consignes']`), ...shown("[role=dialog]") , budget: 450, longBudget: 350 /* the browser restyles the 20,000-node page twice: the dialog and the floating layer entering the top layer */},
  { page: "Planifier", tab: "Toutes les activités", name: "type a letter in the search", url: "/schedule", setup: then(openList, remember(listCount)), act: async (page) => page.locator("[data-part=activity-list] input").first().press("x"), ...changed(listCount) , budget: 150},
  { page: "Planifier", tab: "Toutes les activités", name: "sort by Activité", url: "/schedule", setup: openList, act: click("[data-part=activity-list] thead button:has-text('Activité')"), result: () => [...document.querySelectorAll("[data-part=activity-list] th[aria-sort=ascending]")].some((th) => th.textContent.includes("Activité")) , budget: 300, longBudget: 300 /* the browser lays out the 391-row table again (automatic column widths) */},
  { page: "Planifier", tab: "Toutes les activités", name: "open the Compétence filter", url: "/schedule", setup: openList, act: click("[data-part=activity-list] button[aria-label='Filtrer : Compétence']"), ...shown("[role=listbox], [role=menu], [role=dialog]") },
  { page: "Planifier", tab: "Semaine", name: "next week", url: "/schedule", setup: then(click("main >> role=tab[name=/Semaine/]"), remember("[data-part=week-strip] [data-part=week]")), act: click("button[aria-label='Semaine suivante']"), ...changed("[data-part=week-strip] [data-part=week]") },
  { page: "Planifier", tab: "Semaine", name: "pick a day", url: "/schedule", setup: click("main >> role=tab[name=/Semaine/]"), act: async (page) => page.locator("[data-part=week-day]").nth(1).click(), ...shown("[data-part=day-glide]") , budget: 150},
  { page: "Planifier", tab: "Mois", name: "previous month", url: "/schedule", setup: then(click("main >> role=tab[name=/Mois/]"), remember("[data-part=month-grid]")), act: click("button[aria-label='Mois précédent']"), ...changed("[data-part=month-grid]") },
  { page: "Planifier", tab: "Mois", name: "pick a day", url: "/schedule", setup: click("main >> role=tab[name=/Mois/]"), act: async (page) => page.locator("[data-part=month-day]").nth(3).click(), ...shown("[data-part=day-glide]") },
  { page: "Planifier", tab: "header", name: "open Historique", url: "/schedule", act: click("main button[aria-label='Historique']:visible"), ...shown("[role=dialog]"), budget: 300 },
  { page: "Planifier", tab: "header", name: "open Adapter mon plan", url: "/schedule", act: click("main button[aria-label='Adapter mon plan']:visible"), ...shown("[role=dialog]") },
  // Activités & révision
  { page: "Activités", tab: "switch", name: "to Révision", url: "/flashcards?tab=activities", act: click("main >> role=tab[name=/Révision/]"), result: selectedTab("Révision") },
  { page: "Activités", tab: "date et statut", name: "to Toutes les activités", url: "/flashcards?tab=activities", act: click("main >> role=tab[name=/Toutes\ les\ activités/]"), result: selectedTab("Toutes les activités") },
  { page: "Activités", tab: "date et statut", name: "to Validées", url: "/flashcards?tab=activities", act: click("main >> role=tab[name=/Validées/]"), result: selectedTab("Validées") },
  { page: "Activités", tab: "affichage", name: "to Vue liste (all activities)", url: "/flashcards?tab=activities", setup: click("main >> role=tab[name=/Toutes\ les\ activités/]"), act: click("main >> role=tab[name=/Vue\ liste/]"), ...shown("main table tbody tr") },
  { page: "Activités", tab: "filters", name: "open Filtres détaillés", url: "/flashcards?tab=activities", act: click("main >> role=button[name=/Filtres\ détaillés/]"), result: expanded("Filtres") },
  { page: "Activités", tab: "search", name: "type a letter (all activities)", url: "/flashcards?tab=activities", setup: then(click("main >> role=tab[name=/Toutes\ les\ activités/]"), remember("main")), act: async (page) => page.locator("main input[aria-label*='Rechercher']").first().press("x"), ...changed("main") },
  // Vocabulaire
  { page: "Vocabulaire", tab: "collection", name: "open Filtres", url: "/vocabulary", act: click("main button[aria-expanded]:has-text('Filtres')"), result: expanded("Filtres") },
  { page: "Vocabulaire", tab: "collection", name: "open Trier par", url: "/vocabulary", act: click("main button[aria-label='Filtrer : Trier par']"), result: expanded("") },
  { page: "Vocabulaire", tab: "collection", name: "switch pronunciation to IPA", url: "/vocabulary", act: click("main [role=tab][aria-label*='IPA']"), result: selectedTab("IPA") },
  { page: "Vocabulaire", tab: "word card", name: "open a card", url: "/vocabulary", act: click(".word-tile .word-tile-title"), result: () => !!document.querySelector(".lexical-modal .lexical-meta-line"), budget: 200 },
  // The card's tabs by place: Sens, Exemples, Relations, Conjugaison or Grammaire, Pratiquer.
  ...[[1, "Exemples"], [2, "Relations"], [3, "Conjugaison or Grammaire"], [4, "Pratiquer"]].map(([index, name]) => ({
    page: "Vocabulaire", tab: "word card", name: `tab ${name}`, url: "/vocabulary",
    setup: then(click(".word-tile .word-tile-title"), async (page) => page.locator(".lexical-modal .lexical-meta-line").waitFor()),
    act: async (page) => page.locator(".lexical-modal [role=tab]").nth(index).click(),
    result: (i) => document.querySelectorAll(".lexical-modal [role=tab]")[i]?.getAttribute("aria-selected") === "true",
    arg: index,
    budget: 150, // the frosted card repaints its glass while the tab fades in
  })),
  // Grammaire
  { page: "Grammaire", tab: "notions", name: "order alphabetically", url: "/grammar", act: click("main >> role=tab[name=/Ordre\ alphabétique/]"), result: selectedTab("alphabétique") },
  { page: "Grammaire", tab: "créer", name: "pick level B2", url: "/grammar", act: click("main [role=tablist][aria-label='Votre niveau'] [role=tab]:has-text('B2')"), result: selectedTab("B2") },
  { page: "Grammaire", tab: "créer", name: "open Préciser mon besoin", url: "/grammar", act: click("main >> role=button[name=/Préciser\ mon\ besoin/]"), result: expanded("Préciser") },
  // Réglages
  ...["Apprentissage", "IA et connexions", "Audio et voix", "Données", "Diagnostic"].map((name) => ({
    page: "Réglages", tab: "categories", name: `to ${name}`, url: "/settings",
    act: click(`main >> role=tab[name=/${name}/]`),
    ...selectedTabArg(name),
  })),
  // Daily French
  { page: "Daily French", tab: "switch", name: "to Vos conversations", url: "/daily-french", act: click("main >> role=tab[name=/Vos\ conversations/]"), result: selectedTab("Vos conversations") },
  { page: "Daily French", tab: "explorer", name: "pick level C1", url: "/daily-french", act: click("main [role=tablist][aria-label='Niveau de la scène'] [role=tab]:has-text('C1')"), result: selectedTab("C1") },
  // Actualités faciles
  { page: "Actualités", tab: "filters", name: "to Déjà étudiés", url: "/easy-news", act: click("main >> role=tab[name=/Déjà\ étudiés/]"), result: selectedTab("Déjà étudiés") },
  { page: "Actualités", tab: "editions", name: "open Les éditions précédentes", url: "/easy-news", act: click("main >> role=button[name=/Les\ éditions\ précédentes/]"), result: expanded("éditions") },
  { page: "Actualités", tab: "story", name: "click a word", url: "@story", act: async (page) => page.locator("main .interactive-word").nth(5).click(), result: () => !!document.querySelector(".global-word-menu[data-word-state]:not([data-word-state=loading])"), budget: 400 },
  // Tuteur
  { page: "Tuteur", tab: "header", name: "open the level menu", url: "/tutor", act: click("main button[aria-expanded]:has-text('Français')"), result: expanded("Français") },
  // Accueil
  { page: "Accueil", tab: "header", name: "open Créer", url: "/", act: click("main >> role=button[name=/Créer\ une\ activité\ ou\ une\ leçon/]"), result: expanded("Créer") },
  { page: "Accueil", tab: "progress", name: "open Mes progrès", url: "/", act: click("main summary"), ...shown("main details[open] > :not(summary)") },
];

