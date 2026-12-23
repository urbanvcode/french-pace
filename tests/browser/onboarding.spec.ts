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
  await page.goto("/aide?room=film");
  const replay = page.getByRole("button", {
    name: /Revoir l’accueil|See the welcome again/,
  });
  await whenHydrated(replay);
  // The page's own language switch first, so the test reads French.
  await page.getByRole("tab", { name: "Français" }).first().click();
  await replay.click();

  const ask = page.locator("[data-welcome-step]");
  const title = (name: string | RegExp) => expect(ask.getByRole("heading", { level: 1, name })).toBeVisible();
  const on = () => ask.getByRole("button", { name: "Continuer" }).click();
  const pick = async (group: string, name: RegExp) => {
    const tile = ask.getByRole("group", { name: group }).getByRole("button", { name });
    await tile.click();
    await expect(tile).toHaveAttribute("aria-pressed", "true");
  };
  const kept = (key: string) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "{}"), key);
  await title("Comment vous appelez-vous ?");
  await expect(ask).toContainText("Gratuit pour un usage personnel");
  await expect(ask.getByRole("list", { name: "Étapes" }).getByRole("button")).toHaveCount(8);
  // The page behind can't be reached.
  expect(await page.locator("main").first().evaluate((el) => !!el.closest("[inert]"))).toBe(true);
  await ask.getByRole("tab", { name: "English" }).click();
  await title("What’s your name?");
  await ask.getByRole("tab", { name: "Français" }).click();
  // The name is the one Profil keeps; Entrée goes on.
  await ask.getByRole("textbox").fill("Camille");
  await expect(ask).toContainText("Bonjour Camille");
  await shot(page, "1-welcome-fr");
  await ask.getByRole("textbox").press("Enter");
  await expect.poll(() => page.evaluate(() => fetch("/api/settings/profile").then((r) => r.json()).then((x) => x.name))).toBe("Camille");

  await title("Où en êtes-vous ?");
  await pick("Votre niveau", /^A2/);
  expect(await kept("frenchprep:learning-preferences")).toMatchObject({ defaultLevel: "A2" });
  await on();
  await title("Que visez-vous ?");
  await pick("Votre but", /TEF Canada/);
  await on();
  await title("Combien de temps par jour ?");
  await pick("Par jour", /^1 h$/);
  await ask.getByRole("group", { name: "Vos jours" }).getByRole("button", { name: "samedi" }).click();
  await expect(ask).toContainText("6 h");
  expect(await kept("frenchprep:plan-draft")).toMatchObject({ track: "exam", examType: "tef", minutes: 60, weekdays: [1, 2, 3, 4, 5, 6] });
  await on();

  // The look changes at once, and stays changed.
  await title("Quelle allure lui donner ?");
  const html = page.locator("html");
  await pick("Thème", /^Sombre/);
  await expect(html).toHaveAttribute("data-theme", "dark");
  await shot(page, "2-welcome-look-dark");
  await pick("Thème", /^Clair/);
  await expect(html).toHaveAttribute("data-theme", "light");
  await pick("Menu", /grille/);
  await expect(html).toHaveAttribute("data-menu", "grid");
  await pick("Menu", /rail/);
  await expect(html).toHaveAttribute("data-menu", "rail");
  await pick("Menu", /complet/);
  await expect(html).toHaveAttribute("data-menu", "full");
  await pick("Taille du texte", /^Grand$/);
  await expect(html).toHaveAttribute("data-text-size", "large");
  await pick("Taille du texte", /^Texte normal$/);
  await on();

  await title("Qu’est-ce qui vous aide ?");
  await ask.locator("label", { hasText: "Audio automatique" }).click();
  expect(await kept("frenchprep:learning-preferences")).toMatchObject({ audioAutoplay: true });
  await pick("Vos phrases d’oral", /ravie/);
  await expect(ask).toContainText("Je suis ravie de vous rencontrer.");
  await expect.poll(() => page.evaluate(() => fetch("/api/settings/learner-address").then((r) => r.json()).then((x) => x.address))).toBe("feminine");
  await on();

  // Which AI: whether it is connected, and the way to connect it.
  await title("Quelle IA avez-vous ?");
  await expect(ask.locator("[data-welcome-ai]")).toBeVisible();
  await pick("Votre IA", /^Pas encore/);
  await expect(ask.locator("[data-welcome-ai]")).toHaveCount(0);
  await on();

  await title("Tout est prêt, Camille.");
  await expect(ask).toContainText("TEF Canada");
  await expect(ask.getByRole("link", { name: /Essayer la démo/ })).toHaveAttribute("href", "/flashcards?tab=activities");
  await expect(ask.getByRole("link", { name: /Créer mon programme/ })).toHaveAttribute("href", "/schedule");
  await shot(page, "3-welcome-ready");
  await ask.getByRole("button", { name: /Faire la visite/ }).click();
  await expect(ask).toHaveCount(0);

  // The tour: the card stands still, the light goes to each thing.
  await expect(page.getByRole("dialog", { name: "Chaque matin, commencez ici." })).toBeVisible();
  await expectLit(page, '[data-menu-row="/"]');
  const card = await page.locator("[data-tour-layer] [role=dialog]").boundingBox();
  await shot(page, "4-tour-home");
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByRole("dialog", { name: "Votre chemin, jour après jour." })).toBeVisible();
  await expectLit(page, '[data-menu-row="/schedule"]');
  expect(await page.locator("[data-tour-layer] [role=dialog]").boundingBox()).toEqual(card);
  // A chapter's name goes to its first stop.
  await page.locator("[data-tour-layer]").getByRole("button", { name: "L’application" }).click();
  await expectLit(page, '[data-shelf-button="bell"]');
  await page.keyboard.press("ArrowRight");
  await expectLit(page, '[data-shelf-button="user"]');
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog", { name: "Et l’aide n’est jamais loin." })).toBeVisible();
  await expectCardOnScreen(page);
  await page.getByRole("button", { name: "À vous !" }).click();
  await expect(page.locator("[data-tour-layer]")).toHaveCount(0);
});

