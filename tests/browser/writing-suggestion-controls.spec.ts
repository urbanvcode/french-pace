// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
});

test("global suggestion types inherit, per-editor choices persist and reset restores inheritance", async ({
  page,
}) => {
  await page.goto("/settings?tab=learning");
  const types = page.getByRole("group", {
    name: "Types de suggestions par défaut",
    exact: true,
  });
  await types
    .getByRole("switch", { name: "Grammaire et conjugaison", exact: true })
    .click();
  await page.goto("/text-analysis?mode=writing");
  await expect(
    page.getByRole("textbox", { name: "Votre texte libre en français" }),
  ).toBeVisible();
  const options = page.getByRole("button", {
    name: "Types de suggestions",
    exact: true,
  });
  await options.click();
  const dialog = page.getByRole("dialog", {
    name: "Types de suggestions pour cet éditeur",
    exact: true,
  });
  const grammar = dialog.getByRole("switch", {
    name: "Grammaire et conjugaison",
    exact: true,
  });
  await expect(grammar).not.toBeChecked();
  await grammar.click();
  await dialog
    .getByRole("switch", { name: "Expressions", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Fermer les options", exact: true })
    .click();
  const editor = page.getByRole("textbox", {
    name: "Votre texte libre en français",
  });
  const requested = page.waitForRequest(
    (request) =>
      request.url().includes("/api/writing/suggestions") &&
      request.method() === "POST",
  );
  await editor.fill("si nous avions le temps, nous pour");
  expect((await requested).postDataJSON().types).toEqual({
    word: true,
    expression: false,
    construction: true,
  });
  await expect(
    page.getByRole("option", { name: "pourrions", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "Votre texte libre en français" }),
  ).toBeVisible();
  await options.click();
  await expect(grammar).toBeChecked();
  await expect(
    dialog.getByRole("switch", { name: "Expressions", exact: true }),
  ).not.toBeChecked();
  await page.goto("/settings?tab=learning");
  await types.getByRole("switch", { name: "Mots", exact: true }).click();
  await page.goto("/text-analysis?mode=writing");
  await expect(editor).toBeVisible();
  await options.click();
  await expect(
    dialog.getByRole("switch", { name: "Mots", exact: true }),
  ).not.toBeChecked();
  await expect(grammar).toBeChecked();
  await expect(
    dialog.getByRole("switch", { name: "Expressions", exact: true }),
  ).not.toBeChecked();
  await dialog
    .getByRole("button", {
      name: "Reprendre les réglages généraux",
      exact: true,
    })
    .click();
  await expect(grammar).not.toBeChecked();
  await expect(
    dialog.getByRole("switch", { name: "Expressions", exact: true }),
  ).toBeChecked();
  await dialog.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(options).toBeFocused();
  await page.goto("/settings?tab=learning");
  await page
    .getByRole("button", {
      name: "Appliquer le choix général à tous les éditeurs",
      exact: true,
    })
    .click();
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("frenchprep:writing-suggestions")!)
          .typeOverrides,
    ),
  ).toEqual({});
});

test("all types off pauses requests and the menu fits on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/text-analysis?mode=writing");
  await expect(
    page.getByRole("textbox", { name: "Votre texte libre en français" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Types de suggestions", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Types de suggestions pour cet éditeur",
    exact: true,
  });
  for (const name of ["Mots", "Expressions", "Grammaire et conjugaison"])
    await dialog.getByRole("switch", { name, exact: true }).click();
  await expect(dialog).toContainText("Aucun type sélectionné");
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: "test-results/suggestion-type-menu-mobile.png",
    fullPage: true,
  });
  await dialog
    .getByRole("button", { name: "Fermer les options", exact: true })
    .click();
  let requests = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/writing/suggestions")) requests++;
  });
  await page
    .getByRole("textbox", { name: "Votre texte libre en français" })
    .fill("j’ai bes");
  await expect(
    page.getByRole("listbox", { name: "Suggestions de mots et expressions" }),
  ).toHaveCount(0);
  await expect.poll(() => requests).toBe(0);
});

