// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { measureTextContrast } from "./text-contrast";
import { expectConformance } from "./design-conformance";

/*
 * « Créer une séance » (12.1, rethought with the user): one question at a time in the shared
 * Dialog, answers kept as a trail, a recap with « Créer la séance ». Nothing here calls a model:
 * the create routes are answered by the test.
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

test("each competence asks one question at a time, and the trail changes any answer", async ({ page }) => {
  const dialog = await openCreator(page, { skill: "writing" }, "/writing");
  await expect(question(page)).toHaveText("Pour quel parcours ?");
  await expect(dialog.getByRole("list", { name: "Vos réponses" }).getByRole("button")).toHaveCount(1);
  for (const [name, skill, first] of [
    ["Écoute", "listening", "Pour quel parcours ?"],
    ["Lecture", "reading", "Pour quel parcours ?"],
    ["Parole", "speaking", "Pour quel parcours ?"],
    ["Écriture", "writing", "Pour quel parcours ?"],
  ]) {
    await dialog.getByRole("button", { name: /^Modifier : Compétence/ }).click();
    await expect(question(page)).toHaveText("Que voulez-vous travailler ?");
    await dialog.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await expect(question(page)).toHaveText(first);
    await expect(dialog.locator("[data-creator-skill]")).toHaveAttribute("data-creator-skill", skill);
    await expect(dialog.locator("select")).toHaveCount(0);
  }
  // Writing, TCF, one task: the task's word counts show on its option.
  await dialog.getByRole("button", { name: /^TCF Canada/ }).click();
  await expect(question(page)).toHaveText("Une tâche ou l’examen entier ?");
  await dialog.getByRole("button", { name: /^Entraînement ciblé/ }).click();
  await expect(question(page)).toHaveText("Quel type d’écrit ?");
  await expect(dialog.getByRole("button", { name: /^Tâche 3/ })).toContainText("120–180 mots");
  await dialog.getByRole("button", { name: /^Tâche 3/ }).click();
  await expect(question(page)).toHaveText("Quel niveau visez-vous ?");
  // Back to the course from the trail, then forward again with Continuer.
  await dialog.getByRole("button", { name: /^Modifier : Parcours/ }).click();
  await expect(question(page)).toHaveText("Pour quel parcours ?");
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(question(page)).toHaveText("Une tâche ou l’examen entier ?");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("an answer moves on by itself while the window holds still, and focus follows the question", async ({ page }) => {
  const dialog = await openCreator(page, { skill: "listening" });
  const before = await dialog.boundingBox();
  await dialog.getByRole("button", { name: /^TCF Canada/ }).click();
  await expect(question(page)).toHaveText("D’où part la séance ?");
  // While the old question leaves and the new one arrives, the window keeps its size and place.
  for (let i = 0; i < 4; i++) {
    const box = await dialog.boundingBox();
    expect(box).toEqual(before);
    await page.waitForTimeout(80);
  }
  await expect(question(page)).toBeFocused();
  await dialog.getByRole("button", { name: /^Créé pour vous/ }).click();
  await expect(question(page)).toHaveText("Quel format ?");
  await dialog.getByRole("button", { name: /^Examen complet/ }).click();
  // A full exam has no single level or theme: straight to the recap.
  await expect(question(page)).toHaveText("Votre séance est prête à créer");
  await expect(dialog.getByText("Niveaux progressifs").first()).toBeVisible();
  await expect(dialog.getByText("39 questions").first()).toBeVisible();
});

test("the one source field says what it understood, and Continuer waits for it", async ({ page }) => {
  const dialog = await openCreator(page, { skill: "reading" }, "/reading");
  await dialog.getByRole("button", { name: /^TCF Canada/ }).click();
  await dialog.getByRole("button", { name: /^Votre document/ }).click();
  await expect(question(page)).toHaveText("Votre document");
  const next = dialog.getByRole("button", { name: "Continuer", exact: true });
  await expect(next).toBeDisabled();
  await dialog.getByLabel(/^Lien ou texte|^Lien, texte ou fichier audio/).fill("https://www.rfi.fr/fr/podcasts/journal-en-francais-facile/20251110");
  await expect(dialog.getByRole("status").filter({ hasText: "Lien RFI reconnu" })).toBeVisible();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(question(page)).toHaveText("Quel niveau visez-vous ?");
});

test("the recap lists each answer, its pencil goes back, and « Créer la séance » opens what was made", async ({ page }) => {
  let body: Record<string, unknown> | null = null;
  await page.route("**/api/writing/generate", async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({ json: { id: "creator-writing-test" } });
  });
  await page.route("**/writing?prompt=creator-writing-test", (route) => route.fulfill({ body: "<html><body>ok</body></html>", contentType: "text/html" }));
  const dialog = await openCreator(page, { skill: "writing", exam: "tef", step: 2 }, "/writing");
  // Step 2 elsewhere than the planner: the course is given, so the next question comes first.
  await expect(question(page)).toHaveText("Une tâche ou l’examen entier ?");
  await dialog.getByRole("button", { name: /^Entraînement ciblé/ }).click();
  await dialog.getByRole("button", { name: /^Section B/ }).click();
  await dialog.getByRole("button", { name: /^C1/ }).click();
  await dialog.getByLabel("Votre thème").fill("le télétravail");
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  const recap = dialog.getByRole("list", { name: "Résumé de vos choix" });
  await expect(recap).toContainText("Section B · Point de vue argumenté");
  await expect(recap).toContainText("le télétravail");
  await dialog.getByRole("button", { name: "Modifier : Niveau", exact: true }).click();
  await expect(question(page)).toHaveText("Quel niveau visez-vous ?");
  await dialog.getByRole("button", { name: /^B2/ }).click();
  // Continuer at once, while the choice is still moving on: it lands on the next question, not short of it.
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(question(page)).toHaveText("Un thème en tête ?");
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog.getByRole("button", { name: "Créer la séance", exact: true }).click();
  await expect.poll(() => body).not.toBeNull();
  expect(body).toMatchObject({ exam: "tef", task: "sectionB", level: "B2", theme: "le télétravail" });
  await expect(page).toHaveURL(/\/writing\?prompt=creator-writing-test/);
});

