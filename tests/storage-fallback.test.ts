// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { STORAGE_FALLBACK_SCRIPT } from "../src/lib/storage-fallback";

function blockedWindow() {
  const window: Record<string, unknown> = {};
  for (const name of ["localStorage", "sessionStorage"])
    Object.defineProperty(window, name, {
      configurable: true,
      get() {
        throw new Error("The operation is insecure.");
      },
    });
  return window;
}

test("blocked storage is replaced by one that works in memory", () => {
  const window = blockedWindow();
  vm.runInNewContext(STORAGE_FALLBACK_SCRIPT, { window });
  const store = window.localStorage as Storage;
  assert.equal(store.getItem("a"), null);
  store.setItem("a", "1");
  assert.equal(store.getItem("a"), "1");
  assert.equal(store.length, 1);
  assert.equal(store.key(0), "a");
  store.removeItem("a");
  assert.equal(store.getItem("a"), null);
  (window.sessionStorage as Storage).setItem("b", "2");
  assert.equal((window.sessionStorage as Storage).getItem("b"), "2");
  assert.equal(store.getItem("b"), null, "the two stores are separate");
});

test("working storage is left alone", () => {
  const real = { length: 0, getItem: () => "real" };
  const window = { localStorage: real, sessionStorage: real };
  vm.runInNewContext(STORAGE_FALLBACK_SCRIPT, { window });
  assert.equal(window.localStorage, real);
  assert.equal(window.sessionStorage, real);
});
