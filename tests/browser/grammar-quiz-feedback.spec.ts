import { test, expect } from "./fixtures";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("grammar-lesson-view", "full"),
  );
});
test("listening tile quiz uses an English cue and one centered audio button", async ({
  page,
}) => {
  const answer = "Il faut que vous soyez ponctuels.";
  const question = {
    id: "listen-tiles",
    responseType: "tiles",
    question: `Réorganisez les mots pour exprimer une volonté en écoutant la consigne : '${answer}'`,
    questionEnglish:
      "Reorder the words to express a necessity while listening to the audio: 'It is necessary that you be punctual.'",
    audioText: answer,
    tokens: ["vous", "que", "ponctuels.", "Il", "soyez", "faut"],
    options: [],
  };
  await page.route("**/api/practice**", async (route) => {
    const body =
      route.request().method() === "POST" ? route.request().postDataJSON() : {};
    return route.fulfill({
      json:
        body.action === "start" || route.request().method() === "GET"
          ? { id: "mock-listen-tiles", questions: [question] }
          : { correct: false, score: 0, answered: 1, total: 1 },
    });
  });
  await page.goto("/grammar/cmuwi4oma000pk6v45gpakjby");
  await page.locator(".grammar-v3-start-set").first().click();
  await page
    .getByRole("button", { name: "Commencer la série", exact: true })
    .click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog.locator(".practice-prompt-instruction")).toContainText(
    "Réorganisez les mots pour exprimer une volonté en écoutant la consigne",
  );
  await expect(dialog.locator(".practice-listen-cue")).toHaveText(
    "It is necessary that you be punctual.",
  );
  await expect(dialog.locator(".practice-listen-cue")).toHaveCSS(
    "font-style",
    "italic",
  );
  expect(
    await dialog
      .locator(".practice-listen-only-control")
      .evaluate((element) =>
        element.nextElementSibling?.classList.contains("practice-listen-cue"),
      ),
  ).toBe(true);
  await page.screenshot({ path: "test-results/listen-build-quiz.png" });
  await expect(dialog.locator(".practice-prompt-sentence")).toHaveCount(0);
  await expect(dialog.locator(".practice-listen-only-control")).toBeVisible();
  await expect(dialog.locator(".practice-audio-control")).toHaveCount(1);
  const audioButton = dialog.getByRole("button", {
    name: "Écouter la phrase",
    exact: true,
  });
  await expect(audioButton).toHaveCount(1);
  await expect(audioButton).toHaveCSS("width", "64px");
  await expect(dialog.locator(".practice-prompt")).not.toContainText(answer);
  await expect(
    dialog.getByRole("button", {
      name: "Voir la traduction anglaise",
      exact: true,
    }),
  ).toHaveCount(0);
});

