// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../../src/lib/db";
import { test } from "@playwright/test";
import { generatedGrammarSchema } from "../../src/lib/generated-content";
export let grammarFixtureId = "";
export function installGrammarFixture() {
  test.skip(
    !process.env.FRENCHPREP_TEST_DATABASE_URL,
    "Requires an isolated database.",
  );
  test.beforeAll(async () => {
    const lesson = {
      titleFrench: "Comprendre les temps du récit",
      titleEnglish: "Narrative tenses",
      level: "B1",
      tags: ["temps"],
      summaryFrench: "Comprendre une action passée.",
      summaryEnglish: "Understand a past event.",
      ruleFrench:
        "Pour comprendre un récit, comparez les actions terminées et les habitudes passées.",
      ruleEnglish: "Compare completed actions and past habits.",
      examples: [
        { french: "Je suis parti hier.", english: "I left yesterday." },
        { french: "Je marchais chaque jour.", english: "I walked every day." },
        {
          french: "Nous avons compris le texte.",
          english: "We understood the text.",
        },
      ],
      pitfalls: [
        {
          french: "Comparez le contexte avant de choisir le temps.",
          english: "Compare the context first.",
        },
      ],
      questions: Array.from({ length: 4 }, (_, i) => ({
        id: `q${i}`,
        question: "Quel temps convient à une action terminée ?",
        options: ["passé composé", "présent", "futur", "impératif"],
        correctIndex: 0,
        explanation: "Le passé composé présente une action terminée.",
      })),
    };
    const saved = await db.grammarLesson.create({
      data: {
        concept: "Test-only narrative tenses",
        titleFrench: lesson.titleFrench,
        level: "B1",
        summaryFrench: lesson.summaryFrench,
        lessonJson: JSON.stringify(generatedGrammarSchema.parse(lesson)),
      },
    });
    grammarFixtureId = saved.id;
  });
  test.afterAll(async () => {
    if (grammarFixtureId)
      await db.grammarLesson.delete({ where: { id: grammarFixtureId } });
  });
}
