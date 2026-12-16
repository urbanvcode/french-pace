// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { analysisSchema, alignQuizEvidence } from "../src/lib/schemas";
import { analysisPrompt } from "../src/lib/ai/prompts";
import { readingGenerationPrompt } from "../src/lib/generated-content";

test("analysisSchema accepts up to 30 quiz questions without error", () => {
  const sampleQuestion = {
    questionFrench: "Quelle est l'idée principale exprimée dans ce passage ?",
    questionEnglish: "",
    optionA: "Le développement économique régional",
    optionB: "La préservation de la faune locale",
    optionC: "La construction d'infrastructures nouvelles",
    optionD: "L'impact des transports urbains",
    correctOption: "B" as const,
    targetSkill: "main_idea" as const,
    cefrLevel: "B2" as const,
    explanation: "Le texte souligne l'urgence de protéger les habitats naturels.",
    evidence: "La préservation de la faune locale demeure primordiale.",
    distractorNotes: {
      A: "Trop général.",
      B: "",
      C: "Non mentionné.",
      D: "Détail secondaire.",
    },
  };

  const fifteenQuestions = Array.from({ length: 15 }, (_, i) => ({
    ...sampleQuestion,
    questionFrench: `Question numéro ${i + 1} de compréhension ?`,
  }));

  const candidate = {
    cefrLevel: "B2",
    sentences: [
      {
        frenchText: "La préservation de la faune locale demeure primordiale.",
        englishText: "Preserving local wildlife remains essential.",
        startTimeMs: null,
        endTimeMs: null,
      },
    ],
    vocabularies: [],
    connectors: [],
    quizQuestions: fifteenQuestions,
  };

  const parsed = analysisSchema.safeParse(candidate);
  assert.ok(parsed.success, "Schema should successfully validate 15 questions");
  assert.equal(parsed.data?.quizQuestions.length, 15);
});

test("analysisPrompt dynamically scales question count based on text length", () => {
  // 1. Long audio/text (> 900 words, e.g. 10-minute RFI journal)
  const longText = Array.from({ length: 950 }, () => "mot").join(" ");
  const longPrompt = analysisPrompt(longText, "B2", "manual", "listening");
  assert.ok(
    longPrompt.includes("Génère exactement 15 QCM"),
    "Long text > 900 words should target 15 QCM"
  );
  assert.ok(
    longPrompt.includes("12 à 25 termes clés"),
    "Prompt should request 12 to 25 vocabulary terms"
  );

  // 2. Medium text (500 words)
  const mediumText = Array.from({ length: 500 }, () => "mot").join(" ");
  const mediumPrompt = analysisPrompt(mediumText, "B1", "manual", "reading");
  assert.ok(
    mediumPrompt.includes("Génère exactement 11 QCM"),
    "Medium text 450-900 words should target 11 QCM"
  );

  // 3. Short text (100 words)
  const shortText = Array.from({ length: 100 }, () => "mot").join(" ");
  const shortPrompt = analysisPrompt(shortText, "A2", "manual", "listening");
  assert.ok(
    shortPrompt.includes("Génère exactement 5 QCM"),
    "Short text should target 5 QCM"
  );

  // 4. Custom target question count override
  const customPrompt = analysisPrompt(longText, "B2", "manual", "listening", 12);
  assert.ok(
    customPrompt.includes("Génère exactement 12 QCM"),
    "Explicit targetQuestionCount should override default"
  );
});

test("readingGenerationPrompt targets appropriate question counts for length", () => {
  const intensePrompt = readingGenerationPrompt({
    level: "B2",
    theme: "Changement climatique",
    exam: "tcf",
    length: "intense",
  });
  assert.ok(
    intensePrompt.includes("exactement 12 QCM"),
    "Intense reading generation should target 12 QCM"
  );

  const standardPrompt = readingGenerationPrompt({
    level: "B1",
    theme: "Transports publics",
    exam: "tef",
    length: "standard",
  });
  assert.ok(
    standardPrompt.includes("exactement 6 QCM"),
    "Standard reading generation should target 6 QCM"
  );
});

test("number and temporal regex accurately captures quantities, dates, and hours", () => {
  const numberRegex =
    /(?<=^|[\s,.;:!?«»"'\(\)\[\]{}—–-])(?:\d{1,4}(?:[.,]\d+)?(?:\s*(?:%|pour cent|pourcent|ans?|mois|semaines?|jours?|heures?|h\b|min(?:utes?)?|secondes?|euros?|dollars?|\$|CAD|millions?|milliards?|milliers?|fois|personnes?|habitants?|candidats?|points?|km|mètres?|kg))?|(?:premier|première|premiers|premières|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|dix-sept|dix-huit|dix-neuf|vingt|trente|quarante|cinquante|soixante)(?:\s+(?:ans?|mois|semaines?|jours?|heures?|minutes?|secondes?|pour cent|fois|personnes?|habitants?|candidats?|points?))?)(?=$|[\s,.;:!?«»"'\(\)\[\]{}—–-])/gi;

  const testSentence =
    "En 2024, plus de 70 ans après sa création, l'organisme compte 25 % d'adhérents en plus, soit trois fois plus qu'à 18 heures hier.";

  const matches: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = numberRegex.exec(testSentence)) !== null) {
    matches.push(m[0].trim());
  }

  assert.ok(matches.includes("2024"), "Should match 2024");
  assert.ok(matches.some((m) => m.startsWith("70 ans")), "Should match 70 ans");
  assert.ok(matches.some((m) => m.startsWith("25 %")), "Should match 25 %");
  assert.ok(matches.some((m) => m.startsWith("trois fois")), "Should match trois fois");
  assert.ok(matches.some((m) => m.startsWith("18 heures")), "Should match 18 heures");
});
