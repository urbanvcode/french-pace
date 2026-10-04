import { expect, test } from "@playwright/test";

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
    await workspace.getByTitle("Réduire les suggestions").click();
    await expect(
      workspace.locator(".speaking-chatbox-suggestion-list"),
    ).toHaveCount(0);
    await workspace.getByTitle("Afficher les suggestions").click();
    await expect(
      workspace.locator(".speaking-chatbox-suggestion-list"),
    ).toBeVisible();
    await workspace.getByTitle("Masquer les commandes vocales").click();
    await expect(workspace.getByText("Votre tour")).toHaveCount(0);
    await expect(
      workspace.getByRole("textbox", { name: "Votre message en français" }),
    ).toBeVisible();
    await workspace.getByTitle("Afficher les commandes vocales").click();
    await workspace
      .getByRole("button", { name: "Utiliser cette idée" })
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
    await workspace.getByTitle("Réponse vocale automatique activée").click();
    await workspace
      .locator("summary")
      .filter({ hasText: "Réglages de la séance" })
      .click();
    await input.fill("Bonjour, je voudrais pratiquer mon français.");
    await workspace
      .getByRole("button", { name: "Envoyer", exact: true })
      .click();
    await expect(workspace.getByRole("log")).toContainText(
      "Que voulez-vous pratiquer",
    );
    await expect(input).toHaveValue("");
    await workspace
      .getByRole("button", { name: "Historique", exact: true })
      .click();
    await workspace
      .getByRole("button", { name: "Nouvelle conversation" })
      .click();
    await expect(workspace.getByRole("log")).not.toContainText(
      "Que voulez-vous pratiquer",
    );
    await workspace.getByRole("button", { name: "Coach", exact: true }).click();
    await expect(workspace.locator(".speaking-coach-sidebar")).toHaveCount(0);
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
    await workspace.getByRole("button", { name: "Coach", exact: true }).click();
    await expect(workspace.locator(".speaking-coach-sidebar")).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
  });
}
