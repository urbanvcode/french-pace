// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET() {
  const cards = await db.vocabularyItem.findMany({
    where: { saved: true },
    orderBy: { createdAt: "asc" },
  });
  const escape = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const csv = [
    "#separator:Comma",
    "#html:false",
    "#columns:French,English,Context,Notes,Tags",
    ...cards.map((c) =>
      [
        c.french,
        c.english,
        c.contextSentence || "",
        c.notes || "",
        `FrenchPrep TCF_Canada TEF_Canada CEFR_${c.cefrLevel}${c.partOfSpeech === "connecteur" ? " Connecteurs" : ""}`,
      ]
        .map(escape)
        .join(","),
    ),
  ].join("\r\n");
  return new Response("\uFEFF" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="frenchprep-anki.csv"',
    },
  });
}
