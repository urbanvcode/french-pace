// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  togglePracticeFormat,
  formatSelectionSchema,
  matchesRequestedFormat,
  assessWrittenAnswer,
  assessInteractiveAnswer,
  interactiveResponseComplete,
  gradeInteractiveAnswer,
  validateInteractiveQuestion,
  publicInteractiveFields,
  interactivePrompt,
} from "../src/lib/interactive-practice";
import { grammarExerciseSetSchema } from "../src/lib/generated-content";

test("multiple formats toggle safely and constrain generated questions", () => {
  assert.equal(togglePracticeFormat("mixed", "matching"), "matching");
  assert.equal(
    togglePracticeFormat("matching", "translation"),
    "matching,translation",
  );
  assert.equal(
    togglePracticeFormat("matching,translation", "matching"),
    "translation",
  );
  assert.equal(
    togglePracticeFormat("translation", "translation"),
    "translation",
  );
  assert.equal(togglePracticeFormat("translation,matching", "mixed"), "mixed");
  assert.equal(
    formatSelectionSchema.safeParse("matching,translation").success,
    true,
  );
  for (const invalid of [
    "",
    "mixed,matching",
    "matching,matching",
    "typed_gap,fill_blank",
    "repair,correction",
    "unknown",
  ])
    assert.equal(formatSelectionSchema.safeParse(invalid).success, false);
  assert.equal(
    matchesRequestedFormat(
      { practiceFormat: "translation", questionLanguage: "en", responseType: "text", options: [] },
      "matching,translation",
    ),
    // A generated typed question is refused, even when asked for by an old saved choice.
    false,
  );
  assert.equal(
    matchesRequestedFormat(
      { responseType: "tiles", options: [] },
      "matching,translation",
    ),
    false,
  );
  assert.match(
    interactivePrompt("matching,sentence_builder"),
    /Utilise exclusivement cette liste/,
  );
});

test("listen and repeat requires a phrase and explicit practice confirmation", () => {
  const q = {
    responseType: "repeat" as const,
    options: [],
    audioText: "À mon avis, c’est une excuse.",
  };
  assert.equal(validateInteractiveQuestion(q), true);
  assert.equal(validateInteractiveQuestion({ ...q, audioText: "" }), false);
  assert.equal(interactiveResponseComplete(q, ""), false);
  assert.equal(interactiveResponseComplete(q, "repeated"), true);
  assert.equal(gradeInteractiveAnswer(q, undefined, "anything"), false);
  assert.deepEqual(assessInteractiveAnswer(q, undefined, "repeated"), {
    verdict: "correct",
  });
  assert.match(
    interactivePrompt("listen_repeat"),
    /sans évaluation de prononciation/,
  );
});

test("choice and matching formats reject options that become duplicates after grading normalization", () => {
  assert.equal(
    validateInteractiveQuestion({
      responseType: "choice",
      options: ["le chat", "le chat.", "un chien", "une maison"],
      correctIndex: 0,
    }),
    false,
  );
  assert.equal(
    validateInteractiveQuestion({
      responseType: "matching",
      options: [],
      pairs: [
        { left: "Vite", right: "rapidement" },
        { left: "vite!", right: "lentement" },
      ],
    }),
    false,
  );
  assert.equal(
    validateInteractiveQuestion({
      responseType: "matching",
      options: [],
      pairs: [{ left: "vite", right: "rapidement" }],
    }),
    false,
  );
});

test("French-to-French matching preserves both audio languages without disclosing pairs", () => {
  const q = {
    responseType: "matching" as const,
    options: [],
    matchLeftLanguage: "fr" as const,
    matchRightLanguage: "fr" as const,
    pairs: [
      { left: "une maison", right: "un logement" },
      { left: "vite", right: "rapidement" },
    ],
  };
  assert.equal(validateInteractiveQuestion(q), true);
  const visible = publicInteractiveFields(q);
  assert.equal(visible.matchRightLanguage, "fr");
  assert.equal("pairs" in visible, false);
  assert.equal(
    gradeInteractiveAnswer(q, undefined, JSON.stringify(q.pairs)),
    true,
  );
});

