// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Writes TERMS.md and PRIVACY.md from src/lib/legal-content.ts, so GitHub and the app say the same.
// usage: node scripts/legal-docs.mjs   (npm run legal:docs)
import { writeFileSync } from "node:fs";
import { legalDocs, legalMarkdown } from "../src/lib/legal-content.ts";

for (const doc of legalDocs) {
  writeFileSync(doc.file, legalMarkdown(doc));
  console.log(`${doc.file} written`);
}
