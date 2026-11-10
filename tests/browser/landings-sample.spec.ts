import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";
import { clearLandings, seedLandings } from "./landings-fixture";

/**
 * Chunk 12.2, the enriched A sample at /design/samples/landings: it renders cleanly for all three
 * competences, light and dark, at 1440 and 390; its text (the hero's above all) reads at 4.5 or more
 * over each competence's wash; nothing moves while idle; reduced motion and the plain look are
 * finished; thin data still gives a full hero. FRENCHPREP_LANDINGS_SAMPLE_DIR=<folder> saves shots.
 */
const shots = process.env.FRENCHPREP_LANDINGS_SAMPLE_DIR;
const SCOPE = ['[data-page="landings-sample"]'];
const skills = [
  ["listening", "Écoute"],
  ["reading", "Lecture"],
  ["writing", "Écriture"],
] as const;

async function open(
  page: Page,
  theme: "light" | "dark",
  width: number,
  { height = width > 500 ? 1000 : 844, look }: { height?: number; look?: "drawn" } = {},
) {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width, height });
  await page.addInitScript(
    ({ theme, look }) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      if (look) localStorage.setItem("frenchprep:mark-look", look);
    },
    { theme, look },
  );
  const response = await page.goto("/design/samples/landings");
  expect(response?.status()).toBe(200);
  await expect(page.locator(SCOPE[0])).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher], nextjs-portal { display: none !important; }" });
  return errors;
}

async function choose(page: Page, skill: string) {
  await page.getByRole("tablist", { name: "Compétence" }).getByRole("tab", { name: skill }).click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1600);
}

const noSideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** Animations still running inside the sample, by what they animate. */
const running = (page: Page, within = SCOPE[0]) =>
  page.evaluate((within) => {
    const root = document.querySelector(within);
    return document
      .getAnimations()
      .filter((a) => a.playState === "running")
      .map((a) => (a as CSSAnimation).effect as KeyframeEffect)
      .filter((effect) => effect?.target && root?.contains(effect.target as Node))
      .map((effect) => `${(effect.target as Element).tagName} ${(effect.target as Element).getAttribute("class") ?? ""}`);
  }, within);

// The library rows (lessons, quiz attempts, writing) are shared tables: leave none for later specs,
// such as « Mes progrès », which counts quiz attempts.
test.afterAll(async () => {
  await clearLandings();
});