test("Aide explains the app, says where this version stands, and opens the problem report", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.route("**/api/app/update*", (route) =>
    route.fulfill({ json: { current: "2.0.13", latest: "2.0.99", newer: true, url: "https://github.com/urbanvcode/french-pace/releases/tag/v2.0.99", enabled: route.request().method() !== "POST" } }),
  );
  await page.goto("/aide");
  await whenHydrated(page.getByRole("tab", { name: "Français" }).first());
  await page.getByRole("tab", { name: "Français" }).first().click();
  await expect(page.getByRole("heading", { name: "Que cherchez-vous ?", level: 1 })).toBeVisible();
  // The sign on the first screen, then the page behind it.
  const sign = page.locator("[data-help-version]");
  await expect(sign).toHaveAttribute("data-help-version", "newer");
  await expect(sign).toContainText("2.0.99");
  await sign.click();
  await expect(page.getByRole("link", { name: "Obtenir la mise à jour" })).toHaveAttribute("href", /v2\.0\.99$/);
  const daily = page.getByRole("switch", { name: "Chercher une nouvelle version chaque jour" });
  await expect(daily).toBeChecked();
  await page.locator("label", { has: daily }).click();
  await expect(daily).not.toBeChecked();
  await expect(page.getByRole("link", { name: "Licences des autres" })).toHaveAttribute("href", "/aide/licences");
  await shot(page, "6-aide", true);
  await page.goto("/aide/questions#cost");
  await expect(page.locator("details#cost")).toHaveAttribute("open", "");

  await page.goto("/aide");
  await page.getByRole("button", { name: "Un problème ?" }).click();
  const report = page.getByRole("dialog", { name: "Report a problem" });
  await expect(report).toBeVisible();
  await expect(report.locator("pre")).toContainText("### Environment");
  await expect(report.locator("pre")).not.toContainText("@");
  await shot(page, "7-report");
});

/** The light has come to rest around the thing it explains. */
async function expectLit(page: import("./fixtures").Page, selector: string) {
  await expect
    .poll(async () => {
      const [thing, light] = [await page.locator(selector).first().boundingBox(), await page.locator("[data-tour-spotlight]").boundingBox()];
      return !!thing && !!light && Math.abs(light.x + 6 - thing.x) < 3 && Math.abs(light.y + 6 - thing.y) < 3;
    })
    .toBe(true);
}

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
  await page.goto("/aide?room=tour");
  await whenHydrated(page.getByRole("tab", { name: "Français" }).first());
  await page.getByRole("tab", { name: "Français" }).first().click();
  // One chapter only, from its own card.
  await page.getByRole("button", { name: /^Apprendre/ }).click();
  await expect(page.getByRole("dialog", { name: "Écouter, lire, écrire, parler." })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-tour-layer]")).toHaveCount(0);

  await page.getByRole("button", { name: "Tout voir" }).click();
  await expect(page.getByRole("dialog", { name: "Chaque matin, commencez ici." })).toBeVisible();
  await expectLit(page, '[data-menu-drop="/"]');
  await expectCardOnScreen(page);
  await shot(page, "9-compact-home");
  // Going on keeps the circle open; the end folds it.
  await page.getByRole("button", { name: "Suivant" }).click();
  await expectLit(page, '[data-menu-drop="/schedule"]');
  await expect(page.locator("[data-menu-circle]")).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-tour-layer]")).toHaveCount(0);
  await expect(page.locator("[data-menu-circle]")).toHaveAttribute("aria-expanded", "false");
});

test("the tour works with the rail and the one button: it opens each group and lights the place in it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.addInitScript(() => {
    localStorage.setItem("frenchprep:sidebar-hidden", "rail");
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "light", accent: "green", rowStyle: "button" }));
  });
  await page.goto("/aide?room=tour");
  await whenHydrated(page.getByRole("tab", { name: "Français" }).first());
  await page.getByRole("tab", { name: "Français" }).first().click();
  await page.getByRole("button", { name: "Tout voir" }).click();
  const rail = '[data-app-menu="rail"] ';
  const next = page.getByRole("button", { name: "Suivant" });
  for (const place of ['[data-menu-row="/"]', '[data-menu-row="/schedule"]', '[data-menu-row="/flashcards"]', '[data-menu-row="/progress"]', "[data-menu-skills]", '[data-menu-row="/vocabulary"]', '[data-menu-row="/grammar"]']) {
    await expectLit(page, rail + place);
    await next.click();
  }
  await next.click();
  await expectLit(page, '[data-shelf-button="hub"]');
  await expect(page.locator("html")).not.toHaveAttribute("data-menu-open", "");
});
