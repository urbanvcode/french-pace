import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { POST as pronounceHandler } from "../src/app/api/speaking/pronounce/route";

test("Pronunciation alignment computes correct, approximate, and missed scores", async () => {
  const req = new Request("http://localhost/api/speaking/pronounce", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      referenceText: "C'est une excellente nouvelle pour l'avancement du projet.",
      transcript: "C'est une exellente nouvelle pour l'avancement du",
      durationSec: 4,
    }),
  });

  const res = await pronounceHandler(req);
  assert.equal(res.status, 200);

  const data = await res.json();
  assert.equal(data.success, true);
  assert.ok(data.wordsTotal >= 8);
  assert.ok(data.wordsCorrect >= 6);
  assert.ok(data.score > 60);
  assert.ok(Array.isArray(data.alignments));

  // The last word "projet" was omitted, so it should be marked as missed
  const lastAlignment = data.alignments[data.alignments.length - 1];
  assert.equal(lastAlignment.status, "missed");
});

test("Pronunciation handles empty spoken transcript gracefully", async () => {
  const req = new Request("http://localhost/api/speaking/pronounce", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      referenceText: "Bonjour tout le monde",
      transcript: "",
      durationSec: 0,
    }),
  });

  const res = await pronounceHandler(req);
  assert.equal(res.status, 200);

  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.score, 0);
  assert.equal(data.wordsCorrect, 0);
  assert.ok(data.feedback.includes("micro"));
});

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
