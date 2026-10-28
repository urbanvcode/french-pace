import { expect, test } from "./fixtures";

// The generations dock can cover the composer; these tests start with an empty queue.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
});

for (const theme of ["light", "dark"]) {
  test(`conversation workspace: ${theme}, responsive controls and message flow`, async ({
    page,
  }) => {
    await page.addInitScript((theme) => {
      localStorage.setItem(
        "frenchprep:appearance",
        JSON.stringify({ theme, accent: "green" }),
      );
    }, theme);
    await page.setViewportSize({ width: 1500, height: 1000 });
    await page.route("**/api/speaking/conversation", (route) =>
      route.fulfill({
        json: {
          success: true,
          turn: {
            reply: "Très bien ! Que voulez-vous pratiquer ?",
            suggestedReplies: ["Je voudrais parler de mon travail."],
          },
        },
      }),
    );
    await page.goto("/speaking?mode=conversation");
    const workspace = page.locator(".speaking-chat-workspace");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(workspace.getByRole("log")).toBeVisible();
    await expect(
      workspace.locator(".speaking-chatbox-suggestion-guide"),
    ).toBeVisible();
    await workspace.getByRole("button", { name: "Réduire les suggestions", exact: true }).click();
    await expect(
      workspace.locator(".speaking-chatbox-suggestion-list"),
    ).toHaveCount(0);
    await workspace.getByRole("button", { name: "Afficher les suggestions", exact: true }).click();
    await expect(
      workspace.locator(".speaking-chatbox-suggestion-list"),
    ).toBeVisible();
    await expect(
      workspace.getByRole("textbox", { name: "Votre message en français" }),
    ).toBeVisible();
    await workspace
      .getByRole("button", { name: "Insérer cette suggestion dans le message" })
      .first()
      .click();
    const input = workspace.getByRole("textbox", {
      name: "Votre message en français",
    });
    await expect(input).not.toHaveValue("");
    await workspace
      .locator("summary")
      .filter({ hasText: "Réglages de la séance" })
      .click();
    await workspace.getByRole("button", { name: "B1", exact: true }).click();
    await expect(
      workspace.getByRole("button", { name: "B1", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await workspace
      .locator("summary")
      .filter({ hasText: "Réglages de la séance" })
      .click();
    const autoVoice = workspace.getByRole("button", {
      name: "Désactiver la réponse vocale automatique",
      exact: true,
    });
    await expect(autoVoice).toHaveAttribute("aria-pressed", "true");
    await autoVoice.click();
    await expect(
      workspace.getByRole("button", {
        name: "Activer la réponse vocale automatique",
        exact: true,
      }),
    ).toHaveAttribute("aria-pressed", "false");
    await input.fill("Bonjour, je voudrais pratiquer mon français.");
    await workspace
      .getByRole("button", { name: "Envoyer", exact: true })
      .click();
    await expect(workspace.getByRole("log")).toContainText(
      "Que voulez-vous pratiquer",
    );
    await expect(input).toHaveValue("");
    await workspace
      .getByRole("button", { name: /^(Afficher|Masquer) l’historique$/ })
      .click();
    await workspace
      .getByRole("button", { name: "Nouvelle conversation" })
      .first()
      .click();
    // A new conversation first asks for its level and topic.
    await page.getByRole("button", { name: "Commencer l’échange", exact: true }).click();
    await expect(workspace.getByRole("log")).not.toContainText(
      "Que voulez-vous pratiquer",
    );
    const coach = workspace.getByRole("button", { name: /^(Afficher|Masquer) le coach$/ });
    const coachShown = (await workspace.locator(".speaking-coach-sidebar").count()) > 0;
    if (coachShown) {
      await coach.click();
      await expect(workspace.locator(".speaking-coach-sidebar")).toHaveCount(0);
    }
    await expect(
      workspace.locator(".speaking-chatbox-suggestion-guide"),
    ).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await expect(input).toBeVisible();
    await coach.click();
    await expect(workspace.locator(".speaking-coach-sidebar")).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
  });
}
