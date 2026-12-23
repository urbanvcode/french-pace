// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

/** The user, 23 Dec 2026: a word is lit with a colour or underlined, never both at once. */
test("a highlighted word has a colour or an underline, never the two together", () => {
  const found: string[] = [];
  const walk = (folder: string) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name).replaceAll("\\", "/");
      // The older samples are not the app.
      if (entry.isDirectory()) { if (full !== "src/app/design") walk(full); }
      else if (full.endsWith(".css"))
        for (const [, selector, body] of fs.readFileSync(full, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
          const word = /mark\b|highlight|phrase|connector|\.word\b|\.error\b|\bins\b|\bdel\b/i.test(selector);
          const lit = /background(?:-color)?:(?!\s*(?:none|transparent|inherit|unset))/.test(body);
          const lined = /text-decoration:\s*underline|box-shadow:\s*inset 0 -\d/.test(body) || /border-bottom:(?!\s*(?:0|none))/.test(body);
          if (word && lit && lined && !/display:\s*(?:grid|flex)/.test(body)) found.push(`${full}: ${selector.trim()}`);
        }
    }
  };
  walk("src");
  assert.deepEqual(found, []);
});
