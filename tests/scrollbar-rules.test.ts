// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";

// The app has one scrollbar (src/styles/scrollbars.css, tokens --scrollbar-* in tokens.css). No other
// stylesheet may colour, thin or draw a scrollbar: Chromium ignores ::-webkit-scrollbar on any
// scroller that sets scrollbar-width or scrollbar-color, so one stray rule brings the old bar back.
// Hiding a bar is allowed: `scrollbar-width: none`, and a ::-webkit-scrollbar that only says display: none.
const SHARED = path.join("src", "styles", "scrollbars.css");
const files: string[] = [];
(function walk(dir: string) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (file.endsWith(".css") && file !== SHARED) files.push(file);
  }
})("src");

/** What a stylesheet does to scrollbars beyond hiding them. */
export function strayScrollbarRules(source: string) {
  const found: string[] = [];
  postcss.parse(source).walkRules((rule) => {
    if (/::-webkit-scrollbar/.test(rule.selector)) {
      const hides =
        rule.selector.trim().endsWith("::-webkit-scrollbar") &&
        rule.nodes.length === 1 &&
        rule.nodes[0].type === "decl" &&
        rule.nodes[0].prop === "display" &&
        rule.nodes[0].value === "none";
      if (!hides) found.push(`${rule.selector} { ... }`);
    }
    rule.walkDecls((decl) => {
      if (decl.prop === "scrollbar-color") found.push(`${rule.selector} { scrollbar-color }`);
      if (decl.prop === "scrollbar-width" && decl.value.trim() !== "none") found.push(`${rule.selector} { scrollbar-width: ${decl.value} }`);
    });
  });
  return found;
}

test("no stylesheet but scrollbars.css colours, thins or draws a scrollbar", () => {
  const stray = files.flatMap((file) => strayScrollbarRules(fs.readFileSync(file, "utf8")).map((rule) => `${file}: ${rule}`));
  assert.deepEqual(stray, []);
});

test("the rule finds what it should: a thin bar, a colour, a drawn thumb, but not a hidden rail", () => {
  assert.equal(strayScrollbarRules(".a { scrollbar-width: thin; }").length, 1);
  assert.equal(strayScrollbarRules(".a { scrollbar-color: red transparent; }").length, 1);
  assert.equal(strayScrollbarRules(".a::-webkit-scrollbar-thumb { background: red; }").length, 1);
  assert.equal(strayScrollbarRules(".a::-webkit-scrollbar { width: 5px; }").length, 1);
  assert.deepEqual(strayScrollbarRules(".a { scrollbar-width: none; } .a::-webkit-scrollbar { display: none; }"), []);
});

test("the shared stylesheet uses the tokens, with the standard pair only where ::-webkit-scrollbar is missing", () => {
  // Git may check this file out with CRLF on Windows, and the block match below looks for line ends.
  const source = fs.readFileSync(SHARED, "utf8").replace(/\r\n/g, "\n");
  for (const token of ["--scrollbar-size", "--scrollbar-inset", "--scrollbar-track", "--scrollbar-thumb", "--scrollbar-thumb-hover"])
    assert.ok(source.includes(`var(${token})`), token);
  assert.ok(!/#[\da-f]{3,8}\b|rgba?\(|hsla?\(/i.test(source.replace(/\/\*[\s\S]*?\*\//g, "")), "no colour literal");
  const tokens = fs.readFileSync(path.join("src", "styles", "tokens.css"), "utf8");
  const dark = tokens.slice(tokens.indexOf('html[data-theme="dark"]'));
  for (const token of ["--scrollbar-thumb:", "--scrollbar-thumb-hover:"]) {
    assert.ok(tokens.includes(token), `${token} in light`);
    assert.ok(dark.includes(token), `${token} in dark`);
  }
  // The standard pair sits only inside `@supports not selector(::-webkit-scrollbar)`.
  const outside = source.replace(/@supports not selector\(::-webkit-scrollbar\)\s*\{[\s\S]*?\n\}\n/, "");
  assert.ok(!/scrollbar-(width|color)\s*:/.test(outside.replace(/\/\*[\s\S]*?\*\//g, "")));
});
