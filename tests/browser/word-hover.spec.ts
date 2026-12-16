// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

test("hover stays local and explicit verification saves a reusable sentence meaning", async ({
  page,
}) => {
  let savedHelp: Record<string, string> | null = null;
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/vocabulary/search*", (route) =>
    route.fulfill({
      json:
        route.request().method() === "POST"
          ? {
              preview: {
                french: "convenir",
                english: "to suit",
                cefrLevel: "B1",
                definitionFrench: "Choisissez l’expression qui convient.",
                examples: [],
              },
            }
          : {
              word: null,
              contextualWord: null,
              contextHelp: savedHelp,
              matches: [
                {
                  id: "agree",
                  french: "convenir",
                  partOfSpeech: "verbe",
                  english: "to agree",
                },
                {
                  id: "suit",
                  french: "convenir",
                  partOfSpeech: "verbe",
                  english: "to suit",
                },
              ],
              formAnalysis: {
                canonical: "convenir",
                form: "convient",
                partOfSpeech: "verbe",
                label: "indicatif présent · 3e personne du singulier",
              },
            },
    }),
  );
  let sentence = "";
  let calls = 0;
  await page.route("**/api/vocabulary/context", async (route) => {
    calls++;
    sentence = route.request().postDataJSON().sentence;
    expect(route.request().postDataJSON().force).toBe(true);
    savedHelp = {
      construction: "qui convient",
      role: "verbe",
      meaning: "fits the situation",
      explanation: "Convenir signifie ici être adapté à la situation.",
    };
    await route.fulfill({
      json: {
        help: {
          construction: "qui convient",
          role: "verbe",
          meaning: "fits the situation",
          explanation: "Convenir signifie ici être adapté à la situation.",
        },
      },
    });
  });
  await page.goto("/vocabulary?mode=dictionary");
  await page
    .getByRole("searchbox", { name: "Mot à chercher", exact: true })
    .fill("convenir");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  const word = page
    .locator("dialog .interactive-word")
    .filter({ hasText: /^convient$/ })
    .first();
  const hover = page.locator(".interactive-word-hover-tooltip");
  await word.hover();
  await expect(hover).toContainText("to agree / to suit");
  expect(calls).toBe(0);
  await word.click();
  const verify = page.getByRole("button", {
    name: "Vérifier le sens dans cette phrase",
    exact: true,
  });
  await verify.click();
  await expect(
    page.locator('[data-context-check-result="true"]'),
  ).toContainText("être adapté");
  expect(calls).toBe(1);
  await verify.click();
  await expect(verify).toBeEnabled();
  expect(calls).toBe(2);
  await page
    .getByRole("button", { name: "Fermer les actions du mot", exact: true })
    .click();
  await page.mouse.move(0, 0);
  await word.hover();
  await expect(hover).toContainText("fits the situation");
  await expect(hover).toContainText("être adapté à la situation");
  await expect(hover).not.toContainText("choisir le sens");
  expect(sentence).toContain("l’expression qui convient");
  await page.mouse.move(0, 0);
  await expect(hover).toHaveCount(0);
  await word.hover();
  await expect(hover).toContainText("fits the situation");
  expect(calls).toBe(2);
});