test("typed scoring preserves accents, accepts variants and normalizes punctuation and elision", () => {
  const q = {
    responseType: "text" as const,
    expectedAnswer: "Je n’irai jamais.",
    acceptedAnswers: ["Jamais je n’irai."],
    options: [],
  };
  assert.equal(
    gradeInteractiveAnswer(q, undefined, "JE N' IRAI JAMAIS!"),
    true,
  );
  assert.equal(gradeInteractiveAnswer(q, undefined, "Jamais je n'irai"), true);
  assert.equal(
    gradeInteractiveAnswer(
      { ...q, expectedAnswer: "été", acceptedAnswers: [] },
      undefined,
      "ete",
    ),
    false,
  );
  assert.throws(() => gradeInteractiveAnswer(q, undefined, ""));
});
test("tile questions validate their pieces and matching accepts only the complete correct associations", () => {
  const q = {
    responseType: "tiles" as const,
    options: [],
    expectedAnswer: "Je ne pourrai plus jamais vivre à la campagne.",
    tokens: ["plus", "ne", "jamais", "pourrai", "je", "vivre à la campagne"],
  };
  assert.equal(validateInteractiveQuestion(q), true);
  assert.equal(
    validateInteractiveQuestion({ ...q, tokens: ["je", "ne"] }),
    false,
  );
  const matching = {
    responseType: "matching" as const,
    options: [],
    pairs: [
      { left: "un chat", right: "a cat" },
      { left: "un chien", right: "a dog" },
    ],
  };
  assert.equal(
    gradeInteractiveAnswer(matching, undefined, JSON.stringify(matching.pairs)),
    true,
  );
  assert.equal(
    gradeInteractiveAnswer(
      matching,
      undefined,
      JSON.stringify([matching.pairs[0], matching.pairs[0]]),
    ),
    false,
  );
  const publicQ = publicInteractiveFields(matching);
  assert.equal("pairs" in publicQ, false);
  assert.equal("expectedAnswer" in publicQ, false);
});
test("grammar sets accept all interactive response types alongside legacy multiple choice", () => {
  const base = {
    questionType: "phrase_completion",
    question: "Complétez la phrase.",
    options: [],
    correctIndex: 0,
    explanation: "Une explication précise de la règle.",
  };
  const questions = [
    { ...base, id: "text", responseType: "text", expectedAnswer: "suis" },
    {
      ...base,
      id: "tiles",
      responseType: "tiles",
      tokens: ["suis", "je"],
      expectedAnswer: "je suis",
    },
    {
      ...base,
      id: "pairs",
      responseType: "matching",
      pairs: [
        { left: "je", right: "I" },
        { left: "tu", right: "you" },
      ],
    },
    { ...base, id: "choice", options: ["suis", "est", "sommes", "êtes"] },
  ];
  assert.equal(
    grammarExerciseSetSchema.parse({
      titleFrench: "Une série variée",
      instructionsFrench: "Réalisez chaque exercice.",
      questions,
    }).questions.length,
    4,
  );
  assert.match(interactivePrompt("translation", "négation"), /négation/);
});

test("conversations validate every inline gap, hide solutions and grade all selections", () => {
  const q = {
    responseType: "conversation" as const,
    options: [],
    turns: [
      {
        speaker: "A" as const,
        french: "Je veux {{g1}} ici.",
        english: "I want to live here.",
      },
      {
        speaker: "B" as const,
        french: "Tu préfères {{g2}} ?",
        english: "Do you prefer the city?",
      },
      { speaker: "A" as const, french: "Oui !", english: "Yes!" },
    ],
    gaps: [
      { id: "g1", options: ["vivre", "vivant"], correctIndex: 0 },
      { id: "g2", options: ["en ville", "à la campagne"], correctIndex: 0 },
    ],
  };
  assert.equal(validateInteractiveQuestion(q), true);
  assert.equal(
    validateInteractiveQuestion({
      ...q,
      turns: q.turns.map((t) => ({ ...t, speaker: "A" as const })),
    }),
    false,
  );
  assert.equal(
    validateInteractiveQuestion({ ...q, gaps: [...q.gaps, q.gaps[0]] }),
    false,
  );
  assert.equal("correctIndex" in publicInteractiveFields(q).gaps![0], false);
  const responses = [
    { id: "g1", answer: "vivre" },
    { id: "g2", answer: "en ville" },
  ];
  assert.equal(
    gradeInteractiveAnswer(q, undefined, JSON.stringify(responses)),
    true,
  );
  assert.equal(
    gradeInteractiveAnswer(q, undefined, JSON.stringify(responses.slice(0, 1))),
    false,
  );
  assert.equal(
    gradeInteractiveAnswer(
      q,
      undefined,
      JSON.stringify([
        { id: "g1", answer: "vivre" },
        { id: "g2", answer: "à la campagne" },
      ]),
    ),
    false,
  );
});

