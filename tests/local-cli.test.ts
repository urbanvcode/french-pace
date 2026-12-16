// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { localGenerationStatus, withGenerationTracking } from "../src/lib/ai/local-cli";
import { GENERATION_PROVIDERS } from "../src/lib/generation/providers";

/** What the app's CLI providers do with their local tool. */
const ask = (provider: "gemini-cli" | "codex-cli", prompt: string, signal?: AbortSignal) =>
  GENERATION_PROVIDERS[provider].complete({ prompt, signal }).then((reply) => reply.text);
process.env.FRENCHPREP_BLOCK_AI = "";
test("local account bridge sends prompt via stdin, removes API keys, and disables Gemini tools/hooks", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "frenchprep-test-"));
  const file = path.join(dir, "fake-cli.cjs");
  const oldPath = process.env.GEMINI_CLI_PATH,
    oldKey = process.env.GEMINI_API_KEY;
  try {
    await writeFile(
      file,
      `const fs=require('fs');let input='';process.stdin.on('data',c=>input+=c);process.stdin.on('end',()=>{const settings=JSON.parse(fs.readFileSync(process.env.GEMINI_CLI_SYSTEM_SETTINGS_PATH,'utf8'));console.log(JSON.stringify({response:JSON.stringify({input,noKey:!process.env.GEMINI_API_KEY,noTools:settings.tools.core.length===0,noHooks:settings.hooksConfig.enabled===false})}));});`,
    );
    process.env.GEMINI_CLI_PATH = file;
    process.env.GEMINI_API_KEY = "test-secret";
    const result = JSON.parse(
      await ask("gemini-cli", "French text with $(not-a-command) & punctuation"),
    );
    assert.equal(
      result.input,
      "French text with $(not-a-command) & punctuation",
    );
    assert.equal(result.noKey, true);
    assert.equal(result.noTools, true);
    assert.equal(result.noHooks, true);
  } finally {
    if (oldPath === undefined) delete process.env.GEMINI_CLI_PATH;
    else process.env.GEMINI_CLI_PATH = oldPath;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldKey;
    await rm(dir, { recursive: true, force: true });
  }
});


test("parallel Codex requests keep their own status and cancellation", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "frenchprep-test-parallel-"));
  const file = path.join(dir, "fake-codex.cjs");
  const oldPath = process.env.CODEX_CLI_PATH;
  const controller = new AbortController();
  try {
    await writeFile(file, `let input='';process.stdin.on('data',c=>input+=c);process.stdin.on('end',()=>setTimeout(()=>{console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:input}}));console.log(JSON.stringify({type:'turn.completed'}));},500));`);
    process.env.CODEX_CLI_PATH = file;
    const first = withGenerationTracking(() => {
      const promise = ask("codex-cli", "cancel me", controller.signal);
      assert.equal(localGenerationStatus().model, "gpt-6-luna");
      return promise;
    });
    const cancelled = assert.rejects(first, /annul|cancel/i);
    const second = withGenerationTracking(() => {
      const promise = GENERATION_PROVIDERS["codex-cli"].complete({ prompt: "keep me", task: "translation" }).then((reply) => reply.text);
      assert.equal(localGenerationStatus().reasoning, "low", "a call sees its own status, not the first one's");
      return promise;
    });
    assert.equal(localGenerationStatus().activeCount, 2);
    controller.abort();
    await cancelled;
    assert.equal(localGenerationStatus().activeCount, 1);
    assert.equal(await second, "keep me");
    assert.equal(localGenerationStatus().activeCount, 0);
  } finally {
    if (oldPath === undefined) delete process.env.CODEX_CLI_PATH;
    else process.env.CODEX_CLI_PATH = oldPath;
    await rm(dir, { recursive: true, force: true });
  }
});
