// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { animations } from "../src/components/ui/animations";

test("every named animation exists and has a still frame inside it", () => {
  for (const [name, { path, still }] of Object.entries(animations)) {
    const data = JSON.parse(fs.readFileSync(`public${path}`, "utf8"));
    assert.ok(still >= 0 && still < data.op, name);
  }
});

test("Lottie paths are named in one place only", () => {
  for (const file of [
    "src/components/GenerationSparkles.tsx",
    "src/components/VoiceOrb.tsx",
    "src/components/ui/Progress.tsx",
  ])
    assert.equal(fs.readFileSync(file, "utf8").includes("/animations/"), false, file);
});

import { animationForSize, FUSION_MIN_SIZE } from "../src/components/ui/animations";

test("the generating mark is Fusion from 40 px and Perles below", () => {
  assert.equal(FUSION_MIN_SIZE, 40);
  assert.equal(animationForSize("generating", 28), "queue");
  assert.equal(animationForSize("generating", 39.9), "queue");
  assert.equal(animationForSize("generating", 40), "generating");
  assert.equal(animationForSize("generating", 96), "generating");
  assert.equal(animationForSize("voice", 10), "voice");
  assert.equal(animationForSize("queue", 10), "queue");
});
