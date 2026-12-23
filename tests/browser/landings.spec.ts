// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { expectConformance, type ConformanceState } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";
import { clearLandings, seedLandings } from "./landings-fixture";

/**
 * The skill landings (12.2): listening, reading and writing on the shared SkillLanding. Every state
 * on the design language, light and dark; text at 4.5 or more over each competence's wash; widths
 * 1440, 1024, 768 and 390; the keyboard; and every feature the old pages had. FRENCHPREP_LANDINGS_SHOTS
 * =<folder> also saves shots.
 */
const shots = process.env.FRENCHPREP_LANDINGS_SHOTS;
const SCOPE = ['[data-page="skill-landing"]'];
const skills = [
  { id: "listening", path: "/listening", title: "Compréhension orale", create: "Créer une séance", creator: "Créer une séance d’écoute" },
  { id: "reading", path: "/reading", title: "Compréhension écrite", create: "Créer une lecture", creator: "Créer une lecture" },
  { id: "writing", path: "/writing", title: "Expression écrite", create: "Créer un exercice", creator: "Créer un exercice" },
] as const;

async function open(page: Page, url: string, theme: "light" | "dark" = "light", width = 1440, height = width > 500 ? 1000 : 844) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.setViewportSize({ width, height });
  await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" })), theme);
  const response = await page.goto(url);
  expect(response?.status()).toBe(200);
  await expect(page.locator(SCOPE[0])).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher], nextjs-portal { display: none !important; }" });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1600);
  return errors;
}

const library = (page: Page) => page.getByRole("region", { name: "Bibliothèque" });
const rows = (page: Page) => library(page).locator("ul > li");
const rowTitles = (page: Page) => rows(page).locator("a span[class*=name]").allTextContents();
/** Chooses in one filter's popover, then waits for it to close, so the next one opens cleanly. */
async function pick(page: Page, filter: string, choice: string) {
  await library(page).getByRole("button", { name: `Filtrer : ${filter}` }).click();
  await page.getByRole("radio", { name: choice }).click();
  await expect(page.getByRole("radio")).toHaveCount(0);
}

test.afterAll(async () => {
  await clearLandings();
});

