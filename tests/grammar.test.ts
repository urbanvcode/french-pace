// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  GRAMMAR_CATEGORIES,
  GRAMMAR_TOPICS,
  CATEGORY_TYPES,
  getCategoryFromLessonType,
  inferGrammarClassification,
  normalizeTopicText,
} from "../src/lib/grammar-topics";
import {
  analyzedTopicSchema,
  topicAnalysisPrompt,
} from "../src/lib/grammar-topic-analysis";
import {
  generatedGrammarSchema,
  newGeneratedGrammarSchema,
  grammarExamplesSchema,
  grammarExercisePrompt,
  grammarExerciseSetSchema,
} from "../src/lib/generated-content";

test("generated grammar lessons accept zero or one common mistake", () => {
  const lesson = {
    titleFrench: "Le passé récent",
    titleEnglish: "The recent past",
    level: "A1",
    tags: ["temps"],
    summaryFrench: "Exprimer une action qui vient de se produire.",
    summaryEnglish: "Describe an action that has just happened.",
    ruleFrench: "Utilisez venir de suivi de l’infinitif.",
    ruleEnglish: "Use venir de followed by an infinitive.",
    examples: [
      { french: "Je viens d’arriver.", english: "I have just arrived." },
      { french: "Elle vient de partir.", english: "She has just left." },
      { french: "Nous venons de finir.", english: "We have just finished." },
    ],
    pitfalls: [{ french: "Je viens arriver.", english: "I just arrive." }],
    questions: [0, 1, 2, 3].map((index) => ({
      id: `q${index}`,
      question: "Choisissez la bonne forme.",
      options: [
        "viens de partir",
        "viens partir",
        "vient de partir",
        "vais partir",
      ],
      correctIndex: 0,
      explanation: "Le passé récent emploie venir de et l’infinitif.",
    })),
  };

  assert.equal(newGeneratedGrammarSchema.safeParse(lesson).success, false);
  const annotatedConstruction = {
    ...lesson,
    constructionSteps: [
      {
        title: "Choisir la forme",
        instruction: "Utilisez venir de.",
        example: "Je viens de partir.",
        highlights: ["viens de"],
      },
    ],
    contrast: [
      {
        label: "Deux temps",
        explanation: "Comparez les formes.",
        example: "Je viens de partir vs je pars.",
        highlights: ["viens de", "pars"],
      },
    ],
  };
  assert.equal(
    generatedGrammarSchema.safeParse(annotatedConstruction).success,
    true,
  );
  const complete = {
    ...annotatedConstruction,
    examples: lesson.examples.map((example, index) => ({
      ...example,
      highlights: [["viens"], ["vient"], ["venons"]][index],
    })),
  };
  assert.equal(newGeneratedGrammarSchema.safeParse(complete).success, true);
  const refreshed = [...complete.examples, complete.examples[0]].map(
    (example) => ({
      ...example,
      category: "Conversation",
      contextFrench: "Une conversation quotidienne.",
      contextEnglish: "An everyday conversation.",
    }),
  );
  assert.equal(
    grammarExamplesSchema.safeParse({ examples: refreshed }).success,
    true,
  );
  assert.equal(
    grammarExamplesSchema.safeParse({
      examples: refreshed.map((example) => ({ ...example, highlights: [] })),
    }).success,
    false,
  );
  assert.equal(
    newGeneratedGrammarSchema.safeParse({
      ...complete,
      contrast: [{ ...complete.contrast[0], highlights: [] }],
    }).success,
    false,
  );
  assert.equal(
    newGeneratedGrammarSchema.safeParse({
      ...complete,
      constructionSteps: [{ ...complete.constructionSteps[0], highlights: [] }],
    }).success,
    false,
  );

  assert.equal(
    generatedGrammarSchema.safeParse({
      ...annotatedConstruction,
      constructionSteps: [
        {
          ...annotatedConstruction.constructionSteps[0],
          highlights: ["venait de"],
        },
      ],
    }).success,
    false,
  );
  assert.equal(
    generatedGrammarSchema.safeParse({
      ...annotatedConstruction,
      contrast: [
        { ...annotatedConstruction.contrast[0], highlights: ["partait"] },
      ],
    }).success,
    false,
  );
  assert.equal(
    generatedGrammarSchema.safeParse({
      ...lesson,
      conjugationTables: [
        {
          title: "Présent",
          rows: ["je", "tu", "il", "nous"].map((subject) => ({
            subject,
            form: "parle",
            stem: "parl",
            ending: "wrong",
          })),
        },
      ],
    }).success,
    false,
  );
  assert.equal(generatedGrammarSchema.parse(lesson).commonMistakes.length, 0);
  assert.deepEqual(generatedGrammarSchema.parse(lesson).formulaPatterns, []);
  const pattern = {
    label: "Une cause avec parce que",
    english: "I stay because it is raining.",
    parts: [
      { label: "Proposition", text: "Je reste ", role: "clause" },
      { label: "parce que", text: "parce qu’", role: "connector" },
      { label: "Proposition", text: "il pleut.", role: "clause" },
    ],
  };
  const annotated = generatedGrammarSchema.parse({
    ...lesson,
    formulaPatterns: [pattern],
  });
  assert.equal(
    annotated.formulaPatterns[0].parts.map((part) => part.text).join(""),
    "Je reste parce qu’il pleut.",
  );
  assert.equal(
    generatedGrammarSchema.safeParse({
      ...lesson,
      formulaPatterns: [
        {
          ...pattern,
          parts: [{ label: "Test", text: "phrase", role: "invented" }],
        },
      ],
    }).success,
    false,
  );
  assert.equal(
    generatedGrammarSchema.parse({
      ...lesson,
      commonMistakes: [
        {
          incorrect: "Je viens partir.",
          correct: "Je viens de partir.",
          explanationFrench: "Il faut ajouter de.",
          explanationEnglish: "Add de.",
        },
      ],
    }).commonMistakes.length,
    1,
  );
});

