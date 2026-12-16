// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";

// The frost setting and the shared controls, as a learner uses them.
async function openSettings(page: Page, stored?: Record<string, unknown>) {
  if (stored)
    await page.addInitScript((stored) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem("frenchprep:appearance", JSON.stringify(stored));
        sessionStorage.setItem("seeded", "1");
      }
    }, stored);
  await page.goto("/settings");
  await expect(page.locator("[data-frost-setting]")).toBeVisible();
}

const frostOnRoot = (page: Page) =>
  page.evaluate(() =>
    document.documentElement.style.getPropertyValue("--frost"),
  );
const stored = (page: Page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("frenchprep:appearance") || "{}"),
  );

test.beforeEach(() => {
  expect(process.env.FRENCHPREP_TEST_DATABASE_URL).toBeTruthy();
  expect(process.env.FRENCHPREP_BLOCK_AI).toBe("1");
});

test("the frost slider drives --frost live, saves, and survives a reload", async ({
  page,
}) => {
  await openSettings(page);
  const slider = page.locator("[data-frost-setting]").getByRole("slider", { name: /Dépoli/ });
  await expect(slider).toHaveValue("0.6");
  await slider.focus();
  await page.keyboard.press("End");
  await expect.poll(() => frostOnRoot(page)).toBe("1");
  expect((await stored(page)).frost).toBe(1);

  const blur = await page.evaluate(
    () =>
      getComputedStyle(
        document.querySelector("[data-frost-setting] .material-frost")!,
      ).backdropFilter,
  );
  expect(blur).toContain("blur(40px)");

  await page.keyboard.press("Home");
  await expect.poll(() => frostOnRoot(page)).toBe("0");
  await page.reload();
  await expect(
    page.locator("[data-frost-setting]").getByRole("slider", { name: /Dépoli/ }),
  ).toHaveValue("0");
  await expect.poll(() => frostOnRoot(page)).toBe("0");
});

test("changing the theme or accent keeps the frost value", async ({ page }) => {
  await openSettings(page, { theme: "light", accent: "green", frost: 0.25 });
  await expect.poll(() => frostOnRoot(page)).toBe("0.25");
  await page.getByRole("tab", { name: /Sombre/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await stored(page)).toMatchObject({ theme: "dark", frost: 0.25 });
  await expect.poll(() => frostOnRoot(page)).toBe("0.25");
  await page.getByRole("button", { name: "Océan" }).click();
  expect(await stored(page)).toMatchObject({ accent: "blue", frost: 0.25 });
});

test("a saved value that is out of range or not a number can't break the glass", async ({
  page,
}) => {
  await openSettings(page, { theme: "light", frost: 9 });
  await expect(
    page.locator("[data-frost-setting]").getByRole("slider", { name: /Dépoli/ }),
  ).toHaveValue("1");
  await page.evaluate(() => {
    localStorage.setItem(
      "frenchprep:appearance",
      JSON.stringify({ theme: "light", frost: "lots" }),
    );
  });
  await page.reload();
  await expect.poll(() => frostOnRoot(page)).toBe("");
  await expect(
    page.locator("[data-frost-setting]").getByRole("slider", { name: /Dépoli/ }),
  ).toHaveValue("0.6");
});

test("reduced transparency locks the slider and makes the glass solid", async ({
  page,
}) => {
  await openSettings(page, { theme: "light", frost: 0 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
  });
  const setting = page.locator("[data-frost-setting]");
  await expect(setting.getByRole("slider", { name: /Dépoli/ })).toBeDisabled();
  await expect(setting.getByText(/moins de transparence/)).toBeVisible();
  await expect(setting.locator('[data-liquid="fallback"]')).toHaveCount(1);
  const paint = await setting.locator(".material-liquid").evaluate((el) => {
    const style = getComputedStyle(el);
    return { blur: style.backdropFilter, fill: style.backgroundColor };
  });
  expect(paint.blur).toBe("none");
  expect(paint.fill).not.toContain("/");
});

test("liquid glass bends in Chromium and falls back when asked", async ({
  page,
}) => {
  await page.goto("/design/glass");
  const lens = page.locator('[data-liquid="refract"]').first();
  await expect(page.locator('[data-liquid="refract"]')).toHaveCount(1);
  await expect(lens).toBeVisible();
  const filter = await lens.evaluate((el) => getComputedStyle(el).backdropFilter);
  expect(filter).toMatch(/url\("?#liquid-/);
  const id = filter.match(/#(liquid-\w+)/)![1];
  await expect(page.locator(`filter#${id} feDisplacementMap`)).toHaveCount(1);
  const map = await page.locator(`filter#${id} feImage`).getAttribute("href");
  expect(map).toMatch(/^data:image\/png;base64,/);

  await page.goto("/design/glass?mode=fallback");
  // The sample's glass: the app's compact menu circle is hidden while the full menu shows.
  const piece = page.locator(".material-liquid:not([data-menu-glass])").first();
  await expect(piece).toBeVisible();
  await expect(page.locator('[data-liquid="refract"]')).toHaveCount(0);
  const fallback = await piece
    .evaluate((el) => getComputedStyle(el).backdropFilter);
  expect(fallback).toContain("blur(");
  expect(fallback).not.toContain("url(");
});

test("shared controls work from the keyboard and from their whole surface", async ({
  page,
}) => {
  await page.goto("/design/kit");
  const tabs = page.getByRole("tablist", { name: "Exemple segmenté" });
  await tabs.getByRole("tab", { name: "Aperçu" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.getByRole("tab", { name: "Détails" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(tabs.getByRole("tab", { name: "Détails" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(tabs.getByRole("tab", { name: "Historique" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.getByRole("tab", { name: "Aperçu" })).toBeFocused();
  await expect(tabs.getByRole("tab", { name: "Aperçu" })).toHaveAttribute(
    "tabindex",
    "0",
  );
  await expect(tabs.getByRole("tab", { name: "Détails" })).toHaveAttribute(
    "tabindex",
    "-1",
  );

  // A click on the label text flips the switch.
  const toggle = page.getByRole("switch", { name: /Lecture automatique/ });
  await expect(toggle).not.toBeChecked();
  // The switch's checkbox covers the whole label (12.10): a click on the text lands on it.
  await page.getByText("Lecture automatique").scrollIntoViewIfNeeded();
  const label = (await page.getByText("Lecture automatique").boundingBox())!;
  await page.mouse.click(label.x + label.width / 2, label.y + label.height / 2);
  await expect(toggle).toBeChecked();
  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(toggle).not.toBeChecked();

  // Clicking the edge of a chip, not its label, still selects it.
  const chip = page.getByRole("button", { name: "Grammaire" });
  const box = (await chip.boundingBox())!;
  await page.mouse.click(box.x + 4, box.y + box.height / 2);
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Tout 24" }),
  ).toHaveAttribute("aria-pressed", "false");
});
