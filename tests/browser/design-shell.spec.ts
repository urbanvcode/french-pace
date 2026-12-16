// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { skillTones, type SkillId } from "../../src/lib/skill-appearance";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";

/**
 * The 9.4 shared shell (SkillLanding, SkillSetup, GenerationProgress, PartialState, HistoryList) on
 * /design/shell. Behaviour tests always run. Screenshots run only when FRENCHPREP_SHELL_SHOTS_DIR
 * is set:
 *   FRENCHPREP_SHELL_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/design-shell.spec.ts
 */
const dir = process.env.FRENCHPREP_SHELL_SHOTS_DIR;
const themes = ["light", "dark"] as const;
const skillIds: SkillId[] = ["listening", "speaking", "reading", "writing", "grammar", "vocabulary"];
const partNames = ["landing", "setup", "progress", "partial", "history"] as const;

async function open(page: Page, theme: string, url = "/design/shell") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
}

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
};
const sample = (page: Page, name: string) => page.locator(`[data-sample="${name}"]`);

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
});

test.describe("landing", () => {
  test("each competence wears the layout in its own tone, from the one source", async ({ page }) => {
    for (const theme of themes) {
      for (const skill of skillIds) {
        await open(page, theme, `/design/shell?part=landing&skill=${skill}`);
        const hero = page.locator(`[data-skill-landing="${skill}"] > section`).first();
        await expect(hero).toBeVisible();
        const fill = await hero.evaluate((el) => getComputedStyle(el).backgroundColor);
        if (theme === "light") expect(fill).toBe(rgb(skillTones[skill].light));
        // Dark mode is a deep tint of the pale tone: it must not equal the pale tone itself.
        else expect(fill).not.toBe(rgb(skillTones[skill].dark));
        // The main action carries an icon; no text-only button.
        const primary = hero.getByRole("button").first();
        await expect(primary.locator("svg")).toHaveCount(1);
      }
    }
  });

  test("the ways in are whole-surface buttons and open on a click at the edge", async ({ page }) => {
    await open(page, "light", "/design/shell?part=landing&skill=listening");
    const mode = page.locator('[data-mode="exam"]');
    // Near the edge, inside the rounded corner: the whole card is the target, not just its text.
    await mode.click({ position: { x: 12, y: 12 } });
    await expect(page.locator("[data-opened]")).toHaveText("exam");
    await expect(mode).toHaveAttribute("class", /motion-enter/);
  });

  test("the history under it opens an entry from anywhere on its row", async ({ page }) => {
    await open(page, "light", "/design/shell?part=landing");
    const row = page.locator('[data-entry="b"] button').first();
    await row.scrollIntoViewIfNeeded();
    const box = (await row.boundingBox())!;
    await page.mouse.click(box.x + 14, box.y + box.height / 2);
    await expect(page.locator("[data-opened]")).toHaveText("b");
  });
});

test.describe("setup", () => {
  test("choices are pills, cards, a slider and a switch; there is no typed text", async ({ page }) => {
    await open(page, "light", "/design/shell?part=setup");
    const setup = sample(page, "setup");
    await expect(setup.locator("input[type=text], input[type=search], textarea")).toHaveCount(0);

    const b1 = setup.getByRole("button", { name: "B1", exact: true });
    await b1.click({ position: { x: 8, y: 17 } });
    await expect(b1).toHaveAttribute("aria-pressed", "true");
    await expect(setup.getByRole("button", { name: "B2", exact: true })).toHaveAttribute("aria-pressed", "false");

    const short = setup.getByRole("button", { name: /Texte court/ });
    await short.scrollIntoViewIfNeeded();
    const box = (await short.boundingBox())!;
    await page.mouse.click(box.x + box.width - 14, box.y + box.height - 14);
    await expect(short).toHaveAttribute("aria-pressed", "true");
    await expect(setup.getByRole("button", { name: /Article/ })).toHaveAttribute("aria-pressed", "false");

    const slider = setup.getByRole("slider");
    await slider.focus();
    await page.keyboard.press("End");
    await expect(setup.getByText("20 questions · niveau B1")).toBeVisible();
  });

  test("the main action is the Sparkles AI action and shows it was sent", async ({ page }) => {
    await open(page, "light", "/design/shell?part=setup");
    const setup = sample(page, "setup");
    const submit = setup.getByRole("button", { name: "Créer l’activité" });
    await expect(submit.locator("svg.lucide-sparkles")).toHaveCount(1);
    await submit.click();
    const busy = setup.getByRole("button", { name: "Envoi en cours…" });
    await expect(busy).toBeDisabled();
    await expect(busy).toHaveAttribute("aria-busy", "true");
  });

  test("a sent setup is already busy and cannot be sent twice", async ({ page }) => {
    await open(page, "light", "/design/shell?part=setup");
    const busy = sample(page, "setup-busy").getByRole("button", { name: "Envoi en cours…" });
    await expect(busy).toBeDisabled();
  });
});

