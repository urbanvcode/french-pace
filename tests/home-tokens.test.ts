// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

/**
 * Chunk 12.12: the home page is built only from the shared system. These files own no colour, no
 * px type size, no px radius, no gradient, no blur and no direct Lucide import, so changing the
 * tokens changes the home page and nothing is left behind.
 */
const folder = "src/components/dashboard";
const files = fs.readdirSync(folder).map(name => path.join(folder, name));

test("the home page's files hold no hard-coded visuals", () => {
  assert.ok(files.length >= 5);
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const name = path.basename(file);
    assert.doesNotMatch(source, /#[\da-f]{3,8}\b(?!\|)|\brgba?\(|\bhsla?\(|oklch\(/i, `${name}: colour literal`);
    assert.doesNotMatch(source, /font-size:\s*[\d.]+px/, `${name}: type size in px`);
    assert.doesNotMatch(source, /border-radius:\s*[\d.]+px/, `${name}: radius in px`);
    assert.doesNotMatch(source, /gradient\(/, `${name}: gradient`);
    assert.doesNotMatch(source, /backdrop-filter/i, `${name}: blur`);
    assert.doesNotMatch(source, /from\s+["']lucide-react["']/, `${name}: direct icon import`);
    assert.doesNotMatch(source, /<button[\s>]/, `${name}: raw button`);
    assert.doesNotMatch(source, /style=\{\{[^}]*(color|background)/, `${name}: inline colour`);
    assert.doesNotMatch(source, /className="[^"]*\b(?:button|home-panel|home-section-heading|home-text-link|home-plan-error)\b/, `${name}: legacy class`);
  }
});

test("the home page's type sizes come from the scale", () => {
  const css = fs.readFileSync(path.join(folder, "Dashboard.module.css"), "utf8");
  const sizes = [...css.matchAll(/font-size:\s*([^;]+);/g)].map(match => match[1].trim());
  assert.ok(sizes.length > 15);
  for (const size of sizes) assert.match(size, /^(?:var\(--type-\w+\)|clamp\(var\(--type-.*var\(--type-\w+\)\))$/, size);
});
