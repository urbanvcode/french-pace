// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeGeneratedQuiz,
  normalizeGeneratedQuizForSelection,
} from "../src/lib/ai/normalize-quiz";
import {
  grammarExercisePrompt,
  grammarQuestionSchema,
} from "../src/lib/generated-content";
import {
  interactivePrompt,
  formatSelectionSchema,
  matchesRequestedFormat,
  practiceFormats,
  typedPracticeFormats,
  unbalancedRequestedFormats,
  validateInteractiveQuestion,
  type InteractiveQuestion,
} from "../src/lib/interactive-practice";

test("multiple selected formats do not request only the first format", () => {
  const prompt = interactivePrompt("choice,listen_build,conversation_gaps");
  assert.ok(prompt.includes("choice, listen_build, conversation_gaps"));
  assert.ok(!prompt.includes("FORMAT INTERACTIF demandé: choice"));
  assert.ok(prompt.includes("responseType doit respecter"));
  assert.ok(prompt.includes("practiceFormat"));
});
test("multiple selected formats do not inherit mixed-quiz response widgets", () => {
  const prompt = interactivePrompt(
    "fill_blank,correction,transformation,sentence_builder,matching,listening_gaps,translation,dialogue",
  );
  // Only what can be clicked is asked for, whatever the old choice named.
  assert.ok(prompt.includes("FORMATS SÉLECTIONNÉS : sentence_builder, matching."));
  assert.ok(!prompt.includes("responseType=text;"));
  assert.ok(!prompt.includes("- choice:"));
  assert.ok(!prompt.includes("responseType=choice"));
  assert.ok(!prompt.includes("Pour mixed"));
  assert.ok(prompt.includes("question en français non vide"));
});
test("grammar prompt does not add legacy QCM instructions to an explicit selection", () => {
  const lesson = {
    titleFrench: "Le subjonctif",
    titleEnglish: "The subjunctive",
    level: "B1",
    summaryFrench: "Une règle ciblée.",
    objectiveFrench: "Choisir la forme correcte.",
    ruleFrench: "Une règle grammaticale.",
    formula: "",
    formationSteps: [],
    examples: [],
    commonMistakes: [],
    pitfalls: [],
    conjugationTables: [],
  } as unknown as Parameters<typeof grammarExercisePrompt>[0]["lesson"];
  const prompt = grammarExercisePrompt({
    lesson,
    format:
      "fill_blank,correction,transformation,sentence_builder,matching,listening_gaps,translation,dialogue",
    count: 10,
  });
  assert.ok(
    prompt.includes(
      "Respecte strictement le ou les formats de réponse sélectionnés",
    ),
  );
  assert.ok(
    prompt.includes("questionType décrit uniquement l’objectif grammatical"),
  );
  assert.ok(
    !prompt.includes(
      "Selon la règle, alterne phrase à compléter, choix de forme",
    ),
  );
});