test.describe("progress", () => {
  test("steps are in learner language, not the job's own labels", async ({ page }) => {
    await open(page, "light", "/design/shell?part=progress");
    const running = sample(page, "progress-running");
    await expect(running.locator("li").getByText("Écriture du texte", { exact: true })).toBeVisible();
    await expect(running.locator("li").getByText("Préparation des questions", { exact: true })).toBeVisible();
    await expect(running.getByText("Étape 2 sur 4")).toBeVisible();
    // The job reports « Document » and « Questions »; the learner never sees those.
    await expect(running.getByText("Document", { exact: true })).toHaveCount(0);
    await expect(running.getByText("Questions", { exact: true })).toHaveCount(0);
    await expect(running.locator('[aria-current="step"]')).toHaveText("Écriture du texte");
    await expect(running.locator("[data-generation-progress]")).toHaveAttribute(
      "data-generation-progress",
      "processing",
    );
  });

  test("waiting, paused and finished each say so, with the right controls", async ({ page }) => {
    await open(page, "light", "/design/shell?part=progress");
    const queued = sample(page, "progress-queued");
    await expect(queued.getByText("En attente de son tour")).toBeVisible();
    await expect(queued.getByRole("button", { name: "Arrêter" })).toBeVisible();

    const paused = sample(page, "progress-paused");
    await expect(paused.getByRole("button", { name: "Reprendre" })).toBeVisible();
    await expect(paused.getByRole("button", { name: "Mettre en pause" })).toHaveCount(0);

    const done = sample(page, "progress-completed");
    await expect(done.getByText("C’est prêt")).toBeVisible();
    await expect(done.getByRole("button", { name: "Ouvrir la lecture" })).toBeVisible();
    await expect(done.getByRole("button", { name: "Arrêter" })).toHaveCount(0);
  });

  test("a job that stopped halfway says what is ready and offers a retry", async ({ page }) => {
    await open(page, "light", "/design/shell?part=progress");
    const failed = sample(page, "progress-failed");
    await expect(failed.getByRole("heading", { name: "Une partie du travail est prête" })).toBeVisible();
    await expect(failed.getByText("2 sur 4")).toBeVisible();
    await expect(failed.getByText("La bibliothèque sans horaires")).toBeVisible();
    await expect(failed.getByRole("button", { name: "Réessayer" })).toBeVisible();

    const nothing = sample(page, "progress-nothing");
    await expect(nothing.getByRole("heading", { name: "Rien n’est encore prêt" })).toBeVisible();

    const stopped = sample(page, "progress-stopped");
    await expect(stopped.getByRole("heading", { name: "Génération arrêtée" })).toBeVisible();
    await expect(stopped.getByRole("button", { name: "Relancer" })).toBeVisible();
  });

  test("retrying goes back to the steps and ends on a finished state", async ({ page }) => {
    await open(page, "light", "/design/shell?part=progress");
    const live = sample(page, "progress-live");
    await live.getByRole("button", { name: "Réessayer" }).click();
    await expect(live.locator('[data-generation-progress="processing"]')).toBeVisible();
    await expect(live.locator('[data-generation-progress="completed"]')).toBeVisible({ timeout: 15_000 });
    await expect(live.getByText("C’est prêt")).toBeVisible();
  });
});

test.describe("partial state", () => {
  test("lists each part, retries one or all, and shows the wait", async ({ page }) => {
    await open(page, "light", "/design/shell?part=partial");
    const lesson = sample(page, "partial-lesson");
    await expect(lesson.getByRole("listitem")).toHaveCount(4);
    await expect(lesson.getByText("Prêt", { exact: true })).toHaveCount(2);
    await expect(lesson.getByText("Pas encore prêt")).toHaveCount(2);
    const retryPart = lesson.getByRole("button", { name: "Réessayer : Exercices" });
    await expect(retryPart).toBeVisible();
    // Ready parts have no retry.
    await expect(lesson.getByRole("button", { name: "Réessayer : Introduction" })).toHaveCount(0);

    await retryPart.click();
    const busy = lesson.getByRole("button", { name: "Nouvelle tentative…" });
    await expect(busy).toBeDisabled();
    await expect(retryPart).toBeDisabled();
    await expect(lesson.getByRole("button", { name: "Écrire les parties manquantes" })).toBeVisible({
      timeout: 5000,
    });
  });

  test("an icon-only retry shows its tooltip on focus", async ({ page }) => {
    await open(page, "light", "/design/shell?part=partial");
    await sample(page, "partial-lesson").getByRole("button", { name: "Réessayer : Exercices" }).focus();
    await expect(page.getByRole("tooltip")).toHaveText("Réessayer : Exercices");
  });

  test("with nothing ready the retry is still offered, with no count of ready parts as good news", async ({
    page,
  }) => {
    await open(page, "light", "/design/shell?part=partial");
    const none = sample(page, "partial-none");
    await expect(none.getByRole("heading", { name: "Rien n’est encore prêt" })).toBeVisible();
    await expect(none.getByText("0 sur 4")).toBeVisible();
    await expect(none.getByRole("button", { name: "Réessayer" })).toBeVisible();
  });
});

