// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { legalDocs, legalMarkdown } from "../src/lib/legal-content";

/** GitHub's TERMS.md and PRIVACY.md say exactly what the app's two pages say. */
test("TERMS.md and PRIVACY.md are written from the app's text (npm run legal:docs)", () => {
  for (const doc of legalDocs) {
    const onDisk = fs.readFileSync(doc.file, "utf8").replace(/\r\n/g, "\n");
    assert.equal(onDisk, legalMarkdown(doc), `${doc.file} is stale: run npm run legal:docs`);
  }
});

test("every legal paragraph has both languages", () => {
  for (const doc of legalDocs) {
    for (const section of doc.sections) {
      for (const text of [section.title, ...section.body, ...(section.list ?? [])]) {
        assert.ok(text.fr.trim() && text.en.trim(), `${doc.slug}/${section.id} misses a language`);
      }
    }
  }
});