test("small accent and spelling slips are partial while grammar and meaning errors remain wrong", () => {
  assert.equal(
    assessWrittenAnswer("J'ai ete ici.", "J’ai été ici.").verdict,
    "partial",
  );
  assert.equal(assessWrittenAnswer("bonjoru", "bonjour").verdict, "partial");
  assert.equal(
    assessWrittenAnswer("Elle est allé.", "Elle est allée.").verdict,
    "incorrect",
  );
  assert.equal(
    assessWrittenAnswer("Je viens.", "Je ne viens pas.").verdict,
    "incorrect",
  );
  assert.equal(assessWrittenAnswer("livre", "vivre").verdict, "incorrect");
  assert.equal(assessWrittenAnswer("Bonjour !", "bonjour").verdict, "correct");
});
test("listening blanks match the audio and are graded independently without exposing model answers", () => {
  const q = {
    responseType: "listening_gaps" as const,
    options: [],
    sentenceTemplate: "J’ai {{b1}} ici et je vis {{b2}}.",
    audioText: "J’ai grandi ici et je vis en ville.",
    blanks: [
      { id: "b1", expectedAnswer: "grandi" },
      { id: "b2", expectedAnswer: "en ville" },
    ],
  };
  assert.equal(validateInteractiveQuestion(q), true);
  assert.equal(
    validateInteractiveQuestion({ ...q, audioText: "Une autre phrase." }),
    false,
  );
  assert.equal(
    "expectedAnswer" in publicInteractiveFields(q).blanks![0],
    false,
  );
  const response = JSON.stringify([
    { id: "b1", answer: "grandi" },
    { id: "b2", answer: "en ville" },
  ]);
  assert.equal(
    interactiveResponseComplete(publicInteractiveFields(q) as any, response),
    true,
  );
  assert.equal(
    assessInteractiveAnswer(q, undefined, response).verdict,
    "correct",
  );
  assert.equal(
    assessInteractiveAnswer(
      { ...q, blanks: [{ id: "b1", expectedAnswer: "été" }, q.blanks[1]] },
      undefined,
      JSON.stringify([
        { id: "b1", answer: "ete" },
        { id: "b2", answer: "en ville" },
      ]),
    ).verdict,
    "partial",
  );
});

test("every answer widget accepts its correct response and rejects a wrong one", () => {
  const cases = [
    {
      q: { responseType: "choice" as const, options: ["a", "b", "c", "d"], correctIndex: 2 },
      good: { answer: 2 },
      bad: { answer: 1 },
    },
    {
      q: { responseType: "text" as const, options: [], expectedAnswer: "viennes", acceptedAnswers: ["que tu viennes"] },
      good: { text: "QUE TU VIENNES!" },
      bad: { text: "que tu viens" },
    },
    {
      q: { responseType: "tiles" as const, options: [], expectedAnswer: "Je ne viens pas.", tokens: ["pas.", "ne", "Je", "viens"] },
      good: { text: "Je ne viens pas." },
      bad: { text: "Je viens ne pas." },
    },
    {
      q: { responseType: "matching" as const, options: [], pairs: [{ left: "vite", right: "rapidement" }, { left: "un logement", right: "une maison" }] },
      good: { text: JSON.stringify([{ left: "vite", right: "rapidement" }, { left: "un logement", right: "une maison" }]) },
      bad: { text: JSON.stringify([{ left: "vite", right: "une maison" }, { left: "un logement", right: "rapidement" }]) },
    },
    {
      q: { responseType: "repeat" as const, options: [], audioText: "Je rentre ce soir." },
      good: { text: "repeated" },
      bad: { text: "not-repeated" },
    },
    {
      q: { responseType: "listening_gaps" as const, options: [], audioText: "Je vis en ville depuis hier.", sentenceTemplate: "Je vis {{b1}} depuis {{b2}}.", blanks: [{ id: "b1", expectedAnswer: "en ville" }, { id: "b2", expectedAnswer: "hier" }] },
      good: { text: JSON.stringify([{ id: "b1", answer: "en ville" }, { id: "b2", answer: "hier" }]) },
      bad: { text: JSON.stringify([{ id: "b1", answer: "à la campagne" }, { id: "b2", answer: "hier" }]) },
    },
    {
      q: { responseType: "conversation" as const, options: [], turns: [{ speaker: "A" as const, french: "Je veux {{g1}}.", english: "I want to live." }, { speaker: "B" as const, french: "Moi aussi, je {{g2}}.", english: "Me too, I agree." }], gaps: [{ id: "g1", options: ["vivre", "vivant"], correctIndex: 0 }, { id: "g2", options: ["suis", "es"], correctIndex: 0 }] },
      good: { text: JSON.stringify([{ id: "g1", answer: "vivre" }, { id: "g2", answer: "suis" }]) },
      bad: { text: JSON.stringify([{ id: "g1", answer: "vivant" }, { id: "g2", answer: "suis" }]) },
    },
  ];
  for (const { q, good, bad } of cases) {
    assert.equal(validateInteractiveQuestion(q), true, `${q.responseType} fixture`);
    assert.equal(gradeInteractiveAnswer(q, good.answer, good.text), true, `${q.responseType} correct`);
    assert.equal(gradeInteractiveAnswer(q, bad.answer, bad.text), false, `${q.responseType} incorrect`);
  }
});

test("matching cards never start beside their own term", () => {
  const pairs = [
    { left: "un bail", right: "contrat" },
    { left: "un loyer", right: "somme" },
    { left: "les charges", right: "frais" },
  ];
  for (let run = 0; run < 200; run++) {
    const { matchRight } = publicInteractiveFields({ pairs } as never) as { matchRight: string[] };
    assert.deepEqual([...matchRight].sort(), ["contrat", "frais", "somme"]);
    assert.ok(matchRight.every((right, index) => right !== pairs[index].right));
  }
});
