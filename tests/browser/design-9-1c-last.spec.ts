// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, type Locator, type Page } from "./fixtures";
import { tcfSpeakingExercise } from "../fixtures/speaking-activity";
import { modelOptionIndex } from "../../src/lib/schedule/speaking-content";
import { audioUrl, cachedVersion, mockSpeaking, setupAudio } from "./last-screens-mocks";
import { attributeColours, lowContrast, pixelContrast } from "./capture-helpers";

/**
 * Evidence for 9.1c's last two screens: the audio studio and the speaking player. Runs only when
 * FRENCHPREP_DESIGN_CAPTURE_DIR is set. Writes <dir>/<screen>-<state>-<theme>-<width>.png and
 * <dir>/measures-last-<theme>.json. Every state is shot at 1280 and 390 px after settling.
 */
const dir = process.env.FRENCHPREP_DESIGN_CAPTURE_DIR;
const measures: Record<string, unknown> = {};
const sizes = [
  { name: "1280", width: 1280, height: 860 },
  { name: "390", width: 390, height: 844 },
];

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(700);
}

const speakingUrl = "/flashcards?tab=activities&schedule=oral-plan&activity=speaking-task2";
const ready = (id: string, extra: Record<string, unknown> = {}) => ({ ...cachedVersion(id), ...extra });
const prepared = ready("prepared", {
  status: "quoted",
  audio: undefined,
  estimatedCredits: 1702,
  stage: "Prêt à générer",
  cues: [
    { turn: 0, tag: "warmly", before: "Bonjour", reason: "Une ouverture amicale adaptée aux deux amis." },
    { turn: 1, tag: "thoughtfully", before: "Ensuite", reason: "Prendre en compte les contraintes de la sortie." },
  ],
});
const failed = ready("failed-one", { status: "failed", audio: undefined, stage: "Voix indisponible", error: "Voix indisponible. Réessayez.", provider: "local-natural" });
const running = ready("running-one", { status: "running", audio: undefined, completed: 3, total: 9, stage: "Blocs audio", provider: "local-design" });

