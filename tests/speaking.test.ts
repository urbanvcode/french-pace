// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";

test("Database schema supports SpeakingPrompt and SpeakingSubmission records", async () => {
  const testTitle = `Test Speaking Prompt ${Date.now()}`;
  const prompt = await db.speakingPrompt.create({
    data: {
      promptType: "tcf_task2",
      title: testTitle,
      scenario: "Convaincre un ami de visiter Montréal en hiver.",
      targetCefr: "B2",
      prepMinutes: 1,
      speakMinutes: 3,
      tipsJson: JSON.stringify(["Insister sur les festivals", "Parler des sports d'hiver"]),
      generated: true,
    },
  });

  assert.ok(prompt.id);
  assert.equal(prompt.title, testTitle);

  const submission = await db.speakingSubmission.create({
    data: {
      promptId: prompt.id,
      kind: "guided_lesson",
      transcript: "Je pense que Montréal est fantastique en hiver...",
      durationSec: 90,
      score: 8,
      estimatedCefr: "B2",
      wpm: 110,
      feedbackJson: JSON.stringify({ strengths: ["Débit fluide"] }),
    },
  });

  assert.ok(submission.id);
  assert.equal(submission.promptId, prompt.id);
  assert.equal(submission.wpm, 110);

  // Clean up
  await db.speakingSubmission.delete({ where: { id: submission.id } });
  await db.speakingPrompt.delete({ where: { id: prompt.id } });
});
