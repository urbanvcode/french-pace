// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import {
  BRAND_REVEAL_ATTRIBUTE,
  BRAND_REVEAL_KEY,
  BRAND_REVEAL_SCRIPT,
} from "../src/components/ui/brand-session";

const brand = (file: string) => fs.readFileSync(`public/brand/${file}`, "utf8");
const viewBox = (file: string) =>
  brand(file)
    .match(/viewBox="([^"]+)"/)![1]
    .split(/\s+/)
    .map(Number);

test("only the French set is served, without the glass marks", () => {
  const files = fs.readdirSync("public/brand");
  for (const name of [
    "app-icon-light.svg",
    "app-icon-dark.svg",
    "app-mark-light.svg",
    "app-mark-dark.svg",
    "favicon.svg",
    "logo-light.svg",
    "logo-dark.svg",
    "logo-reveal-light.svg",
    "logo-reveal-dark.svg",
    "logo-reveal-loop-light.svg",
    "logo-reveal-loop-dark.svg",
    "typing-loader-light.svg",
    "typing-loader-dark.svg",
    "manifest.webmanifest",
  ])
    assert.ok(files.includes(name), name);
  assert.deepEqual(
    files.filter((name) => name.includes("glass")),
    [],
  );
  assert.deepEqual(
    fs.readdirSync("public").filter((name) => /spanish|german|english/i.test(name)),
    [],
  );
  assert.equal(fs.existsSync("docs/brand/build-logos.py"), true);
  for (const language of ["spanish", "german", "english"])
    assert.equal(fs.existsSync(`docs/brand/${language}/logo-light.svg`), true, language);
});

test("the reveal is drawn over the logo by the viewBoxes the stylesheet uses", () => {
  const css = fs.readFileSync("src/components/ui/Brand.module.css", "utf8");
  const variable = (name: string) => Number(css.match(new RegExp(`--${name}:\\s*(-?[\\d.]+);`))![1]);
  const [lx, ly, lw, lh] = viewBox("logo-light.svg");
  const [rx, ry, rw, rh] = viewBox("logo-reveal-light.svg");
  assert.deepEqual(
    [variable("logo-x"), variable("logo-y"), variable("logo-w"), variable("logo-h")],
    [lx, ly, lw, lh],
  );
  assert.deepEqual(
    [variable("reveal-x"), variable("reveal-y"), variable("reveal-w"), variable("reveal-h")],
    [rx, ry, rw, rh],
  );
  // The dark files share the light files' frames, and the word starts and ends at the same
  // baseline in the reveal as in the logo (y = 0 in both), which is what lines them up.
  assert.deepEqual(viewBox("logo-dark.svg"), [lx, ly, lw, lh]);
  assert.deepEqual(viewBox("logo-reveal-dark.svg"), [rx, ry, rw, rh]);
  assert.ok(ry < ly && ry + rh > ly + lh, "the reveal frame contains the logo frame");
});

test("the loader at rest is the app mark: same frame", () => {
  assert.deepEqual(viewBox("typing-loader-light.svg"), viewBox("app-mark-light.svg"));
  assert.deepEqual(viewBox("typing-loader-dark.svg"), viewBox("app-mark-dark.svg"));
});

test("the manifest points at files that exist", () => {
  const manifest = JSON.parse(brand("manifest.webmanifest"));
  assert.equal(manifest.name, "FrenchPrep");
  for (const icon of manifest.icons) {
    assert.ok(icon.src.startsWith("/brand/"), icon.src);
    assert.equal(fs.existsSync(`public${icon.src}`), true, icon.src);
  }
});

/** Runs the layout script against a fake page. */
function run({
  session = {},
  learning = "",
  reduced = false,
}: {
  session?: Record<string, string>;
  learning?: string;
  reduced?: boolean;
}) {
  const attributes: Record<string, string> = {};
  const context = {
    document: { documentElement: { setAttribute: (name: string, value: string) => (attributes[name] = value) } },
    matchMedia: () => ({ matches: reduced }),
    sessionStorage: { getItem: (key: string) => session[key] ?? null },
    localStorage: { getItem: (key: string) => (key === "frenchprep:learning-preferences" && learning ? learning : null) },
  };
  vm.runInNewContext(BRAND_REVEAL_SCRIPT, context);
  return attributes[BRAND_REVEAL_ATTRIBUTE];
}

test("the layout script marks the reveal done only when there is nothing to play", () => {
  assert.equal(run({}), undefined);
  assert.equal(run({ session: { [BRAND_REVEAL_KEY]: "1" } }), "done");
  assert.equal(run({ reduced: true }), "done");
  assert.equal(run({ learning: JSON.stringify({ reducedMotion: true }) }), "done");
  assert.equal(run({ learning: JSON.stringify({ reducedMotion: false }) }), undefined);
  assert.equal(run({ learning: "not json" }), undefined);
});

test("the layout script never throws when storage is blocked", () => {
  const blocked = {
    document: { documentElement: { setAttribute() {} } },
    matchMedia: () => ({ matches: false }),
    get sessionStorage(): never {
      throw new Error("blocked");
    },
    get localStorage(): never {
      throw new Error("blocked");
    },
  };
  assert.doesNotThrow(() => vm.runInNewContext(BRAND_REVEAL_SCRIPT, blocked));
});
