// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { generateWritingEvaluation } from "../src/lib/writing/generate-evaluation";
import { failure } from "../src/lib/http";

const text = "Salut Léa, je te propose une soirée au cinéma samedi soir.";
const task = {
  instructions: "Proposez une soirée cinéma à une amie.",
  targetCefr: "B1",
  examType: "tcf",
  promptType: "tcf_task1",
  minWords: 60,
  maxWords: 120,
};
const result = {
  schemaVersion: 2,
  estimatedCefr: "B1",
  estimatedNclc: 5,
  scoreGrammar: 99,
  scoreVocabulary: 99,
  scoreCoherence: 99,
  taskAchievement: "L’invitation est claire.",
  summary: "Précisez le lieu du rendez-vous.",
  criteria: Object.fromEntries(
    ["task", "register", "coherence", "vocabulary", "accuracy"].map((key) => [
      key,
      {
        score: 16,
        explanation: "La réponse est adaptée.",
        evidence: "Salut Léa",
      },
    ]),
  ),
  requirements: [
    {
      requirement: "Inviter une amie",
      status: "met",
      evidence: "je te propose",
    },
  ],
  corrections: [],
  connectorAudit: "La progression est simple.",
  nextSteps: ["Ajoutez un lieu de rendez-vous."],
  rewrite: text,
};

test("writing evaluation accepts an introduction and computes validated scores", async () => {
  let calls = 0;
  const saved = await generateWritingEvaluation(
    "Évaluez la copie.",
    text,
    task,
    async () => {
      calls++;
      return `Voici votre évaluation :\n\`\`\`json\n${JSON.stringify(result)}\n\`\`\``;
    },
  );
  assert.equal(calls, 1);
  assert.equal(saved.totalScore, 80);
  assert.equal(saved.scoreGrammar, 80);
  assert.equal(saved.length.status, "short");
});

test("writing evaluation repairs truncated JSON and unsupported corrections before returning", async () => {
  const prompts: string[] = [];
  const saved = await generateWritingEvaluation(
    "Évaluez la copie.",
    text,
    task,
    async (prompt) => {
      prompts.push(prompt);
      if (prompts.length === 1) return '{"schemaVersion":2,"criteria":';
      if (prompts.length === 2)
        return JSON.stringify({
          ...result,
          corrections: [
            {
              original: "passage inventé",
              corrected: "une correction",
              explanation: "Une explication.",
              kind: "error",
            },
          ],
        });
      return JSON.stringify(result);
    },
  );
  assert.equal(saved.totalScore, 80);
  assert.equal(prompts.length, 3);
  assert.match(prompts[1], /réponse coupée/u);
  assert.match(prompts[1], /schemaVersion 2/);
  assert.doesNotMatch(prompts[1], /QCM|practiceFormat/);
  assert.match(prompts[2], /passage absent/);
  assert.match(prompts[2], /passage inventé/);
});

test("invalid evaluation schemas exhaust three attempts without asking the user to paste JSON", async () => {
  let calls = 0;
  let failedResponse: Response | undefined;
  await assert.rejects(
    generateWritingEvaluation("Évaluez la copie.", text, task, async () => {
      calls++;
      return JSON.stringify({ ...result, criteria: {} });
    }),
    (error: Error) => {
      failedResponse = failure(error);
      return true;
    },
  );
  assert.equal(calls, 3);
  const response = await failedResponse!.json();
  assert.match(response.error, /après trois essais/);
  assert.doesNotMatch(response.error, /Paste|complete JSON response/);
});