test("editor suggestion controls stay centered, animate and fit light, dark and reduced-motion layouts", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:sidebar-hidden", "true"),
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/text-analysis");
  const tools = page.getByRole("group", {
    name: "Aides à l’écriture",
    exact: true,
  });
  const trigger = tools.getByRole("button", {
    name: "Types de suggestions",
    exact: true,
  });
  const dialog = page.getByRole("dialog", {
    name: "Types de suggestions pour cet éditeur",
    exact: true,
  });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(trigger).toBeEnabled();
    const toggle = tools.getByRole("button", {
      name: /(?:Activer|Désactiver) les suggestions/,
      exact: false,
    });
    await toggle.hover();
    await expect(toggle).toHaveCSS("border-radius", "50%");
    await trigger.focus();
    await expect(trigger).toHaveCSS("border-radius", "50%");
    await tools.screenshot({
      path: `.tmp-ui/suggestion-toolbar-${width}.png`,
      animations: "disabled",
    });
    const aligned = await tools.evaluate((group) => {
      const capsule = group.getBoundingClientRect();
      return [...group.querySelectorAll("button")].every((button) => {
        const box = button.getBoundingClientRect(),
          icon = button.querySelector("svg")!.getBoundingClientRect();
        return (
          box.left >= capsule.left &&
          box.right <= capsule.right &&
          box.top >= capsule.top &&
          box.bottom <= capsule.bottom &&
          Math.abs(icon.left + icon.width / 2 - (box.left + box.width / 2)) <
            1 &&
          Math.abs(icon.top + icon.height / 2 - (box.top + box.height / 2)) < 1
        );
      });
    });
    expect(aligned).toBe(true);
    const animated = await trigger.evaluate(async (button) => {
      (button as HTMLButtonElement).click();
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      return document
        .getElementById(button.getAttribute("aria-controls")!)!
        .getAnimations()
        .some((animation) => animation.playState === "running");
    });
    expect(animated).toBe(true);
    await expect(dialog).toBeVisible();
    await expect(dialog).toBeFocused();
    const word = dialog.getByRole("switch", { name: "Mots", exact: true });
    const thumb = word.locator("span").last();
    const before = await thumb.boundingBox();
    const wasChecked = await word.isChecked();
    await word.click();
    await expect(word).toHaveAttribute("aria-checked", String(!wasChecked));
    await expect
      .poll(
        async () =>
          ((await thumb.boundingBox())!.x - before!.x) * (wasChecked ? -1 : 1),
      )
      .toBeGreaterThan(10);
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: `.tmp-ui/suggestion-options-${width}.png`,
      fullPage: true,
      animations: "disabled",
    });
    await dialog.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  }
  await trigger.click();
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await page.screenshot({
    path: ".tmp-ui/suggestion-options-dark.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.locator("h1").first().click();
  await expect(dialog).toBeHidden();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await trigger.click();
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate((element) => element.getAnimations().length),
  ).toBe(0);
  await dialog.press("Escape");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    document.documentElement.dataset.reducedMotion = "true";
  });
  await trigger.click();
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate((element) => element.getAnimations().length),
  ).toBe(0);
});

test("learning panels use full-surface controls, preserve preferences and fit small screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto("/settings?tab=learning");
  // 12.10: switches are the shared Toggle, built on a real checkbox that is never shown.
  await expect(page.locator('main input[type="checkbox"]:not([role="switch"])')).toHaveCount(0);
  const motion = page.getByRole("switch", {
    name: "Réduire les animations",
    exact: true,
  });
  await motion.click();
  await expect(motion).toBeChecked();
  const large = page.getByRole("tab", { name: "Plus grand", exact: true });
  await large.click();
  await expect(page.locator("html")).toHaveAttribute("data-text-size", "large");
  await page.reload();
  await expect(motion).toBeChecked();
  await expect(large).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Normal", exact: true }).click();
  await page.screenshot({
    path: "test-results/learning-controls-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: "test-results/learning-controls-mobile.png",
    fullPage: true,
  });
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await page.screenshot({
    path: "test-results/learning-controls-dark.png",
    fullPage: true,
  });
});
