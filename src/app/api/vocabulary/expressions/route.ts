import { db } from "@/lib/db";
import { cleanLexicalText } from "@/lib/french-expression-text";

export async function GET() {
  const entries = await db.vocabularyItem.findMany({
    where: { saved: true },
    select: { french: true, detailsJson: true },
  });
  const expressions = new Set<string>();
  for (const entry of entries) {
    const forms = [entry.french];
    try {
      const details = JSON.parse(entry.detailsJson || "null");
      if (Array.isArray(details?.lookupForms))
        forms.push(
          ...details.lookupForms.filter(
            (value: unknown) => typeof value === "string",
          ),
        );
    } catch {}
    for (const form of forms) {
      const text = cleanLexicalText(form);
      if (/\s/.test(text)) expressions.add(text);
    }
  }
  return Response.json({ expressions: [...expressions] });
}
