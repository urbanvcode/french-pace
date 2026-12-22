// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { openAtelier } from "./atelier-page";

const LONG = "Nous ___ (attendre) sur le quai, longtemps, sans savoir si un autre train viendrait avant la nuit. ".repeat(3).trim();
const step = (id: string, text: string) => ({ id, point: "p0", text, result: text.replaceAll("___", "pleuvait"), order: [0], moves: [{ kind: "choice", ask: "Où va ce plan ?", options: ["Le décor, en cours", "Ce qui arrive"], correct: 0, why: "Le plan dure : c’est le décor." }] });
// A short card, a long one, a short one: the deck changes length each time.
const film = { game: "film", play: { lanes: ["Le décor, en cours", "Ce qui arrive"], steps: [step("p1", "Il ___ (pleuvoir) depuis le matin."), step("p2", LONG), step("p3", "Le train ___ (partir) sans nous.")] } } as never;
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => console.log("PAGE ERROR", error.stack?.slice(0, 500)));
});
const FOLDER = process.env.FRENCHPREP_DECK_SHOTS_DIR;
const card = (page: Page) => page.locator("[data-atelier] [data-deal] > article");
const copy = (page: Page) => page.locator("[data-deck-leaving]");
const slow = (page: Page, value: string) => page.evaluate((ms) => document.documentElement.style.setProperty("--motion-emphasis", ms), value);
/** Holds the movement still at a few moments, for a picture of each. */
const film3 = async (page: Page, name: string) => {
  if (!FOLDER) return;
  for (const [index, at] of [250, 700, 1200, 1800].entries()) {
    await page.evaluate((ms) => {
      for (const animation of document.getAnimations()) {
        if (!(animation.effect as KeyframeEffect | null)?.target?.closest("[data-deal]")) continue;
        animation.pause();
        animation.currentTime = ms;
      }
    }, at);
    await page.locator("[data-atelier]").screenshot({ path: path.join(FOLDER, `${name}-${index}.png`) });
  }
  await page.evaluate(() => document.getAnimations().forEach((animation) => animation.playState === "paused" && animation.play()));
};

for (const move of ["off", "under", "still"] as const)
  test(`cards change ${move}, on and back`, async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 1100 });
    if (move !== "off") await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "light", deckMove: value })), move);
    await openAtelier(page, { skill: "grammar", exercise: film, answered: ["p1.0", "p2.0"] });
    await expect(card(page).or(page.locator("[data-atelier] article")).first()).toBeVisible();
    await page.waitForTimeout(600);
    await slow(page, "2000ms");
    for (const [button, way] of [["Précédent", "back"], ["Suivant", "on"]] as const) {
      const before = await page.locator("[data-atelier] article").first().textContent();
      await page.getByRole("button", { name: button, exact: true }).click();
      const left = move === "still" ? 0 : await copy(page).count();
      if (move !== "still") {
        expect(left).toBe(1);
        expect(await copy(page).textContent()).toBe(before);
        await film3(page, `${move}-${way}`);
      }
      if (move === "still") await expect(copy(page)).toHaveCount(0);
      else {
        // The card that leaves is still seen, as a picture nobody can answer.
        await expect(copy(page)).toHaveCount(1);
        expect(await copy(page).textContent()).toBe(before);
        expect(await copy(page).evaluate((element) => (element as HTMLElement).inert && element.getAttribute("aria-hidden"))).toBe("true");
        expect(await copy(page).locator("[id], [name]").count()).toBe(0);
      }
      // Then only the new card is left, lying flat.
      await expect(copy(page)).toHaveCount(0, { timeout: 4000 });
      await expect.poll(() => card(page).evaluate((element) => [getComputedStyle(element).transform, getComputedStyle(element).opacity].join())).toBe("none,1");
      expect(await card(page).textContent()).not.toBe(before);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });

test("cards don't move when motion is reduced, and quick presses leave nothing behind", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await openAtelier(page, { skill: "grammar", exercise: film, answered: ["p1.0", "p2.0"] });
  const [back, on] = ["Précédent", "Suivant"].map((name) => page.getByRole("button", { name, exact: true }));
  for (const button of [back, back, on, back, on, on]) await button.click();
  await expect(copy(page)).toHaveCount(0, { timeout: 3000 });
  await expect(page.locator("[data-atelier] article")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await back.click();
  expect(await copy(page).count()).toBe(0);
  expect(await card(page).evaluate((element) => element.getAnimations().length)).toBe(0);
});

type Frame = { at: number; panel: number; card: number; first: number; copyTop: number | null; copyLeft: number; opacity: number; wide: number };
/** Presses something, then notes where everything is on every frame until nothing moves any more. */
const watch = async (page: Page, press: () => Promise<void>) => {
  const before = await page.evaluate(() => {
    const read = () => {
      const panel = document.querySelector("[data-atelier]")!, card = panel.querySelector("article");
      const copy = document.querySelector<HTMLElement>("[data-deck-leaving]"), inside = card?.children[1];
      return {
        at: performance.now(),
        panel: panel.getBoundingClientRect().height,
        card: card?.getBoundingClientRect().top ?? 0,
        first: card && inside ? (inside as HTMLElement).offsetTop : 0,
        copyTop: copy ? copy.getBoundingClientRect().top : null,
        copyLeft: copy ? copy.getBoundingClientRect().left : 0,
        opacity: card ? Number(getComputedStyle(card).opacity) : 1,
        wide: document.documentElement.scrollWidth - innerWidth,
      };
    };
    const frames: ReturnType<typeof read>[] = [];
    let on = true;
    const tick = () => { frames.push(read()); if (on) requestAnimationFrame(tick); };
    Object.assign(window, { __stop: () => { on = false; return frames; } });
    const first = read();
    document.addEventListener("click", () => requestAnimationFrame(tick), { once: true });
    return first;
  });
  await press();
  await page.waitForTimeout(700);
  await expect(copy(page)).toHaveCount(0, { timeout: 3000 });
  await page.waitForTimeout(150);
  return { before: before as Frame, frames: (await page.evaluate(() => (window as unknown as { __stop: () => unknown }).__stop())) as Frame[] };
};
const biggestStep = (values: number[]) => Math.max(0, ...values.slice(1).map((value, index) => Math.abs(value - values[index])));
/** The most the page moves in a sixtieth of a second: a computer busy for a moment draws fewer frames. */
const pace = (frames: Frame[]) => Math.max(0, ...frames.slice(1).map((frame, index) => (Math.abs(frame.panel - frames[index].panel) * 16.7) / Math.max(16.7, frame.at - frames[index].at)));

