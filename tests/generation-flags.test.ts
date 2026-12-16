// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  engineFlagName,
  engineFor,
  generationRecipes,
} from "../src/lib/generation/flags";

test("every recipe that still has a switch is on the old engine by default", () => {
  for (const recipe of generationRecipes) assert.equal(engineFor(recipe, {}), "legacy", recipe);
});

test("one recipe can opt in without changing the others", () => {
  const env = { [engineFlagName("reading")]: "v2" };
  assert.equal(engineFlagName("reading"), "FRENCHPREP_ENGINE_READING");
  assert.equal(engineFor("reading", env), "v2");
  assert.equal(engineFor("writing", env), "legacy");
});

test("an unknown engine value falls back to the default", () => {
  assert.equal(
    engineFor("reading", { [engineFlagName("reading")]: "turbo" }),
    "legacy",
  );
});
