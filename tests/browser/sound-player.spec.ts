// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

/**
 * U.7: seek, speed and what's playing in the real sound popup, on real screens, through the real
 * player. Sound is silent local WAV from a route, so nothing is paid for and no voice is rendered.
 * FRENCHPREP_U7_SHOTS_DIR saves the review shots.
 */

const CLIP_SECONDS = 20;

/** Silence as a real WAV file, so the browser's own duration and seeking are what's tested. */
function silentWav(seconds = CLIP_SECONDS) {
  const rate = 4000;
  const samples = rate * seconds;
  const buffer = Buffer.alloc(44 + samples, 128);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate, 28);
  buffer.writeUInt16LE(1, 32);
  buffer.writeUInt16LE(8, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples, 40);
  return buffer;
}

const paragraph =
  "La ville prépare de nouveaux espaces pour les habitants du quartier. Les équipes travaillent ensemble pour améliorer les déplacements du quotidien. Les associations participent aux discussions et proposent des idées concrètes. ";
const longText = paragraph.repeat(32).trim();
const prefix = `u7-sound-${Date.now()}`;
const emptyPack = { keyVocabulary: [], keyPhrases: [], connectors: [], verbs: [], grammarPoints: [], questions: [] };
let storyId = "";
let wordId = "";

test.beforeAll(async () => {
  const story = await db.newsStory.create({
    data: {
      sourceKey: "franceinfo",
      sourceName: "franceinfo",
      sourceUrl: `https://www.franceinfo.fr/${prefix}.html`,
      title: "Un très long article sur la ville",
      category: "Société",
      excerpt: paragraph,
      rawText: longText,
      publishedAt: new Date(),
    },
  });
  storyId = story.id;
  const word = await db.vocabularyItem.create({
    data: { french: "bouleverser", english: "to upset", cefrLevel: "B2", definitionFrench: "Causer un grand changement." },
  });
  wordId = word.id;
});

test.afterAll(async () => {
  await db.newsStory.deleteMany({ where: { sourceUrl: { contains: prefix } } });
  await db.vocabularyItem.deleteMany({ where: { id: wordId } });
});

type AudioWindow = Window & {
  __audios: HTMLAudioElement[];
  __stops: number;
};

/** Keeps every player made and counts every time the shared voice says it has stopped. */
async function watchPlayer(page: Page) {
  await page.addInitScript(() => {
    const seen = window as unknown as AudioWindow;
    seen.__audios = [];
    seen.__stops = 0;
    const Real = window.Audio;
    window.Audio = function (src?: string) {
      const audio = new Real(src);
      seen.__audios.push(audio);
      return audio;
    } as unknown as typeof Audio;
    window.addEventListener("frenchprep_audio_state_changed", (event) => {
      const detail = (event as CustomEvent<{ playing?: boolean; paused?: boolean }>).detail;
      if (!detail?.playing && !detail?.paused) seen.__stops += 1;
    });
  });
}

const playingRate = (page: Page) =>
  page.evaluate(() => {
    const audios = (window as unknown as AudioWindow).__audios;
    return audios[audios.length - 1]?.playbackRate;
  });
const stops = (page: Page) => page.evaluate(() => (window as unknown as AudioWindow).__stops);
const paused = (page: Page) =>
  page.evaluate(() => {
    const audios = (window as unknown as AudioWindow).__audios;
    return audios[audios.length - 1]?.paused;
  });

async function routeSound(page: Page) {
  const texts: string[] = [];
  const speeds: string[] = [];
  await page.route("**/api/vocabulary/audio**", (route) => {
    const url = new URL(route.request().url());
    texts.push(url.searchParams.get("text") || "");
    speeds.push(url.searchParams.get("speed") || "");
    return route.fulfill({ contentType: "audio/wav", body: silentWav() });
  });
  return { texts, speeds };
}

const pill = (page: Page) => page.locator(".global-audio-pill");
const panel = (page: Page) => page.locator("[data-panel=sound]");
const bar = (page: Page) => panel(page).getByRole("slider", { name: /Position/ });
const position = async (page: Page) => Number(await bar(page).inputValue());