test("a failed creation says so and keeps the creator open", async ({ page }) => {
  await page.route("**/api/speaking/generate", (route) => route.fulfill({ status: 500, json: { error: "La connexion IA ne répond pas." } }));
  const dialog = await openCreator(page, { skill: "speaking", exam: "tcf", origin: "planner", step: 2, activityTitle: "Oral du jour" }, "/speaking");
  await expect(dialog.getByLabel("Activité du planificateur")).toContainText("Oral du jour");
  await expect(question(page)).toHaveText("Votre séance est prête à créer");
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
      { name: "course" },
      { name: "starting point", open: async (p) => p.getByRole("dialog").getByRole("button", { name: /^TCF Canada/ }).click() },
      { name: "document", open: async (p) => p.getByRole("dialog").getByRole("button", { name: /^Votre document/ }).click() },
      {
        name: "extract",
        open: async (p) => {
          await p.getByRole("dialog").getByLabel(/^Lien, texte ou fichier audio/).fill("https://www.rfi.fr/fr/podcasts/journal-en-francais-facile/20251110");
          await p.getByRole("dialog").getByRole("button", { name: "Continuer", exact: true }).click();
          await p.getByRole("dialog").getByRole("button", { name: /^Extrait/ }).click();
        },
      },
      { name: "level", open: async (p) => p.getByRole("dialog").getByRole("button", { name: "Continuer", exact: true }).click() },
      {
        name: "theme",
        open: async (p) => {
          const d = p.getByRole("dialog");
          await d.getByRole("button", { name: /^Modifier : Point de départ/ }).click();
          await d.getByRole("button", { name: /^Créé pour vous/ }).click();
          await d.getByRole("button", { name: /^Série courte/ }).click();
          await d.getByRole("button", { name: /^B1/ }).click();
        },
      },
      { name: "recap", open: async (p) => p.getByRole("dialog").getByRole("button", { name: "Continuer", exact: true }).click() },
    ]);
    await expect(dialog.getByRole("list", { name: "Résumé de vos choix" })).toBeVisible();
  });

  for (const width of [1440, 1024, 768, 664, 390]) {
    test(`the creator fits, reads and keeps its foot in view: ${theme} ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 860 });
      const dialog = await openCreator(page, { skill: "reading" }, "/reading");
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      for (const step of ["course", "format", "recap"]) {
        if (step === "format") {
          await dialog.getByRole("button", { name: /^TEF Canada/ }).click();
          await dialog.getByRole("button", { name: /^Créé pour vous/ }).click();
          await expect(question(page)).toHaveText("Quel format de lecture ?");
        }
        if (step === "recap") {
          await dialog.getByRole("button", { name: /^Format examen/ }).click();
          await dialog.getByRole("button", { name: /^Examen complet/ }).click();
          await expect(question(page)).toHaveText("Votre séance est prête à créer");
        }
        await page.waitForTimeout(500);
        const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(overflow, `${step}: sideways scroll`).toBeLessThanOrEqual(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
        const main = dialog.getByRole("button", { name: step === "recap" ? "Créer la séance" : "Continuer", exact: true });
        await expect(main).toBeInViewport({ ratio: 1 });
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
  await dialog.getByRole("button", { name: /^TCF Canada/ }).click();
  await expect(question(page)).toHaveText("Une tâche ou l’examen entier ?");
  await page.waitForTimeout(400);
  // The old question has left the stage, and nothing is still moving.
  await expect(dialog.locator("[data-question]")).toHaveCount(1);
  const running = await page.evaluate(
    () => document.getAnimations().filter((a) => a.playState === "running" && (a.effect as KeyframeEffect)?.target instanceof Element && (a.effect as KeyframeEffect).target!.closest("dialog")).length,
  );
  expect(running).toBe(0);
});
