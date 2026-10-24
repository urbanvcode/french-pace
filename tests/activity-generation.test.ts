import test from "node:test";
import assert from "node:assert/strict";
import {
  generateActivityJson,
  activityRepairPrompt,
} from "../src/lib/schedule/activity-generation";
import { listeningActivity } from "./fixtures/listening-activity";

test("activity generation repairs successive independent draft errors automatically and escalates repair reasoning", async () => {
  const issues = [
    "JSON",
    "citation q2",
    "chronology",
    "answerSupport",
    "dialoguePlan",
  ];
  const prompts: { prompt: string; repairing: boolean }[] = [];
  let validations = 0;
  const result = await generateActivityJson(
    "Full original schema",
    listeningActivity,
    async (prompt, repairing) => {
      prompts.push({ prompt, repairing });
      return prompts.length === 1
        ? '{"broken":'
        : JSON.stringify({ generation: prompts.length });
    },
    (value) => {
      validations++;
      const draft = value as { generation: number };
      if (draft.generation < 6) throw new Error(issues[draft.generation - 1]);
      return draft;
    },
  );
  assert.equal(result.generation, 6);
  assert.equal(prompts.length, 6);
  assert.equal(
    validations,
    5,
    "Malformed JSON never reaches the content validator",
  );
  assert.equal(prompts[0].repairing, false);
  assert.ok(prompts.slice(1).every((call) => call.repairing));
  assert.match(prompts[1].prompt, /JSON invalide/);
  assert.match(prompts[2].prompt, /citation q2/);
  assert.match(prompts[4].prompt, /answerSupport/);
  assert.match(prompts[4].prompt, /Conserve le scénario/);
  assert.doesNotMatch(prompts[4].prompt, /Full original schema/);
});

test("mission and novelty failures rebuild from the full constraints while local faults preserve the draft", () => {
  for (const issue of [
    "missionFit : wrong topic",
    "freshSituation : repeated context",
  ])
    assert.match(
      activityRepairPrompt(
        listeningActivity,
        issue,
        "draft",
        "original constraints",
      ),
      /CONTEXTE INITIAL : original constraints/,
    );
  const prompt = activityRepairPrompt(
    listeningActivity,
    "evidenceTurnIndex invalid",
    "draft",
    "original constraints",
  );
  assert.match(prompt, /evidenceTurnIndex/);
  assert.match(prompt, /Corrige seulement/);
  assert.doesNotMatch(prompt, /CONTEXTE INITIAL/);
});

test("activity generation stops on provider failures without consuming semantic-repair retries", async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      generateActivityJson(
        "prompt",
        listeningActivity,
        async () => {
          calls++;
          throw new Error("Provider offline");
        },
        (value) => value,
      ),
    /Provider offline/,
  );
  assert.equal(calls, 1);
});