async function openPanel(page: Page) {
  await expect(pill(page)).toBeVisible();
  if (!(await panel(page).isVisible())) await page.locator("[data-sound-entry]:visible").click();
  await expect(panel(page)).toBeVisible();
}

async function startArticle(page: Page) {
  await page.addInitScript(() => localStorage.removeItem("frenchprep_audio_settings"));
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
  await page.route("**/api/easy-news/*/simplification", (route) =>
    route.fulfill({ json: { text: longText, cached: true } }),
  );
  await page.route("**/api/easy-news/*/study-pack", (route) =>
    route.fulfill({ json: { pack: emptyPack, cached: true } }),
  );
  await watchPlayer(page);
  const sound = await routeSound(page);
  await page.goto(`/easy-news/${storyId}`);
  const listen = page.getByRole("button", { name: "Écouter l’article en français facile", exact: true });
  await expect(listen).toBeEnabled();
  await whenHydrated(listen);
  await listen.click();
  await expect(pill(page)).toBeVisible();
  await expect.poll(() => paused(page)).toBe(false);
  return sound;
}

/** Drags the bar's thumb to a share of its length, as a pointer does. */
async function drag(page: Page, share: number) {
  const box = (await bar(page).boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * ((await position(page)) / Number(await bar(page).getAttribute("max"))), y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * share, y, { steps: 4 });
  await page.mouse.up();
}