test.describe("a full library", () => {
  test.beforeEach(async () => {
    await seedLandings("many");
  });

  for (const skill of skills)
    for (const theme of ["light", "dark"] as const)
      test(`${skill.id} ${theme}: every state follows the design language, with no console errors`, async ({ page }) => {
        const errors = await open(page, skill.path, theme);
        const states: ConformanceState[] = [
          { name: "at rest" },
          { name: "Faites", open: (p) => library(p).getByRole("tab", { name: /Faites/ }).click() },
          {
            name: "Tout, the whole library",
            open: async (p) => {
              await library(p).getByRole("tab", { name: /Tout/ }).click();
              const more = library(p).getByRole("button", { name: /Tout afficher/ });
              if (await more.count()) await more.click();
            },
          },
          {
            name: "a filter open",
            open: (p) => library(p).getByRole("button", { name: "Filtrer : Niveau" }).click(),
            close: (p) => p.keyboard.press("Escape"),
          },
          {
            name: "the format filter open",
            open: (p) => library(p).getByRole("button", { name: "Filtrer : Format" }).click(),
            close: (p) => p.keyboard.press("Escape"),
          },
          {
            name: "a search with no result",
            open: (p) => library(p).getByLabel("Rechercher dans la bibliothèque").fill("zzzz"),
            close: (p) => library(p).getByRole("button", { name: "Effacer les filtres" }).click(),
          },
          { name: "a row hovered", open: (p) => rows(p).first().locator("a").hover() },
          { name: "a tile hovered", open: (p) => p.getByRole("region", { name: "Commencer autre chose" }).getByRole("button").first().hover() },
        ];
        await expectConformance(page, SCOPE, states);
        if (shots) await page.screenshot({ path: path.join(shots, `${skill.id}-${theme}-1440.png`), fullPage: true });
        expect(errors).toEqual([]);
      });

  for (const theme of ["light", "dark"] as const)
    for (const width of [1440, 390])
      test(`contrast at 4.5 over each wash, hero and library, ${theme} ${width}`, async ({ page }) => {
        const low: string[] = [];
        for (const skill of skills) {
          await open(page, skill.path, theme, width, width > 500 ? 1900 : 2800);
          await library(page).getByRole("tab", { name: /Tout/ }).click();
          await page.waitForTimeout(900);
          // One pass: the measure turns animation off for its shot and on after, which replays arrivals.
          const readings = await measureTextContrast(page, SCOPE);
          expect(readings.map((r) => r.text), skill.id).toContain(skill.title);
          for (const reading of readings)
            if (reading.ratio < reading.needs) low.push(`${skill.id}: « ${reading.text} » ${reading.ratio}`);
        }
        expect(low).toEqual([]);
      });

  for (const width of [1440, 1024, 768, 390])
    test(`${width}: no sideways scroll, the title clears the circle, nothing under the bottom row`, async ({ page }) => {
      for (const skill of skills) {
        await open(page, skill.path, "light", width, 900);
        const seen = await page.evaluate(async () => {
          const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const circle = document.querySelector("[data-menu-circle]");
          const c = circle && (circle as HTMLElement).offsetParent ? circle.getBoundingClientRect() : null;
          const h1 = document.querySelector('[data-page="skill-landing"] h1')!.getBoundingClientRect();
          const underCircle = !!c && h1.left < c.right && c.left < h1.right && h1.top < c.bottom && c.top < h1.bottom;
          const controls = () => [...document.querySelectorAll('[data-page="skill-landing"] a[href], [data-page="skill-landing"] button')];
          const under = (shelf: DOMRect) =>
            controls()
              .filter((el) => {
                const b = el.getBoundingClientRect();
                return b.width && b.left < shelf.right && shelf.left < b.right && b.top < shelf.bottom && shelf.top < b.bottom;
              })
              .map((el) => el.textContent?.trim().slice(0, 30));
          // From 768 down the shelf is a strip at the top: nothing may start under it. Wider, it is a
          // row at the bottom: at the end of the page nothing may sit under it.
          const strip = document.querySelector("[data-shelf-capsule]")?.getBoundingClientRect();
          const underStrip = strip && strip.top < innerHeight / 2 ? under(strip) : [];
          window.scrollTo(0, document.documentElement.scrollHeight);
          await new Promise((resolve) => setTimeout(resolve, 200));
          const shelf = document.querySelector("[data-shelf-capsule]")?.getBoundingClientRect();
          const underRow = shelf && shelf.top > innerHeight / 2 ? under(shelf) : [];
          return { wide, underCircle, underRow: [...underStrip, ...underRow] };
        });
        expect(seen.wide, `${skill.id} sideways scroll`).toBeLessThanOrEqual(0);
        expect(seen.underCircle, `${skill.id} title under the circle`).toBe(false);
        expect(seen.underRow, `${skill.id} controls under the row`).toEqual([]);
        if (shots) await page.screenshot({ path: path.join(shots, `${skill.id}-light-${width}.png`), fullPage: true });
      }
    });

  test("1440, full menu: the page starts after the menu", async ({ page }) => {
    for (const skill of skills) {
      await open(page, skill.path);
      const menu = (await page.locator("#app-sidebar").boundingBox())!;
      const title = (await page.getByRole("heading", { level: 1, name: skill.title }).boundingBox())!;
      expect(title.x, skill.id).toBeGreaterThan(menu.x + menu.width);
    }
  });

  test("the keyboard reaches the main action, the ways in and every row, and Enter opens a row", async ({ page }) => {
    await open(page, "/listening");
    const reached = new Set<string>();
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Tab");
      const name = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        return el?.closest('[data-page="skill-landing"]') ? (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 40) : "";
      });
      if (name) reached.add(name);
    }
    const names = [...reached].join(" | ");
    expect(names).toContain("Commencer");
    expect(names).toContain("Un fichier audio");
    expect(names).toContain("Journal en français facile");
    const row = rows(page).first().locator("a");
    await row.focus();
    const href = await row.getAttribute("href");
    await page.keyboard.press("Enter");
    await page.waitForURL((url) => href!.startsWith(url.pathname));
  });

  test("what leads: the draft on writing, the newest not done on listening, and where each row stands", async ({ page }) => {
    await open(page, "/writing");
    const hero = page.getByRole("region", { name: "Expression écrite" });
    await expect(hero.getByText("Reprendre où vous en étiez")).toBeVisible();
    await expect(hero.getByRole("heading", { name: "Inviter un ami à un événement" })).toBeVisible();
    await expect(hero.getByText("Brouillon · 10 sur 60 mots")).toBeVisible();
    await expect(hero.getByRole("link", { name: "Continuer" })).toHaveAttribute("href", /\/writing\?prompt=/);
    await library(page).getByRole("tab", { name: /Faites/ }).click();
    await expect(library(page).getByText("2 corrections")).toBeVisible();

    await open(page, "/listening");
    const listening = page.getByRole("region", { name: "Compréhension orale" });
    await expect(listening.getByText("Ensuite")).toBeVisible();
    await expect(listening.getByRole("heading", { name: "Journal en français facile : la rentrée des classes" })).toBeVisible();
    await library(page).getByRole("tab", { name: /Faites/ }).click();
    await expect(library(page).getByRole("link", { name: /changer de métier/ }).getByText(/^\d+\/10/)).toBeVisible();
  });

  test("search (with its synonyms), every filter (« Étendue » now inside Format), sort, clear and the count work as before", async ({ page }) => {
    await open(page, "/writing");
    await library(page).getByRole("tab", { name: /Tout/ }).click();
    const search = library(page).getByLabel("Rechercher dans la bibliothèque");
    // « task 2 » reads as « Tâche 2 », with the old library's search unchanged (it matches each word,
    // so « Tâche 1 · 60–120 mots » counts too); « courriel » finds only the email.
    await search.fill("task 2");
    const found = await rowTitles(page);
    expect(found).toContain("Raconter une expérience de bénévolat");
    expect(found).not.toContain("Courriel à un collègue");
    await expect(library(page).getByText(`${found.length} résultat${found.length === 1 ? "" : "s"}`)).toBeVisible();
    await search.fill("courriel");
    expect(await rowTitles(page)).toEqual(["Courriel à un collègue"]);
    await expect(library(page).getByText("1 résultat")).toBeVisible();
    await search.fill("");
    for (const [filter, choice] of [["Examen", "TEF Canada"], ["Tâche", "Section B"], ["Niveau", "B2"]] as const)
      await pick(page, filter, choice);
    expect(await rowTitles(page)).toEqual(["Lettre au journal : les transports"]);
    await library(page).getByRole("button", { name: "Effacer les filtres" }).click();
    await pick(page, "Format", "Format examen");
    expect(await rowTitles(page)).toEqual(["TCF Canada · examen complet"]);
    await library(page).getByRole("button", { name: "Effacer les filtres" }).click();

    await open(page, "/listening");
    await library(page).getByRole("tab", { name: /Tout/ }).click();
    await pick(page, "Format", "Séries et extraits");
    expect(await rowTitles(page)).toEqual(["TEF Canada · série d’entraînement"]);
    await library(page).getByRole("button", { name: "Effacer les filtres" }).click();
    await pick(page, "Tri", "A–Z");
    const sorted = await rowTitles(page);
    expect(sorted).toEqual([...sorted].sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base", numeric: true })));
    await pick(page, "Tri", "Plus anciens");
    expect((await rowTitles(page))[0]).not.toBe(sorted[0]);
  });

  test("each filter's pill says what it filters with its own icon, never the generic glyph", async ({ page }) => {
    for (const skill of skills) {
      await open(page, skill.path);
      const pills = library(page).getByRole("button", { name: /^Filtrer : / });
      expect(await pills.count(), skill.id).toBeGreaterThanOrEqual(3);
      const icons = await pills.evaluateAll((els) => els.map((el) => [...(el.querySelector("svg")?.classList ?? [])].join(" ")));
      for (const icon of icons) {
        expect(icon, skill.id).toMatch(/lucide-/);
        expect(icon, skill.id).not.toContain("lucide-list-filter");
      }
    }
  });

  test("each level option shows its badge beside its CECRL name; « Niveaux variés » none", async ({ page }) => {
    await open(page, "/listening", "light", 1440, 1500);
    await library(page).getByRole("button", { name: "Filtrer : Niveau" }).click();
    const b1 = page.getByRole("radio", { name: "B1 Seuil" });
    await expect(b1).toBeVisible();
    await expect(b1.locator("[class*=Badge-module__][class*=__badge]")).toHaveText("B1");
    const varied = page.getByRole("radio", { name: "Niveaux variés" });
    await expect(varied).toBeVisible();
    await expect(varied.locator("[class*=Badge-module__][class*=__badge]")).toHaveCount(0);
    await b1.click();
    await expect(library(page).getByRole("button", { name: "Filtrer : Niveau" })).toContainText("Seuil");
  });

  test("the « j » of « Bonjour » keeps its dot at the emblem's own size, desktop and phone", async ({ page }) => {
    for (const width of [1440, 390]) {
      await open(page, "/writing", "light", width);
      const dot = await page.locator('svg[data-skill="writing"] circle.motion-mark').boundingBox();
      expect(dot, `${width}`).not.toBeNull();
      expect(dot!.width, `${width}`).toBeGreaterThanOrEqual(4);
    }
  });

  test("a stopped preparation says so and can be resumed; a partly ready lesson too; an empty one stays hidden", async ({ page }) => {
    let sent: Record<string, unknown> | undefined;
    await page.route("**/api/lessons/*/build", async (route) => {
      sent = route.request().postDataJSON();
      await route.fulfill({ json: { lessonId: "x", building: true, hasText: true, lessonStatus: "pending", stages: [], message: null, version: "1" } });
    });
    await open(page, "/listening");
    await library(page).getByRole("tab", { name: /Tout/ }).click();
    const stopped = rows(page).filter({ hasText: "Podcast : les métiers de demain" });
    await expect(stopped.getByText("Préparation arrêtée")).toBeVisible();
    await stopped.getByRole("button", { name: "Reprendre la préparation" }).click();
    await expect.poll(() => sent?.action).toBe("retry");
    // It isn't offered as the next thing to do.
    await expect(page.getByRole("region", { name: "Compréhension orale" }).getByText("Podcast")).toHaveCount(0);

    await open(page, "/reading");
    await library(page).getByRole("tab", { name: /Tout/ }).click();
    const more = library(page).getByRole("button", { name: /Tout afficher/ });
    if (await more.count()) await more.click();
    const partial = rows(page).filter({ hasText: "Article : la ville à vélo" });
    await expect(partial.getByText("Prête en partie")).toBeVisible();
    await expect(partial.getByRole("button", { name: "Reprendre la préparation" })).toBeVisible();
    await expect(library(page).getByText("Brouillon vide")).toHaveCount(0);
  });

  test("each landing's create button and ways in open the creator for its skill", async ({ page }) => {
    for (const skill of skills) {
      await open(page, skill.path);
      await page.getByRole("region", { name: skill.title }).getByRole("button", { name: skill.create }).click();
      await expect(page.getByText(skill.creator, { exact: true }).first()).toBeVisible();
      await open(page, skill.path);
      await page.getByRole("region", { name: "Commencer autre chose" }).getByRole("button").nth(1).click();
      await expect(page.getByText(skill.creator, { exact: true }).first()).toBeVisible();
    }
  });

  test("writing keeps its exercise page (?prompt=) and its per-lesson view (?lesson=)", async ({ page }) => {
    const prompt = await db.writingPrompt.findFirstOrThrow({ where: { title: "Inviter un ami à un événement" } });
    await open(page, "/writing");
    await page.getByRole("region", { name: "Expression écrite" }).getByRole("link", { name: "Continuer" }).click();
    await page.waitForURL(/prompt=/);
    await expect(page.locator(SCOPE[0])).toHaveCount(0);
    await expect(page.getByText("Inviter un ami à un événement").first()).toBeVisible();

    const lesson = await db.lesson.findFirstOrThrow({ where: { primarySkill: "reading" } });
    await db.writingPrompt.update({ where: { id: prompt.id }, data: { lessonId: lesson.id } });
    await open(page, `/writing?lesson=${lesson.id}`);
    await expect(page.getByText(`Exercices de « ${lesson.title} »`)).toBeVisible();
    await library(page).getByRole("tab", { name: /Tout/ }).click();
    // Only that lesson's exercise, plus the exam sets, which were always listed.
    expect((await rowTitles(page)).filter((title) => !title.startsWith("TCF"))).toEqual(["Inviter un ami à un événement"]);
  });

  test("nothing moves while idle, and reduced motion is already in place", async ({ page }) => {
    await open(page, "/reading");
    await page.waitForTimeout(1500);
    const running = () =>
      page.evaluate(() =>
        document
          .getAnimations()
          // The page's colours drift all the time, on purpose.
          .filter((a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity)
          .map((a) => ((a as CSSAnimation).effect as KeyframeEffect)?.target as Element | null)
          .filter((el) => el && document.querySelector('[data-page="skill-landing"]')!.contains(el)).length,
      );
    expect(await running()).toBe(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "/writing");
    expect(await running()).toBe(0);
    const offset = await page.locator('svg[data-skill="writing"] path').first().evaluate((el) => getComputedStyle(el).strokeDashoffset);
    expect(["0", "0px"]).toContain(offset);
  });
});