test("format names normalize to the actual interactive response type", () => {
  const result = question({
    id: "q1",
    responseType: "listen_build",
    question: "Écoutez.",
    expectedAnswer: "Je pars.",
    audioText: "Je pars.",
    tokens: ["Je", "pars."],
    explanation: "Reconstruisez.",
  });
  assert.equal(grammarQuestionSchema.safeParse(result).success, true);
});
test("repair questions are rejected when the source is already correct", () => {
  const invalidRepair = question({
    id: "already-correct-repair",
    practiceFormat: "repair",
    responseType: "text",
    question:
      "Corrigez la forme au subjonctif présent : Il faut que le jardinier arrose les fleurs avant la pluie.",
    expectedAnswer:
      "Il faut que le jardinier arrose les fleurs avant la pluie.",
    correctedSentence:
      "Il faut que le jardinier arrose les fleurs avant la pluie.",
    errorSpan: "arrose",
    options: [],
    explanation:
      "Le verbe arroser est au subjonctif présent après il faut que.",
  });
  assert.equal(grammarQuestionSchema.safeParse(invalidRepair).success, false);

  const validRepair = question({
    id: "actual-repair",
    practiceFormat: "repair",
    responseType: "text",
    question:
      "Corrigez la forme au subjonctif présent : Je veux qu’il vient demain.",
    expectedAnswer: "Je veux qu’il vienne demain.",
    correctedSentence: "Je veux qu’il vienne demain.",
    errorSpan: "vient",
    options: [],
    explanation: "Le verbe venir se met au subjonctif après vouloir que.",
  });
  assert.equal(grammarQuestionSchema.safeParse(validRepair).success, true);
});
test("a selected practice format repairs a mismatched widget when answer data supports it", () => {
  const normalized = question({
    id: "q1",
    practiceFormat: "listen_build",
    responseType: "text",
    question: "Écoutez puis reconstituez la phrase.",
    expectedAnswer: "Je veux que tu partes.",
    audioText: "Je veux que tu partes.",
    tokens: ["tu", "que", "Je", "partes.", "veux"],
    options: [],
    explanation: "Le verbe est au subjonctif.",
  }) as InteractiveQuestion;
  assert.equal(normalized.responseType, "tiles");
  assert.equal(matchesRequestedFormat(normalized, "listen_build"), true);
  assert.equal(grammarQuestionSchema.safeParse(normalized).success, true);
});
test("translation format defaults an omitted source language to English", () => {
  const normalized = question({
    id: "translation-source",
    practiceFormat: "translation",
    responseType: "text",
    question: "It is necessary that you be punctual.",
    expectedAnswer: "Il faut que vous soyez ponctuel.",
    options: [],
    explanation: "La nécessité se construit avec il faut que.",
  }) as InteractiveQuestion;
  assert.equal(normalized.questionLanguage, "en");
  // Stored ones still read; a generated one is refused.
  assert.equal(matchesRequestedFormat(normalized, "translation"), false);
  assert.equal(grammarQuestionSchema.safeParse(normalized).success, true);
});
test("single-format generation records the user's selection when the model omits its label", () => {
  const normalized = normalizeGeneratedQuizForSelection(
    {
      questions: [
        {
          responseType: "text",
          question: "Complétez : Je veux que tu ____. ",
          expectedAnswer: "viennes",
          options: [],
          explanation: "Subjonctif.",
        },
      ],
    },
    "fill_blank",
  ) as { questions: { practiceFormat: string }[] };
  assert.equal(normalized.questions[0].practiceFormat, "typed_gap");
});

test("a series-level mixed label is removed from individual questions before validation", () => {
  const normalized = question({
    ...typed,
    practiceFormat: "mixed",
    responseType: "choice",
    options: ["a", "b", "c", "d"],
    correctIndex: 0,
  }) as Record<string, unknown>;
  assert.equal("practiceFormat" in normalized, false);
  assert.equal(grammarQuestionSchema.safeParse(normalized).success, true);
});

test("unknown practice labels are dropped while real question formats are preserved", () => {
  const normalized = question({
    ...typed,
    practiceFormat: "mix_progressif",
  }) as Record<string, unknown>;
  assert.equal("practiceFormat" in normalized, false);

  const valid = question({
    ...typed,
    practiceFormat: "fill_blank",
  }) as Record<string, unknown>;
  assert.equal(valid.practiceFormat, "typed_gap");
});

