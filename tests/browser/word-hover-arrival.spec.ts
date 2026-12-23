// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// H.1: the word popup's first frames. It must sit above everything from its first frame, never
// let the text behind it be read, arrive with one calm motion, glide from word to word and not
// blink across gaps. Reported by the user on 10 Nov 2026 in the activity popup (ActivityDetail).
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { generateFullCurriculum } from "../../src/lib/ai/curriculum-generator";
import { addDays, localDate } from "../../src/lib/schedule/planner";

test.skip(
  process.env.NODE_ENV !== "test" || !process.env.FRENCHPREP_TEST_DATABASE_URL,
  "Requires an isolated test database.",
);

const prefix = `Word hover arrival ${Date.now()}`;
const today = localDate();
test.beforeEach(async ({ page }) => {
  await db.studySchedule.updateMany({ data: { active: false } });
  const config = { track: "exam" as const, examType: "tcf", currentLevel: "B1", targetLevel: "B2", hoursPerDay: 1, startDate: addDays(today, -1), totalDays: 6, selectedWeekdays: [1, 2, 3, 4, 5, 6, 7] };
  await db.studySchedule.create({
    data: {
      title: prefix, track: "exam", examType: "tcf", currentLevel: "B1", targetLevel: "B2", hoursPerDay: 1,
      startDate: config.startDate, endDate: addDays(today, 5), planMode: "pace",
      profileJson: JSON.stringify({ ...config, version: 4 }), summaryJson: "{}", active: true,
      days: { create: generateFullCurriculum(config).map((day) => ({ ...day, notesJson: "{}" })) },
    },
  });
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "manual", configured: true }] }));
  await page.route("**/api/scheduled-activities/prepare", (route) => route.fulfill({ json: { queued: 0 } }));
  // Every hovered word gets a meaning straight away, so the popup's size is settled.
  await page.route("**/api/vocabulary/search*", (route) =>
    route.request().method() === "POST"
      ? route.fallback()
      : route.fulfill({
          json: {
            word: { id: "w", french: "garantie", english: "guarantee; warranty; assurance", partOfSpeech: "nom" },
            matches: [], contextualWord: null, contextHelp: null,
            formAnalysis: { form: "garantie", canonical: "garantie", partOfSpeech: "nom", label: "féminin singulier", kind: "inflection" },
          },
        }),
  );
});
test.afterEach(async () => {
  await db.studySchedule.deleteMany({ where: { title: { startsWith: prefix } } });
});

const popup = (page: Page) => page.locator(".interactive-word-hover-tooltip");
const box = (page: Page) => page.locator(".interactive-word-hover-tooltip .interactive-word-hover-box");

async function openActivity(page: Page) {
  await page.goto("/schedule");
  const board = page.getByLabel("Activités de la séance").first();
  await board.locator("article").first().getByRole("button", { name: /Voir les consignes/ }).last().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "La méthode" })).toBeVisible();
  // A word popup that closes as the pointer leaves cancels its animation; that is not a failure.
  await dialog.evaluate((element) => Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined))));
  // The dialog opens under the pointer, which may rest on one of its words (12.13c's popup puts
  // words where the card's info button was): move it clear and let that word's popup close first.
  await page.mouse.move(0, 0);
  await expect(popup(page)).toHaveCount(0);
  return dialog;
}

/** A word in the dialog with reading text below it, for the popup to sit over. */
async function wordOverText(page: Page) {
  const words = page.getByRole("dialog").locator(".interactive-word");
  const count = await words.count();
  for (let index = 0; index < count; index++) {
    const word = words.nth(index);
    const below = await word.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return document.elementsFromPoint(rect.left + rect.width / 2, rect.bottom + 40).some((hit) => /\p{L}{3}/u.test(hit.textContent ?? "") && hit.closest("[role=dialog]"));
    });
    if (below && (await word.innerText()).length > 3) return word;
  }
  return words.first();
}

