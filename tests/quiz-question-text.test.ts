// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import vocabularyFive from "./fixtures/vocabulary-five-formats.json";
import grammarFive from "./fixtures/grammar-si-five-formats.json";
import { vocabularyPromptLayout } from "../src/lib/quiz-question-text";
import test from "node:test";
import assert from "node:assert/strict";
import {
  quizQuestionParts,
  quizQuestionLines,
  quizPromptLayout,
  quizOptionLines,
} from "../src/lib/quiz-question-text";

test("all five saved si questions keep their wording while separating scenarios and parallel rules", () => {
  for (const [index, question] of grammarFive.entries()) {
    const layout = quizPromptLayout(question);
    if (index === 1 || index === 2) {
      assert.ok(layout.context);
      assert.match(layout.instruction, /^Quelle phrase/);
      assert.equal(`${layout.context} ${layout.instruction}`, question.question);
    } else assert.equal(layout.instruction, question.question);
  }
  for (const option of grammarFive[4].options) {
    const lines = quizOptionLines(option);
    assert.equal(lines.length, 2);
    assert.equal(lines.join(" "), option);
  }
});

test("an instruction colon starts the example on a new line without splitting quoted punctuation", () => {
  assert.deepEqual(
    quizQuestionLines("Complétez la phrase : « Pensez à ____ votre place. »"),
    ["Complétez la phrase :", "« Pensez à ____ votre place. »"],
  );
  assert.deepEqual(
    quizQuestionLines("Complétez : Pensez à ____ votre place."),
    ["Complétez :", "Pensez à ____ votre place."],
  );
  const inline = "Dans « Il dit : bonjour », quel est le verbe ?";
  assert.deepEqual(quizQuestionLines(inline), [inline]);
});

test("quiz quotes become emphasis without losing sentence punctuation or spacing", () => {
  const parts = quizQuestionParts(
    "Dans « Il faut réserver une place », quelle est la fonction de « réserver » ?",
  );
  assert.equal(
    parts.map((part) => part.text).join(""),
    "Dans Il faut réserver une place, quelle est la fonction de réserver ?",
  );
  assert.deepEqual(
    parts.filter((part) => part.emphasis).map((part) => part.text),
    ["Il faut réserver une place", "réserver"],
  );
});
test("question formatting preserves blanks, apostrophes and unquoted text", () => {
  assert.deepEqual(
    quizQuestionParts("Complétez : «\u00a0Pensez à ____ votre place.\u00a0»"),
    [
      { text: "Complétez : ", emphasis: false },
      { text: "Pensez à ____ votre place.", emphasis: true },
    ],
  );
  const plain = "Qu’est-ce qu’un billet ?";
  assert.deepEqual(quizQuestionParts(plain), [
    { text: plain, emphasis: false },
  ]);
});

test("grammar prompts separate long instructions from their source without losing blanks", () => {
  assert.deepEqual(
    quizPromptLayout({
      question:
        "Pour exprimer au plus-que-parfait un état des lieux achevé avant la remise des clés, complétez : Quand le propriétaire a remis les clés, nous ___ l’état des lieux.",
    }),
    {
      instruction:
        "Pour exprimer au plus-que-parfait un état des lieux achevé avant la remise des clés, complétez",
      source:
        "Quand le propriétaire a remis les clés, nous ___ l’état des lieux.",
    },
  );
  assert.deepEqual(
    quizPromptLayout({
      question:
        "Corrigez le passage surligné. Choisissez la phrase correcte : Les voisines avaient déballées leurs affaires avant la visite.",
    }),
    {
      instruction:
        "Corrigez le passage surligné. Choisissez la phrase correcte",
      source: "Les voisines avaient déballées leurs affaires avant la visite.",
    },
  );
  assert.deepEqual(
    quizPromptLayout({
      question: "Legacy heading",
      instruction: "Corrigez.",
      sourceText: "« Les voisines avaient déballées. »",
    }),
    { instruction: "Corrigez.", source: "Les voisines avaient déballées." },
  );
});


test("reported speech keeps attribution, quotation and interpretation question separate", () => {
  assert.deepEqual(quizPromptLayout({ question: "Mina raconte : « J’avais prévu de repeindre la cuisine. » Quelle interprétation est justifiée par la forme et le sens de la phrase ?" }), {
    speaker: "Mina raconte", source: "J’avais prévu de repeindre la cuisine.", instruction: "Quelle interprétation est justifiée par la forme et le sens de la phrase ?",
  });
  assert.deepEqual(quizPromptLayout({ question: "Le gardien dit : « Les locataires n’avaient pas encore rendu les badges. » Quelle interprétation de la situation au moment évoqué est juste ?" }), {
    speaker: "Le gardien dit", source: "Les locataires n’avaient pas encore rendu les badges.", instruction: "Quelle interprétation de la situation au moment évoqué est juste ?",
  });
});


test("all five vocabulary questions separate context, task and gap", () => {
  const layouts = vocabularyFive.map(vocabularyPromptLayout);
  assert.deepEqual(layouts.map((p) => p.title), ["Associez les mots", "Associez les mots", "Associez les mots", "Choisissez le mot juste", "Construisez la phrase"]);
  assert.equal(layouts[0].context, "");
  assert.match(layouts[1].context, /^Nadia/);
  assert.match(layouts[1].instruction, /^Reliez/);
  assert.match(layouts[2].context, /^Karim/);
  assert.equal(layouts[3].source, "Il compare ___.");
  assert.match(layouts[3].context, /gaz polluants/);
  assert.match(layouts[4].instruction, /^Remettez/);
});

test("a situation or precise question beyond the instruction and sentence stays visible", async () => {
  const { quizPromptLayout, vocabularyPromptLayout } = await import("../src/lib/quiz-question-text");
  // From today's grammar activity: only the instruction and sentence were shown.
  const grammar = quizPromptLayout({
    question: "Le collègue voudrait pouvoir signer le bail le lendemain, mais le propriétaire n’a pas encore confirmé la réservation.",
    instruction: "Choisissez la forme qui complète la phrase.",
    sourceText: "Si le propriétaire confirmait la réservation, le collègue ___ le bail dès le lendemain.",
  });
  assert.equal(grammar.context, "Le collègue voudrait pouvoir signer le bail le lendemain, mais le propriétaire n’a pas encore confirmé la réservation.");
  // A question that only repeats its instruction and sentence gets no extra block.
  assert.equal(quizPromptLayout({ question: "Complétez la phrase. Si Léo ___ seul, il serait calme.", instruction: "Complétez la phrase.", sourceText: "Si Léo ___ seul, il serait calme." }).context, undefined);
  // From today's vocabulary activity: the situation before « Quelle action choisit-il ? » was dropped.
  assert.match(
    vocabularyPromptLayout({ question: "Léo ne souhaite pas acheter un appartement ; il préfère payer un montant mensuel. Quelle action choisit-il ?", responseType: "choice" }).context,
    /Léo ne souhaite pas acheter/,
  );
});