test("word hover presents the form clearly above a dictionary dialog and fits the viewport", async ({
  page,
}) => {
  let nounLookup = false;
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.route("**/api/vocabulary/queue", (route) =>
    route.fulfill({ json: { jobs: [] } }),
  );
  await page.route("**/api/vocabulary/search*", async (route) => {
    if (route.request().method() === "POST") {
      return route.fulfill({
        json: {
          preview: {
            french: "la découverte",
            english: "discovery",
            cefrLevel: "B1",
            definitionFrench:
              "En rentrant, nous avons découvert une nouvelle promenade.",
            examples: [],
          },
        },
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 600));
    if (nounLookup)
      return route.fulfill({
        json: {
          word: {
            french: "un échange",
            english:
              "an exchange; a conversation or discussion; a swap or trade",
            partOfSpeech: "nom",
          },
          formAnalysis: {
            form: "échange",
            canonical: "un échange",
            partOfSpeech: "nom",
            label: "forme attestée · masculin singulier",
            kind: "inflection",
          },
          matches: [],
        },
      });
    return route.fulfill({
      json: {
        word: {
          french: "rentrer",
          english: "while returning",
          partOfSpeech: "verbe",
        },
        formAnalysis: {
          form: "rentrant",
          canonical: "rentrer",
          partOfSpeech: "verbe",
          label: "gérondif présent",
          kind: "inflection",
        },
        matches: [],
      },
    });
  });
  await page.goto("/vocabulary?mode=dictionary");
  await page
    .getByRole("searchbox", { name: "Mot à chercher", exact: true })
    .fill("découverte");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  const word = page
    .locator("dialog .interactive-word")
    .filter({ hasText: /^rentrant$/ })
    .first();
  const hover = page.locator(".interactive-word-hover-tooltip");
  for (const viewport of [
    { width: 1440, height: 450 },
    { width: 1440, height: 900 },
    { width: 390, height: 650 },
  ]) {
    await page.setViewportSize(viewport);
    await word.hover();
    if (viewport.height === 450) {
      await expect(hover).toContainText("Recherche…");
      await expect(hover).toHaveAttribute("data-placement", "below");
    }
    await expect(hover).toContainText("while returning");
    await expect(hover.locator(".word-hover-headword")).toHaveText("rentrant");
    await expect(hover.locator(".word-hover-grammar")).toHaveText(
      "verbe · gérondif présent",
    );
    await expect(hover.locator(".word-hover-meaning")).toHaveText(
      "while returning",
    );
    await expect(hover.locator(".word-hover-lemma")).toHaveText("← rentrer");
    // H.1: the wrapper never animates (a fading wrapper let the text behind show through the
    // frost); the surface arrives with the shared motion-pop, solid.
    await expect(hover).toHaveCSS("animation-name", "none");
    await expect(hover.locator(".interactive-word-hover-box")).toHaveCSS("animation-name", "motion-pop");
    await expect(hover).toHaveCSS("opacity", "1");
    await expect(hover.locator(".word-hover-note")).toContainText(
      "En + participe présent",
    );
    expect(
      await hover.evaluate((element) => element.matches(":popover-open")),
    ).toBe(true);
    // The popup takes the side with room. Which side that is depends on where the word sits in the
    // preview window (12.9 moved it), so the side is read, and its pointer and fit are checked.
    const placement = (await hover.getAttribute("data-placement")) as "above" | "below";
    expect(["above", "below"]).toContain(placement);
    const pointer = await hover.evaluate((element) => {
      const style = getComputedStyle(element, "::before");
      return {
        top: style.top,
        bottom: style.bottom,
        visibility: style.visibility,
      };
    });
    expect(placement === "above" ? pointer.bottom : pointer.top).toBe("-5px");
    expect(pointer.visibility).toBe("visible");
    const cardBounds = (await hover.boundingBox())!;
    const wordBounds = (await word.boundingBox())!;
    if (placement === "above")
      expect(cardBounds.y + cardBounds.height).toBeLessThan(wordBounds.y);
    else expect(cardBounds.y).toBeGreaterThan(wordBounds.y + wordBounds.height);
    expect(
      await hover.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return (
          rect.left >= 11 &&
          rect.right <= innerWidth - 11 &&
          rect.top >= 11 &&
          rect.bottom <= innerHeight - 11
        );
      }),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/word-hover-${viewport.width}-${viewport.height}.png`,
    });
    if (viewport.width === 1440) {
      const bounds = (await hover.boundingBox())!;
      await page.screenshot({
        path: "test-results/word-hover-preview.png",
        clip: {
          x: bounds.x - 12,
          y: bounds.y - 10,
          width: bounds.width + 24,
          height: bounds.height + 24,
        },
      });
    }
    await page.keyboard.press("Escape");
    await expect(hover).toHaveCount(0);
    await expect(page.locator("dialog[open]")).toBeVisible();
    await page.mouse.move(0, 0);
  }
  await page
    .locator("html")
    .evaluate((element) => (element.dataset.theme = "dark"));
  await word.hover();
  await expect(hover).toContainText("while returning");
  await expect(hover).toHaveCSS("opacity", "1");
  await expect(hover.locator(".interactive-word-hover-box")).not.toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await page.screenshot({ path: "test-results/word-hover-dark.png" });
  await page.mouse.move(0, 0);
  await expect(hover).toHaveCount(0);
  nounLookup = true;
  await page
    .locator("html")
    .evaluate((element) => (element.dataset.theme = "light"));
  const noun = page
    .locator("dialog .interactive-word")
    .filter({ hasText: /^promenade$/ })
    .first();
  await noun.hover();
  await expect(hover.locator(".word-hover-headword")).toHaveText("un échange");
  await expect(hover.locator(".word-hover-lemma")).toHaveCount(0);
  await expect(hover.locator(".word-hover-meaning")).toHaveText(
    "an exchange; a conversation or discussion; a swap or trade",
  );
  await expect(hover).toHaveCSS("opacity", "1");
  const grammarBounds = (await hover
    .locator(".word-hover-grammar")
    .boundingBox())!;
  const translationBounds = (await hover
    .locator(".word-hover-meaning")
    .boundingBox())!;
  expect(translationBounds.y).toBeGreaterThanOrEqual(
    grammarBounds.y + grammarBounds.height,
  );
  const nounBounds = (await hover.boundingBox())!;
  await page.screenshot({
    path: "test-results/word-hover-compact.png",
    clip: {
      x: nounBounds.x - 10,
      y: nounBounds.y - 10,
      width: nounBounds.width + 20,
      height: nounBounds.height + 20,
    },
  });
  await page.mouse.move(0, 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await noun.hover();
  await expect(hover).toBeVisible();
  await expect(hover).toHaveCSS("animation-name", "none");
});

test.describe("Épuré reading aids", () => {
  test.use({ readingStyle: "focus" });
  test("focus hover leads with the form's meaning and its grammar as pills", async ({
    page,
  }) => {
    await page.route("**/api/ai/queue", (route) =>
      route.fulfill({
        json: {
          jobs: [],
          words: [],
          settings: { paused: false, autoClose: false },
        },
      }),
    );
    await page.route("**/api/vocabulary/queue", (route) =>
      route.fulfill({ json: { jobs: [] } }),
    );
    await page.route("**/api/vocabulary/search*", async (route) => {
      if (route.request().method() === "POST")
        return route.fulfill({
          json: {
            preview: {
              french: "la découverte",
              english: "discovery",
              cefrLevel: "B1",
              definitionFrench:
                "En rentrant, nous avons découvert une promenade.",
              examples: [],
            },
          },
        });
      await new Promise((resolve) => setTimeout(resolve, 400));
      return route.fulfill({
        json: {
          word: {
            french: "rentrer",
            english: "to return",
            partOfSpeech: "verbe",
          },
          formAnalysis: {
            form: "rentrant",
            canonical: "rentrer",
            partOfSpeech: "verbe",
            label: "gérondif présent",
            kind: "inflection",
          },
          matches: [],
        },
      });
    });
    await page.goto("/vocabulary?mode=dictionary");
    await page
      .getByRole("searchbox", { name: "Mot à chercher", exact: true })
      .fill("découverte");
    await page.getByRole("button", { name: "Rechercher", exact: true }).click();
    await page
      .locator("dialog .interactive-word")
      .filter({ hasText: /^rentrant$/ })
      .first()
      .hover();
    const hover = page.locator(".word-hover-focus");
    await expect(hover.locator(".word-hover-focus-skeleton")).toBeVisible();
    await expect(hover.locator(".word-hover-focus-form")).toHaveText(
      "rentrant",
    );
    await expect(hover.locator(".word-hover-focus-meaning")).toHaveText(
      "returning",
    );
    await expect(hover.locator(".word-hover-focus-pill")).toHaveText([
      "Gérondif présent",
    ]);
    await expect(hover.locator(".word-hover-focus-origin")).toHaveText(
      "rentrer — to return",
    );
    await expect(hover.locator(".word-hover-focus-skeleton")).toHaveCount(0);
    await page
      .locator("dialog .interactive-word")
      .filter({ hasText: /^rentrant$/ })
      .first()
      .click();
    const card = page.locator('.global-word-menu[data-style="focus"]');
    await expect(card.locator(".word-popover-title")).toHaveText("rentrant");
    await expect(
      card.getByRole("button", { name: "Écouter", exact: true }),
    ).toHaveCount(1);
    await expect(
      card.getByText("Gérondif présent", { exact: false }),
    ).toBeVisible();
    await page.route("**/api/vocabulary/context", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 700));
      return route.fulfill({
        json: {
          help: {
            construction: "rentrant",
            role: "Gérondif du verbe rentrer.",
            meaning: "while returning",
            explanation: "Le gérondif situe la découverte pendant le retour.",
          },
        },
      });
    });
    await card
      .getByRole("button", { name: "Dans cette phrase", exact: true })
      .click();
    const panel = page.locator("[data-learning-help-panel]");
    await expect(panel).toHaveAttribute("data-style", "focus");
    await expect(panel.getByRole("status")).toBeVisible();
    await page.screenshot({ path: "test-results/focus-help-loading.png" });
    await expect(panel).toContainText("pendant le retour");
    await page.waitForTimeout(600);
    await page.screenshot({ path: "test-results/focus-help-panel.png" });
  });
});

// H.1: with no saved card, the popup says the word isn't in the learner's dictionary yet and
// what to do next, fits a phone's width, and never says « Cliquez » on a touch screen.
async function openUnsavedWordPage(page: import("@playwright/test").Page) {
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "gemini", configured: true }] }));
  await page.route("**/api/vocabulary/search*", (route) =>
    route.fulfill({
      json:
        route.request().method() === "POST"
          ? { preview: { french: "voisin", english: "neighbour", cefrLevel: "A2", definitionFrench: "Le voisin arrose son jardin.", examples: [] } }
          : {
              word: null,
              contextualWord: null,
              contextHelp: null,
              matches: [],
              formAnalysis: { canonical: "arroser", form: "arrose", partOfSpeech: "verbe", label: "indicatif présent · 3e personne du singulier", kind: "inflection" },
            },
    }),
  );
  await page.goto("/vocabulary?mode=dictionary");
  await page.getByRole("searchbox", { name: "Mot à chercher", exact: true }).fill("voisin");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  return page.locator("dialog .interactive-word").filter({ hasText: /^arrose$/ }).first();
}

test("a word with no saved card says it isn't in your dictionary yet and what to do next", async ({ page }) => {
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const word = await openUnsavedWordPage(page);
    await word.hover();
    const hover = page.locator(".interactive-word-hover-tooltip");
    await expect(hover).toContainText("Pas encore dans votre dictionnaire");
    await expect(hover).toContainText("Cliquez pour vérifier son sens ici ou l'ajouter.");
    await expect(hover).not.toContainText("Sens non disponible");
    // It fits the window, and no line runs out of its box.
    const fit = await hover.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const lines = [...element.querySelectorAll("span, strong")].filter((line) => line.scrollWidth > line.clientWidth + 1 && getComputedStyle(line).display !== "inline");
      return { left: box.left, right: box.right, viewport: window.innerWidth, overflowing: lines.length };
    });
    expect(fit.left).toBeGreaterThanOrEqual(0);
    expect(fit.right).toBeLessThanOrEqual(fit.viewport);
    expect(fit.overflowing).toBe(0);
    await page.mouse.move(0, 0);
  }
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("the next step never says « Cliquez »", async ({ page }) => {
    const word = await openUnsavedWordPage(page);
    expect(await page.evaluate(() => window.matchMedia("(hover: none)").matches)).toBe(true);
    // A browser may still send a pointer « enter » before the tap: the hint then says « Touchez ».
    await word.hover();
    const hint = page.locator(".interactive-word-hover-tooltip");
    await expect(hint).toContainText("Touchez pour vérifier son sens ici ou l'ajouter.");
    await expect(hint).not.toContainText("Cliquez");
    await word.tap();
    await expect(page.getByRole("dialog", { name: "Actions pour arrose" })).toBeVisible();
    await expect(page.getByText("Cliquez pour vérifier son sens", { exact: false })).toHaveCount(0);
  });
});
