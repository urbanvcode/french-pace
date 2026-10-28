import { test, expect } from "./fixtures";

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
    .getByRole("textbox", { name: "Mot à chercher", exact: true })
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
    await expect(hover.locator(".word-hover-headword")).toHaveText("rentrer");
    await expect(hover.locator(".word-hover-grammar")).toHaveText(
      "verbe · gérondif présent",
    );
    await expect(hover.locator(".word-hover-meaning")).toHaveText(
      "while returning",
    );
    await expect(hover.locator(".word-hover-surface")).toHaveText("rentrant");
    await expect(hover).toHaveCSS("animation-name", "wordHoverOpen");
    await expect(hover).toHaveCSS("opacity", "1");
    await expect(hover.locator(".word-hover-note")).toContainText(
      "En + participe présent",
    );
    expect(
      await hover.evaluate((element) => element.matches(":popover-open")),
    ).toBe(true);
    const placement = viewport.height === 450 ? "above" : "below";
    await expect(hover).toHaveAttribute("data-placement", placement);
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
  await expect(hover.locator(".word-hover-surface")).toHaveCount(0);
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
