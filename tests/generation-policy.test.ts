// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { codexReasoningFor } from "../src/lib/ai/generation-policy";
import { cliArgs, localGenerationStatus } from "../src/lib/ai/local-cli";
import { GENERATION_PROVIDERS } from "../src/lib/generation/providers";

test("automatic reasoning has a medium fallback and accepts an explicit global override", () => {
  assert.equal(codexReasoningFor(undefined, "auto"), "medium");
  assert.equal(codexReasoningFor("translation", "auto"), "low");
  assert.equal(codexReasoningFor("vocabulary-card", "auto"), "medium");
  assert.equal(codexReasoningFor("activity-content", "auto"), "medium");
  assert.equal(codexReasoningFor("assessment", "auto"), "medium");
  assert.equal(codexReasoningFor("answer-grading", "auto"), "high");
  assert.equal(codexReasoningFor("grammar-exercise", "auto"), "medium");
  assert.equal(codexReasoningFor("writing-correction", "auto"), "high");
  assert.equal(codexReasoningFor("translation", "high"), "high");
  assert.equal(codexReasoningFor("grammar-analysis", "typo"), "high");
  assert.deepEqual(
    cliArgs("gemini-cli", "ignored", "high"),
    cliArgs("gemini-cli", "ignored", "low"),
  );
});

test("feature labels reach the spawned Codex CLI and generation status without reading prompt words", async () => {
  const folder = await mkdtemp(
    path.join(tmpdir(), "frenchprep-reasoning-test-"),
  );
  const entry = path.join(folder, "fake-cli.cjs");
  await writeFile(
    entry,
    `process.stdin.resume();process.stdin.on('end',()=>{console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:JSON.stringify(process.argv.slice(2))}}));console.log(JSON.stringify({type:'turn.completed'}));});`,
  );
  const keys = [
    "CODEX_CLI_PATH",
    "FRENCHPREP_CODEX_MODEL",
    "FRENCHPREP_CODEX_REASONING",
    "FRENCHPREP_BLOCK_AI",
  ];
  const old = keys.map((key) => process.env[key]);
  process.env.CODEX_CLI_PATH = entry;
  process.env.FRENCHPREP_CODEX_MODEL = "gpt-6-luna";
  process.env.FRENCHPREP_CODEX_REASONING = "auto";
  process.env.FRENCHPREP_BLOCK_AI = "";
  try {
    for (const task of [
      "translation",
      "vocabulary-card",
      "writing-correction",
      "schedule-analysis",
    ] as const) {
      const expected = codexReasoningFor(task, "auto");
      const pending = GENERATION_PROVIDERS["codex-cli"].complete({
        prompt: "writing evaluation analyse pédagogique complète",
        task,
      });
      assert.equal(localGenerationStatus().reasoning, expected);
      const args: string[] = JSON.parse((await pending).text);
      assert.equal(args[args.indexOf("--model") + 1], "gpt-6-luna");
      assert.ok(args.includes(`model_reasoning_effort="${expected}"`));
      assert.equal(localGenerationStatus().reasoning, null);
    }
  } finally {
    keys.forEach((key, i) => {
      if (old[i] === undefined) delete process.env[key];
      else process.env[key] = old[i];
    });
    assert.equal(path.dirname(path.resolve(folder)), path.resolve(tmpdir()));
    assert.ok(path.basename(folder).startsWith("frenchprep-reasoning-test-"));
    await rm(folder, { recursive: true, force: true });
  }
});