test("grammar exercise variants are guided by, but cannot copy, an earlier set", () => {
  const lesson = generatedGrammarSchema.parse({
    titleFrench: "Le passé récent",
    titleEnglish: "The recent past",
    level: "A1",
    tags: ["temps"],
    summaryFrench: "Exprimer une action qui vient de se produire.",
    summaryEnglish: "Describe an action that has just happened.",
    ruleFrench: "Utilisez venir de suivi de l’infinitif.",
    ruleEnglish: "Use venir de followed by an infinitive.",
    examples: [
      { french: "Je viens d’arriver.", english: "I have just arrived." },
      { french: "Elle vient de partir.", english: "She has just left." },
      { french: "Nous venons de finir.", english: "We have just finished." },
    ],
    pitfalls: [{ french: "Je viens arriver.", english: "I just arrive." }],
    questions: [0, 1, 2, 3].map((index) => ({
      id: `q${index}`,
      question: "Choisissez la bonne forme.",
      options: [
        "viens de partir",
        "viens partir",
        "vient de partir",
        "vais partir",
      ],
      correctIndex: 0,
      explanation: "Le passé récent emploie venir de et l’infinitif.",
    })),
  });
  const inspiration = grammarExerciseSetSchema.parse({
    titleFrench: "Le passé récent",
    instructionsFrench: "Choisissez la bonne construction.",
    questions: [
      {
        id: "old-q1",
        question: "Je ___ (finir) le repas.",
        options: [
          "viens de finir",
          "viens finir",
          "vient de finir",
          "vais finir",
        ],
        correctIndex: 0,
        explanation: "On conjugue venir et on ajoute de avant l’infinitif.",
      },
      {
        ...{
          id: "old-q2",
          question: "Elle ___ (partir).",
          options: [
            "vient de partir",
            "vient partir",
            "viens de partir",
            "va partir",
          ],
          correctIndex: 0,
          explanation: "Elle prend vient de suivi de l’infinitif.",
        },
      },
      {
        ...{
          id: "old-q3",
          question: "Nous ___ (arriver).",
          options: [
            "venons d’arriver",
            "venons arriver",
            "vient d’arriver",
            "allons arriver",
          ],
          correctIndex: 0,
          explanation: "Nous prend venons de suivi de l’infinitif.",
        },
      },
      {
        ...{
          id: "old-q4",
          question: "Tu ___ (voir) ce film.",
          options: ["viens de voir", "viens voir", "vient de voir", "vas voir"],
          correctIndex: 0,
          explanation: "Tu prend viens de suivi de l’infinitif.",
        },
      },
    ],
  }).questions;
  const prompt = grammarExercisePrompt({
    lesson,
    format: "mixed",
    count: 6,
    focus: "Choisir venir selon le sujet",
    inspiration,
  });

  assert.match(prompt, /Série précédente à améliorer/);
  assert.match(prompt, /Je ___ \(finir\) le repas/);
  assert.match(prompt, /ne recopie aucune question/);
  assert.match(prompt, /exactement 6 questions/);
});