test("typed conjugation gaps show an instruction above the sentence", async ({
  page,
}) => {
  const question = {
    id: "typed-gap",
    responseType: "text",
    question:
      "Il faut que nous ____ (prendre) le train de 8h pour arriver à l'heure.",
    expectedAnswer: "prenions",
    options: [],
  };
  await page.route("**/api/practice**", async (route) => {
    const body =
      route.request().method() === "POST" ? route.request().postDataJSON() : {};
    return route.fulfill({
      json:
        body.action === "start" || route.request().method() === "GET"
          ? { id: "mock-typed-gap", questions: [question] }
          : {
              correct: false,
              verdict: "incorrect",
              expectedAnswer: "prenions",
              correctedSentence:
                "Il faut que nous prenions le train de 8h pour arriver à l'heure.",
              explanation: "Le verbe doit être au subjonctif présent.",
              score: 0,
              answered: 1,
              total: 1,
            },
    });
  });
  await page.goto("/grammar/cmuwi4oma000pk6v45gpakjby");
  await page.locator(".grammar-v3-start-set").first().click();
  await page
    .getByRole("button", { name: "Commencer la série", exact: true })
    .click();

  const dialog = page.locator("dialog[open]");
  await expect(dialog.locator(".practice-prompt-instruction")).toHaveText(
    "Conjuguez le verbe entre parenthèses.",
  );
  await expect(dialog.locator(".practice-prompt-sentence")).toContainText(
    "Il faut que nous",
  );
  await dialog.getByLabel("Compléter la phrase").fill("prends");
  await dialog
    .getByRole("button", { name: "Vérifier ma réponse", exact: true })
    .click();
  await expect(dialog.locator(".practice-prompt-sentence")).toContainText(
    "Il faut que nous prends → prenions le train de 8h pour arriver à l'heure.",
  );
  await expect(
    dialog.locator(".practice-prompt-sentence .practice-grammar-error"),
  ).toHaveText("prends");
  await expect(
    dialog.locator(".practice-prompt-sentence .practice-grammar-error"),
  ).toHaveCSS("text-decoration-line", "line-through");
  await expect(dialog.locator(".practice-corrected-sentence")).toContainText(
    "Il faut que nous prenions le train de 8h pour arriver à l'heure.",
  );
  await page.screenshot({ path: "test-results/typed-gap-prompt.png" });
});