test.describe("a long article, read as several clips", () => {
  test("one bar over all of it: dragging, 10 s back and forward cross the clips, and nothing stops between them", async ({ page }) => {
    test.setTimeout(90000);
    const sound = await startArticle(page);
    expect(sound.texts.length).toBe(1);
    expect(sound.texts[0].length).toBeLessThanOrEqual(2500);
    const stopsAtStart = await stops(page); // Starting a sound stops the last one.
    await openPanel(page);
    await expect(panel(page).locator("[data-sound-title]")).toHaveText("Un très long article sur la ville");
    await expect(panel(page).locator("[data-seek-total]")).toContainText("≈");
    await expect(panel(page).locator("[data-sentence]")).toContainText(/ville|équipes|associations/);
    const total = Number(await bar(page).getAttribute("max"));
    await expect.poll(() => page.locator('[data-active-karaoke="true"]').count()).toBe(1);
    const firstTop = await page.evaluate(() => document.querySelector('[data-active-karaoke="true"]')!.getBoundingClientRect().top + window.scrollY);
    expect(total).toBeGreaterThan(CLIP_SECONDS * 2);

    await drag(page, 0.8);
    await expect.poll(() => sound.texts.length, { message: "the clip holding that place was asked for" }).toBe(2);
    expect(sound.texts[1]).not.toBe(sound.texts[0]);
    await expect.poll(() => paused(page)).toBe(false);
    const after = await position(page);
    expect(after).toBeGreaterThan(CLIP_SECONDS);
    await expect.poll(() => position(page), { timeout: 5000, message: "it goes on playing from there" }).toBeGreaterThan(after);
    // The article's own highlight goes there too, far down its text rather than in its first part.
    const wordTop = () =>
      page.evaluate(() => {
        const word = document.querySelector('[data-active-karaoke="true"]');
        return word ? word.getBoundingClientRect().top + window.scrollY : null;
      });
    await expect.poll(wordTop, { message: "the word being read is marked" }).toBeGreaterThan(firstTop + 1000);
    expect(await stops(page)).toBe(stopsAtStart);

    // Back across a clip's start: to where its neighbour ends.
    await drag(page, CLIP_SECONDS * 2.1 / Number(await bar(page).getAttribute("max")));
    const inNext = await position(page);
    await panel(page).getByRole("button", { name: "Reculer de 10 secondes" }).click();
    await expect.poll(() => position(page)).toBeLessThan(inNext - 7);
    await expect.poll(() => position(page)).toBeGreaterThan(inNext - 13);
    const back = await position(page);
    await panel(page).getByRole("button", { name: "Avancer de 10 secondes" }).click();
    await expect.poll(() => position(page)).toBeGreaterThan(back + 7);
    expect(await stops(page)).toBe(stopsAtStart);
    await expect(pill(page)).toBeVisible();
  });

  test("speed changes at once with no new clip, stays for the next one, and is the new default", async ({ page }) => {
    test.setTimeout(60000);
    const sound = await startArticle(page);
    await openPanel(page);
    const chip = panel(page).getByRole("button", { name: "1,25×" });
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(await playingRate(page)).toBe(1.25);
    expect(sound.texts.length).toBe(1);
    expect(new Set(sound.speeds)).toEqual(new Set(["1"]));
    await drag(page, 0.8);
    await expect.poll(() => sound.texts.length).toBe(2);
    await expect.poll(() => playingRate(page)).toBe(1.25);
    expect(new Set(sound.speeds), "no clip is rendered at the speed, or it would be applied twice").toEqual(new Set(["1"]));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("frenchprep_audio_settings") || "{}").speed);
    expect(saved).toBe(1.25);
  });

  test("paused stays paused through a seek to another clip, and play goes on from that place", async ({ page }) => {
    test.setTimeout(60000);
    const sound = await startArticle(page);
    await openPanel(page);
    await panel(page).getByRole("button", { name: "Mettre en pause la lecture audio" }).click();
    await expect(panel(page)).toContainText("Lecture en pause");
    await drag(page, 0.8);
    await expect.poll(() => sound.texts.length).toBe(2);
    await expect(panel(page)).toContainText("Lecture en pause");
    await expect.poll(() => paused(page)).toBe(true);
    // The seek settles on its clip a moment after the drag (12.17: a heavier page showed the race);
    // read the place once two readings agree.
    let place = await position(page);
    await expect
      .poll(async () => {
        const now = await position(page);
        const settled = now === place;
        place = now;
        return settled;
      })
      .toBe(true);
    expect(place).toBeGreaterThan(CLIP_SECONDS);
    await page.waitForTimeout(600);
    expect(await position(page)).toBe(place);
    await panel(page).getByRole("button", { name: "Reprendre la lecture audio" }).click();
    await expect.poll(() => paused(page)).toBe(false);
    await expect.poll(() => position(page), { timeout: 5000 }).toBeGreaterThan(place);
  });

  test("the bar holds where it's dragged while the sound goes on, until it's let go", async ({ page }) => {
    const sound = await startArticle(page);
    await openPanel(page);
    const box = (await bar(page).boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 4, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.5, y, { steps: 3 });
    const held = await position(page);
    await page.waitForTimeout(500);
    expect(await position(page)).toBe(held);
    expect(sound.texts.length, "nothing is asked for until it's let go").toBe(1);
    await page.mouse.up();
    await expect.poll(() => sound.texts.length).toBe(2);
  });

  test("a speed saved earlier is the speed the first clip really plays at", async ({ page }) => {
    await page.route("**/api/ai/queue", (route) =>
      route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
    );
    await page.route("**/api/easy-news/*/simplification", (route) =>
      route.fulfill({ json: { text: longText, cached: true } }),
    );
    await page.route("**/api/easy-news/*/study-pack", (route) =>
      route.fulfill({ json: { pack: emptyPack, cached: true } }),
    );
    await page.addInitScript(() => localStorage.setItem("frenchprep_audio_settings", JSON.stringify({ speed: 0.75 })));
    await watchPlayer(page);
    await routeSound(page);
    await page.goto(`/easy-news/${storyId}`);
    const listen = page.getByRole("button", { name: "Écouter l’article en français facile", exact: true });
    await expect(listen).toBeEnabled();
    await listen.click();
    await expect.poll(() => paused(page)).toBe(false);
    expect(await playingRate(page)).toBe(0.75);
    await openPanel(page);
    await expect(panel(page).getByRole("button", { name: "0,75×" })).toHaveAttribute("aria-pressed", "true");
  });

  for (const [width, height] of [[1440, 900], [1024, 620], [390, 844]] as const)
    test(`${width} by ${height}: the panel has its whole place, inside the window, with the page blurred behind it`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await startArticle(page);
      await openPanel(page);
      await page.waitForTimeout(400);
      const box = (await panel(page).boundingBox())!;
      expect(box.width).toBeGreaterThan(Math.min(340, width - 40));
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      // A transform or filter on an ancestor would take the panel's place and its blur.
      const traps = await panel(page).evaluate((node) => {
        const found: string[] = [];
        for (let up = node.parentElement; up; up = up.parentElement) {
          const style = getComputedStyle(up);
          if (style.transform !== "none" || style.filter !== "none" || style.backdropFilter !== "none" || style.perspective !== "none")
            found.push(up.className.toString().slice(0, 40));
        }
        return found;
      });
      expect(traps).toEqual([]);
      await expect(panel(page).getByRole("button", { name: "Avancer de 10 secondes" })).toBeInViewport();
    });

  test("the keyboard moves the bar too", async ({ page }) => {
    await startArticle(page);
    await openPanel(page);
    await bar(page).focus();
    const before = await position(page);
    await page.keyboard.press("End");
    await expect.poll(() => position(page)).toBeGreaterThan(before + 5);
  });

  test("the last clip's end ends it: the popup goes and the screen's button comes back", async ({ page }) => {
    test.setTimeout(60000);
    await startArticle(page);
    await openPanel(page);
    await drag(page, 0.999);
    await expect(pill(page)).toHaveCount(0, { timeout: 15000 });
    await expect(page.locator("button.easy-news-tts-button").last()).not.toHaveClass(/active/);
  });

  test("the way back: none on the sound's own page, and elsewhere a click back to it", async ({ page }) => {
    await startArticle(page);
    await openPanel(page);
    await expect(panel(page).locator("[data-sound-back]")).toHaveCount(0);
    // A link in the app, so the page changes without a reload, as the menu does.
    await page.evaluate(() => {
      const link = document.createElement("a");
      link.href = "/grammar";
      link.id = "u7-away";
      link.textContent = "ailleurs";
      link.addEventListener("click", (event) => {
        event.preventDefault();
        (window as unknown as { next: { router: { push(href: string): void } } }).next.router.push("/grammar");
      });
      document.body.append(link);
    });
    await page.locator("#u7-away").dispatchEvent("click");
    await expect(page).toHaveURL(/\/grammar$/);
    await expect(pill(page)).toBeVisible();
    await expect(panel(page).locator("[data-sound-back]")).toBeVisible();
    await panel(page).locator("[data-sound-back]").click();
    await expect(page).toHaveURL(new RegExp(`/easy-news/${storyId}$`));
    await expect(panel(page).locator("[data-sound-back]")).toHaveCount(0);
  });

  test("stop ends all of it, from the panel and without a clip coming back", async ({ page }) => {
    const sound = await startArticle(page);
    // The row shows the sound as one mark; its stop is in the panel the mark opens.
    await openPanel(page);
    await pill(page).getByRole("button", { name: /Arrêter/ }).first().click();
    await expect(pill(page)).toHaveCount(0);
    await page.waitForTimeout(400);
    expect(sound.texts.length).toBe(1);
    expect(await paused(page)).toBe(true);
  });

  test("reduced motion: the player still works and nothing in it moves", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await startArticle(page);
    await openPanel(page);
    const moving = await panel(page).evaluate((node) =>
      [node, ...node.querySelectorAll("*")].filter((element) =>
        element.getAnimations().some((animation) => animation.playState === "running" && (animation.effect?.getTiming().iterations ?? 1) === Infinity),
      ).length,
    );
    expect(moving).toBe(0);
    await expect(panel(page).getByRole("button", { name: "1,25×" })).toBeVisible();
  });
});

