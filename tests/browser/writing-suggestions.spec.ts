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

test("paragraph ideas and grammar formulas insert only on explicit selection", async ({ page }) => {
  await page.goto("/text-analysis?mode=writing");
  const editor = page.getByRole("textbox", { name: "Votre texte libre en français" });
  const list = page.getByRole("listbox", { name: "Suggestions de mots et expressions" });
  const before = "Le festival était intéressant, mais ";
  await editor.fill(before);
  const contrast = list.getByRole("option", { name: "son organisation pourrait être améliorée", exact: true });
  await expect(contrast).toBeVisible();
  await expect(editor).toHaveValue(before);
  await contrast.click();
  await expect(editor).toHaveValue(before + "son organisation pourrait être améliorée");
  await editor.fill("si nous avions le temps, nous pour");
  const conditional = list.getByRole("option", { name: "pourrions", exact: true });
  await expect(conditional).toBeVisible();
  await conditional.hover();
  await expect(conditional).toHaveAttribute("aria-description", /verbe/);
  await conditional.click();
  await expect(editor).toHaveValue("si nous avions le temps, nous pourrions");
  await page.screenshot({ path: "test-results/paragraph-grammar-suggestions.png", fullPage: true });
});
test("local phrases insert with keyboard and click, preserve text, and can be dismissed", async ({
  page,
}) => {
  await page.goto("/text-analysis?mode=writing");
  const editor = page.getByRole("textbox", {
    name: "Votre texte libre en français",
  });
  await editor.fill("j'ai bes");
  const suggestions = page.getByRole("listbox", {
    name: "Suggestions de mots et expressions",
  });
  await expect(suggestions).toBeVisible({ timeout: 15000 });
  await expect(editor).toHaveValue("j'ai bes");
  await page.screenshot({
    path: "test-results/writing-suggestions-desktop.png",
    fullPage: true,
  });
  expect(await suggestions.getByRole("option").count()).toBeLessThanOrEqual(5);
  await editor.press("ArrowDown");
  await expect(editor).toHaveAttribute("aria-activedescendant", /.+/);
  await editor.press("Tab");
  await expect(editor).toHaveValue(/j'ai besoin/);
  await expect(editor).toBeFocused();
  await editor.fill("en ce qui ");
  await expect(suggestions).toBeVisible();
  await suggestions
    .getByRole("option", { name: "concerne", exact: true })
    .click();
  await expect(editor).toHaveValue("en ce qui concerne");
  await editor.fill("nous som");
  await expect(suggestions).toBeVisible();
  await expect(suggestions.getByRole("option").first()).toContainText("sommes");
  await editor.press("Escape");
  await expect(suggestions).toHaveCount(0);
  await expect(editor).toHaveValue("nous som");
  await page.waitForTimeout(300);
  await expect(suggestions).toHaveCount(0);
  const toolbar = page
    .getByRole("group", { name: "Caractères accentués" })
    .filter({ visible: true });
  const toggle = toolbar.getByRole("button", {
    name: "Désactiver les suggestions",
    exact: true,
  });
  await toggle.hover();
  await expect(page.getByRole("tooltip")).toContainText(
    "Désactiver les suggestions",
  );
  await toggle.click();
  await expect(
    toolbar.getByRole("button", {
      name: "Activer les suggestions",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "false");
  await editor.fill("j’ai bes");
  await page.waitForTimeout(350);
  await expect(suggestions).toHaveCount(0);
  await page.reload();
  await expect(
    toolbar.getByRole("button", {
      name: "Activer les suggestions",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "false");
});
test("global defaults and individual overrides persist, and reset restores inheritance", async ({
  page,
}) => {
  await page.goto("/settings?tab=learning");
  // 12.10 (9b35200b): the general choice is a Toggle switch in Réglages, no longer a pressed button.
  const global = page.getByRole("switch", {
    name: "Suggestions de mots et d’expressions",
    exact: true,
  });
  await expect(global).toBeChecked();
  await page.screenshot({
    path: "test-results/writing-suggestions-settings.png",
    fullPage: true,
  });
  await global.click();
  await expect(global).not.toBeChecked();
  await page.goto("/text-analysis?mode=writing");
  const toolbar = page
    .getByRole("group", { name: "Caractères accentués" })
    .filter({ visible: true });
  await toolbar
    .getByRole("button", { name: "Activer les suggestions", exact: true })
    .click();
  await expect(
    toolbar.getByRole("button", {
      name: "Désactiver les suggestions",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.goto("/settings?tab=learning");
  await expect(global).not.toBeChecked();
  await page
    .getByRole("button", {
      name: "Appliquer le choix général à tous les éditeurs",
      exact: true,
    })
    .click();
  await page.goto("/text-analysis?mode=writing");
  await expect(
    toolbar.getByRole("button", {
      name: "Activer les suggestions",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "false");
});
test("suggestion popup fits a mobile viewport and does not replace a selection or compose text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/text-analysis?mode=writing");
  const editor = page.getByRole("textbox", {
    name: "Votre texte libre en français",
  });
  await editor.fill("j'ai bes");
  const suggestions = page.getByRole("listbox", {
    name: "Suggestions de mots et expressions",
  });
  await expect(suggestions).toBeVisible();
  const box = await suggestions.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: "test-results/writing-suggestions-mobile.png",
    fullPage: true,
  });
  await editor.evaluate((field: HTMLTextAreaElement) =>
    field.setSelectionRange(0, 3),
  );
  await expect(suggestions).toHaveCount(0);
  await editor.dispatchEvent("compositionstart");
  await editor.fill("j’ai bes");
  await page.waitForTimeout(350);
  await expect(suggestions).toHaveCount(0);
  await editor.dispatchEvent("compositionend");
  await expect(suggestions).toBeVisible();
});

test("vocabulary changes request a fresh personal source and keep the source label", async ({
  page,
}) => {
  const requests: Array<{ before: string; refreshVocabulary: boolean }> = [];
  await page.route("**/api/writing/suggestions", async (route) => {
    const body = route.request().postDataJSON();
    requests.push(body);
    return route.fulfill({
      json: {
        suggestions: [
          {
            text: "microforêt",
            deleteBefore: 8,
            deleteAfter: 0,
            kind: "saved",
            score: 100,
          },
        ],
      },
    });
  });
  await page.goto("/text-analysis?mode=writing");
  const editor = page.getByRole("textbox", {
    name: "Votre texte libre en français",
  });
  await editor.fill("la microfor");
  const popup = page.getByRole("listbox", {
    name: "Suggestions de mots et expressions",
  });
  await expect(
    popup.getByRole("option", {
      name: "microforêt",
      exact: true,
    }),
  ).toBeVisible();
  expect(requests.at(-1)?.refreshVocabulary).toBe(true);
  await editor.fill("une microfor");
  await expect.poll(() => requests.at(-1)?.before).toBe("une microfor");
  expect(requests.at(-1)?.refreshVocabulary).toBe(false);
  await page.evaluate(() =>
    window.dispatchEvent(new Event("frenchprep:vocabulary-changed")),
  );
  await editor.fill("cette microfor");
  await expect.poll(() => requests.at(-1)?.before).toBe("cette microfor");
  expect(requests.at(-1)?.refreshVocabulary).toBe(true);
  await expect(
    popup.getByRole("option", {
      name: "microforêt",
      exact: true,
    }),
  ).toBeVisible();
});

test("construction continuations are optional and their explanations can be hidden", async ({
  page,
}) => {
  await page.goto("/text-analysis?mode=writing");
  const editor = page.getByRole("textbox", {
    name: "Votre texte libre en français",
  });
  await editor.fill("Il faut que nous pren");
  const list = page.getByRole("listbox", {
    name: "Suggestions de mots et expressions",
  });
  const option = list
    .getByRole("option")
    .filter({ has: page.locator("span", { hasText: /^prenions / }) })
    .first();
  await expect(option).toBeVisible({ timeout: 15000 });
  await option.hover();
  await expect(
    page.getByText(
      "Subjonctif présent après ce déclencheur, accord avec le sujet.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(editor).toHaveValue("Il faut que nous pren");
  // The note is one of the four choices beside the keys.
  const why = async () => {
    await page.getByRole("button", { name: "Types de suggestions", exact: true }).filter({ visible: true }).click();
    await page.getByRole("switch", { name: "Expliquer chaque suggestion", exact: true }).click();
    await page.keyboard.press("Escape");
    await editor.focus();
    await editor.press("End");
  };
  await why();
  await expect(option).toBeVisible();
  await option.hover();
  await expect(
    page.getByText(
      "Subjonctif présent après ce déclencheur, accord avec le sujet.",
      { exact: true },
    ),
  ).toHaveCount(0);
  await expect(editor).toBeFocused();
  await page.reload();
  await editor.fill("Il faut que nous pren");
  await expect(option).toBeVisible();
  await expect(
    page.getByText(
      "Subjonctif présent après ce déclencheur, accord avec le sujet.",
      { exact: true },
    ),
  ).toHaveCount(0);
  await why();
  await option.hover();
  await expect(
    page.getByText(
      "Subjonctif présent après ce déclencheur, accord avec le sujet.",
      { exact: true },
    ),
  ).toBeVisible();
  const completion = await option.locator("span").filter({ hasText: /\S/ }).innerText();
  await option.click();
  await expect(editor).toHaveValue(`Il faut que nous ${completion}`);
  await editor.fill("Ce texte est terminé.");
  await expect(list).toHaveCount(0);
  await expect(editor).toHaveValue("Ce texte est terminé.");
});

test("the card stays small, and each line says what it is", async ({
  page,
}) => {
  await page.goto("/text-analysis?mode=writing");
  const editor = page.getByRole("textbox", {
    name: "Votre texte libre en français",
  });
  await editor.fill("Une fête culturelle, au");
  const list = page.getByRole("listbox", {
    name: "Suggestions de mots et expressions",
  });
  await expect(list).toBeVisible();
  await list.getByRole("option").last().hover();
  // What it is stands on its own line, as a picture that can be named.
  await expect(list.getByRole("option").last().locator("[title]").first()).toBeVisible();
  await expect(list).not.toContainText("Votre vocabulaire");
  await expect(list).not.toContainText("«");
  await expect(list).not.toContainText("»");
  expect((await list.boundingBox())!.height).toBeLessThan(260);
  await page.screenshot({
    path: "test-results/writing-suggestions-compact.png",
    fullPage: true,
  });
});