/** Freezes the popup's animations at `ms`, as a first frame would be. */
async function freezeAt(page: Page, ms: number) {
  await page.evaluate((ms) => {
    const tooltip = document.querySelector(".interactive-word-hover-tooltip")!;
    for (const animation of document.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity)) {
      const target = (animation.effect as KeyframeEffect | null)?.target as Element | null;
      // The popup and what's inside it only: rewinding the dialog's own finished entrance would fade it.
      if (target && tooltip.contains(target)) {
        animation.pause();
        animation.currentTime = ms;
      }
    }
  }, ms);
}

type Frame = { ms: number; inTopLayer: boolean; onTop: boolean; fillAlpha: number; ancestorFade: boolean; faders: string[]; bleed: number };
/** What a first frame looks like: layer, fill, and how much of the text behind shows through. */
async function frame(page: Page, ms: number): Promise<Frame> {
  await freezeAt(page, ms);
  const facts = await page.evaluate(() => {
    const tooltip = document.querySelector(".interactive-word-hover-tooltip") as HTMLElement;
    const surface = tooltip.querySelector(".interactive-word-hover-box") as HTMLElement;
    const rect = surface.getBoundingClientRect();
    // The popup ignores the pointer; let it be hit for this one check.
    tooltip.style.pointerEvents = "auto";
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height - 6);
    tooltip.style.pointerEvents = "none";
    const fill = getComputedStyle(surface).backgroundColor;
    // « rgba(r, g, b, a) » or « color(srgb r g b / a) »; no alpha means opaque.
    const alpha = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/u.exec(fill)?.[1] ?? /\/\s*([\d.]+)\)$/u.exec(fill)?.[1];
    // An ancestor animating opacity becomes the blur's backdrop root: nothing behind is blurred.
    let ancestorFade = false;
    const faders: string[] = [];
    for (let element = surface.parentElement; element; element = element.parentElement)
      if (Number(getComputedStyle(element).opacity) < 1) {
        ancestorFade = true;
        faders.push(`${element.tagName}.${String(element.className).slice(0, 60)} ${getComputedStyle(element).opacity}`);
      }
    return {
      inTopLayer: tooltip.matches(":popover-open"),
      onTop: !!hit && tooltip.contains(hit),
      fillAlpha: alpha === undefined ? 1 : Number(alpha),
      ancestorFade,
      faders,
      rect: { x: rect.left + 8, y: rect.top + 8, width: rect.width - 16, height: rect.height - 16 },
    };
  });
  // The popup's own text hidden, then the page's text hidden too: the difference is the text behind.
  const own = await page.addStyleTag({ content: ".interactive-word-hover-tooltip, .interactive-word-hover-tooltip * { color: transparent !important; -webkit-text-fill-color: transparent !important; }" });
  const shot = async () => (await page.screenshot({ clip: facts.rect })).toString("base64");
  const withText = await shot();
  const behind = await page.addStyleTag({ content: "body * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-decoration-color: transparent !important; }" });
  const withoutText = await shot();
  await behind.evaluate((element) => (element as Element).remove());
  await own.evaluate((element) => (element as Element).remove());
  const bleed = await page.evaluate(async ([a, b]) => {
    const load = (data: string) => new Promise<ImageData>((resolve) => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        resolve(context.getImageData(0, 0, image.width, image.height));
      };
      image.src = `data:image/png;base64,${data}`;
    });
    const [first, second] = await Promise.all([load(a), load(b)]);
    let worst = 0;
    for (let index = 0; index < first.data.length; index += 4)
      for (let channel = 0; channel < 3; channel++)
        worst = Math.max(worst, Math.abs(first.data[index + channel] - second.data[index + channel]));
    return worst;
  }, [withText, withoutText]);
  return { ms, inTopLayer: facts.inTopLayer, onTop: facts.onTop, fillAlpha: facts.fillAlpha, ancestorFade: facts.ancestorFade, faders: facts.faders, bleed };
}

/**
 * The popup's text against the real pixels behind it, over the busy page. measureTextContrast
 * scrolls the page first, which closes the popup, so this reads it in place: the popup's text is
 * hidden, the popup is shot, and each line is compared with its worst pixel.
 */
