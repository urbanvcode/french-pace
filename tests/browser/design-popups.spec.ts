// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";

// Dialogs, popups, tooltips and motion, on the /design/motion sample.
const moment = (page: Page, name: string) =>
  page.locator(`[data-moment="${name}"]`);

test.beforeEach(async ({ page }) => {
  expect(process.env.FRENCHPREP_TEST_DATABASE_URL).toBeTruthy();
  expect(process.env.FRENCHPREP_BLOCK_AI).toBe("1");
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto("/design/motion");
  await expect(moment(page, "windows")).toBeVisible();
});

test("a dialog holds focus, closes on Escape and returns focus to its opener", async ({
  page,
}) => {
  const opener = page.getByRole("button", { name: "Ouvrir un dialogue" });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Choisir un thème" });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((el) => el.matches(":modal"))).toBe(true);
  await expect(dialog).toHaveAccessibleDescription(/Le thème oriente/);

  // Focus starts inside and stays inside through the whole Tab cycle.
  expect(
    await dialog.evaluate((el) => el.contains(document.activeElement)),
  ).toBe(true);
  for (let tab = 0; tab < 6; tab++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => {
        const active = document.activeElement;
        return !active || active === document.body || !!active.closest("dialog");
      }),
    ).toBe(true);
  }

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
});

