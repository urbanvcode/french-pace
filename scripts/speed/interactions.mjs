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
const click = (selector) => async (page) => page.locator(selector).first().click();
const then = (...steps) => async (page) => {
  for (const step of steps) await step(page);
};

const listButton = "main button[aria-label='Toutes les activités']";
const listRows = "[data-part=activity-list] tbody tr";
const listCount = "[data-part=activity-list] header [role=status]";
const openList = then(click(listButton), async (page) => page.locator(listRows).first().waitFor());

export const interactions = [
  // Planifier
  { page: "Planifier", tab: "views", name: "open Toutes les activités (list view)", url: "/schedule", act: click(listButton), ...shown(listRows) },
  { page: "Planifier", tab: "views", name: "switch to Semaine", url: "/schedule", act: click("main [role=tab]:has-text('Semaine')"), ...shown("[data-part=week-strip]") },
  { page: "Planifier", tab: "views", name: "switch to Mois", url: "/schedule", act: click("main [role=tab]:has-text('Mois')"), ...shown("[data-part=calendar] [data-part=month-day]") },
  { page: "Planifier", tab: "views", name: "switch to À rattraper", url: "/schedule", act: click("[data-part=catchup-button]"), ...shown("[data-part=main] .motion-step-forward") },
  { page: "Planifier", tab: "views", name: "back to Aujourd’hui from the list", url: "/schedule", setup: openList, act: click("main [role=tab]:has-text('Aujourd')"), ...shown("[data-part=day-glide]") },
  { page: "Planifier", tab: "Aujourd’hui", name: "open an activity's instructions", url: "/schedule", act: click("[data-part=day-glide] button[aria-label^='Voir les consignes']"), ...shown("[role=dialog]") },
  { page: "Planifier", tab: "Aujourd’hui", name: "pick another day in the week glance", url: "/schedule", act: async (page) => page.locator("[data-part=glance-day]").nth(1).click(), ...shown("[data-part=day-glide]") },
  { page: "Planifier", tab: "Toutes les activités", name: "open a row's instructions", url: "/schedule", setup: openList, act: click(`${listRows} button[aria-label^='Voir les consignes']`), ...shown("[role=dialog]") },
  { page: "Planifier", tab: "Toutes les activités", name: "type a letter in the search", url: "/schedule", setup: then(openList, remember(listCount)), act: async (page) => page.locator("[data-part=activity-list] input").first().press("x"), ...changed(listCount) },
  { page: "Planifier", tab: "Toutes les activités", name: "sort by Activité", url: "/schedule", setup: openList, act: click("[data-part=activity-list] thead button:has-text('Activité')"), result: () => [...document.querySelectorAll("[data-part=activity-list] th[aria-sort=ascending]")].some((th) => th.textContent.includes("Activité")) },
  { page: "Planifier", tab: "Toutes les activités", name: "open the Compétence filter", url: "/schedule", setup: openList, act: click("[data-part=activity-list] button[aria-label='Filtrer : Compétence']"), ...shown("[role=listbox], [role=menu], [role=dialog]") },
  { page: "Planifier", tab: "Semaine", name: "next week", url: "/schedule", setup: then(click("main [role=tab]:has-text('Semaine')"), remember("[data-part=week-strip] [data-part=week]")), act: click("button[aria-label='Semaine suivante']"), ...changed("[data-part=week-strip] [data-part=week]") },
  { page: "Planifier", tab: "Semaine", name: "pick a day", url: "/schedule", setup: click("main [role=tab]:has-text('Semaine')"), act: async (page) => page.locator("[data-part=week-day]").nth(1).click(), ...shown("[data-part=day-glide]") },
  { page: "Planifier", tab: "Mois", name: "previous month", url: "/schedule", setup: then(click("main [role=tab]:has-text('Mois')"), remember("[data-part=month-grid]")), act: click("button[aria-label='Mois précédent']"), ...changed("[data-part=month-grid]") },
  { page: "Planifier", tab: "Mois", name: "pick a day", url: "/schedule", setup: click("main [role=tab]:has-text('Mois')"), act: async (page) => page.locator("[data-part=month-day]").nth(3).click(), ...shown("[data-part=day-glide]") },
  { page: "Planifier", tab: "header", name: "open Historique", url: "/schedule", act: click("main button[aria-label='Historique']:visible"), ...shown("[role=dialog]"), budget: 300 },
  { page: "Planifier", tab: "header", name: "open Adapter mon plan", url: "/schedule", act: click("main button[aria-label='Adapter mon plan']:visible"), ...shown("[role=dialog]") },
];
