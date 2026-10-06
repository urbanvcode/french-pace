import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { generateWithCli } from "../src/lib/ai/local-cli";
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
      await generateWithCli(
        "gemini-cli",
        "French text with $(not-a-command) & punctuation",
      ),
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
