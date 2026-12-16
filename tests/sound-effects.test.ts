// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { DEFAULT_SOUND_PREFS, SOUND_GROUPS, SOUND_IDS } from "../src/lib/sound-effects";

test("every interface sound has its file, and each belongs to one group", () => {
  assert.equal(SOUND_IDS.length, 17);
  assert.equal(new Set(SOUND_IDS).size, SOUND_IDS.length);
  for (const id of SOUND_IDS) assert.ok(existsSync(path.join("public", "audio", "sfx", `${id}.mp3`)), id);
  assert.deepEqual([...SOUND_GROUPS.alerts].sort(), ["ai-ready", "exam-minute", "notification"]);
});

test("sounds start on and quiet, with every sound on and its own notification level", () => {
  assert.equal(DEFAULT_SOUND_PREFS.enabled, true);
  assert.ok(DEFAULT_SOUND_PREFS.volume > 0 && DEFAULT_SOUND_PREFS.volume <= 0.5);
  assert.ok(DEFAULT_SOUND_PREFS.notificationVolume > 0 && DEFAULT_SOUND_PREFS.notificationVolume <= 0.6);
  assert.deepEqual(DEFAULT_SOUND_PREFS.off, {});
});
