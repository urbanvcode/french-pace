// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appVoiceEngine } from "../src/lib/audio/app-voice-provider";
import { fakeRender } from "./helpers/audio-golden-render";
import { runAudioGolden } from "./helpers/audio-golden";

test("every audio path sends, saves and names exactly what it did before the provider registry", async () => {
  const calls: unknown[] = [];
  appVoiceEngine.render = fakeRender(calls) as typeof appVoiceEngine.render;
  const now = await runAudioGolden(calls);
  const before = JSON.parse(
    readFileSync("tests/fixtures/audio-registry-golden.json", "utf8"),
  );
  assert.deepEqual(Object.keys(now), Object.keys(before));
  for (const name of Object.keys(before))
    assert.deepEqual(now[name], before[name], name);
});
