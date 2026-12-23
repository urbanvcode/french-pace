// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { measureTextContrast } from "./text-contrast";
import { expectConformance } from "./design-conformance";

/*
 * « Créer une leçon » (22 Dec 2026): one large question at a time, three at most, and every other
 * answer on a line of the last step. Nothing here calls a model: the create routes are answered by
 * the test.
 */

const SCOPE = ["dialog[open]"];

async function openCreator(page: Page, detail: Record<string, unknown>, from = "/listening") {
  await page.goto(from);
  // The page may still be hydrating: send the request again until the creator hears it.
  await expect(async () => {
    await page.evaluate((d) => window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: d })), detail);
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20000 });
  const dialog = page.getByRole("dialog");
  // The window has finished arriving before anything is measured.
  await page.waitForTimeout(400);
  return dialog;
}

const question = (page: Page) => page.getByRole("dialog").locator("[data-question] h3").last();

test("each competence asks its exercise, a course changes the tasks, and the path goes back", async ({ page }) => {
  const dialog = await openCreator(page, { skill: "writing" }, "/writing");
  await expect(question(page)).toHaveText("Quel exercice ?");
  const path = dialog.getByRole("list", { name: "Étapes" }).getByRole("button");
  await expect(path).toHaveCount(3);
  await expect(path.nth(2)).toBeDisabled();
  for (const [name, skill, exercise] of [
    ["Écoute", "listening", "Votre document"],
    ["Lecture", "reading", "Un texte créé pour vous"],
    ["Parole", "speaking", "Tâche 2 · Interaction"],
    ["Écriture", "writing", "Tâche 3 · Comparaison et opinion"],
  ]) {
    await path.first().click();
    await expect(question(page)).toHaveText("Que voulez-vous travailler ?");
    await dialog.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await expect(question(page)).toHaveText("Quel exercice ?");
    await expect(dialog.locator("[data-create-skill]")).toHaveAttribute("data-create-skill", skill);
    await expect(dialog.getByRole("group", { name: "Exercice", exact: true }).getByRole("button", { name: new RegExp(`^${exercise}`) })).toBeVisible();
    await expect(dialog.locator("select")).toHaveCount(0);
  }
  // Writing: a task says how long the text is, and each course has its own.
  const exercises = dialog.getByRole("group", { name: "Exercice", exact: true });
  await expect(exercises.getByRole("button", { name: /^Tâche 3/ })).toContainText("120–180 mots");
  await dialog.getByRole("button", { name: /^TEF Canada/ }).click();
  await expect(exercises.getByRole("button", { name: /^Section A/ })).toBeVisible();
  await dialog.getByRole("button", { name: /^Français général/ }).click();
  await expect(exercises.getByRole("button", { name: /^Examen complet/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("an answer moves on by itself while the window holds still, and focus follows the question", async ({ page }) => {
  const dialog = await openCreator(page, { skill: "listening" });
  const before = await dialog.boundingBox();
  await dialog.getByRole("button", { name: /^Examen complet/ }).click();
  // A full exam has no single level or theme: nothing more to ask.
  await expect(question(page)).toHaveText("Votre séance est prête");
  // While the old question leaves and the new one arrives, the window keeps its size and place.
  for (let i = 0; i < 4; i++) {
    expect(await dialog.boundingBox()).toEqual(before);
    await page.waitForTimeout(80);
  }
  await expect(question(page)).toBeFocused();
  const session = dialog.getByRole("region", { name: "Votre séance", exact: true });
  await expect(session).toContainText("niveaux progressifs");
  await expect(session).toContainText("39 questions");
  await expect(dialog.getByRole("button", { name: "Créer la séance", exact: true })).toBeVisible();
});

test("the one source field says what it understood, and « Créer la séance » waits for it", async ({ page }) => {
  const dialog = await openCreator(page, { skill: "reading" }, "/reading");
  await dialog.getByRole("button", { name: /^Votre document/ }).click();
  await expect(question(page)).toHaveText("Quel document ?");
  const create = dialog.getByRole("button", { name: "Créer la séance", exact: true });
  await expect(create).toBeDisabled();
  await dialog.getByLabel(/^Lien ou texte|^Lien, texte ou fichier audio/).fill("https://www.rfi.fr/fr/podcasts/journal-en-francais-facile/20251110");
  await expect(dialog.getByRole("status").filter({ hasText: "Lien RFI reconnu" })).toBeVisible();
  await expect(create).toBeEnabled();
});

test("a line opens its own question and comes back, and « Créer la séance » opens what was made", async ({ page }) => {
  let body: Record<string, unknown> | null = null;
  await page.route("**/api/writing/generate", async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({ json: { id: "creator-writing-test" } });
  });
  await page.route("**/writing?prompt=creator-writing-test", (route) => route.fulfill({ body: "<html><body>ok</body></html>", contentType: "text/html" }));
  const dialog = await openCreator(page, { skill: "writing", exam: "tef", step: 2 }, "/writing");
  // Step 2 elsewhere than the planner: the course is given, its tasks are asked.
  await dialog.getByRole("button", { name: /^Section B/ }).click();
  const recap = dialog.getByRole("list", { name: "Résumé de vos choix" });
  await expect(recap).toContainText("Section B · Point de vue argumenté");
  await dialog.getByLabel("Votre thème").fill("le télétravail");
  await dialog.getByRole("button", { name: /^Modifier : Niveau/ }).click();
  await expect(question(page)).toHaveText("Quel niveau visez-vous ?");
  await dialog.getByRole("button", { name: /^B2/ }).click();
  await expect(question(page)).toHaveText("Un sujet en tête ?");
  await expect(recap.getByRole("button", { name: "Modifier : Niveau, B2" })).toBeVisible();
  await expect(dialog.getByLabel("Votre thème")).toHaveValue("le télétravail");
  await dialog.getByRole("button", { name: "Créer la séance", exact: true }).click();
  await expect.poll(() => body).not.toBeNull();
  expect(body).toMatchObject({ exam: "tef", task: "sectionB", level: "B2", theme: "le télétravail" });
  await expect(page).toHaveURL(/\/writing\?prompt=creator-writing-test/, { timeout: 20000 });
});

test("a failed creation says so and keeps the creator open", async ({ page }) => {
  await page.route("**/api/speaking/generate", (route) => route.fulfill({ status: 500, json: { error: "La connexion IA ne répond pas." } }));
  const dialog = await openCreator(page, { skill: "speaking", exam: "tcf", origin: "planner", step: 2, activityTitle: "Oral du jour" }, "/speaking");
  await expect(dialog.getByLabel("Activité du planificateur")).toContainText("Oral du jour");
  await expect(question(page)).toHaveText("Un sujet en tête ?");
  await dialog.getByRole("button", { name: "Créer la séance", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("La connexion IA ne répond pas.");
  await expect(dialog.getByRole("button", { name: "Créer la séance", exact: true })).toBeEnabled();
});

for (const theme of ["light", "dark"] as const) {
  test(`the creator holds the design language: ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await openCreator(page, { skill: "listening" });
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    const dialog = page.getByRole("dialog");
    await expectConformance(page, SCOPE, [
      { name: "exercise" },
      { name: "document", open: async (p) => p.getByRole("dialog").getByRole("button", { name: /^Votre document/ }).click() },
      {
        name: "extract",
        open: async (p) => {
          await p.getByRole("dialog").getByLabel(/^Lien, texte ou fichier audio/).fill("https://www.rfi.fr/fr/podcasts/journal-en-francais-facile/20251110");
          await p.getByRole("dialog").getByRole("button", { name: /^Modifier : Format d’écoute/ }).click();
          await p.getByRole("dialog").getByRole("button", { name: /^Extrait/ }).click();
        },
      },
      {
        name: "level",
        open: async (p) => {
          await p.getByRole("dialog").getByRole("button", { name: "C’est bon" }).click();
          await p.getByRole("dialog").getByRole("button", { name: /^Modifier : Niveau/ }).click();
        },
      },
      {
        name: "theme",
        open: async (p) => {
          const d = p.getByRole("dialog");
          await d.getByRole("button", { name: /^B1/ }).click();
          await d.getByRole("button", { name: "Quel exercice ?" }).click();
          await d.getByRole("button", { name: /^Série courte/ }).click();
          await d.getByLabel("Votre thème").waitFor();
        },
      },
      { name: "competence", open: async (p) => p.getByRole("dialog").getByRole("button", { name: "Que voulez-vous travailler ?" }).click() },
    ]);
    await expect(dialog).toBeVisible();
  });

  for (const width of [1440, 1024, 768, 664, 390]) {
    test(`the creator fits, reads and reaches its foot: ${theme} ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 860 });
      const dialog = await openCreator(page, { skill: "reading" }, "/reading");
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      for (const step of ["exercise", "recap"]) {
        if (step === "recap") {
          await dialog.getByRole("button", { name: /^TEF Canada/ }).click();
          await dialog.getByRole("button", { name: /^Série courte/ }).click();
          await expect(question(page)).toHaveText("Un sujet en tête ?");
        }
        await page.waitForTimeout(500);
        const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(overflow, `${step}: sideways scroll`).toBeLessThanOrEqual(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
        const main = dialog.getByRole("button", { name: step === "recap" ? "Créer la séance" : "Continuer", exact: true });
        await main.scrollIntoViewIfNeeded();
        await expect(main).toBeInViewport({ ratio: 0.95 });
        const low = (await measureTextContrast(page, SCOPE)).filter((r) => r.ratio < r.needs);
        expect(low, `${step}: ${low.map((r) => `${r.text} ${r.ratio}`).join(", ")}`).toEqual([]);
        // Where the body scrolls, its end reads in full too: no fade is left once it's reached.
        const region = dialog.getByRole("region", { name: "Contenu de la fenêtre" });
        if (await region.evaluate((el) => el.scrollHeight > el.clientHeight + 4)) {
          await region.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
          await page.waitForTimeout(200);
          const end = (await measureTextContrast(page, SCOPE)).filter((r) => r.ratio < r.needs);
          expect(end, `${step} at its end: ${end.map((r) => `${r.text} ${r.ratio}`).join(", ")}`).toEqual([]);
        }
      }
    });
  }
}

test("with reduced motion the change is a short fade and nothing runs while idle", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const dialog = await openCreator(page, { skill: "speaking" }, "/speaking");
  await dialog.getByRole("button", { name: /^Tâche 1/ }).click();
  await expect(question(page)).toHaveText("Un sujet en tête ?");
  await page.waitForTimeout(400);
  // The old question has left the stage, and nothing is still moving.
  await expect(dialog.locator("[data-question]")).toHaveCount(1);
  const running = await page.evaluate(
    () => document.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity).filter((a) => a.playState === "running" && (a.effect as KeyframeEffect)?.target instanceof Element && (a.effect as KeyframeEffect).target!.closest("dialog")).length,
  );
  expect(running).toBe(0);
});
