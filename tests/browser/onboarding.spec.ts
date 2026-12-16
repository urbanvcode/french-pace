// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, whenHydrated } from "./fixtures";

/**
 * The first-run welcome, the guided tour, Aide and « Signaler un problème » (2.0.10, public release).
 * An automated browser never gets the welcome by itself, so the test opens it as Aide does.
 * FRENCHPREP_REVIEW_SHOTS=1 keeps screenshots in tmp/onboarding-shots for review.
 */
const SHOTS =
  process.env.FRENCHPREP_REVIEW_SHOTS === "1"
    ? path.join("tmp", "onboarding-shots")
    : "";
async function shot(
  page: import("./fixtures").Page,
  name: string,
  fullPage = false,
) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
}

test("the welcome walks through the app, your own AI and the tour, in French or English", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto("/aide");
  const replay = page.getByRole("button", {
    name: /Revoir l'accueil|See the welcome again/,
  });
  await whenHydrated(replay);
  // The page's own language switch first, so the test reads French.
  await page.getByRole("tab", { name: "Français" }).first().click();
  await replay.click();

  const dialog = page.getByRole("dialog", {
    name: "Bienvenue dans FrenchPrep",
  });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Gratuit pour un usage personnel");
  await shot(page, "1-welcome-fr");

  await dialog.getByRole("tab", { name: "English" }).click();
  await expect(
    page.getByRole("dialog", { name: "Welcome to FrenchPrep" }),
  ).toBeVisible();
  await shot(page, "2-welcome-en");
  await page.getByRole("dialog").getByRole("tab", { name: "Français" }).click();

  // Settings: theme and menu change at once, and stay changed.
  await page.getByRole("button", { name: "Suivant" }).click();
  const settings = page.getByRole("dialog", { name: "Vos réglages" });
  await expect(settings).toBeVisible();
  await settings.getByRole("tab", { name: "Sombre" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.waitForTimeout(800);
  await shot(page, "2b-welcome-settings-dark");
  await settings.getByRole("tab", { name: "Clair" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await settings.getByRole("tab", { name: "Compact" }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-sidebar-hidden",
    "true",
  );
  await settings.getByRole("tab", { name: "Complet" }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-sidebar-hidden",
    "false",
  );

  await page.getByRole("button", { name: "Suivant" }).click();
  const ai = page.getByRole("dialog", { name: "Connectez votre IA" });
  await expect(ai).toContainText("ChatGPT · Codex (Luna)");
  await expect(
    ai.getByRole("link", { name: "Ouvrir IA et connexions" }),
  ).toHaveAttribute("href", "/settings?tab=ai");
  await shot(page, "3-welcome-ai");

  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByRole("button", { name: "Faire la visite" }).click();

  const card = page.getByRole("dialog", { name: "Le menu" });
  await expect(card).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Une visite rapide ?" }),
  ).toHaveCount(0);
  await page.waitForTimeout(400);
  await shot(page, "4-tour-menu");
  for (let i = 0; i < 6; i++)
    await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByRole("dialog", { name: "Compétences" })).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, "4b-tour-skills");
  for (let i = 0; i < 6; i++)
    await page.getByRole("button", { name: /Précédent/ }).click();
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(
    page.getByRole("dialog", { name: "Tableau de bord" }),
  ).toBeVisible();
  // The lit window sits over the menu row it explains.
  const row = await page.locator('[data-menu-row="/"]').boundingBox();
  await expect
    .poll(async () => {
      const lit = await page.locator("[data-tour-spotlight]").boundingBox();
      return lit && row
        ? Math.abs(lit.x + 6 - row.x) < 2 && Math.abs(lit.y + 6 - row.y) < 2
        : false;
    })
    .toBe(true);
  await expectCardOnScreen(page);
  await shot(page, "5-tour-home");

  // The bottom buttons, one by one: the bell is lit where it sits.
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("dialog", { name: "Notifications" }),
  ).toBeVisible();
  await expect
    .poll(async () => {
      const bell = await page
        .locator('[data-shelf-button="bell"]')
        .boundingBox();
      const lit = await page.locator("[data-tour-spotlight]").boundingBox();
      return (
        !!bell &&
        !!lit &&
        Math.abs(lit.x + 6 - bell.x) < 3 &&
        Math.abs(lit.y + 6 - bell.y) < 3
      );
    })
    .toBe(true);
  await expectCardOnScreen(page);
  await shot(page, "5b-tour-bell");
  // Réglages: the footer's link, brought into view.
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog", { name: "Réglages" })).toBeVisible();
  await expect(page.locator("[data-tour-spotlight]")).toBeVisible();
  await expectCardOnScreen(page);
  await page.waitForTimeout(400);
  await shot(page, "5c-tour-settings");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-tour-layer]")).toHaveCount(0);
});

