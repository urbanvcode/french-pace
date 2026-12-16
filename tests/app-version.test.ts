// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compareVersions,
  isNewerRelease,
  versionParts,
} from "../src/lib/app-version";
import { availableUpdateNotice } from "../src/lib/notifications";

test("versions read as FrenchPrep writes them", () => {
  assert.deepEqual(versionParts("2.0.10+3"), [2, 0, 10, 3]);
  assert.deepEqual(versionParts("v2.1.0"), [2, 1, 0, 0]);
  assert.ok(compareVersions("2.0.10", "2.0.9+6") > 0);
  assert.ok(compareVersions("2.0.10+1", "2.0.10") > 0);
});

test("a release is news only when its patch is higher than the build you have", () => {
  assert.equal(isNewerRelease("2.0.11", "2.0.10+4"), true);
  assert.equal(isNewerRelease("2.1.0", "2.0.10+4"), true);
  assert.equal(isNewerRelease("2.0.10", "2.0.10+4"), false);
  assert.equal(isNewerRelease("2.0.9", "2.0.10+1"), false);
});

test("the bell offers a newer version, with how to update for this install", () => {
  const base = {
    latest: "2.1.0",
    newer: true,
    current: "2.0.10+1",
    notes: ["Un tutoriel au premier lancement."],
  };
  const source = availableUpdateNotice({ ...base, install: "source" });
  assert.equal(source?.title, "Nouvelle version : 2.1.0");
  assert.match(source!.details!.at(-1)!, /npm run update/);
  assert.match(
    availableUpdateNotice({ ...base, install: "installed" })!.details!.at(-1)!,
    /données sont conservées/,
  );
  assert.equal(
    availableUpdateNotice({ ...base, newer: false, install: "source" }),
    null,
  );
});
