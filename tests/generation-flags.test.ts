import test from "node:test";
import assert from "node:assert/strict";
import {
  engineFlagName,
  engineFor,
  generationRecipes,
} from "../src/lib/generation/flags";

test("only the recipes the user has moved are on the new engine by default", () => {
  for (const recipe of generationRecipes)
    assert.equal(engineFor(recipe, {}), recipe === "link-lesson" ? "v2" : "legacy", recipe);
});

test("a moved recipe can still go back by its setting", () => {
  assert.equal(engineFor("link-lesson", { [engineFlagName("link-lesson")]: "legacy" }), "legacy");
});

test("one recipe can opt in without changing the others", () => {
  const env = { [engineFlagName("link-lesson")]: "v2" };
  assert.equal(engineFlagName("link-lesson"), "FRENCHPREP_ENGINE_LINK_LESSON");
  assert.equal(engineFor("link-lesson", env), "v2");
  assert.equal(engineFor("reading", env), "legacy");
});

test("an unknown engine value falls back to the default", () => {
  assert.equal(
    engineFor("reading", { [engineFlagName("reading")]: "turbo" }),
    "legacy",
  );
});
