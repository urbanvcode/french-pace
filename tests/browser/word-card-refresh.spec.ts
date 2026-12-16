// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "@playwright/test";

test("the production layout keeps frequency compact and translation beside each example", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/vocabulary?q=accompagner");
  const tile = page
    .locator(".word-tile-modern")
    .filter({
      has: page.getByRole("heading", { name: "accompagner", exact: true }),
    })
    .first();
  expect(
    await tile
      .locator("h2")
      .evaluate((element) => getComputedStyle(element).fontWeight),
  ).toBe("650"); // 12.19: the tile's word is on the type scale, no longer the light serif
  // The card reads the shared muted token; it was its own #777a84 before 9.1c batch 5. On a page with
  // a colour wash (Vocabulaire since 12.9) the app draws that token nearer the ink, so the check
  // compares with the token where the card is, not a fixed colour.
  expect(
    await tile.locator(".word-tile-translation").evaluate((element) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--muted)";
      element.append(probe);
      const token = getComputedStyle(probe).color;
      probe.remove();
      return getComputedStyle(element).color === token;
    }),
  ).toBe(true);
  await tile.click({ position: { x: 12, y: 100 } });
  const card = page.locator(".word-card-modern");
  // A tile's card reads its whole details when it opens (speed pass), so it waits for them first.
  await expect(card.locator(".lexical-meta-line")).toBeVisible();
  expect(
    await card.locator(".lexical-meta-line .word-frequency-detail").count(),
  ).toBe(1);
  expect(
    (await card.locator(".lexical-head").boundingBox())!.height,
  ).toBeLessThan(320);
  await card.getByRole("tab", { name: "Exemples", exact: true }).click();
  await card
    .getByRole("button", { name: "Voir la traduction", exact: true })
    .first()
    .click();
  await expect(card.locator(".word-example-english").first()).toBeVisible();
  for (const width of [1440, 900, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    const actions = await card
      .locator(".word-example-actions")
      .evaluateAll((items) =>
        items.map((element) => {
          const bounds = element.getBoundingClientRect();
          const row = element.closest("article")!.getBoundingClientRect();
          return {
            contained:
              bounds.left >= row.left &&
              bounds.right <= row.right &&
              bounds.top >= row.top &&
              bounds.bottom <= row.bottom,
            position: getComputedStyle(element).position,
            buttons: element.querySelectorAll("button").length,
          };
        }),
      );
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions) {
      expect(action.contained).toBe(true);
      expect(action.position).toBe("static");
      expect(action.buttons).toBe(2);
    }
  }
});

test("production cards open across their surface, resize by every corner and keep list management floating", async ({
  page,
}) => {
  await page.route("**/api/vocabulary/lists?*", (route) =>
    route.fulfill({ json: { lists: [] } }),
  );
  await page.goto("/vocabulary?q=accompagner");
  const tile = page
    .locator(".word-tile-modern")
    .filter({
      has: page.getByRole("heading", { name: "accompagner", exact: true }),
    })
    .first();
  await tile.click({ position: { x: 12, y: 100 } });
  const card = page.locator(".word-card-modern");
  await expect(card).toBeVisible();
  await expect(card.locator(".word-frequency-scale i")).toHaveCount(4);
  await page.waitForTimeout(350); // Let the modal entrance settle before measuring reflow.
  const beforeFrequency = (await card.locator("h2").first().boundingBox())!;
  await card.locator(".word-frequency-detail > button").click();
  await expect(card.locator(".word-frequency-explanation")).toContainText(
    "catalogue",
  );
  expect((await card.locator("h2").first().boundingBox())!.y).toBeCloseTo(
    beforeFrequency.y,
    0,
  );
  await card.locator(".word-frequency-detail > button").click();
  await page.waitForTimeout(350);
  const initial = await card.boundingBox();
  for (const corner of ["se", "nw", "ne", "sw"]) {
    const handle = card.locator(`.corner-${corner}`);
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + 12, box.y + 12);
    await page.mouse.down();
    await page.mouse.move(
      box.x + 12 + (corner.includes("w") ? 35 : -35),
      box.y + 12 + (corner.includes("n") ? 25 : -25),
      { steps: 6 },
    );
    await page.mouse.up();
    const rect = (await card.boundingBox())!;
    expect(rect.x).toBeGreaterThanOrEqual(11);
    expect(rect.y).toBeGreaterThanOrEqual(11);
    expect(rect.x + rect.width).toBeLessThanOrEqual(1280 - 11);
    expect(rect.y + rect.height).toBeLessThanOrEqual(720 - 11);
  }
  expect((await card.boundingBox())!.width).toBeLessThan(initial!.width);
  const heading = card.locator("h2").first();
  const before = (await heading.boundingBox())!.y;
  await card.locator(".lexical-list-trigger").click();
  const lists = page.getByRole("dialog", {
    name: "Listes pour accompagner",
    exact: true,
  });
  await expect(lists).toBeVisible();
  expect((await heading.boundingBox())!.y).toBeCloseTo(before, 0);
  expect(
    await lists.evaluate((element) => element.matches(":popover-open")),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(lists).toHaveCount(0);
  await expect(card).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = (await card.boundingBox())!;
  expect(mobile.x).toBeGreaterThanOrEqual(11);
  expect(mobile.x + mobile.width).toBeLessThanOrEqual(379);
  await expect(
    card.getByRole("tab", { name: "Exemples", exact: true }),
  ).toBeVisible();
});

test("example and quiz regeneration still use the real request handlers", async ({
  page,
}) => {
  const sentenceBodies: Record<string, unknown>[] = [];
  const quizBodies: Record<string, unknown>[] = [];
  await page.route("**/api/vocabulary/sentences", async (route) => {
    sentenceBodies.push(route.request().postDataJSON());
    await route.fulfill({
      json: {
        sentences: [
          {
            french: "Je vous accompagne à la gare.",
            english: "I’ll come with you to the station.",
            noteFrench: "Accompagner quelqu’un.",
          },
        ],
      },
    });
  });
  await page.route("**/api/vocabulary/quiz", async (route) => {
    quizBodies.push(route.request().postDataJSON());
    await route.fulfill({
      json: {
        quiz: {
          questionType: "gap",
          question: "Nous ___ nos amis.",
          options: ["accompagnons", "accompagne"],
          correctIndex: 0,
          explanation: "Avec nous, -ons.",
        },
      },
    });
  });
  await page.goto("/vocabulary?q=accompagner");
  await page
    .locator(".word-tile-modern")
    .filter({
      has: page.getByRole("heading", { name: "accompagner", exact: true }),
    })
    .first()
    .focus();
  await page.keyboard.press("Enter");
  const card = page.locator(".word-card-modern");
  await card.getByRole("tab", { name: "Exemples", exact: true }).click();
  await card
    .getByRole("button", { name: "Générer cinq phrases", exact: true })
    .click();
  await expect.poll(() => sentenceBodies.length).toBe(1);
  await card
    .getByRole("button", { name: "Actualiser avec l’IA", exact: true })
    .click();
  await expect.poll(() => sentenceBodies.length).toBe(2);
  expect(sentenceBodies[0].id).toBeTruthy();
  expect(sentenceBodies[1].id).toBe(sentenceBodies[0].id);
  await card.getByRole("tab", { name: "Pratiquer", exact: true }).click();
  const generate = card.getByRole("button", {
    name: /Générer.*quiz/i,
  });
  await generate.first().click();
  await expect.poll(() => quizBodies.length).toBe(1);
  expect(quizBodies[0].word).toBe("accompagner");
});