test.describe("little or nothing", () => {
  test("with no library at all, each landing invites a first one, with no library panel", async ({ page }) => {
    await seedLandings("none");
    for (const skill of skills) {
      await open(page, skill.path);
      const hero = page.getByRole("region", { name: skill.title });
      await expect(hero.getByText("Pour commencer")).toBeVisible();
      await expect(hero.getByRole("button", { name: skill.create })).toBeVisible();
      await expect(library(page)).toHaveCount(0);
      if (shots) await page.screenshot({ path: path.join(shots, `${skill.id}-empty.png`), fullPage: true });
    }
  });

  test("one listening lesson, done: « Tout est fait », and the library opens on « Tout »", async ({ page }) => {
    await clearLandings();
    const lesson = await db.lesson.create({
      data: { title: "Journal en français facile", sourceType: "rfi", primarySkill: "listening", rawText: "Un texte.", analysisStatus: "ready" },
    });
    await db.quizAttempt.create({ data: { lessonId: lesson.id, answersJson: "{}", score: 8, total: 10 } });
    await open(page, "/listening");
    await expect(page.getByRole("region", { name: "Compréhension orale" }).getByText("Tout est fait")).toBeVisible();
    await expect(library(page).getByRole("tab", { name: /Tout/ })).toHaveAttribute("aria-selected", "true");
    await expect(library(page).getByText("8/10")).toBeVisible();
  });
});