test.describe("design 9.1c last screens", () => {
  test.skip(!dir, "Set FRENCHPREP_DESIGN_CAPTURE_DIR to capture");
  for (const theme of ["light", "dark"] as const) {
    test.describe(theme, () => {
      test.setTimeout(240_000);
      const shot = async (page: Page, name: string, only?: string) => {
        fs.mkdirSync(dir!, { recursive: true });
        for (const size of sizes) {
          if (only && only !== size.name) continue;
          await page.setViewportSize({ width: size.width, height: size.height });
          await settle(page);
          await page.mouse.move(size.width - 4, size.height - 4);
          await page.screenshot({ path: path.join(dir!, `${name}-${theme}-${size.name}.png`), animations: "disabled" });
        }
        await page.setViewportSize({ width: sizes[0].width, height: sizes[0].height });
        await settle(page);
      };
      const save = () => fs.writeFileSync(path.join(dir!, `measures-last-${theme}.json`), JSON.stringify(measures, null, 2));
      const scan = async (page: Page, label: string) => {
        measures[`low contrast: ${label}`] = await lowContrast(page);
        measures[`attribute colours: ${label}`] = await attributeColours(page);
      };
      const contrast = async (label: string, locator: Locator) => {
        if (await locator.count()) measures[`contrast: ${label}`] = await pixelContrast(locator);
      };
      const mode = async (page: Page) => {
        await page.addInitScript((value) => {
          localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
        }, theme);
      };

      test(`audio studio in ${theme}`, async ({ page }) => {
        const state = await setupAudio(page);
        state.release();
        await mode(page);
        let versions: unknown[] = [];
        let quoteGate: Promise<void> = Promise.resolve();
        let quoteFails = false;
        await page.route("**/api/audio-lab/elevenlabs", (route) =>
          route.fulfill({
            json: {
              configured: true,
              remaining: 10739,
              voices: [
                { id: "v-aurore", name: "Aurore", gender: "female", preview: "/mock-voice.mp3" },
                { id: "v-steve", name: "Steve", gender: "male", preview: "/mock-voice.mp3" },
              ],
            },
          }),
        );
        await page.route(/\/api\/scheduled-activities\/audio\/versions(?:\?|$)/, async (route) => {
          if (route.request().method() === "GET") return route.fulfill({ json: { versions } });
          const input = route.request().postDataJSON();
          if (input.action === "quote") {
            await quoteGate;
            if (quoteFails) return route.fulfill({ status: 503, json: { error: "Voix indisponible. Réessayez." } });
            return route.fulfill({ json: { version: prepared, remaining: 10739 } });
          }
          return route.fulfill({ json: { version: prepared } });
        });
        await page.goto(audioUrl);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        const trigger = page.getByRole("button", { name: "Studio audio", exact: true });
        await expect(trigger).toBeVisible();
        await shot(page, "audio-closed");
        await scan(page, "audio closed");

        // Menu.
        await trigger.click();
        const menu = page.getByRole("region", { name: "Options du studio audio" });
        await expect(menu).toBeVisible();
        await shot(page, "audio-menu");
        await scan(page, "audio menu");
        await contrast("audio menu", menu);

        // Settings with the premium voice account, then a free engine.
        await page.getByRole("button", { name: "Réglages audio et voix", exact: true }).click();
        const settings = page.getByRole("region", { name: "Réglages audio et voix", exact: true });
        await expect(settings).toBeVisible();
        await shot(page, "audio-settings-premium");
        await scan(page, "audio settings premium");
        const pressed = settings.locator('button[aria-pressed="true"]').first();
        await contrast("audio settings: selected engine", pressed);
        await settings.getByRole("button", { name: /Local · Naturel/ }).click();
        await shot(page, "audio-settings-local");
        await scan(page, "audio settings local");
        await contrast("audio settings: selected local engine", settings.locator('button[aria-pressed="true"]').first());
        await settings.getByRole("button", { name: /Voix premium/ }).click();

        // Waiting, then error, then the ready quote.
        let open!: () => void;
        quoteGate = new Promise<void>((resolve) => (open = resolve));
        await page.getByRole("button", { name: "Retour au studio audio" }).click();
        await page.getByRole("button", { name: "Nouvelle version audio", exact: true }).click();
        const panel = page.getByRole("region", { name: "Préparation audio", exact: true });
        await expect(panel.getByRole("status")).toBeVisible();
        await shot(page, "audio-waiting");
        await scan(page, "audio waiting");
        open();
        await expect(panel.getByText("Votre version est prête")).toBeVisible();
        await shot(page, "audio-quote");
        await scan(page, "audio quote");
        await panel.getByText("Interprétation préparée", { exact: true }).click();
        await shot(page, "audio-quote-directions");
        await contrast("audio quote", panel);
        // Error.
        await page.getByRole("button", { name: "Retour au studio audio" }).click();
        quoteFails = true;
        await page.getByRole("button", { name: "Nouvelle version audio", exact: true }).click();
        await expect(panel.getByRole("alert")).toBeVisible();
        await shot(page, "audio-error");
        await scan(page, "audio error");
        quoteFails = false;

        // Saved takes.
        versions = [cachedVersion("take-1"), cachedVersion("take-2", "local-natural"), prepared, failed, running];
        await page.reload();
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await page.getByRole("button", { name: "Studio audio", exact: true }).click();
        await page.getByRole("button", { name: "Enregistrements conservés", exact: true }).click();
        const history = page.getByRole("region", { name: "Versions audio conservées", exact: true });
        await expect(history).toBeVisible();
        await shot(page, "audio-versions");
        await scan(page, "audio versions");
        await contrast("audio versions: selected take", history.locator('button[aria-pressed="true"]').first());
        save();
      });

      test(`speaking player in ${theme}`, async ({ page }) => {
        await mode(page);
        const mock = await mockSpeaking(page);
        await page.setViewportSize({ width: 1280, height: 860 });
        await page.goto(speakingUrl);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        const sidebar = page.getByRole("button", { name: "Masquer la barre latérale", exact: true });
        if (await sidebar.count()) await sidebar.click().catch(() => {});
        const oral = page.getByRole("region", { name: "Atelier d’expression orale" });
        await expect(oral).toBeVisible();
        const ways = oral.getByRole("group", { name: "Comment le dire ?" });
        await shot(page, "speaking-learn");
        await scan(page, "speaking learn");
        // The voice toggle and the rail tabs.
        await oral.getByRole("button", { name: "Voix premium pour la conversation et les choix", exact: true }).click();
        await shot(page, "speaking-voice-premium");
        await contrast("speaking: selected voice choice", oral.locator('button[aria-pressed="true"]').first());
        await oral.getByRole("button", { name: "Voix de l’application (gratuite)", exact: true }).click();
        await oral.getByRole("tab", { name: "Expressions", exact: true }).click();
        await shot(page, "speaking-rail-expressions");
        await oral.getByRole("tab", { name: "Mission", exact: true }).click();
        // Trap, then the recall tiles.
        const trap = tcfSpeakingExercise.turns[0].options.findIndex((option) => !option.fits);
        await ways.getByRole("button", { name: "Traduire : façon 1", exact: true }).click();
        await ways.getByRole("button", { name: `Dire de cette façon (${trap + 1})`, exact: true }).click();
        await expect(ways.getByText("Piège", { exact: true })).toBeVisible();
        await shot(page, "speaking-learn-trap");
        await scan(page, "speaking trap");
        await contrast("speaking: trap", ways);
        const model = modelOptionIndex(tcfSpeakingExercise.turns[0]);
        await ways.getByRole("button", { name: `Dire de cette façon (${model + 1})`, exact: true }).click();
        await expect(oral.getByText(/masquée le temps de reconstruire/)).toBeVisible();
        await shot(page, "speaking-learn-recall");
        await scan(page, "speaking recall");
        const keep = oral.getByRole("region", { name: "Retenir l’expression" });
        const bank = keep.getByLabel("Mots disponibles");
        const tiles = tcfSpeakingExercise.turns[0].keyPhrase.tiles;
        await bank.getByRole("button", { name: tiles[0], exact: true }).click();
        await shot(page, "speaking-learn-tiles");
        await contrast("speaking: placed tile", keep.locator('button[aria-pressed="true"]').first());
        for (const word of tiles.slice(1)) await bank.getByRole("button", { name: word, exact: true }).click();
        await keep.getByRole("button", { name: "Vérifier", exact: true }).click();
        await expect(ways.getByText("Bien dit", { exact: true })).toBeVisible();
        await shot(page, "speaking-learn-checked");
        const side = oral.getByRole("complementary", { name: "Repères de la scène" });
        await side.getByRole("tab", { name: "Grammaire", exact: true }).click();
        await side.getByRole("button", { name: "Analyser l’activité", exact: true }).click();
        await expect(side.getByText("Le conditionnel de politesse", { exact: true })).toBeVisible();
        await shot(page, "speaking-rail-grammar");
        await side.getByRole("tab", { name: "Vocabulaire", exact: true }).click();
        await shot(page, "speaking-rail-vocabulary");
        const aloud = oral.getByRole("region", { name: "Dites-le à voix haute" });
        await aloud.getByRole("button", { name: "Je l’ai dit à voix haute", exact: true }).click();
        await expect(aloud.getByRole("button", { name: "Dit à voix haute", exact: true })).toHaveAttribute("aria-pressed", "true");
        await shot(page, "speaking-learn-settled");
        await scan(page, "speaking settled");
        await contrast("speaking: dit à voix haute (pressed)", aloud.getByRole("button", { name: "Dit à voix haute", exact: true }));
        for (let index = 1; index < tcfSpeakingExercise.turns.length; index++) {
          await oral.getByRole("button", { name: "Moment suivant", exact: true }).click();
          await ways.getByRole("button", { name: `Dire de cette façon (${modelOptionIndex(tcfSpeakingExercise.turns[index]) + 1})`, exact: true }).click();
          await oral.getByRole("button", { name: "Voir l’expression", exact: true }).click();
          await expect(oral.getByRole("region", { name: "Dites-le à voix haute" })).toBeVisible();
        }
        await oral.getByRole("button", { name: "Passer à la répétition", exact: true }).click();
        await page.mouse.move(1000, 300);
        await shot(page, "speaking-repeat");
        await scan(page, "speaking repeat");
        await oral.getByRole("button", { name: "Écouter et répéter", exact: true }).click();
        await expect(oral.getByText("À vous : répétez à voix haute", { exact: true })).toBeVisible({ timeout: 15_000 });
        await oral.getByRole("button", { name: "Pause", exact: true }).click();
        await oral.getByRole("button", { name: "Mots clés", exact: true }).click();
        await shot(page, "speaking-repeat-keywords");
        await contrast("speaking: Mots clés (pressed)", oral.getByRole("button", { name: "Mots clés", exact: true }));
        await oral.getByRole("button", { name: "Intention seule", exact: true }).click();
        await oral.getByRole("button", { name: "Vérifier la ligne", exact: true }).first().click();
        await shot(page, "speaking-repeat-checked");
        await oral.getByRole("button", { name: "Jouer la scène", exact: true }).last().click();
        await shot(page, "speaking-scene-start");
        await scan(page, "speaking scene start");
        await oral.getByRole("button", { name: "Commencer la scène", exact: true }).click();
        await expect(oral.getByRole("timer")).toBeVisible({ timeout: 15_000 });
        await shot(page, "speaking-scene");
        await scan(page, "speaking scene");
        await oral.getByRole("button", { name: "Comparer maintenant", exact: true }).click();
        await expect(oral.getByText(/Votre réplique ·/)).toBeVisible();
        await shot(page, "speaking-scene-compare");
        await oral.getByRole("button", { name: "4 Simuler", exact: true }).click();
        await oral.getByRole("button", { name: tcfSpeakingExercise.checklist[0], exact: true }).click();
        await expect.poll(() => mock.state().progress.selfChecks[0]).toBe(true);
        await shot(page, "speaking-simulate");
        await scan(page, "speaking simulate");
        await contrast("speaking: self-check ticked", oral.locator('button[aria-pressed="true"]').first());
        await oral.getByRole("button", { name: "Terminer l’activité", exact: true }).click();
        await expect(oral.getByText("moments trouvés du premier coup", { exact: true })).toBeVisible();
        await shot(page, "speaking-summary");
        await scan(page, "speaking summary");
        save();
      });
    });
  }
});