test("every selectable format keeps its identity and validates against its response widget", () => {
  const base = {
    id: "q1",
    question: "Exercice ciblé.",
    explanation: "Une explication utile.",
  };
  const fixtures: Array<{
    format: string;
    responseType: string;
    fields: Record<string, unknown>;
  }> = [
    {
      format: "choice",
      responseType: "choice",
      fields: { options: ["a", "b", "c", "d"], correctIndex: 0 },
    },
    {
      format: "sentence_builder",
      responseType: "tiles",
      fields: {
        expectedAnswer: "Tu viens ici.",
        tokens: ["Tu", "viens", "ici."],
      },
    },
    {
      format: "typed_gap",
      responseType: "text",
      fields: {
        question: "Complétez : Je veux que tu ____. ",
        expectedAnswer: "viennes",
      },
    },
    {
      format: "repair",
      responseType: "text",
      fields: {
        question: "Corrigez : Elle est allé.",
        expectedAnswer: "Elle est allée.",
        correctedSentence: "Elle est allée.",
      },
    },
    {
      format: "transform",
      responseType: "text",
      fields: {
        question: "Transformez : Je sors parfois.",
        expectedAnswer: "Je ne sors jamais.",
        acceptedAnswers: ["Jamais je ne sors."],
      },
    },
    {
      format: "matching",
      responseType: "matching",
      fields: {
        pairs: [
          { left: "vite", right: "rapidement" },
          { left: "un logement", right: "une maison" },
        ],
      },
    },
    {
      format: "listen_repeat",
      responseType: "repeat",
      fields: { audioText: "Je rentre ce soir." },
    },
    {
      format: "listen_build",
      responseType: "tiles",
      fields: {
        audioText: "Tu viens ici.",
        expectedAnswer: "Tu viens ici.",
        tokens: ["Tu", "viens", "ici."],
      },
    },
    {
      format: "listening_gaps",
      responseType: "listening_gaps",
      fields: {
        audioText: "Je suis née ici et je vis en ville.",
        sentenceTemplate: "Je suis {{b1}} ici et je vis {{b2}}.",
        blanks: [
          { id: "b1", expectedAnswer: "née" },
          { id: "b2", expectedAnswer: "en ville" },
        ],
      },
    },
    {
      format: "translation",
      responseType: "text",
      fields: {
        question: "Translate into French: I will return tomorrow.",
        questionLanguage: "en",
        expectedAnswer: "Je rentrerai demain.",
      },
    },
    {
      format: "dialogue",
      responseType: "text",
      fields: { expectedAnswer: "Je voudrais réserver une table." },
    },
    {
      format: "conversation_gaps",
      responseType: "conversation",
      fields: {
        turns: [
          {
            speaker: "A",
            french: "Je veux {{g1}} ici.",
            english: "I want to live here.",
          },
          {
            speaker: "B",
            french: "Moi aussi, je {{g2}}.",
            english: "Me too, I agree.",
          },
        ],
        gaps: [
          { id: "g1", options: ["vivre", "vivant"], correctIndex: 0 },
          { id: "g2", options: ["suis", "es"], correctIndex: 0 },
        ],
      },
    },
  ];
  assert.deepEqual(
    fixtures.map((fixture) => fixture.format).sort(),
    [...practiceFormats.filter((format) => format !== "mixed"), ...typedPracticeFormats].sort(),
  );
  for (const fixture of fixtures) {
    const result = question({
      ...base,
      responseType: fixture.format,
      options: fixture.responseType === "choice" ? fixture.fields.options : [],
      correctIndex: 0,
      ...fixture.fields,
    }) as InteractiveQuestion;
    assert.equal(
      result.practiceFormat,
      fixture.format,
      `${fixture.format} identity`,
    );
    assert.equal(
      formatSelectionSchema.safeParse(fixture.format).success,
      true,
      `${fixture.format} can be selected`,
    );
    assert.equal(
      result.responseType,
      fixture.responseType,
      `${fixture.format} widget`,
    );
    assert.equal(
      grammarQuestionSchema.safeParse(result).success,
      true,
      `${fixture.format} schema`,
    );
    // A typed one still reads when stored; generation no longer accepts it.
    assert.equal(
      matchesRequestedFormat(result, fixture.format),
      !(typedPracticeFormats as readonly string[]).includes(fixture.format),
      `${fixture.format} matcher`,
    );
    assert.equal(
      matchesRequestedFormat(result, "mixed"),
      !(typedPracticeFormats as readonly string[]).includes(fixture.format),
      `${fixture.format} mixed matcher`,
    );
  }
});

test("same-widget formats cannot satisfy each other by accident", () => {
  const text = (
    practiceFormat: NonNullable<InteractiveQuestion["practiceFormat"]>,
  ) => ({
    practiceFormat,
    responseType: "text" as const,
    expectedAnswer: "Je viens demain.",
    options: [],
  });
  assert.equal(matchesRequestedFormat(text("typed_gap"), "translation"), false);
  assert.equal(matchesRequestedFormat(text("translation"), "typed_gap"), false);
  assert.equal(
    matchesRequestedFormat(
      {
        practiceFormat: "typed_gap",
        responseType: "text",
        expectedAnswer: "viennes",
        question: "Écrivez la forme correcte.",
        options: [],
      },
      "typed_gap",
    ),
    false,
  );
  assert.equal(
    matchesRequestedFormat(
      {
        practiceFormat: "translation",
        responseType: "text",
        expectedAnswer: "Je viens.",
        questionLanguage: "fr",
        options: [],
      },
      "translation",
    ),
    false,
  );
  assert.equal(
    matchesRequestedFormat(
      {
        practiceFormat: "sentence_builder",
        responseType: "tiles",
        expectedAnswer: "Tu viens.",
        tokens: ["Tu", "viens."],
        options: [],
      },
      "listen_build",
    ),
    false,
  );
  const explicitFormat = question({
    id: "translation",
    responseType: "text",
    format: "translation",
    question: "Translate this sentence.",
    questionLanguage: "en",
    expectedAnswer: "Je viens demain.",
    options: [],
    explanation: "Use the future.",
  }) as InteractiveQuestion;
  assert.equal(explicitFormat.practiceFormat, "translation");
  assert.equal(matchesRequestedFormat(explicitFormat, "translation"), false);
  assert.deepEqual(
    unbalancedRequestedFormats(
      [text("typed_gap"), text("typed_gap"), text("typed_gap")],
      "typed_gap,translation,dialogue",
    ),
    ["typed_gap", "translation", "dialogue"],
  );
});