test.describe("with a full library", () => {
  test.beforeEach(async () => {
    await seedLandings("many");
  });

  for (const theme of ["light", "dark"] as const)
    for (const width of [1440, 390])
      test(`renders ${theme} ${width}: three skills and the empty library, no console errors, no sideways scroll`, async ({ page }) => {
        const errors = await open(page, theme, width);
        for (const [id, name] of skills) {
          await choose(page, name);
          await expect(page.locator(SCOPE[0])).toHaveAttribute("data-skill", id);
          await expect(page.locator(".page-wash")).toHaveAttribute("data-skill", id);
          await expect(page.locator(`svg[data-skill="${id}"]`)).toBeVisible();
          await expect(page.getByText("Échantillon A · Reprendre d’abord, version enrichie")).toBeVisible();
          expect(await noSideways(page), id).toBe(true);
          if (shots) await page.screenshot({ path: path.join(shots, `${id}-${theme}-${width}.png`), fullPage: true });
        }
        await page.getByRole("button", { name: "Bibliothèque vide" }).click();
        for (const [id, name] of skills) {
          await choose(page, name);
          expect(await noSideways(page)).toBe(true);
          if (shots) await page.screenshot({ path: path.join(shots, `${id}-empty-${theme}-${width}.png`), fullPage: true });
        }
        expect(errors).toEqual([]);
      });

  for (const theme of ["light", "dark"] as const)
    for (const width of [1440, 390])
      test(`reads at 4.5 over each wash, hero included, ${theme} ${width}`, async ({ page }) => {
        await open(page, theme, width, { height: width > 500 ? 1900 : 2600 });
        const low: string[] = [];
        for (const [id, name] of skills) {
          await choose(page, name);
          // One pass: the measure switches animations off for its shot and back on after, which
          // replays the rows' arrival, so a second pass straight after would read rows mid-fade.
          const readings = await measureTextContrast(page, SCOPE);
          const title = { listening: "Compréhension orale", reading: "Compréhension écrite", writing: "Expression écrite" }[id];
          expect(readings.map((r) => r.text), `${id}: the hero is measured`).toContain(title);
          for (const reading of readings)
            if (reading.ratio < reading.needs) low.push(`${id}: « ${reading.text} » ${reading.ratio}`);
        }
        expect(low).toEqual([]);
      });

  for (const theme of ["light", "dark"] as const)
    test(`follows the design language, ${theme}`, async ({ page }) => {
      await open(page, theme, 1440);
      await expectConformance(page, SCOPE, [
        ...skills.map(([id, name]) => ({ name: id, open: (p: Page) => choose(p, name) })),
        {
          name: "listening, a filter open",
          open: async (p) => {
            await choose(p, "Écoute");
            await p.getByRole("button", { name: "Filtrer : Niveau" }).click();
          },
          close: (p) => p.keyboard.press("Escape"),
        },
        {
          name: "writing, Faites",
          open: async (p) => {
            await choose(p, "Écriture");
            await p.getByRole("tab", { name: /Faites/ }).click();
          },
        },
      ]);
    });

  test("the draft leads, rings say where each item stands, the library filters and glides", async ({ page }) => {
    await open(page, "light", 1440);
    await choose(page, "Écriture");
    const hero = page.getByRole("region", { name: "Expression écrite" });
    await expect(hero.getByText("Reprendre où vous en étiez")).toBeVisible();
    await expect(hero.getByRole("heading", { name: "Inviter un ami à un événement" })).toBeVisible();
    await expect(hero.getByText("Brouillon · 10 sur 60 mots")).toBeVisible();
    await expect(hero.getByRole("link", { name: "Continuer" })).toHaveAttribute("href", /\/writing\?prompt=/);
    const library = page.getByRole("region", { name: "Bibliothèque" });
    await library.getByRole("tab", { name: /Faites/ }).click();
    await expect(library.getByText("2 corrections")).toBeVisible();
    await library.getByRole("tab", { name: /Tout/ }).click();
    await library.getByLabel("Rechercher dans la bibliothèque").fill("télétravail");
    await expect(library.locator("li")).toHaveCount(1);
    // Listening: a quiz done shows its score in a ring, a lesson being prepared says so.
    await choose(page, "Écoute");
    const rows = page.getByRole("region", { name: "Bibliothèque" });
    await rows.getByRole("tab", { name: /Tout/ }).click();
    await rows.getByRole("button", { name: /Tout afficher/ }).click();
    await expect(rows.getByText("En préparation")).toBeVisible();
    await expect(rows.getByRole("link", { name: /changer de métier/ }).getByText(/^\d+\/10/)).toBeVisible();
    // Sorting moves the rows: they glide (an animation on the rows), then rest.
    await rows.getByRole("button", { name: "Filtrer : Tri" }).click();
    await page.getByRole("radio", { name: "A–Z" }).click();
    await expect.poll(() => running(page, '[aria-label="Bibliothèque"] ul')).not.toEqual([]);
    await expect.poll(() => running(page), { timeout: 5000 }).toEqual([]);
    // A way in opens the real creator.
    await page.getByRole("region", { name: "Commencer autre chose" }).getByRole("button", { name: /Un fichier audio/ }).click();
    await expect(page.getByText("Créer une séance d’écoute")).toBeVisible();
  });

  test("nothing moves while idle; hovering the main action draws the emblem once more", async ({ page }) => {
    await open(page, "light", 1440);
    for (const [, name] of skills) {
      await choose(page, name);
      await page.waitForTimeout(1500);
      expect(await running(page), name).toEqual([]);
    }
    await page.getByRole("link", { name: "Continuer" }).hover();
    await expect.poll(() => running(page, "svg[data-skill]")).not.toEqual([]);
    await expect.poll(() => running(page), { timeout: 5000 }).toEqual([]);
  });

  test("reduced motion: everything is already in place", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "light", 1440);
    for (const [id, name] of skills) {
      await choose(page, name);
      // The emblem's own moments are off; shared ones (motion-grow) are cut to a short step. Either
      // way, nothing is running and every part is at rest, fully drawn.
      expect(await running(page), id).toEqual([]);
      const parts = await page.locator(`svg[data-skill="${id}"] rect, svg[data-skill="${id}"] path`).evaluateAll((els) =>
        els.map((el) => ({
          name: getComputedStyle(el).animationName,
          transform: getComputedStyle(el).transform,
          offset: getComputedStyle(el).strokeDashoffset,
        })),
      );
      expect(parts.length).toBeGreaterThan(0);
      for (const part of parts) {
        expect(["motion-rise", "motion-draw"]).not.toContain(part.name);
        expect(["none", "matrix(1, 0, 0, 1, 0, 0)"]).toContain(part.transform);
        expect(["0", "0px"]).toContain(part.offset);
      }
    }
  });

  test("the writing emblem writes « Bonjour » from the language set, the pen resting at its end", async ({ page }) => {
    await open(page, "light", 1440);
    await choose(page, "Écriture");
    await expect(page.locator('svg[data-skill="writing"] [data-word]')).toHaveAttribute("data-word", "Bonjour");
    // A set with no path of its own falls back to the French word, never to nothing.
    await page.evaluate(() => (document.documentElement.dataset.flagSet = "german"));
    await choose(page, "Lecture");
    await choose(page, "Écriture");
    await expect(page.locator('svg[data-skill="writing"] [data-word]')).toHaveAttribute("data-word", "Bonjour");
    const [pen, end] = await page.evaluate(() => {
      const svg = document.querySelector('svg[data-skill="writing"]') as SVGSVGElement;
      const word = svg.querySelector("path") as SVGPathElement;
      const dot = svg.querySelector("circle.motion-pen")!.getBoundingClientRect();
      const last = word.getPointAtLength(word.getTotalLength());
      const point = new DOMPoint(last.x, last.y).matrixTransform(word.getScreenCTM()!);
      return [[dot.x + dot.width / 2, dot.y + dot.height / 2], [point.x, point.y]];
    });
    expect(Math.abs(pen[0] - end[0])).toBeLessThan(2);
    expect(Math.abs(pen[1] - end[1])).toBeLessThan(2);
  });

  test("the plain look draws the emblem in the page's ink", async ({ page }) => {
    await open(page, "dark", 1440, { look: "drawn" });
    await expect(page.locator('svg[data-skill="listening"]')).toHaveAttribute("data-look", "plain");
    // The strong bars take the colour a probe painted with --ink-muted gets, not the competence's.
    const [fill, ink, skill] = await page.evaluate(() => {
      const svg = document.querySelector('svg[data-skill="listening"]')!;
      const probe = (value: string) => {
        const span = document.createElement("span");
        span.style.color = value;
        svg.parentElement!.append(span);
        const colour = getComputedStyle(span).color;
        span.remove();
        return colour;
      };
      return [getComputedStyle(svg.querySelector("rect:nth-child(2)")!).fill, probe("var(--ink-muted)"), probe("var(--skill-listening)")];
    });
    expect(fill).toBe(ink);
    expect(fill).not.toBe(skill);
  });
});

test("thin data, as on the review copy: one listening lesson, done; the hero is still whole", async ({ page }) => {
  await clearLandings();
  const lesson = await db.lesson.create({
    data: { title: "Journal en français facile", sourceType: "rfi", primarySkill: "listening", rawText: "Un texte.", analysisStatus: "ready" },
  });
  await db.quizAttempt.create({ data: { lessonId: lesson.id, answersJson: "{}", score: 8, total: 10 } });
  for (const theme of ["light", "dark"] as const) {
    await open(page, theme, 1440);
    const hero = page.getByRole("region", { name: "Compréhension orale" });
    await expect(hero.getByText("Tout est fait")).toBeVisible();
    await expect(hero.getByRole("button", { name: "Créer une séance" })).toBeVisible();
    await expect(hero.locator("svg[data-skill]")).toBeVisible();
    // Nothing left to do: the library opens on « Tout », not on an empty tab.
    await expect(page.getByRole("region", { name: "Bibliothèque" }).getByRole("tab", { name: /Tout/ })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("8/10")).toBeVisible();
    await page.waitForTimeout(1600);
    if (shots) await page.screenshot({ path: path.join(shots, `thin-listening-${theme}-1440.png`), fullPage: true });
  }
});