test("Grammar categories definition is complete and well-formed", () => {
  assert.equal(GRAMMAR_CATEGORIES.length, 6);
  const ids = GRAMMAR_CATEGORIES.map((c) => c.id);
  assert.deepEqual(ids, [
    "temps",
    "modes",
    "verbes",
    "pronoms",
    "accords",
    "phrases",
  ]);

  for (const cat of GRAMMAR_CATEGORIES) {
    assert.ok(cat.title.length > 2);
    assert.ok(cat.shortTitle.length > 2);
    assert.ok(cat.description.length > 10);
    // Ensure strictly zero emojis
    assert.ok(
      !/[\p{Extended_Pictographic}]/u.test(
        `${cat.title} ${cat.shortTitle} ${cat.description}`,
      ),
    );
  }
});

test("Grammar topics cover all categories and levels A1 to C2 with zero emojis", () => {
  assert.ok(
    GRAMMAR_TOPICS.length >= 60,
    "Catalogue should contain a comprehensive set of topics",
  );

  const categories = new Set(GRAMMAR_TOPICS.map((t) => t.category));
  assert.equal(
    categories.size,
    6,
    "All 6 categories must have populated topics",
  );

  const levels = new Set(GRAMMAR_TOPICS.map((t) => t.level));
  assert.equal(
    levels.size,
    6,
    "All CEFR levels (A1 to C2) must have populated topics",
  );

  for (const topic of GRAMMAR_TOPICS) {
    assert.ok(topic.id.length > 1);
    assert.ok(topic.title.length > 2);
    assert.ok(topic.concept.length > 5);
    assert.ok(topic.description.length > 10);
    // Strict zero-emoji policy
    assert.ok(
      !/[\p{Extended_Pictographic}]/u.test(
        `${topic.title} ${topic.concept} ${topic.description}`,
      ),
      `Topic ${topic.id} should have zero emojis`,
    );
  }
});

test("Combined category and level filtering works accurately", () => {
  // Filter category "temps" and level "A1"
  const a1Tenses = GRAMMAR_TOPICS.filter(
    (t) => t.category === "temps" && t.level === "A1",
  );
  assert.ok(a1Tenses.length >= 2, "A1 should have multiple tense topics");
  for (const topic of a1Tenses) {
    assert.equal(topic.category, "temps");
    assert.equal(topic.level, "A1");
    assert.equal(topic.type, "tense");
  }

  // Filter category "modes" and level "B1"
  const b1Modes = GRAMMAR_TOPICS.filter(
    (t) => t.category === "modes" && t.level === "B1",
  );
  assert.ok(b1Modes.length >= 2);
  for (const topic of b1Modes) {
    assert.equal(topic.category, "modes");
    assert.equal(topic.level, "B1");
    assert.equal(topic.type, "mood");
  }
});