test("broken tiles are rebuilt from the supplied answer without changing it", () => {
  const result = question({
    id: "q1",
    responseType: "tiles",
    question: "Écoutez puis construisez.",
    expectedAnswer: "Je veux que tu partes.",
    audioText: "Je veux que tu partes.",
    tokens: ["Je", "partir"],
    explanation: "Subjonctif.",
  }) as { expectedAnswer: string; tokens: string[] };
  assert.equal(result.expectedAnswer, "Je veux que tu partes.");
  assert.equal(grammarQuestionSchema.safeParse(result).success, true);
  assert.notEqual(result.tokens.join(" "), result.expectedAnswer);
});

test("two-turn conversations work with two valid gaps across both speakers", () => {
  const result = question({
    id: "q1",
    responseType: "conversation",
    question: "Complétez la conversation.",
    explanation: "Exprimer la volonté.",
    turns: [
      {
        speaker: "A",
        french: "Je veux que tu {{g1}}.",
        english: "I want you to come.",
      },
      {
        speaker: "B",
        french: "Il faut que je {{g2}} tôt.",
        english: "I must leave early.",
      },
    ],
    gaps: [
      { id: "g1", options: ["viennes", "viens"], correctIndex: 0 },
      { id: "g2", options: ["parte", "pars"], correctIndex: 0 },
    ],
  });
  assert.equal(grammarQuestionSchema.safeParse(result).success, true);
});
test("conversation turn aliases are normalized before schema validation", () => {
  const result = question({
    id: "q1",
    type: "conversation_gaps",
    question: "Complétez la conversation.",
    explanation: "Utilisez le subjonctif.",
    turns: [
      {
        role: "a",
        text: "Je préfère que tu {{g1}}.",
        translation: "I prefer that you come.",
      },
      {
        role: "b",
        text: "Il faut que je {{g2}}.",
        translation: "I have to leave.",
      },
    ],
    gaps: [
      { id: "g1", options: ["viennes", "viens"], correctIndex: 0 },
      { id: "g2", options: ["parte", "pars"], correctIndex: 0 },
    ],
  }) as {
    responseType: string;
    turns: { speaker: string; french: string; english: string }[];
  };
  assert.equal(result.responseType, "conversation");
  assert.deepEqual(
    result.turns.map(({ speaker, french, english }) => ({
      speaker,
      french,
      english,
    })),
    [
      {
        speaker: "A",
        french: "Je préfère que tu {{g1}}.",
        english: "I prefer that you come.",
      },
      {
        speaker: "B",
        french: "Il faut que je {{g2}}.",
        english: "I have to leave.",
      },
    ],
  );
  assert.equal(grammarQuestionSchema.safeParse(result).success, true);
});
test("every selected format is covered when the question count allows it", () => {
  const selected = "choice, listen_repeat, listen_build, conversation_gaps";
  const question = (
    responseType: "choice" | "repeat" | "tiles" | "conversation",
    extra = {},
  ): InteractiveQuestion => ({
    practiceFormat:
      responseType === "choice"
        ? "choice"
        : responseType === "repeat"
          ? "listen_repeat"
          : responseType === "conversation"
            ? "conversation_gaps"
            : "listen_build",
    responseType,
    options: responseType === "choice" ? ["a", "b", "c", "d"] : [],
    correctIndex: 0,
    audioText:
      responseType === "repeat" || responseType === "tiles"
        ? "Je pars."
        : undefined,
    expectedAnswer: responseType === "tiles" ? "Je pars." : undefined,
    tokens: responseType === "tiles" ? ["pars.", "Je"] : undefined,
    turns: responseType === "conversation" ? [] : undefined,
    gaps: responseType === "conversation" ? [] : undefined,
    ...extra,
  });
  assert.deepEqual(
    unbalancedRequestedFormats(
      [
        question("choice"),
        question("repeat"),
        question("tiles"),
        question("conversation"),
      ],
      selected,
    ),
    [],
  );
  assert.deepEqual(
    unbalancedRequestedFormats(
      [
        question("choice"),
        question("repeat"),
        question("tiles"),
        question("choice"),
      ],
      selected,
    ),
    ["choice", "conversation_gaps"],
  );
  assert.deepEqual(
    unbalancedRequestedFormats(
      [
        question("choice"),
        question("choice"),
        question("choice"),
        question("choice"),
        question("repeat"),
        question("repeat"),
        question("tiles"),
        question("tiles"),
        question("conversation"),
        question("conversation"),
      ],
      selected,
    ),
    ["choice"],
  );
  assert.deepEqual(
    unbalancedRequestedFormats(
      [
        question("choice"),
        question("choice"),
        question("choice"),
        question("choice"),
        question("choice"),
        question("repeat"),
        question("repeat"),
        question("tiles"),
        question("tiles"),
        question("conversation"),
      ],
      selected,
    ),
    ["choice", "conversation_gaps"],
  );
  assert.deepEqual(
    unbalancedRequestedFormats([question("choice")], selected),
    [],
  );
});
const typed = {
  id: "q1",
  responseType: "text",
  question: "Complétez : Elle arrive ___ il pleut.",
  expectedAnswer: "parce que",
  explanation: "Une cause.",
  blanks: [],
  tokens: [],
  pairs: [],
  turns: [],
  gaps: [],
  feedbackRules: null,
};
function question(q: object) {
  return (
    normalizeGeneratedQuiz({ questions: [q] }) as { questions: unknown[] }
  ).questions[0];
}
test("unused interactive fields do not reject a valid typed question", () => {
  assert.equal(grammarQuestionSchema.safeParse(question(typed)).success, true);
});
test("normalization cannot invent missing answers or choice solutions", () => {
  assert.equal(
    grammarQuestionSchema.safeParse(
      question({ ...typed, expectedAnswer: undefined }),
    ).success,
    false,
  );
  assert.equal(
    grammarQuestionSchema.safeParse(
      question({
        ...typed,
        responseType: "choice",
        options: ["un", "deux"],
        correctIndex: 0,
      }),
    ).success,
    true,
  );
  assert.equal(
    grammarQuestionSchema.safeParse(
      question({
        ...typed,
        responseType: "choice",
        options: ["un", "deux"],
        correctIndex: undefined,
      }),
    ).success,
    false,
  );
});
test("explicit correction and accepted-answer fields fill a missing expectedAnswer", () => {
  const correction = question({
    id: "repair-answer-alias",
    practiceFormat: "repair",
    responseType: "text",
    question: "Corrigez la phrase.",
    correctedSentence: "Elle est allée.",
    options: [],
    explanation: "Le participe s’accorde avec le sujet.",
  }) as InteractiveQuestion;
  assert.equal(correction.expectedAnswer, "Elle est allée.");
  assert.equal(grammarQuestionSchema.safeParse(correction).success, true);

  const accepted = question({
    id: "accepted-answer-alias",
    practiceFormat: "dialogue",
    responseType: "text",
    question: "Répondez en français.",
    acceptedAnswers: ["Je voudrais réserver une table."],
    options: [],
    explanation: "Formulez une demande polie.",
  }) as InteractiveQuestion;
  assert.equal(accepted.expectedAnswer, "Je voudrais réserver une table.");
  assert.equal(grammarQuestionSchema.safeParse(accepted).success, true);

  const selectedOption = question({
    id: "selected-option-answer",
    practiceFormat: "typed_gap",
    responseType: "text",
    question: "Complétez : Je veux que tu ____. ",
    options: ["viens", "viennes", "venir", "venu"],
    correctIndex: 1,
    explanation: "Le subjonctif suit une expression de volonté.",
  }) as InteractiveQuestion;
  assert.equal(selectedOption.expectedAnswer, "viennes");
  assert.equal(selectedOption.options.length, 0);
  assert.equal(grammarQuestionSchema.safeParse(selectedOption).success, true);

  const answeredBlank = question({
    id: "single-blank-answer",
    practiceFormat: "typed_gap",
    responseType: "text",
    question: "Complétez : Je veux que tu ____. ",
    blanks: [{ id: "b1", expectedAnswer: "viennes" }],
    options: [],
    explanation: "Le subjonctif suit une expression de volonté.",
  }) as InteractiveQuestion;
  assert.equal(answeredBlank.expectedAnswer, "viennes");
  assert.equal(grammarQuestionSchema.safeParse(answeredBlank).success, true);
});
test("a generated French prompt alias fills a missing required question", () => {
  const normalized = question({
    ...typed,
    question: undefined,
    promptFrench: "Complétez la phrase avec le subjonctif.",
  });
  assert.equal(grammarQuestionSchema.safeParse(normalized).success, true);
});
test("required listening fields remain validated", () => {
  assert.equal(
    grammarQuestionSchema.safeParse(
      question({
        ...typed,
        responseType: "listening_gaps",
        blanks: [],
        sentenceTemplate: "{{b1}}",
      }),
    ).success,
    false,
  );
});
test("listening blanks are ordered to match their template markers by ID", () => {
  const normalized = question({
    id: "listening-order",
    responseType: "listening_gaps",
    question: "Écoutez et complétez.",
    audioText: "Je veux que tu partes.",
    sentenceTemplate: "Je veux que {{b1}} {{b2}}.",
    blanks: [
      { id: "b2", expectedAnswer: "partes" },
      { id: "b1", expectedAnswer: "tu" },
    ],
    options: [],
    explanation: "Le subjonctif suit une expression de volonté.",
  }) as InteractiveQuestion;
  assert.deepEqual(
    normalized.blanks?.map((blank) => blank.id),
    ["b1", "b2"],
  );
  assert.equal(validateInteractiveQuestion(normalized), true);
  assert.equal(grammarQuestionSchema.safeParse(normalized).success, true);
});