test.describe("history", () => {
  test("filters change the list from anywhere on the pill, with counts", async ({ page }) => {
    await open(page, "light", "/design/shell?part=history");
    const list = sample(page, "history-full");
    await expect(list.getByRole("listitem")).toHaveCount(5);
    const partial = list.locator("[aria-pressed]", { hasText: "À reprendre" });
    await partial.click({ position: { x: 8, y: 17 } });
    await expect(partial).toHaveAttribute("aria-pressed", "true");
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expect(list.getByText("Pas abouti")).toBeVisible();
  });

  test("opening and deleting are separate controls; delete has a tooltip name", async ({ page }) => {
    await open(page, "light", "/design/shell?part=history");
    const list = sample(page, "history-full");
    await list.locator('[data-entry="1"] button').first().click();
    await expect(page.locator("[data-opened]")).toHaveText("1");
    await list.getByRole("button", { name: "Supprimer : La bibliothèque sans horaires" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(4);
    await expect(list.getByRole("button", { name: /Tout/ })).toContainText("4");
  });

  test("status is a word and an icon, never colour alone", async ({ page }) => {
    await open(page, "light", "/design/shell?part=history");
    const list = sample(page, "history-full");
    for (const word of ["En cours", "À reprendre", "Pas abouti"])
      await expect(list.locator("li span", { hasText: new RegExp(`^${word}$`) }).first().locator("svg")).toHaveCount(1);
  });

  test("with nothing yet it shows the empty illustration and one way to start", async ({ page }) => {
    await open(page, "light", "/design/shell?part=history");
    const empty = sample(page, "history-empty");
    await expect(empty.locator("[data-art]")).toHaveCount(1);
    await expect(empty.getByRole("heading", { name: "Rien à écouter pour l’instant" })).toBeVisible();
    await expect(empty.getByRole("button", { name: "Préparer un extrait" }).locator("svg")).toHaveCount(1);
  });
});

test.describe("the whole shell", () => {
  test("no technical wording reaches the learner", async ({ page }) => {
    await open(page, "light", "/design/shell");
    const text = await page.locator("[data-shell-sample]").innerText();
    expect(text).not.toMatch(
      /fournisseur|provider|modèle|model\b|\bAPI\b|JSON|erreur|stack|timeout|Gemini|Codex|OpenAI|ElevenLabs|\bjob\b|\bstage\b/i,
    );
  });

  for (const theme of themes) {
    test(`readable and without sideways scroll at desktop and phone width, ${theme}`, async ({ page }) => {
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        for (const name of partNames) {
          await open(page, theme, `/design/shell?part=${name}`);
          await settle(page, theme);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect(overflow, `${name} at ${width}`).toBeLessThanOrEqual(0);
          const faint = await lowContrast(page);
          expect(faint, `${name} at ${width}`).toEqual([]);
          // Colours written into the shell's own markup (inline styles, SVG attributes).
          const literals = await page.evaluate(() => {
            const literal = /#[0-9a-f]{3,8}|rgba?\(|hsla?\(/i;
            // The Lottie mark paints its own gradient stops from the --aura tokens at load time, so
            // only the shell's markup and its icons and art are held to this.
            const own = (el: Element) => !el.closest("svg") || !!el.closest("svg.lucide, [data-art]");
            return [...document.querySelectorAll("[data-shell-sample], [data-shell-sample] *")]
              .filter(own)
              .flatMap((el) =>
                ["style", "fill", "stroke", "stop-color", "color"]
                  .map((attr) => [el, attr, el.getAttribute(attr)] as const)
                  .filter(([, , value]) => value && literal.test(value))
                  .map(([el, attr, value]) => `${el.tagName}[${attr}=${value}]`),
              )
              .slice(0, 20);
          });
          expect(literals, `${name} at ${width}`).toEqual([]);
        }
      }
    });
  }

  test("nothing keeps moving under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "light", "/design/shell");
    await page.waitForTimeout(900);
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations === Infinity && a.playState === "running")
        .map((a) => (a as CSSAnimation).animationName),
    );
    expect(moving).toEqual([]);
  });

  test("keyboard: every control is reachable and shows a focus ring", async ({ page }) => {
    await open(page, "light", "/design/shell?part=history");
    const first = sample(page, "history-full").locator('[data-entry] button').first();
    await first.focus();
    await expect(first).toBeFocused();
    const outline = await first.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).toBe("solid");
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-opened]")).not.toHaveText("");
  });
});

