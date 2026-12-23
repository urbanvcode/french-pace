// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

const MODEL = "Bonjour Alban,\n\nJe marche régulièrement le week-end et je connais bien les chemins autour de ma ville. Le mois dernier, j’ai fait une randonnée de dix kilomètres avec des amis et nous avons découvert un joli lac. Pourriez-vous me conseiller une sortie adaptée à mon niveau ?\n\nBien cordialement,";
const OTHER = "Bonjour Alban,\n\nDepuis cet été, je cherche un club près de chez moi.\n\nBien cordialement,";
const DRAFT = "Mon propre brouillon.";
let promptId = "";
test.beforeAll(async () => {
  const prompt = await db.writingPrompt.create({
    data: { promptType: "tcf_task1", title: "Demander conseil", instructions: "Écrivez au responsable d’un club de randonnée.", examType: "tcf", generated: true, minWords: 60, maxWords: 120, suggestedWords: 90, targetCefr: "B1" },
  });
  promptId = prompt.id;
});
test.afterAll(async () => {
  if (promptId) await db.writingPrompt.delete({ where: { id: promptId } }).catch(() => {});
  await db.$disconnect();
});

const shot = async (page: Page, name: string) => {
  const folder = process.env.FRENCHPREP_COPY_SHOTS_DIR;
  if (folder) await page.screenshot({ path: path.join(folder, `${name}.png`) });
};
const ways = (page: Page) => page.getByRole("group", { name: "Façon de recopier" });
async function open(page: Page) {
  const example = (content: string) => ({ title: "Exemple", content, englishTranslation: "", tips: ["Un conseil."], ideas: [], formulas: [], structures: [], plan: [], analysis: { sections: [], connectors: [], languageChoices: [], importantWords: [] } });
  const versions: object[] = [{ id: "v1", action: "model_answer", sourceText: "", provider: "test", createdAt: new Date().toISOString(), result: example(MODEL) }];
  const asked: Record<string, string>[] = [], saved: string[] = [];
  await page.route("**/api/writing/assist**", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { versions } });
    const body = route.request().postDataJSON();
    asked.push(body);
    const version = { id: `v${versions.length + 1}`, action: body.action, sourceText: "", provider: "test", createdAt: new Date().toISOString(), result: example(OTHER) };
    versions.unshift(version);
    return route.fulfill({ json: version });
  });
  await page.route("**/api/writing/draft**", (route) => {
    if (route.request().method() === "PUT") saved.push(route.request().postDataJSON().text);
    return route.fulfill({ json: { draft: { text: DRAFT, revision: 1, snapshotsJson: "[]", updatedAt: new Date().toISOString() } } });
  });
  await page.route("**/api/writing/history**", (route) => route.fulfill({ json: { items: [], total: 0 } }));
  await page.goto(`/writing?prompt=${promptId}`);
  await expect(page.getByRole("textbox", { name: "Votre réponse", exact: true })).toHaveValue(DRAFT);
  await page.getByRole("complementary", { name: "Consigne et aides de rédaction" }).getByRole("button", { name: "Exemple", exact: true }).click();
  return { asked, saved };
}

for (const width of [1440, 390])
  test(`an example is written again over its faded self, with holes or from memory at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const { saved } = await open(page);
    const panel = page.getByRole("complementary", { name: "Consigne et aides de rédaction" });
    await panel.getByRole("button", { name: "Recopier", exact: true }).click();
    const box = page.getByRole("textbox", { name: "Recopier l’exemple", exact: true });
    const rest = page.locator("[data-copy-rest]");
    await expect(box).toBeFocused();
    await expect(rest).toHaveText(MODEL);
    // The writing comes into view by itself, and the three ways fit side by side.
    await expect(box).toBeInViewport({ ratio: 0.5 });
    await expect(ways(page).getByRole("button", { name: "De mémoire", exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Revenir à mon texte", exact: true })).toBeInViewport({ ratio: 1 });
    await shot(page, `copy-start-${width}`);
    await box.pressSequentially("Bonjour Alban,\n\nJe marche régulièrement le week-end et je conais bien les chemins autour de ma ville. Le mois dern");
    await expect(box).toHaveValue(/je conais bien les chemins autour de ma ville\. Le mois dern$/u);
    await expect(rest).toContainText(/^ier, j’ai fait/u);
    await expect(page.locator('[class*="wrong"]')).toHaveText("conais");
    // The faded text lies exactly where the typed text does: same box, same type.
    const same = await box.evaluate((field) => {
      const under = field.previousElementSibling!;
      const look = (element: Element) => { const c = getComputedStyle(element); return [c.font, c.letterSpacing, c.padding, c.width, c.height, c.whiteSpace, c.wordSpacing, c.textIndent, c.tabSize].join("|"); };
      return { same: look(field) === look(under), scroll: field.scrollHeight - field.clientHeight };
    });
    expect(same.same).toBe(true);
    expect(same.scroll).toBeLessThanOrEqual(1);
    await shot(page, `copy-full-${width}`);

    // The three ways are free: each keeps its text, and the model hides while it is recalled.
    await ways(page).getByRole("button", { name: "À trous", exact: true }).click();
    await expect(box).toHaveValue("");
    await box.pressSequentially("Bonjour Alban,\n\nJe ");
    await expect(panel).toContainText("Le modèle est caché");
    await expect(panel).not.toContainText("randonnée");
    await page.getByRole("button", { name: "Montrer le mot", exact: true }).click();
    await expect(page.getByText("Le mot : marche")).toBeVisible();
    await shot(page, `copy-gaps-${width}`);
    await ways(page).getByRole("button", { name: "De mémoire", exact: true }).click();
    await page.waitForTimeout(500);
    await shot(page, `copy-memory-${width}`);
    await page.reload();
    await expect(ways(page).getByRole("button", { name: "De mémoire", exact: true })).toHaveAttribute("aria-pressed", "true");
    await ways(page).getByRole("button", { name: "Recopier", exact: true }).click();
    await expect(box).toHaveValue(/Le mois dern$/u);
    await box.fill(MODEL.replace(/’/gu, "'").replace("connais", "conais").replace(" ?", "?"));
    await expect(page.getByRole("status").filter({ hasText: "Texte complet" })).toContainText("1 point à revoir");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    await page.waitForTimeout(700);
    await shot(page, `copy-done-${width}`);
    await page.getByRole("button", { name: "Revenir à mon texte", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Votre réponse", exact: true })).toHaveValue(DRAFT);
    expect(saved).toEqual([]);
  });

test("another example is one press away, and the earlier one is kept", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const { asked } = await open(page);
  const panel = page.getByRole("complementary", { name: "Consigne et aides de rédaction" });
  await expect(panel).toContainText("dix kilomètres");
  await panel.getByRole("button", { name: "Autre version, versions gardées, copier", exact: true }).click();
  await page.getByRole("menuitem", { name: "Un autre exemple", exact: true }).click();
  await expect(panel).toContainText("Depuis cet été");
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatchObject({ action: "model_answer", mode: "refresh" });
  expect(asked[0].refinement).toContain("d’autres idées");
  expect(asked[0].refinement.length).toBeLessThanOrEqual(500);
  await panel.getByRole("button", { name: "Autre version, versions gardées, copier", exact: true }).click();
  await page.getByRole("menuitem", { name: "Versions gardées", exact: true }).click();
  await expect(panel.getByRole("group", { name: "Versions gardées" }).getByRole("button")).toHaveCount(2);
});