test("gap format matching reads the explicit source instead of the separate instruction", () => {
  const gap = {
    responseType: "text" as const,
    practiceFormat: "typed_gap" as const,
    question:
      "Complétez au futur antérieur ; donnez uniquement la forme manquante.",
    sourceText: "Dès que Nora ____ à l’hôtel, elle nous appellera.",
    answerMode: "word" as const,
    expectedAnswer: "sera arrivée",
    options: [],
  };
  // Readable when stored, never accepted when generated.
  assert.equal(matchesRequestedFormat(gap, "typed_gap"), false);
  assert.equal(
    matchesRequestedFormat(
      gap,
      "choice,typed_gap,repair,transform,sentence_builder,matching",
    ),
    false,
  );
  assert.deepEqual(unbalancedRequestedFormats([gap], "typed_gap"), []);
  assert.equal(
    matchesRequestedFormat(
      {
        ...gap,
        question: "Complétez ____",
        sourceText: "Aucun blanc dans la source.",
      },
      "typed_gap",
    ),
    false,
  );
  assert.equal(
    matchesRequestedFormat(
      { ...gap, question: "Complétez ____", sourceText: "" },
      "typed_gap",
    ),
    false,
  );
  assert.equal(
    matchesRequestedFormat(
      { ...gap, question: "Complétez : Nora ____.", sourceText: undefined },
      "typed_gap",
    ),
    false,
  );
  const formats = [
    "choice",
    "typed_gap",
    "repair",
    "transform",
    "sentence_builder",
    "matching",
  ];
  const questions = formats.map((format) =>
    format === "typed_gap"
      ? gap
      : {
          ...gap,
          practiceFormat: format,
          responseType:
            (
              {
                choice: "choice",
                sentence_builder: "tiles",
                matching: "matching",
              } as Record<string, string>
            )[format] || "text",
          sourceText: "Un contexte sans lacune.",
        },
  );
  assert.deepEqual(
    unbalancedRequestedFormats(
      questions as InteractiveQuestion[],
      formats.join(","),
    ),
    // The typed ones can't count towards a generated set.
    ["typed_gap", "repair", "transform"],
  );
});

test("default mixed variety does not enforce an undisclosed one-of-each quota", async () => {
  const { studioQuizMissingFormats } =
    await import("../src/lib/grammar-lab/studio-quiz-formats");
  const formats = ["choice", "choice", "matching", "matching"];
  const questions = formats.map((format) => ({
    practiceFormat: format,
    responseType:
      ({ choice: "choice", matching: "matching" } as Record<string, string>)[
        format
      ] || "text",
    question: "Consigne séparée",
    sourceText:
      format === "typed_gap" ? "Nora ____ à l’hôtel." : "Un contexte.",
    options: [],
  })) as InteractiveQuestion[];
  assert.deepEqual(studioQuizMissingFormats(questions, "mixed"), []);
  assert.deepEqual(
    studioQuizMissingFormats(
      questions,
      "choice,sentence_builder,matching",
    ),
    ["sentence_builder"],
  );
});
