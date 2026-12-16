// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  cachedHoverLookup,
  hoverLookupKey,
  invalidateHoverLookups,
} from "../src/lib/hover-lookup-cache";
test("hover requests share pending lookups, reuse results and invalidate after vocabulary changes", async () => {
  invalidateHoverLookups();
  const key = hoverLookupKey("fr", "JUGE", "Karim  juge.");
  assert.equal(key, hoverLookupKey("fr", "juge", "Karim juge."));
  let calls = 0;
  let release!: (value: string) => void;
  const pending = new Promise<string>((resolve) => {
    release = resolve;
  });
  const load = () => {
    calls++;
    return pending;
  };
  const first = cachedHoverLookup(key, load);
  const second = cachedHoverLookup(key, load);
  release("juger");
  assert.deepEqual(await Promise.all([first, second]), ["juger", "juger"]);
  assert.equal(await cachedHoverLookup(key, load), "juger");
  assert.equal(calls, 1);
  assert.equal(
    await cachedHoverLookup(key, async () => "updated", true),
    "updated",
  );
  invalidateHoverLookups();
  assert.equal(await cachedHoverLookup(key, async () => "fresh"), "fresh");
  invalidateHoverLookups();
  await assert.rejects(
    cachedHoverLookup(key, async () => {
      throw new Error("temporary");
    }),
  );
  assert.equal(
    await cachedHoverLookup(key, async () => "recovered"),
    "recovered",
  );
});