test("incorrect elision highlights the actual submitted phrase", async ({
  page,
}) => {
  const question = {
    id: "elision",
    responseType: "text",
    options: [],
    questionType: "transformation",
    question:
      "Transformez cette phrase en utilisant 'si bien que' : Il a travaillé énormément. Il est très fatigué.",
  };
  await page.route("**/api/practice**", async (route) => {
    const body =
      route.request().method() === "POST" ? route.request().postDataJSON() : {};
    return route.fulfill({
      json:
        body.action === "start" || route.request().method() === "GET"
          ? { id: "mock-elision", questions: [question] }
          : {
              correct: false,
              verdict: "incorrect",
              correctIndex: 0,
              mistakeText: "que il",
              correctedSentence:
                "Il a travaillé énormément si bien qu’il est très fatigué.",
              explanation: "Devant il, l’élision est obligatoire : qu’il.",
              score: 0,
              answered: 1,
              total: 1,
            },
    });
  });
  await page.goto("/grammar/cmuwi4oma000pk6v45gpakjby");
  await page.locator(".grammar-v3-start-set").first().click();
  await page
    .getByRole("button", { name: "Commencer la série", exact: true })
    .click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByText("Reformulation", { exact: true })).toHaveCount(
    0,
  );
  await dialog
    .locator("textarea")
    .fill("Il a travaille enormement si bien que il est tres fatigue.");
  await dialog
    .getByRole("button", { name: "Vérifier ma réponse", exact: true })
    .click();
  await expect(dialog.locator(".practice-grammar-error")).toContainText([
    "travaille",
    "enormement",
    "que",
    "il",
    "tres",
    "fatigue",
  ]);
  await expect(
    dialog.locator(".practice-grammar-error").filter({ hasText: /^que$/ }),
  ).toHaveCount(1);
  await expect(
    dialog.locator(".practice-grammar-error").filter({ hasText: /^il$/ }),
  ).toHaveCount(1);
  await expect(dialog.locator(".revision-feedback")).toContainText("À revoir");
  await expect(dialog.locator(".revision-feedback-reason")).toContainText(
    "élision est obligatoire",
  );
});
test("quiz blanks show corrected sentences and translations stay in the dialog", async ({
  page,
}) => {
  const questions = [
    {
      id: "gap",
      responseType: "text",
      question: "Complétez la phrase : Il a raté son train ___ il dort.",
      questionEnglish: "Hidden English question",
      promptAudioText: "Il a raté son train parce qu’il dort.",
      options: [],
    },
    {
      id: "listen",
      responseType: "listening_gaps",
      question:
        "Écoutez la phrase et remplissez les trous : {{b1}} il a plu, {{b2}} la course a été annulée.",
      sentenceTemplate: "{{b1}} il a plu, {{b2}} la course a été annulée.",
      blanks: [{ id: "b1" }, { id: "b2" }],
      options: [],
      audioText: "Puisqu’il a plu, donc la course a été annulée.",
    },
    {
      id: "match",
      responseType: "matching",
      question: "Associez les situations aux connecteurs.",
      matchLeft: ["Cause évidente", "Événement négatif"],
      matchRight: ["puisque", "à cause de"],
      options: [],
    },
  ];
  let starts = 0;
  await page.route("**/api/practice**", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { id: "mock", questions } });
    const body = route.request().postDataJSON();
    if (body.action === "start") {
      starts++;
      return route.fulfill({ json: { id: "mock", questions } });
    }
    const q = questions.find((q) => q.id === body.questionId)!;
    return route.fulfill({
      json: {
        correct: body.questionId === "gap",
        verdict: body.questionId === "gap" ? "partial" : "incorrect",
        correctIndex: 0,
        expectedAnswer: "parce que",
        correctedSentence:
          body.questionId === "gap"
            ? "Il a raté son train parce qu’il dort."
            : "Puisqu’il a plu, donc la course a été annulée.",
        correctedQuestion: {
          ...q,
          ...(q.id === "match"
            ? {
                pairs: [
                  { left: "Cause évidente", right: "puisque" },
                  { left: "Événement négatif", right: "à cause de" },
                ],
              }
            : {
                blanks: [
                  { id: "b1", expectedAnswer: "Puisque" },
                  { id: "b2", expectedAnswer: "donc" },
                ],
              }),
        },
        correctionWords: ["parce"],
        explanation: "Une cause explique le résultat.",
        explanationEnglish: "Hidden English explanation",
        score: 1,
        answered: 1,
        total: 2,
      },
    });
  });
  await page.goto("/grammar/cmuwi4oma000pk6v45gpakjby");
  await page.locator(".grammar-v3-start-set").first().click();
  await page
    .getByRole("button", { name: "Commencer la série", exact: true })
    .click();
  const dialog = page.locator("dialog[open]");
  // The full sentence would give the answer away, so it is only read after checking.
  await expect(dialog.getByLabel("Compléter la phrase")).toBeVisible();
  await expect(
    dialog.getByRole("button", {
      name: "Écouter la phrase : Il a raté son train parce qu’il dort.",
      exact: true,
    }),
  ).toHaveCount(0);
  const field = dialog.getByLabel("Compléter la phrase");
  await field.fill("parse que");
  await field.evaluate((input: HTMLInputElement) =>
    input.setSelectionRange(0, 0),
  );
  await dialog.getByRole("button", { name: "Insérer à", exact: true }).click();
  await expect(field).toHaveValue("àparse que");
  await expect(field).toBeFocused();
  await field.evaluate((input: HTMLInputElement) =>
    input.setSelectionRange(0, 1),
  );
  await page.keyboard.down("Shift");
  await dialog.getByRole("button", { name: "Insérer É", exact: true }).click();
  await expect(field).toHaveValue("Éparse que");
  await page.keyboard.up("Shift");
  await field.fill("parse que");
  await dialog
    .getByRole("button", { name: "Fermer la série", exact: true })
    .click();
  await page.locator(".grammar-v3-start-set").first().click();
  await expect(dialog.getByLabel("Compléter la phrase")).toHaveValue(
    "parse que",
  );
  await page.reload();
  await expect(
    page.locator("dialog[open]").getByLabel("Compléter la phrase"),
  ).toHaveValue("parse que");
  await expect(
    dialog.getByText("Hidden English question", { exact: true }),
  ).not.toBeVisible();
  await dialog
    .getByRole("button", { name: "Vérifier ma réponse", exact: true })
    .click();
  await expect(
    dialog.locator(".practice-corrected-sentence mark").first(),
  ).toHaveText("parce");
  await expect(dialog.locator(".practice-inline-answer")).toContainText(
    "parse → parce que",
  );
  await expect(
    dialog.locator(".practice-inline-answer .practice-grammar-error"),
  ).toHaveCSS("text-decoration-line", "line-through");
  await expect(dialog.locator(".practice-corrected-sentence")).toContainText(
    "Il a raté son train parce qu’il dort.",
  );
  await expect(
    dialog.getByText("Hidden English explanation", { exact: true }),
  ).not.toBeVisible();
  const translation = dialog
    .locator(".practice-feedback-actions")
    .getByRole("button", { name: "Voir la traduction anglaise", exact: true });
  await translation.click();
  const popup = page.locator(".grammar-translation-popover:popover-open");
  await expect(popup).toContainText("Hidden English explanation");
  const anchorBox = await translation.boundingBox();
  const popupBox = await popup.boundingBox();
  expect(
    Math.min(
      Math.abs(popupBox!.y - anchorBox!.y - anchorBox!.height),
      Math.abs(anchorBox!.y - popupBox!.y - popupBox!.height),
    ),
  ).toBeLessThan(20);
  await popup
    .getByRole("button", { name: "Fermer la traduction", exact: true })
    .click();
  await page.reload();
  await expect(dialog.locator(".practice-corrected-sentence")).toContainText(
    "Il a raté son train parce qu’il dort.",
  );
  await dialog.getByRole("button", { name: "Suivante", exact: true }).click();
  await expect(dialog.locator(".practice-prompt")).not.toContainText("{{b1}}");
  await dialog.getByLabel("Lacune 1").fill("Puisque");
  await dialog.getByLabel("Lacune 2").fill("alors");
  await dialog
    .getByRole("button", { name: "Vérifier ma réponse", exact: true })
    .click();
  await expect(
    dialog.locator(".practice-inline-answer.corrected"),
  ).toContainText("alors");
  await expect(
    dialog.locator(".practice-inline-answer.corrected .practice-grammar-error"),
  ).toHaveCSS("text-decoration-line", "line-through");
  await expect(
    dialog.locator(
      ".practice-inline-answer.corrected .practice-grammar-correction",
    ),
  ).toHaveText("donc");
  await page.screenshot({ path: "test-results/quiz-inline-correction.png" });
  await dialog.getByRole("button", { name: "Suivante", exact: true }).click();
  const matchingLeft = dialog.getByRole("group", {
    name: "Mots à associer",
    exact: true,
  });
  const matchingRight = dialog.getByRole("group", {
    name: "Partenaires à associer",
    exact: true,
  });
  await expect(matchingLeft).toContainText("Cause évidente");
  await matchingLeft.getByRole("button").first().click();
  await dialog
    .getByRole("button", { name: "Associer à cause de", exact: true })
    .click();
  await matchingLeft.getByRole("button").nth(1).click();
  await dialog
    .getByRole("button", { name: "Associer puisque", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Vérifier ma réponse", exact: true })
    .click();
  const wrongMatch = dialog.locator('button[class*="incorrect"] b');
  await expect(wrongMatch).toHaveText(["à cause de", "puisque"]);
  await expect(wrongMatch.nth(0)).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );
  await expect(wrongMatch.nth(1)).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );
  await expect(dialog.locator('[class*="inlineCorrection"] mark')).toHaveText([
    "puisque",
    "à cause de",
  ]);
  await expect(dialog).toContainText("Vos associations");
  await expect(matchingRight).toContainText("à cause de");
  await page.screenshot({ path: "test-results/quiz-matching-pairs.png" });
  await dialog
    .getByRole("button", { name: "Fermer la série", exact: true })
    .click();
  await page.locator(".grammar-v3-redo-set").first().click();
  await expect(dialog.getByLabel("Compléter la phrase")).toHaveValue("");
  expect(starts).toBe(2);
});