for (const move of ["off", "under", "still"] as const)
  test(`a short card and a long one: the page glides, the text stays put (${move})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ deckMove: value })), move);
    await openAtelier(page, { skill: "grammar", exercise: film, answered: ["p1.0", "p2.0"] });
    await expect(page.locator("[data-atelier] article")).toBeVisible();
    await page.waitForTimeout(600);
    for (const [button, way] of [["Précédent", "short to long"], ["Précédent", "long to short"], ["Suivant", "short to long"], ["Suivant", "long to short"]] as const) {
      const { before, frames } = await watch(page, () => page.getByRole("button", { name: button, exact: true }).click());
      const end = frames.at(-1)!.panel, change = Math.abs(end - before.panel);
      expect(change).toBeGreaterThan(150);
      expect.soft(pace([before, ...frames]) / change, `${button}, ${way}: the page jumps`).toBeLessThan(0.2);
      expect.soft(biggestStep(frames.map((frame) => frame.first)), `${button}, ${way}: the text moves inside its card`).toBeLessThanOrEqual(1);
      expect.soft(Math.max(...frames.map((frame) => frame.wide)), "wider than the screen").toBeLessThanOrEqual(0);
    }
  });

test("a long card left with the page scrolled still leaves as a card, and stays put as it goes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await openAtelier(page, { skill: "grammar", exercise: film, answered: ["p1.0", "p2.0"] });
  await page.getByRole("button", { name: "Précédent", exact: true }).click();
  await page.waitForTimeout(900);
  const on = page.getByRole("button", { name: "Continuer" });
  await on.scrollIntoViewIfNeeded();
  const { before, frames } = await watch(page, () => on.click());
  const copies = frames.filter((frame) => frame.copyTop !== null);
  expect(before.card).toBeLessThan(0);
  expect(copies.length).toBeGreaterThan(20);
  expect(Math.min(...copies.map((frame) => frame.copyLeft))).toBeLessThan(-100);
  expect(Math.abs(copies[0].copyTop! - before.card)).toBeLessThan(24);
});

test("from any step to any other, near or far, the card leaves from where it was", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 620 });
  await openAtelier(page, { skill: "grammar", exercise: film, answered: ["p1.0", "p2.0", "p3.0", "u1.0", "u2.0"] });
  const path_ = page.getByRole("list", { name: "Les trois manches" });
  const to = (name: string) => path_.getByRole("button", { name: new RegExp(`^${name}`, "u") });
  await to("Écrire").click();
  await page.waitForTimeout(800);
  for (const name of ["Découvrir", "Écrire", "Revoir", "Jouer", "Revoir", "Utiliser", "Écrire", "Jouer", "Découvrir", "Utiliser", "Découvrir"]) {
    // Scrolled down as far as the path still shows: the jump to the top must not be seen on the card.
    await to(name).evaluate((element) => window.scrollBy(0, element.getBoundingClientRect().top - 90));
    const { before, frames } = await watch(page, () => to(name).click());
    const copies = frames.filter((frame) => frame.copyTop !== null);
    expect.soft(copies.length, `${name}: the last card vanishes`).toBeGreaterThan(3);
    expect.soft(Math.abs(copies[0]?.copyTop! - before.card), `${name}: the last card jumps`).toBeLessThan(24);
    expect.soft(frames.at(-1)!.opacity).toBe(1);
    expect.soft(Math.max(...frames.map((frame) => frame.wide))).toBeLessThanOrEqual(0);
  }
  // Quickly from one to another: one card at the end, nothing left over.
  for (const name of ["Écrire", "Découvrir", "Revoir", "Jouer", "Écrire", "Découvrir"]) await to(name).click();
  await expect(copy(page)).toHaveCount(0, { timeout: 3000 });
  await expect(page.locator("[data-atelier] article")).toHaveCount(1);
});

test("Réglages keeps the movement chosen, and shows it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto("/settings?tab=appearance");
  const row = page.locator("[data-deck-move-setting]");
  await expect(row.getByRole("tab", { name: "Par-dessus" })).toHaveAttribute("aria-selected", "true");
  await row.scrollIntoViewIfNeeded();
  await row.getByRole("tab", { name: "Sous le paquet" }).click();
  await expect(page.locator('[data-deck-leaving="under"]')).toHaveCount(1);
  await expect(page.locator("[data-deck-leaving]")).toHaveCount(0);
  if (FOLDER) await page.screenshot({ path: path.join(FOLDER, "settings.png") });
  await page.reload();
  await expect(row.getByRole("tab", { name: "Sous le paquet" })).toHaveAttribute("aria-selected", "true");
});
