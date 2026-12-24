// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, type Locator, type Page } from "./fixtures";
import { audioUrl, cachedVersion, setupAudio } from "./last-screens-mocks";
import { attributeColours, lowContrast, pixelContrast } from "./capture-helpers";

/**
 * Evidence for 9.1c's last two screens: the audio studio (the speaking player has its own spec). Runs only when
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
    });
  }
});
