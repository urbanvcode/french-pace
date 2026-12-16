// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  activityEvaluationPrompt,
  discardUnsupportedActivityQuotes,
  finalizeActivityEvaluation,
} from "../src/lib/writing/activity-evaluation";
import { readEvaluation } from "../src/lib/writing/evaluation";

const response = "Il faut que tu viennes avec nous.";
const result = {
  schemaVersion: 3,
  estimatedCefr: "B2",
  estimatedNclc: 7,
  scoreGrammar: 85,
  scoreVocabulary: 80,
  scoreCoherence: 80,
  taskAchievement: "La nécessité est exprimée au subjonctif.",
  summary: "Votre phrase respecte la construction ciblée.",
  corrections: [],
  connectorAudit: "Les connecteurs ne sont pas imposés.",
  nextSteps: ["Ajoutez une phrase exprimant votre volonté."],
  rewrite: response,
  activityAssessment: {
    skill: "grammar",
    goal: "Exprimer la nécessité au subjonctif.",
    overall: "attained",
    targets: [
      {
        target: "il faut que + subjonctif",
        status: "met",
        evidence: "Il faut que tu viennes",
        explanation:
          "Viennes est la forme du subjonctif requise après il faut que.",
      },
    ],
    nextPractice: "Réemployez le subjonctif avec vouloir que.",
  },
};
test("activity feedback preserves its targeted rubric and rejects invented evidence", () => {
  const saved = finalizeActivityEvaluation(result, response, "grammar");
  assert.equal(
    readEvaluation(JSON.stringify(saved))?.activityAssessment?.overall,
    "attained",
  );
  assert.throws(
    () => finalizeActivityEvaluation(result, response, "vocabulary"),
    /compétence/,
  );
  assert.throws(
    () =>
      finalizeActivityEvaluation(
        {
          ...result,
          activityAssessment: {
            ...result.activityAssessment,
            targets: [
              {
                ...result.activityAssessment.targets[0],
                evidence: "Il veut que nous partions",
              },
            ],
          },
        },
        response,
        "grammar",
      ),
    /absent/,
  );
  const prompt = activityEvaluationPrompt(
    {
      id: "target",
      skill: "vocabulary",
      title: "Reformuler sans répétition",
      minutes: 15,
      focusItems: ["renouvelable"],
      cefrLevel: "B1",
    },
    "Rédigez un plan de projet sans répétitions.",
    "Notre projet emploie une énergie renouvelable.",
  );
  assert.match(prompt, /variété lexicale/);
  assert.match(prompt, /pas une rédaction d'examen/);
  assert.match(prompt, /renouvelable/);
  assert.equal(
    readEvaluation(
      JSON.stringify({
        ...result,
        schemaVersion: undefined,
        activityAssessment: undefined,
      }),
    )?.summary,
    result.summary,
  );
});

test("unsupported AI citations cannot block an otherwise valid activity report", () => {
  const invented = {
    ...result,
    corrections: [{
      original: "Il faut Il faut",
      corrected: "Il faut",
      explanation: "Une répétition supposée.",
      kind: "error",
    }],
    activityAssessment: {
      ...result.activityAssessment,
      targets: [{
        ...result.activityAssessment.targets[0],
        evidence: "Il faut Il faut",
      }],
    },
  };
  const safe = discardUnsupportedActivityQuotes(invented, response);
  const checked = finalizeActivityEvaluation(safe, response, "grammar");
  assert.equal(checked.activityAssessment.targets[0].evidence, "");
  assert.equal(checked.activityAssessment.targets[0].status, "partial");
  assert.equal(checked.activityAssessment.overall, "developing");
  assert.deepEqual(checked.corrections, []);
  assert.equal(checked.rewrite, response);
});
