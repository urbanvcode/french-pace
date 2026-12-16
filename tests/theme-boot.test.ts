// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { APPEARANCE_KEY, resolveAppearance, THEME_BOOT_SCRIPT } from "../src/lib/theme-boot";

// The script in <head> and the app's own resolver must always agree on what a saved choice means.
function run(saved: unknown, systemDark: boolean, learning?: unknown) {
  const set: Record<string, string> = {};
  const root = { dataset: {} as Record<string, string>, style: { colorScheme: "", setProperty: (key: string, value: string) => (set[key] = value) } };
  const store: Record<string, string> = {};
  if (saved !== undefined) store[APPEARANCE_KEY] = typeof saved === "string" ? saved : JSON.stringify(saved);
  if (learning !== undefined) store["frenchprep:learning-preferences"] = JSON.stringify(learning);
  vm.runInNewContext(THEME_BOOT_SCRIPT, {
    document: { documentElement: root },
    localStorage: { getItem: (key: string) => store[key] ?? null },
    matchMedia: () => ({ matches: systemDark }),
    JSON, Math, String, Number, isFinite,
  });
  return { root, set };
}

const cases: [unknown, boolean][] = [
  [undefined, false], [undefined, true],
  [{ theme: "dark", accent: "blue" }, false],
  [{ theme: "light", accent: "violet" }, true],
  [{ theme: "system", accent: "terracotta" }, true],
  [{ theme: "system", accent: "green" }, false],
  [{ theme: "neon", accent: "pink" }, true],
  ["not json", true],
  [null, true],
  [{}, false],
];

test("the boot script and the app's resolver agree on every saved choice", () => {
  for (const [saved, systemDark] of cases) {
    const { root } = run(saved, systemDark);
    const want = resolveAppearance(saved && typeof saved === "object" ? (saved as object) : null, systemDark);
    assert.equal(root.dataset.theme, want.dark ? "dark" : "light", JSON.stringify(saved));
    assert.equal(root.dataset.accent, want.accent, JSON.stringify(saved));
    assert.equal(root.dataset.themeChoice, want.theme, JSON.stringify(saved));
    assert.equal(root.style.colorScheme, want.dark ? "dark" : "light", JSON.stringify(saved));
  }
});

test("nothing saved means light and green, whatever the device says only for « system »", () => {
  assert.equal(run(undefined, true).root.dataset.theme, "light");
  assert.equal(run({ theme: "system" }, true).root.dataset.theme, "dark");
});

test("the frost value is set the way the app sets it, and a bad one is left alone", () => {
  assert.equal(run({ theme: "dark", frost: 0.456 }, false).set["--frost"], "0.46");
  assert.equal(run({ theme: "dark", frost: 4 }, false).set["--frost"], "1");
  assert.equal(run({ theme: "dark", frost: "x" }, false).set["--frost"], undefined);
});

test("text size and reduced motion are set from the learner's preferences when they are saved", () => {
  const { root } = run({ theme: "dark" }, false, { textSize: "large", reducedMotion: true });
  assert.equal(root.dataset.textSize, "large");
  assert.equal(root.dataset.reducedMotion, "true");
  assert.equal(run({ theme: "dark" }, false).root.dataset.textSize, undefined);
});

test("broken storage never stops the page", () => {
  assert.doesNotThrow(() => vm.runInNewContext(THEME_BOOT_SCRIPT, { document: { documentElement: { dataset: {}, style: {} } }, localStorage: { getItem: () => { throw new Error("blocked"); } }, matchMedia: () => ({ matches: false }), JSON, Math, String, isFinite }));
});