/** A browser voice that says it speaks French, as the test browser has none. */
async function fakeBrowserVoice(page: Page) {
  await page.addInitScript(() => {
    const spoken: { onend?: () => void; onboundary?: (event: { charIndex: number }) => void; text: string }[] = [];
    const state = { speaking: false, paused: false, cancelled: 0 };
    Object.assign(window, { __spoken: spoken, __speech: state });
    class FakeUtterance {
      constructor(public text: string) {}
    }
    Object.assign(window, { SpeechSynthesisUtterance: FakeUtterance });
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        get speaking() { return state.speaking; },
        get paused() { return state.paused; },
        getVoices: () => [{ lang: "fr-FR", name: "Fausse voix" }],
        speak: (utterance: (typeof spoken)[number]) => {
          state.speaking = true;
          spoken.push(utterance);
        },
        cancel: () => {
          state.cancelled += 1;
          state.speaking = false;
        },
        pause: () => { state.paused = true; },
        resume: () => { state.paused = false; },
      },
    });
  });
}

test.describe("a word and what can't seek", () => {
  /** A word card open on the page, through the card overlay's own listener. */
  async function openWord(page: Page) {
    await page.route("**/api/ai/queue", (route) =>
      route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
    );
    await page.goto("/");
    await expect(async () => {
      await page.evaluate((id) => {
        const link = document.createElement("a");
        link.href = `/vocabulary?open=${id}`;
        document.body.append(link);
        link.click();
        link.remove();
      }, wordId);
      await expect(page.locator("dialog:modal").last()).toBeVisible({ timeout: 1000 });
    }).toPass();
    return page.locator("dialog:modal").last();
  }

  test("a word: its title and sentence in the popup, seek and speed on the real file", async ({ page }) => {
    await watchPlayer(page);
    await routeSound(page);
    const popup = await openWord(page);
    await popup.getByRole("button", { name: "Écouter la prononciation" }).first().click();
    await openPanel(page);
    await expect(panel(page).locator("[data-sound-title]")).toHaveText("Carte de mot");
    await expect(panel(page).locator("[data-sentence]")).toContainText("bouleverser");
    await expect(panel(page).locator("[data-seek-total]")).not.toContainText("≈");
    await panel(page).getByRole("button", { name: "Avancer de 10 secondes" }).click();
    await expect.poll(() => position(page)).toBeGreaterThanOrEqual(10);
    await panel(page).getByRole("button", { name: "0,75×" }).click();
    expect(await playingRate(page)).toBe(0.75);
    await expect(panel(page).locator("[data-sound-reason]")).toHaveCount(0);
  });

  test("the browser's voice takes over when a file can't play, and says why it can't seek or change speed", async ({ page }) => {
    await fakeBrowserVoice(page);
    await page.route("**/api/vocabulary/audio**", (route) =>
      route.fulfill({ contentType: "audio/wav", body: Buffer.from("not a sound file") }),
    );
    const popup = await openWord(page);
    await popup.getByRole("button", { name: "Écouter la prononciation" }).first().click();
    await openPanel(page);
    await expect(panel(page).locator("[data-sound-reason]")).toHaveText(
      "Une fois lancée, la voix du navigateur ne peut ni se déplacer dans la lecture ni changer de vitesse.",
    );
    await expect(panel(page), "it names the voice that's really speaking").toContainText("Voix du navigateur");
    await expect(panel(page)).not.toContainText("Denise");
    // A short word gives a length, not "0:00".
    await expect(panel(page).locator("[data-seek-total]")).not.toContainText("0:00");
    await expect(panel(page).getByRole("button", { name: /Arrêter/ }), "stop stays in the panel's view above a popup").toBeInViewport({ ratio: 1 });
    await expect(bar(page)).toBeDisabled();
    for (const name of ["Reculer de 10 secondes", "Avancer de 10 secondes"]) {
      const button = panel(page).getByRole("button", { name });
      await expect(button).toHaveAttribute("aria-disabled", "true");
      await button.hover();
      await expect(page.getByRole("tooltip", { name: /voix du navigateur/ })).toBeVisible();
      await button.click({ force: true });
      await expect(pill(page)).toBeVisible();
    }
    for (const chip of await panel(page).getByRole("group", { name: "Vitesse de lecture" }).getByRole("button").all())
      await expect(chip).toBeDisabled();
    // It can still pause and stop, which it really can do.
    await panel(page).getByRole("button", { name: "Mettre en pause la lecture audio" }).click();
    await expect(panel(page)).toContainText("Lecture en pause");
    expect(await page.evaluate(() => (window as unknown as { __speech: { paused: boolean } }).__speech.paused)).toBe(true);
    await panel(page).getByRole("button", { name: "Reprendre la lecture audio" }).click();
    await expect(panel(page)).toContainText("Lecture en cours");
    await panel(page).getByRole("button", { name: /Arrêter/ }).click();
    await expect(pill(page)).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __speech: { cancelled: number } }).__speech.cancelled)).toBeGreaterThan(1);
  });

  const shotsFolder = process.env.FRENCHPREP_U7_SHOTS_DIR;
  for (const [width, height] of [[1440, 900], [390, 844]] as const)
    for (const theme of ["light", "dark"] as const)
      test(`shot: the browser's voice, ${width} px, ${theme}`, async ({ page }) => {
        test.skip(!shotsFolder, "Only when FRENCHPREP_U7_SHOTS_DIR names a folder.");
        await page.setViewportSize({ width, height });
        await page.addInitScript((value) => {
          localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
        }, theme);
        await page.emulateMedia({ colorScheme: theme });
        await fakeBrowserVoice(page);
        await page.route("**/api/vocabulary/audio**", (route) =>
          route.fulfill({ contentType: "audio/wav", body: Buffer.from("not a sound file") }),
        );
        const popup = await openWord(page);
        await popup.getByRole("button", { name: "Écouter la prononciation" }).first().click();
        await openPanel(page);
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${shotsFolder}/4-browser-voice-${width}-${theme}.png` });
      });

  test("recording and analysis keep their own modes, with no bar or speed", async ({ page }) => {
    await page.goto("/");
    const say = (detail: object) =>
      page.evaluate((payload) => window.dispatchEvent(new CustomEvent("frenchprep_recording_state_changed", { detail: payload })), detail);
    await expect(async () => {
      await say({ recording: true });
      await expect(pill(page)).toBeVisible({ timeout: 800 });
    }).toPass();
    await expect(pill(page)).toContainText("Écoute vocale active");
    await expect(pill(page).getByRole("button", { name: "Terminer" })).toBeVisible();
    await expect(pill(page).getByRole("slider")).toHaveCount(0);
    await say({ analyzing: true });
    await expect(pill(page)).toContainText("Analyse vocale en cours");
    await expect(pill(page).getByRole("button", { name: "Annuler" })).toBeVisible();
    await expect(pill(page).getByRole("slider")).toHaveCount(0);
    await say({});
    await expect(pill(page)).toHaveCount(0);
  });
});

const shotsDir = process.env.FRENCHPREP_U7_SHOTS_DIR;
test.describe("review shots", () => {
  test.skip(!shotsDir, "Only when FRENCHPREP_U7_SHOTS_DIR names a folder.");
  for (const [width, height] of [[1440, 900], [390, 844]] as const)
    for (const theme of ["light", "dark"] as const)
      test(`${width} px, ${theme}`, async ({ page }) => {
        test.setTimeout(120000);
        const shot = (name: string) => page.screenshot({ path: `${shotsDir}/${name}-${width}-${theme}.png` });
        await page.setViewportSize({ width, height });
        await page.addInitScript((value) => {
          localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
        }, theme);
        await page.emulateMedia({ colorScheme: theme });
        await startArticle(page);
        await page.waitForTimeout(800);
        await shot("1-card");
        await openPanel(page);
        await page.waitForTimeout(500);
        await shot("2-panel-long-article");
        await panel(page).getByRole("button", { name: "Mettre en pause la lecture audio" }).click();
        await panel(page).getByRole("button", { name: "1,25×" }).click();
        await page.waitForTimeout(300);
        await shot("3-panel-paused-speed");
      });
});
