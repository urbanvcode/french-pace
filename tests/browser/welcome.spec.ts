// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { measureTextContrast } from "./text-contrast";

/* The day's greeting (« La grande page », 24 Dec 2026): what it says on each kind of day, and what its buttons do. */
const week = (text: string) => text.split(" ");
const base = { kind: "running", days: 3, previousDays: 2, week: week("done done done today later later later"), today: { minutes: 210, theme: "" }, yesterday: { minutes: 95, words: 42 }, free: null, expression: { french: "Je pense que…", meaning: "Je pense que nous avons assez de temps." }, scheduleId: "plan" };
const DAYS: { name: string; data: object; says: RegExp[]; number: string | null; act: string }[] = [
  { name: "running", data: {}, says: [/jours d’affilée/, /et elle continue/, /3 h 30/, /42\s*mots revus hier/], number: "3", act: "C’est parti" },
  { name: "counted", data: { days: 4, previousDays: 3, week: week("done done done today-done later later later"), free: { label: "de Français libre hier", minutes: 25 } }, says: [/Aujourd’hui compte déjà/, /de Français libre hier/], number: "4", act: "C’est parti" },
  { name: "restart", data: { days: 0, previousDays: 0, week: week("done missed missed today later later later"), yesterday: null, today: { minutes: 0, theme: "" } }, says: [/On repart/, /votre flamme se rallume/], number: null, act: "C’est parti" },
  { name: "first", data: { kind: "first", days: 0, previousDays: 0, week: week("later later later today later later later"), yesterday: null }, says: [/premier jour/], number: "1", act: "C’est parti" },
  { name: "milestone", data: { kind: "milestone", days: 7, previousDays: 6, week: week("done done done done done done today") }, says: [/Un nouveau palier : Flamme/], number: "7", act: "C’est parti" },
  { name: "joker", data: { kind: "joker", days: 12, previousDays: 12, week: week("done done joker today later later later") }, says: [/Un Bouclier a sauvé votre série/], number: "12", act: "C’est parti" },
  { name: "comeback", data: { kind: "comeback", days: 0, previousDays: 0, daysAway: 3, week: week("missed missed missed today later later later"), yesterday: null }, says: [/Vous revoilà/, /3 jours de pause/], number: null, act: "Reprendre en douceur" },
  { name: "sunday", data: { kind: "sunday", days: 9, previousDays: 9, week: week("done done done done done done today"), weekMinutes: [95, 140, 60, 210, 120, 45, 30], weekWords: 17 }, says: [/Votre semaine/, /11 h 40 de français, sur 7 jours/, /Jeudi/, /17\s*mots revus cette semaine/], number: null, act: "Voir le détail" },
];

async function greet(page: Page, data: object, theme: "light" | "dark" = "light") {
  const posts: string[] = [];
  await page.addInitScript((value) => {
    localStorage.setItem("frenchprep:welcome-test", "1");
    localStorage.removeItem("frenchprep:welcome-seen");
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value }));
  }, theme);
  await page.route("**/api/welcome?**", (route) => route.fulfill({ json: { ...base, ...data } }));
  await page.route("**/api/schedule/plan/gentle", (route) => { posts.push(route.request().url()); return route.fulfill({ json: {} }); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const window = page.locator("[data-part=welcome-moment]").getByRole("dialog");
  await expect(window).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1800);
  return { window, posts };
}

for (const day of DAYS)
  test(`the greeting on a day like « ${day.name} »`, async ({ page }) => {
    const { window, posts } = await greet(page, day.data);
    for (const words of day.says) await expect(window).toContainText(words);
    await expect(window).toContainText("L’expression du jour");
    if (day.number) await expect(window.locator("strong").first()).toHaveText(day.number);
    expect(await window.evaluate((el) => [el.scrollWidth <= el.clientWidth, el.scrollHeight <= el.clientHeight])).toEqual([true, true]);
    // The full side menu stays under it: every corner of the window is its own.
    expect(await window.evaluate((el) => { const box = el.getBoundingClientRect(); return [[box.left + 40, box.top + 60], [box.left + 40, box.bottom - 60], [box.right - 60, box.bottom - 40]].every(([x, y]) => el.contains(document.elementFromPoint(x, y))); })).toBe(true);
    await page.screenshot({ path: `.tmp-ui/welcome/${day.name}.png` });
    await window.getByRole("button", { name: day.act, exact: true }).click();
    await expect(window).toHaveCount(0);
    await expect.poll(() => posts.length).toBe(day.name === "comeback" ? 1 : 0);
    if (day.name === "sunday") await expect(page).toHaveURL(/\/progress/, { timeout: 25_000 });
  });

for (const theme of ["light", "dark"] as const)
  test(`the greeting is readable in ${theme}, and Escape closes it`, async ({ page }) => {
    const { window } = await greet(page, DAYS[1].data, theme);
    await page.screenshot({ path: `.tmp-ui/welcome/${theme}.png` });
    expect((await measureTextContrast(page, ["[data-part=welcome-moment] [role=dialog]"])).filter((one) => one.ratio < one.needs).map((one) => `${one.text} ${one.ratio}`)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(window).toHaveCount(0);
  });
