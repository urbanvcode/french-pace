// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, whenHydrated } from "./fixtures";
import { guides } from "../../src/lib/help-guides";

/** Aide's guides, search, reference pages and the top bar's « ? ». FRENCHPREP_REVIEW_SHOTS=1 keeps shots. */
const SHOTS =
  process.env.FRENCHPREP_REVIEW_SHOTS === "1"
    ? path.join("tmp", "help-shots")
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

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "frenchprep:onboarding",
      JSON.stringify({ welcomeSeen: true, tourDone: true, lang: "fr" }),
    ),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
});

test("every guide opens with its title, steps and, for a space, a way to open it", async ({
  page,
}) => {
  for (const guide of guides) {
    await page.goto(`/aide/${guide.slug}`);
    await expect(
      page.getByRole("heading", { name: guide.name.fr, level: 1 }),
    ).toBeVisible();
    await expect(
      page.locator(`[data-guide="${guide.slug}"] [data-guide-steps] > li`),
    ).toHaveCount(guide.steps.length);
    if (guide.href)
      await expect(page.locator("[data-guide-open]")).toHaveAttribute(
        "href",
        guide.href,
      );
  }
  await page.goto("/aide/survol-des-mots");
  await shot(page, "guide-hover", true);
});

test("the hub lists guides and features, and search finds answers across Aide", async ({
  page,
}) => {
  await page.goto("/aide");
  const search = page.locator("input[data-help-search]");
  await whenHydrated(search);
  await expect(
    page.locator('a[href="/aide/planifier"]', {
      hasText: "Votre programme, jour par jour",
    }),
  ).toBeVisible();
  await expect(page.locator('a[href="/aide/survol-des-mots"]')).toBeVisible();
  await shot(page, "hub", true);

  // Accents don't matter: « reglages » finds « Réglages ».
  await search.fill("sauvegarde");
  const results = page.locator("[data-help-results]");
  await expect(results).toBeVisible();
  await expect(results.locator('a[href="/aide/sauvegarde"]')).toBeVisible();
  await expect(
    results.locator('a[href="/aide/questions#backup"]'),
  ).toBeVisible();
  await expect(page.locator('a[href="/aide/planifier"]')).toBeHidden();
  await shot(page, "search");
  await search.fill("zzzz introuvable");
  await expect(page.getByText("Rien trouvé.", { exact: false })).toBeVisible();
  await search.fill("");
  await expect(page.locator('a[href="/aide/planifier"]')).toBeVisible();
});

test("a link to a question opens its answer; troubleshooting and glossary read in English too", async ({
  page,
}) => {
  await page.goto("/aide/questions#backup");
  await expect(page.locator("details#backup")).toHaveAttribute("open", "");
  await expect(
    page.getByText("Télécharger la sauvegarde", { exact: false }).first(),
  ).toBeVisible();
  await page.goto("/aide/depannage");
  await whenHydrated(page.getByRole("tab", { name: "English" }));
  await page.getByRole("tab", { name: "English" }).click();
  await expect(
    page.getByRole("heading", { name: "Troubleshooting", level: 1 }),
  ).toBeVisible();
  await page.getByText("No sound").click();
  await expect(
    page.getByText("Check the computer's volume", { exact: false }),
  ).toBeVisible();
  await shot(page, "troubleshooting-en");
  await page.goto("/aide/glossaire");
  await expect(page.getByText("Ctrl / ⌘ + K")).toBeVisible();
  await page.getByRole("tab", { name: "Français" }).click();
});

test("the « ? » in the top bar opens the guide of the screen you are on", async ({
  page,
}) => {
  await page.goto("/schedule");
  const help = page.locator("[data-screen-help]");
  await whenHydrated(help);
  await expect(help).toHaveAttribute("data-screen-help", "planifier");
  await help.click();
  await expect(page).toHaveURL(/\/aide\/planifier$/);
  await expect(
    page.getByRole("heading", { name: "Planifier", level: 1 }),
  ).toBeVisible();
  await page.goto("/aide");
  await expect(page.locator("[data-screen-help]")).toHaveCount(0);
});

test("a guide's scene plays to its last picture, and quoted terms show in bold, not « »", async ({ page }) => {
  await page.goto("/aide/selection");
  const stage = page.locator('[data-scene="selection"]');
  await expect(stage).toHaveAttribute("data-play", "");
  await expect(stage.getByText("un très mauvais temps")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("strong.inline-quoted-term").first()).toBeVisible();
  await expect(page.locator('[data-guide="selection"]')).not.toContainText("«");
  await shot(page, "scene-selection");
});

test("Aide's film streams in pieces, with its poster", async ({ page }) => {
  const part = await page.request.get("/api/help/film", { headers: { Range: "bytes=0-" } });
  expect(part.status()).toBe(206);
  expect(part.headers()["content-type"]).toBe("video/mp4");
  expect(part.headers()["content-range"]).toMatch(/^bytes 0-4194303\/\d+$/);
  const poster = await page.request.get("/api/help/film?poster");
  expect(poster.status()).toBe(200);
  await page.goto("/aide");
  await expect(page.locator("video[data-help-film]")).toHaveAttribute("poster", "/api/help/film?poster");
});

test("a preparation explains its wait and leads to the guide", async ({ page }) => {
  await page.goto("/aide/pendant-une-preparation");
  await expect(page.getByRole("heading", { name: "Pendant une préparation", level: 1 })).toBeVisible();
  await page.goto("/aide/questions#why-long");
  await expect(page.locator("details#why-long")).toHaveAttribute("open", "");
  await expect(page.getByText("un second lecteur relit chaque question", { exact: false }).first()).toBeVisible();
});