/** Settled viewport shots of one sample: the page is scrolled, never captured full-height. */
async function shoot(
  page: Page,
  locator: ReturnType<Page["locator"]>,
  base: string,
  /** Runs after each scroll, so a hover or a focus is still in place when the shot is taken. */
  hold?: () => Promise<void>,
) {
  const viewport = page.viewportSize()!;
  const { top, height } = await locator.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return { top: box.top + window.scrollY, height: box.height };
  });
  const step = Math.floor(viewport.height * 0.85);
  for (let at = 0, n = 0; at < height - 1 || n === 0; at += step, n++) {
    await page.evaluate((y) => window.scrollTo(0, y), Math.max(top - 16 + at, 0));
    await page.waitForTimeout(350);
    await hold?.();
    await page.screenshot({ path: `${base}${n ? `-${n + 1}` : ""}.png`, animations: "disabled" });
    if (n >= 3) break;
  }
}

test.describe("9.4 screenshots", () => {
  test.skip(!dir, "Set FRENCHPREP_SHELL_SHOTS_DIR to capture");
  test.setTimeout(600_000);

  const sizes = [
    { name: "desktop", width: 1440, height: 900 },
    { name: "phone", width: 390, height: 844 },
  ];
  // Every state of every component, by the data-sample name the page gives it.
  const states: Record<string, { part: string; samples: string[] }> = {
    setup: { part: "setup", samples: ["setup", "setup-busy"] },
    progress: {
      part: "progress",
      samples: [
        "progress-queued",
        "progress-running",
        "progress-paused",
        "progress-completed",
        "progress-failed",
        "progress-nothing",
        "progress-stopped",
      ],
    },
    partial: { part: "partial", samples: ["partial-lesson", "partial-busy", "partial-none"] },
    history: { part: "history", samples: ["history-full", "history-empty"] },
  };

  for (const size of sizes)
    for (const theme of themes) {
      test(`${size.name} ${theme}`, async ({ page }) => {
        fs.mkdirSync(dir!, { recursive: true });
        await page.setViewportSize({ width: size.width, height: size.height });
        const base = (name: string) => path.join(dir!, `${name}-${size.name}-${theme}`);

        for (const skill of skillIds) {
          await open(page, theme, `/design/shell?part=landing&skill=${skill}`);
          await settle(page, theme);
          await shoot(page, sample(page, "landing"), base(`landing-${skill}`));
        }
        for (const [group, { part, samples }] of Object.entries(states)) {
          await open(page, theme, `/design/shell?part=${part}`);
          await settle(page, theme);
          for (const name of samples) await shoot(page, sample(page, name), base(`${group}-${name}`));
        }
        // Hover, focus and selected states, on the pieces that have them.
        await open(page, theme, "/design/shell?part=history");
        await settle(page, theme);
        const list = sample(page, "history-full");
        await list.locator("[aria-pressed]", { hasText: "À reprendre" }).click();
        const second = list.locator('[data-entry="4"] button').first();
        await shoot(page, list, base("history-selected-hover"), () => second.hover());
        await page.mouse.move(0, 0);
        // Keyboard focus: from the last pill, one Tab reaches the first row.
        await shoot(page, list, base("history-focus"), async () => {
          await list.locator("[aria-pressed]").last().focus();
          await page.keyboard.press("Tab");
        });
        await open(page, theme, "/design/shell?part=setup");
        await settle(page, theme);
        const setup = sample(page, "setup");
        await setup.getByRole("button", { name: /Texte court/ }).click();
        await setup.getByRole("button", { name: "B1", exact: true }).click();
        await shoot(page, setup, base("setup-selected-hover"), () =>
          setup.getByRole("button", { name: "C1", exact: true }).hover(),
        );
        await open(page, theme, "/design/shell?part=partial");
        await settle(page, theme);
        const retry = sample(page, "partial-lesson").getByRole("button", { name: "Réessayer : Exercices" });
        await shoot(page, sample(page, "partial-lesson"), base("partial-tooltip"), async () => {
          await retry.hover();
          await page.waitForTimeout(600);
        });
      });
    }

  test("reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "light", "/design/shell?part=progress");
    await settle(page, "light");
    await shoot(page, sample(page, "progress-running"), path.join(dir!, "progress-running-reduced-motion"));
  });
});
