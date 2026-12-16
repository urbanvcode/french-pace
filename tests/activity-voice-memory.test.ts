// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { activityVoiceCast } from "../src/lib/activity-voice-cast";

const voice = (id: string, gender: string) => ({ id, name: id, gender, language: "fr", accent: "standard" });
const women = ["f1", "f2", "f3", "f4"].map((id) => voice(id, "female"));
const men = ["m1", "m2", "m3"].map((id) => voice(id, "male"));
const voices = [...women, ...men];

test("the automatic cast skips voices heard lately, then takes the one heard longest ago", () => {
  const lea = [{ id: "lea", gender: "female" }];
  for (let i = 0; i < 20; i++) {
    const seed = `activity-${i}`;
    // Three of four heard lately: the fourth, never heard, is taken whatever the shuffle says.
    assert.equal(activityVoiceCast(lea, voices, {}, [], seed, { recent: ["f1", "f2", "f3"] }).lea, "f4");
    // All heard: the one heard longest ago (last in the newest-first list).
    assert.equal(activityVoiceCast(lea, voices, {}, [], seed, { recent: ["f2", "f4", "f1", "f3"] }).lea, "f3");
  }
});

test("the same person keeps their voice, even one heard lately, and the learner's pick wins", () => {
  const speakers = [{ id: "lea", gender: "female" }, { id: "marc", gender: "male" }];
  const recent = ["f2", "m3"];
  const cast = activityVoiceCast(speakers, voices, {}, [], "day", { kept: { lea: "f2", marc: "m3" }, recent });
  assert.deepEqual(cast, { lea: "f2", marc: "m3" });
  assert.equal(activityVoiceCast(speakers, voices, { lea: "f1" }, [], "day", { kept: { lea: "f2" }, recent }).lea, "f1");
});

test("a kept voice is never taken by another person, and a voice of the wrong gender is not kept", () => {
  const speakers = [{ id: "ines", gender: "female" }, { id: "lea", gender: "female" }];
  // Lea keeps f1 although Ines comes first and f1 would be fresh for her.
  const cast = activityVoiceCast(speakers, voices, {}, [], "s", { kept: { lea: "f1" }, recent: ["f2", "f3", "f4"] });
  assert.equal(cast.lea, "f1");
  assert.notEqual(cast.ines, "f1");
  // Two people kept on one voice (from different activities of the day): the second gets another.
  const shared = activityVoiceCast(speakers, voices, {}, [], "s", { kept: { ines: "f2", lea: "f2" } });
  assert.equal(shared.ines, "f2");
  assert.notEqual(shared.lea, "f2");
  assert.notEqual(activityVoiceCast([{ id: "lea", gender: "female" }], voices, {}, [], "s", { kept: { lea: "m1" } }).lea, "m1");
});
