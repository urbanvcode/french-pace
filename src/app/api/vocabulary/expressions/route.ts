// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { cleanLexicalText } from "@/lib/french-expression-text";

// Read on every page that shows French text. Speed pass (11 Nov): only each saved word's lookup
// forms are read, by SQLite, not its whole details (14 MB on a learner's real data, about 200 ms).
export async function GET() {
  const entries = await db.$queryRaw<Array<{ french: string; forms: string | null }>>`
    SELECT french,
      CASE WHEN json_valid(detailsJson) THEN json_extract(detailsJson, '$.lookupForms') END AS forms
    FROM VocabularyItem WHERE saved = 1`;
  const expressions = new Set<string>();
  for (const entry of entries) {
    const forms = [entry.french];
    try {
      const lookupForms: unknown = entry.forms ? JSON.parse(entry.forms) : null;
      if (Array.isArray(lookupForms))
        forms.push(
          ...lookupForms.filter((value: unknown): value is string => typeof value === "string"),
        );
    } catch {}
    for (const form of forms) {
      const text = cleanLexicalText(form);
      if (/\s/.test(text)) expressions.add(text);
    }
  }
  return Response.json({ expressions: [...expressions] });
}
