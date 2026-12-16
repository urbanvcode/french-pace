// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { db } from "../../src/lib/db";
import { isolatedTestEnvironment } from "../../scripts/test-environment.mjs";

/**
 * `clearProgress` empties every saved word, and the vocabulary and word-card specs that run after
 * it read the seeded ones (être, aller…). A spec that clears gives them back when it is done.
 */
export function restoreSeededVocabulary() {
  const seed = JSON.parse(fs.readFileSync("tests/fixtures/browser-seed.json", "utf8")) as Record<string, Record<string, unknown>[]>;
  const server = new DatabaseSync(isolatedTestEnvironment().database, { enableForeignKeyConstraints: false });
  try {
    for (const row of seed.VocabularyItem ?? []) {
      const columns = Object.keys(row);
      server
        .prepare(`INSERT OR IGNORE INTO "VocabularyItem" (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`)
        .run(...(Object.values(row) as never[]));
    }
  } finally {
    server.close();
  }
}

/**
 * « Mes progrès » data for browser checks (12.14): finished sessions spread over the last weeks in
 * several competences, saved words and a streak, so every part of the page has something to show.
 */
export async function clearProgress() {
  await db.practiceAnswer.deleteMany({});
  await db.practiceSession.deleteMany({});
  await db.writingSubmission.deleteMany({});
  await db.writingPrompt.deleteMany({});
  await db.speakingSubmission.deleteMany({});
  await db.studyStreak.deleteMany({});
  await db.vocabularyItem.deleteMany({});
}

export async function seedProgress(now = new Date()) {
  await clearProgress();
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000 - 3_600_000);
  const prompt = await db.writingPrompt.create({
    data: { promptType: "tcf_task2", title: "Le télétravail", instructions: "Donnez votre avis." },
  });
  const plan: Array<[number, "vocabulary" | "grammar" | "writing" | "speaking"]> = [
    [0, "vocabulary"], [1, "grammar"], [1, "writing"], [2, "vocabulary"], [4, "speaking"], [6, "vocabulary"],
    [8, "grammar"], [9, "writing"], [12, "vocabulary"], [15, "speaking"], [17, "vocabulary"], [22, "grammar"],
    [29, "writing"], [36, "vocabulary"], [44, "speaking"],
  ];
  for (const [index, [days, skill]] of plan.entries()) {
    const at = ago(days);
    if (skill === "writing")
      await db.writingSubmission.create({
        data: {
          promptId: prompt.id, userText: "Je pense que le télétravail change tout.", wordCount: 7,
          estimatedCefr: "B1", estimatedNclc: 6, scoreGrammar: 70, scoreVocabulary: 72, scoreCoherence: 68,
          feedbackJson: "{}", submittedAt: at,
        },
      });
    else if (skill === "speaking")
      await db.speakingSubmission.create({
        data: { kind: "guided_lesson", transcript: "Bonjour, je m’appelle Léa.", feedbackJson: "{}", submittedAt: at },
      });
    else
      await db.practiceSession.create({
        data: {
          kind: skill, reference: "revision", status: "completed", questionsJson: "[]",
          questionCount: 10, score: 6 + (index % 4), completedAt: at, createdAt: at,
          metaJson: JSON.stringify({ topicTitles: [skill === "grammar" ? "Le subjonctif" : "Le travail"] }),
        },
      });
  }
  for (const [index, french] of ["un échange", "la réussite", "un défi"].entries())
    await db.vocabularyItem.create({
      data: { french, english: "word", saved: true, normalizedKey: `progress-${index}`, partOfSpeech: "nom" },
    });
  await db.studyStreak.create({ data: { currentStreak: 3, longestStreak: 9, totalDaysStudied: 21 } });
}