test("a click on the backdrop closes a dialog, and a click inside doesn't", async ({
  page,
}) => {
  const opener = page.getByRole("button", { name: "Ouvrir un dialogue" });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Choisir un thème" });
  await dialog.getByText("Le thème oriente").click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(12, 12);
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("a dialog plays its exit before leaving", async ({ page }) => {
  await page.getByRole("button", { name: "Ouvrir un dialogue" }).click();
  const dialog = page.getByRole("dialog", { name: "Choisir un thème" });
  await dialog.getByRole("button", { name: "Plus tard" }).click();
  // Still there, leaving, right after the click; gone once the exit has played.
  await expect(page.locator("dialog[data-closing]")).toHaveCount(1);
  await expect(dialog).toHaveCount(0);
});

test("a confirmation is icon-only, starts on cancel and reports its answer", async ({
  page,
}) => {
  const opener = page.getByRole("button", { name: "Supprimer", exact: true });
  await opener.click();
  const dialog = page.getByRole("alertdialog", {
    name: "Supprimer cette activité ?",
  });
  const cancel = dialog.getByRole("button", { name: "Annuler", exact: true });
  const accept = dialog.getByRole("button", { name: "Confirmer", exact: true });
  await expect(cancel).toBeFocused();
  await expect(cancel).toHaveText("");
  await expect(accept).toHaveText("");

  await page.keyboard.press("Tab");
  await expect(accept).toBeFocused();
  await expect(page.getByRole("tooltip")).toHaveText("Confirmer");

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Suppression annulée")).toBeVisible();
  await expect(opener).toBeFocused();

  await opener.click();
  await accept.click();
  await expect(page.getByText("Activité supprimée")).toBeVisible();
});

test("a menu moves by arrow keys, closes on Escape and returns focus", async ({
  page,
}) => {
  const trigger = page.getByRole("button", { name: "Plus d’actions" });
  await trigger.click();
  const menu = page.getByRole("menu", { name: "Actions" });
  await expect(menu).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  expect(await menu.evaluate((el) => el.matches(":popover-open"))).toBe(true);

  const items = menu.getByRole("menuitem");
  await expect(items.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press("End");
  await expect(items.nth(2)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(items.first()).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(items.nth(2)).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("a popover closes on an outside click, and from its trigger", async ({
  page,
}) => {
  const trigger = page.getByRole("button", { name: "Indice", exact: true });
  await trigger.click();
  const popover = page.getByRole("dialog", { name: "Indice" });
  await expect(popover).toBeVisible();
  await page.mouse.click(12, 500);
  await expect(popover).toHaveCount(0);

  await trigger.click();
  await expect(popover).toBeVisible();
  await trigger.click();
  await expect(popover).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("Escape in a popover inside a dialog closes only the popover", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Ouvrir un dialogue" }).click();
  const dialog = page.getByRole("dialog", { name: "Choisir un thème" });
  const trigger = dialog.getByRole("button", { name: "Comment ça marche ?" });
  await trigger.click();
  const popover = page.getByRole("dialog", { name: "Aide sur les thèmes" });
  await expect(popover).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("a tooltip waits on hover, appears at once on keyboard focus, and Escape dismisses it", async ({
  page,
}) => {
  const button = page.getByRole("button", { name: "Plus d’actions" });
  // A hover before React has taken over the page is dropped and never sent again.
  await whenHydrated(button);
  await button.hover();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await expect(page.getByRole("tooltip")).toHaveText("Plus d’actions");
  await expect(button).toHaveAccessibleDescription("Plus d’actions");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);

  await page.mouse.move(0, 0);
  const text = page.getByText("Survoler ce texte");
  await text.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(text).toBeFocused();
  await expect(page.getByRole("tooltip")).toHaveText(
    "Une infobulle sur un texte",
  );
});

test("a tooltip in a scrolling row isn't clipped by it", async ({ page }) => {
  const row = page.locator("[data-scroll-row]");
  const button = row.getByRole("button", { name: "Copier" });
  // The page grows by 64 px when the Lottie sample above this row loads, which moves the button out from
  // under a pointer that was already placed. Hover only once the page has stopped growing.
  await page.waitForLoadState("networkidle");
  const pageHeight = () => page.evaluate(() => document.documentElement.scrollHeight);
  await expect
    .poll(async () => {
      const before = await pageHeight();
      await page.waitForTimeout(600);
      return (await pageHeight()) === before;
    })
    .toBe(true);
  await button.hover();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toHaveText("Copier");
  // It sits in the top layer, above the row's own overflow.
  expect(await tooltip.evaluate((el) => el.matches(":popover-open"))).toBe(true);
  const box = (await tooltip.boundingBox())!;
  const area = (await row.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(area.y);
  expect(box.width).toBeGreaterThan(20);
});

test("generating shows learner words and ends on a ready state", async ({
  page,
}) => {
  const generating = moment(page, "generating");
  await expect(generating.getByRole("status")).toContainText(
    "Écriture du texte",
  );
  await expect(generating.getByText("Votre lecture est prête")).toBeVisible({
    timeout: 8000,
  });
  const words = (await generating.textContent())!;
  expect(words).not.toMatch(/codex|claude|openai|gemini|gpu|modèle/i);
});

test("a creating dialog can move to the background", async ({ page }) => {
  const opener = page.getByRole("button", { name: "Créer une lecture" });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle lecture" });
  await expect(dialog.getByRole("status")).toContainText("Création");
  await dialog.getByRole("button", { name: "Continuer en arrière-plan" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

for (const [how, setUp] of [
  [
    "the device setting",
    (page: Page) => page.emulateMedia({ reducedMotion: "reduce" }),
  ],
  [
    "the Réglages setting",
    async (page: Page) => {
      // The app writes the saved setting onto the page when it hydrates (it sets the text size
      // in the same step); a value set before that is overwritten, so wait for it first.
      await expect
        .poll(() => page.evaluate(() => document.documentElement.dataset.textSize))
        .toBeDefined();
      await page.evaluate(() => {
        document.documentElement.dataset.reducedMotion = "true";
      });
    },
  ],
] as const) {
  test(`reduced motion from ${how} keeps a short fade and no movement`, async ({
    page,
  }) => {
    await setUp(page);
    const tokens = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return {
        shift: style.getPropertyValue("--motion-shift").trim(),
        enter: style.getPropertyValue("--motion-enter").trim(),
      };
    });
    expect(tokens.shift).toBe("0px");
    expect(["100ms", ".1s"]).toContain(tokens.enter);
    const spin = await page.evaluate(() => {
      const el = document.createElement("span");
      el.className = "motion-turn";
      document.body.append(el);
      const name = getComputedStyle(el).animationName;
      el.remove();
      return name;
    });
    expect(spin).toBe("none");
    // Dialogs still open and close.
    await page.getByRole("button", { name: "Ouvrir un dialogue" }).click();
    const dialog = page.getByRole("dialog", { name: "Choisir un thème" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });
}

test("results show the final score at once under reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/design/results");
  await expect(page.getByLabel("8 sur 12")).toContainText("8");
});

test("a right and a wrong answer each get their own state and motion", async ({
  page,
}) => {
  await page.goto("/design/question");
  await page.keyboard.press("1");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Votre réponse")).toBeVisible();
  await expect(page.getByText("Bonne réponse")).toBeVisible();
  await expect(page.getByText("0 point sur 1")).toBeVisible();
  const wrong = page.getByRole("radio", { name: /Ils ont quitté/ });
  await expect(wrong).toHaveClass(/motion-sway/);
  await page.getByRole("button", { name: "Question suivante" }).click();
  await expect(page.getByText("Question 5 sur 12")).toBeVisible();
  await expect(page.locator('[data-question="1"]')).toHaveClass(
    /motion-step-forward/,
  );
  await page.keyboard.press("3");
  await page.keyboard.press("Enter");
  await expect(page.getByText("1 point sur 1")).toBeVisible();
  await expect(
    page.getByRole("radio", { name: /Ils laissent un mot/ }),
  ).toHaveClass(/motion-settle/);
});

test("no labelled button on the samples is text only", async ({ page }) => {
  for (const url of [
    "/design/kit",
    "/design/motion",
    "/design/question?state=wrong",
    "/design/results",
    "/design/landing",
  ]) {
    await page.goto(url);
    await expect(page.locator("main .page").first()).toBeVisible();
    const offenders = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLButtonElement>("main .page button")]
        .filter(
          (button) =>
            // Filter pills, tabs and answer rows choose an option; they aren't actions.
            !button.matches('[role="tab"], [role="radio"], [aria-pressed]') &&
            button.textContent?.trim() &&
            !button.querySelector("svg"),
        )
        // The review row's single letters stand in for icons in a scrolling-row test.
        .filter((button) => !button.closest("[data-scroll-row]"))
        .map((button) => button.textContent),
    );
    expect(offenders, url).toEqual([]);
  }
  await page.goto("/design/motion");
  await page.getByRole("button", { name: "Ouvrir un dialogue" }).click();
  const dialog = page.getByRole("dialog", { name: "Choisir un thème" });
  for (const name of ["Plus tard", "Continuer", "Comment ça marche ?"])
    await expect(dialog.getByRole("button", { name }).locator("svg")).toHaveCount(1);
});

test("bending stays off pieces that float over reading text", async ({ page }) => {
  await page.goto("/design/glass");
  // Only the sample's pieces are counted. The app's own glass is guarded on its own (liquid-bend.spec):
  // the compact menu's circle, hidden while the full menu shows, and, before the icons pass, the
  // shelf's capsule and tutor, which rightly bent at the window's foot with no text under them.
  const sample = (state: string) =>
    page.locator(`[data-liquid="${state}"]:not([data-floating-layer] *):not([data-menu-glass])`);
  await expect(sample("refract")).toHaveCount(1);
  await expect(
    page.locator('[data-sample-dashboard] [data-liquid="refract"]'),
  ).toHaveCount(1);
  // The sample's two pieces that float over reading text keep blur and rim, never bending.
  await expect(sample("fallback")).toHaveCount(2);
});

test("the animations named in the map load through their real components", async ({
  page,
}) => {
  const moment = page.locator('[data-moment="animations"]');
  await expect(moment.locator("svg")).not.toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          performance
            .getEntriesByType("resource")
            .filter((entry) => entry.name.includes("/animations/")).length,
      ),
    )
    .toBeGreaterThan(0);
});