async function popupContrast(page: Page) {
  const lines = await page.evaluate(() => {
    const tooltip = document.querySelector(".interactive-word-hover-tooltip")!;
    const found: { text: string; rect: number[]; color: string }[] = [];
    const walker = document.createTreeWalker(tooltip, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim();
      if (!text || !node.parentElement) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      if (rect.width && rect.height) found.push({ text: text.slice(0, 40), rect: [rect.left, rect.top, rect.width, rect.height], color: getComputedStyle(node.parentElement).color });
    }
    return found;
  });
  const hide = await page.addStyleTag({ content: ".interactive-word-hover-tooltip * { color: transparent !important; -webkit-text-fill-color: transparent !important; }" });
  const shot = (await page.screenshot()).toString("base64");
  await hide.evaluate((element) => (element as Element).remove());
  return page.evaluate(async ([data, lines]) => {
    const image = await new Promise<HTMLImageElement>((resolve) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.src = `data:image/png;base64,${data}`;
    });
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const scale = image.width / innerWidth;
    const luminance = (r: number, g: number, b: number) => {
      const channel = (value: number) => ((value /= 255) <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const probe = document.createElement("canvas").getContext("2d")!;
    return lines.map(({ text, rect, color }) => {
      probe.fillStyle = "#000";
      probe.fillStyle = color;
      probe.fillRect(0, 0, 1, 1);
      const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
      const ink = luminance(r, g, b);
      const [x, y, width, height] = rect.map((value) => Math.round(value * scale));
      const pixels = context.getImageData(x, y, Math.max(1, width), Math.max(1, height)).data;
      let worst = Infinity;
      for (let index = 0; index < pixels.length; index += 4) {
        const back = luminance(pixels[index], pixels[index + 1], pixels[index + 2]);
        worst = Math.min(worst, (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05));
      }
      return { text, ratio: Math.round(worst * 100) / 100 };
    });
  }, [shot, lines] as const);
}

for (const style of ["focus", "classic"] as const)
  test.describe(`${style} popup`, () => {
  test.use({ readingStyle: style });
  for (const theme of ["light", "dark"] as const)
  test(`the popup is above everything and opaque from its first frame, in the activity popup (${style}, ${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript((theme) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme })), theme);
    await openActivity(page);
    const word = await wordOverText(page);
    await word.hover();
    await expect(popup(page)).toBeVisible();
    const frames = [];
    for (const ms of [0, 50, 100, 200]) frames.push(await frame(page, ms));
    test.info().annotations.push({ type: "frames", description: JSON.stringify(frames) });
    for (const shot of frames) {
      expect(shot.inTopLayer, `${shot.ms} ms: in the top layer`).toBe(true);
      expect(shot.onTop, `${shot.ms} ms: on top of the dialog`).toBe(true);
      expect(shot.ancestorFade, `${shot.ms} ms: no fading ancestor (it would cut the blur)`).toBe(false);
      expect(shot.fillAlpha, `${shot.ms} ms: fill`).toBeGreaterThanOrEqual(0.85);
    }
    // From its first frame, the text behind can't be read through it: at most a faint trace.
    for (const shot of frames) expect(shot.bleed, `${shot.ms} ms: text behind`).toBeLessThan(40);
    // Settled, its own text has the contrast reading text needs, over the busy page.
    await page.evaluate(() => document.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity).forEach((animation) => animation.finish()));
    const readings = await popupContrast(page);
    test.info().annotations.push({ type: "contrast", description: JSON.stringify(readings) });
    expect(readings.length).toBeGreaterThanOrEqual(2);
    for (const reading of readings) expect(reading.ratio, reading.text).toBeGreaterThanOrEqual(4.5);
  });
  });

test("one calm arrival, a glide from word to word, no blink across a gap, nothing looping", async ({ page }) => {
  await openActivity(page);
  const words = page.getByRole("dialog").locator(".interactive-word");
  await words.nth(0).hover();
  await expect(popup(page)).toBeVisible();
  const arrival = await box(page).evaluate((element) => element.getAnimations().map((animation) => ({
    name: (animation as CSSAnimation).animationName,
    duration: Number(animation.effect?.getComputedTiming().duration),
    iterations: animation.effect?.getComputedTiming().iterations,
  })));
  // The surface rises into place, solid; only its content fades in.
  expect(arrival.map((entry) => entry.name)).toEqual(["motion-pop"]);
  const content = await box(page).evaluate((element) => element.querySelector(".word-hover-swap")?.getAnimations().map((animation) => (animation as CSSAnimation).animationName));
  expect(content).toEqual(["motion-fade-in"]);
  expect(await box(page).evaluate((element) => Number(getComputedStyle(element).opacity))).toBe(1);
  expect(arrival[0].duration).toBeGreaterThanOrEqual(120);
  expect(arrival[0].duration).toBeLessThanOrEqual(160);
  // Nothing in or around it loops, and the wrapper itself doesn't animate.
  const looping = await popup(page).evaluate((element) => element.getAnimations({ subtree: true }).filter((animation) => animation.effect?.getComputedTiming().iterations === Infinity).length);
  expect(looping).toBe(0);
  // The wrapper may glide (a transition), never animate its arrival.
  expect(await popup(page).evaluate((element) => element.getAnimations().filter((animation) => "animationName" in animation).length)).toBe(0);
  // Word to word: the same popup moves; it doesn't vanish and arrive again.
  await page.evaluate(() => document.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity).forEach((animation) => animation.finish()));
  await popup(page).evaluate((element) => ((element as HTMLElement & { _probe?: boolean })._probe = true));
  const before = await popup(page).boundingBox();
  await words.nth(1).hover();
  await expect.poll(async () => (await popup(page).boundingBox())?.x).not.toBe(before?.x);
  expect(await popup(page).evaluate((element) => (element as HTMLElement & { _probe?: boolean })._probe === true)).toBe(true);
  // No new arrival: the first one, kept by fill-mode « both », stays finished.
  expect(await box(page).evaluate((element) => element.getAnimations().filter((animation) => (animation as CSSAnimation).animationName === "motion-pop" && animation.playState !== "finished").length)).toBe(0);
  // Across a gap it stays a moment, then goes.
  await page.mouse.move(2, 2);
  await page.waitForTimeout(40);
  await expect(popup(page)).toBeVisible();
  await expect(popup(page)).toHaveCount(0, { timeout: 1000 });
});

test("reduced motion: the popup appears in place, with no movement", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openActivity(page);
  await page.getByRole("dialog").locator(".interactive-word").first().hover();
  await expect(popup(page)).toBeVisible();
  const moving = await box(page).evaluate((element) =>
    element.getAnimations().filter((animation) => {
      const duration = Number(animation.effect?.getComputedTiming().duration);
      const frames = (animation.effect as KeyframeEffect).getKeyframes();
      return duration > 0 && frames.some((entry) => entry.transform && !/^(?:none|translateY\(0px\) scale\(1\))$/u.test(String(entry.transform)));
    }).length,
  );
  expect(moving).toBe(0);
});

test("on a plain page and in the dictionary dialog, the popup is in the top layer and solid at once", async ({ page }) => {
  await page.route("**/api/vocabulary/search*", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ json: { preview: { french: "voisin", english: "neighbour", cefrLevel: "A2", definitionFrench: "Le voisin arrose son jardin chaque matin avant le travail.", examples: [] } } })
      : route.fallback(),
  );
  await page.goto("/vocabulary?mode=dictionary");
  await page.getByRole("searchbox", { name: "Mot à chercher", exact: true }).fill("voisin");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  await page.locator("dialog .interactive-word").filter({ hasText: /^arrose$/ }).first().hover();
  await expect(popup(page)).toBeVisible();
  const shot = await frame(page, 50);
  expect(shot.inTopLayer).toBe(true);
  expect(shot.onTop).toBe(true);
  expect(shot.ancestorFade).toBe(false);
  expect(shot.fillAlpha).toBeGreaterThanOrEqual(0.85);
});