test("CATEGORY_TYPES and getCategoryFromLessonType map correctly", () => {
  assert.deepEqual(CATEGORY_TYPES.temps, ["tense"]);
  assert.deepEqual(CATEGORY_TYPES.modes, ["mood"]);
  assert.deepEqual(CATEGORY_TYPES.verbes, ["verb"]);
  assert.deepEqual(CATEGORY_TYPES.pronoms, ["pronoun"]);
  assert.deepEqual(CATEGORY_TYPES.accords, ["agreement", "determiner"]);
  assert.deepEqual(CATEGORY_TYPES.phrases, [
    "structure",
    "preposition",
    "other",
  ]);

  assert.equal(getCategoryFromLessonType("tense"), "temps");
  assert.equal(getCategoryFromLessonType("mood"), "modes");
  assert.equal(getCategoryFromLessonType("verb"), "verbes");
  assert.equal(getCategoryFromLessonType("pronoun"), "pronoms");
  assert.equal(getCategoryFromLessonType("agreement"), "accords");
  assert.equal(getCategoryFromLessonType("determiner"), "accords");
  assert.equal(getCategoryFromLessonType("structure"), "phrases");
  assert.equal(getCategoryFromLessonType("preposition"), "phrases");
  assert.equal(getCategoryFromLessonType("other"), "phrases");
});

test("inferGrammarClassification provides sensible heuristic fallbacks for custom queries", () => {
  // Query 1: Subjonctif
  const subResult = inferGrammarClassification("le subjonctif avec pour que");
  assert.equal(subResult.category, "modes");
  assert.equal(subResult.lessonType, "mood");
  assert.equal(subResult.level, "B1");
  assert.ok(subResult.didYouMean.includes("Vouliez-vous dire"));
  assert.ok(subResult.cleanTitle.length > 0);

  // Query 2: Accords
  const accordResult = inferGrammarClassification("accord du participe passé");
  assert.equal(accordResult.category, "accords");
  assert.equal(accordResult.lessonType, "agreement");
  assert.ok(accordResult.didYouMean.includes("Vouliez-vous dire"));

  // Query 3: Temps
  const tenseResult = inferGrammarClassification("le plus-que-parfait");
  assert.equal(tenseResult.category, "temps");
  assert.equal(tenseResult.level, "B2");
  assert.equal(tenseResult.lessonType, "tense");

  // Query 4: Pronoms
  const pronResult = inferGrammarClassification(
    "les pronoms relatifs dont et où",
  );
  assert.equal(pronResult.category, "pronoms");
  assert.equal(pronResult.lessonType, "pronoun");
  assert.equal(pronResult.level, "B1");

  // Query 5: Advanced C2 notion
  const c2Result = inferGrammarClassification("inversion stylistique du sujet");
  assert.equal(c2Result.category, "phrases");
  assert.equal(c2Result.level, "C2");
});

test("analyzedTopicSchema validates compliant AI response", () => {
  const sample = {
    didYouMean:
      "Vouliez-vous dire : Le subjonctif présent avec les verbes d'émotion ?",
    cleanTitle: "Le subjonctif avec les verbes d'émotion",
    concept:
      "Exprimer des émotions avec le subjonctif après être content que, avoir peur que",
    level: "B1",
    levelRationale:
      "L'emploi du subjonctif pour la subjectivité et l'affect relève du seuil B1.",
    category: "modes",
    categoryTitle: "Modes et intentions",
    lessonType: "mood",
    scopeSummary:
      "Cette leçon aborde la formation et l'emploi du subjonctif après les expressions d'émotion.",
  };

  const parsed = analyzedTopicSchema.safeParse(sample);
  assert.ok(parsed.success);

  // Ensure prompt contains topic and instruction
  const prompt = topicAnalysisPrompt(
    "subjonctif émotion",
    "je confonds indicatif et subjonctif",
    "A2",
  );
  assert.ok(prompt.includes("subjonctif émotion"));
  assert.ok(prompt.includes("je confonds indicatif et subjonctif"));
  assert.ok(prompt.includes("A2"));
});
