// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { expect, test, whenHydrated } from "./fixtures";

// The generations dock can cover the composer; these tests start with an empty queue.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
});

test("conversation suggestions show complete text and task tags", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 1000 });
  const completeSuggestion =
    "À mon avis, cette question mérite une réponse nuancée. D'abord, il faut examiner les avantages pour les personnes concernées. Par exemple, une expérience récente montre que cette solution peut améliorer le quotidien. Cependant, elle doit aussi tenir compte des besoins de chacun. En définitive, je suis favorable à cette approche si elle est mise en place progressivement.";

  await page.route("**/api/speaking/conversation", (route) =>
    route.fulfill({
      json: {
        success: true,
        turn: {
          reply: "Quel exemple concret vous vient à l'esprit ?",
          suggestedReplies: [
            completeSuggestion,
            "Je peux aussi raconter une expérience plus personnelle.",
            "Une autre possibilité serait de comparer les deux situations.",
          ],
          suggestedReplyTranslations: [],
          suggestedReplyTags: [
            ["argument", "conclusion"],
            ["exemple_concret"],
            ["opinion_nuancee", "transition"],
          ],
          responseStructure: [
            { step: "Position claire", purpose: "Répondez à la question." },
            { step: "Raison principale", purpose: "Expliquez votre choix." },
            { step: "Exemple concret", purpose: "Illustrez votre idée." },
            { step: "Nuance", purpose: "Reconnaissez une limite." },
            { step: "Conclusion", purpose: "Résumez votre avis." },
          ],
          continuationTopics: [],
          coachActions: [],
        },
      },
    }),
  );

  await page.goto("/speaking?mode=conversation");
  const workspace = page.locator('[data-part="conversation"]');
  const input = workspace.getByRole("textbox", {
    name: "Votre message en français",
  });
  await whenHydrated(input);
  await input.fill("Je pense que ce sujet mérite d'être discuté.");
  await workspace.getByRole("button", { name: "Envoyer" }).click();

  const suggestionCard = workspace.locator('[data-part="suggestion"]').first();
  await expect(suggestionCard).toContainText(completeSuggestion);
  await expect(suggestionCard).toContainText("Argument");
  await expect(suggestionCard).toContainText("Conclusion");
  await expect(
    suggestionCard.getByLabel("Type de suggestion"),
  ).toBeVisible();
  await expect
    .poll(() =>
      suggestionCard
        .locator('[data-part="suggestion-text"]')
        .evaluate((element) => getComputedStyle(element).whiteSpace),
    )
    .toBe("normal");

  await suggestionCard
    .getByRole("button", { name: "Insérer cette suggestion dans le message" })
    .click();
  await expect(input).toHaveValue(completeSuggestion);
  await workspace
    .getByRole("button", { name: "Afficher le coach", exact: true })
    .click();
  // The coach's parts are sections that open one at a time (12.8).
  await workspace.getByRole("button", { name: /Construire une réponse développée/ }).click();
  await expect(workspace).toContainText("Position claire");
});
