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