test("Aide explains the app, the licence and updates, and opens the problem report", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/aide");
  await whenHydrated(
    page.getByRole("button", { name: /Commencer la visite|Start the tour/ }),
  );
  await page.getByRole("tab", { name: "Français" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Aide", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText("PolyForm Noncommercial 1.0.0")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Licences des autres" }),
  ).toHaveAttribute("href", /THIRD-PARTY-NOTICES\.md$/);
  await expect(
    page.getByRole("switch", {
      name: "Chercher une nouvelle version chaque jour",
    }),
  ).toBeVisible();
  // Short questions open on a click.
  const question = page.getByText("Est-ce que je dois payer ?");
  await question.click();
  await expect(
    page.getByText("Non, FrenchPrep est gratuit.", { exact: false }),
  ).toBeVisible();
  // Each space is a tile that opens its guide.
  await expect(
    page.locator('a[href="/aide/planifier"]', {
      hasText: "Votre programme, jour par jour",
    }),
  ).toBeVisible();
  await shot(page, "6-aide", true);
  await page.getByRole("tab", { name: "English" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Help", level: 1 }),
  ).toBeVisible();
  await shot(page, "6b-aide-en");
  await page.getByRole("tab", { name: "Français" }).first().click();

  await page.getByRole("button", { name: "Report a problem" }).first().click();
  const report = page.getByRole("dialog", { name: "Report a problem" });
  await expect(report).toBeVisible();
  await expect(report.locator("pre")).toContainText("### Environment");
  await expect(report.locator("pre")).not.toContainText("@");
  await shot(page, "7-report");
});

/** The tour's card sits wholly inside the window. */
async function expectCardOnScreen(page: import("./fixtures").Page) {
  const size = page.viewportSize()!;
  await expect
    .poll(async () => {
      const card = await page
        .locator("[data-tour-layer] [role=dialog]")
        .boundingBox();
      return (
        !!card &&
        card.x >= 0 &&
        card.y >= 0 &&
        card.x + card.width <= size.width &&
        card.y + card.height <= size.height
      );
    })
    .toBe(true);
}

test("the tour works with the compact menu: it opens the circle and lights each icon", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:sidebar-hidden", "true"),
  );
  await page.goto("/aide");
  const start = page.getByRole("button", {
    name: /Commencer la visite|Start the tour/,
  });
  await whenHydrated(start);
  await page.getByRole("tab", { name: "Français" }).first().click();
  await start.click();

  // The menu step lights the circle.
  await expect(page.getByRole("dialog", { name: "Le menu" })).toBeVisible();
  await expectCardOnScreen(page);
  await expect(page.locator("[data-tour-spotlight]")).toBeVisible();
  await page.waitForTimeout(300);
  await shot(page, "8-compact-menu");

  // Home lights its icon in the opened circle.
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(
    page.getByRole("dialog", { name: "Tableau de bord" }),
  ).toBeVisible();
  await expect
    .poll(async () => {
      const icon = await page.locator('[data-menu-drop="/"]').boundingBox();
      const lit = await page.locator("[data-tour-spotlight]").boundingBox();
      return (
        !!icon &&
        !!lit &&
        Math.abs(lit.x + 6 - icon.x) < 3 &&
        Math.abs(lit.y + 6 - icon.y) < 3
      );
    })
    .toBe(true);
  await expectCardOnScreen(page);
  await shot(page, "9-compact-home");

  // Moving on with the card's buttons keeps the circle open; the end folds it.
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByRole("dialog", { name: "Planifier" })).toBeVisible();
  await expect(page.locator("[data-menu-circle]")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-tour-layer]")).toHaveCount(0);
  await expect(page.locator("[data-menu-circle]")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});
