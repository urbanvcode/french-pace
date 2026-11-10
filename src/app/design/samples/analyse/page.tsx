import { db } from "@/lib/db";
import AnalyseSample, { type SampleParagraph } from "./AnalyseSample";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 12.17 sample (to remove once the user picks): two directions for a rethought Analyse de texte,
 * on a saved analysis read from the database. Nothing is generated. Not the app.
 */
export default async function AnalyseSamplePage() {
  const analysis = await db.textAnalysis.findFirst({
    where: { status: "complete" },
    orderBy: { createdAt: "desc" },
    include: { chunks: { orderBy: { position: "asc" } } },
  });
  const paragraphs: SampleParagraph[] = [];
  for (const chunk of analysis?.chunks || []) {
    if (chunk.kind !== "passage" || !chunk.resultJson) continue;
    const source = JSON.parse(chunk.sourceJson) as { id: string; text: string }[];
    const result = JSON.parse(chunk.resultJson) as { sentences: SampleParagraph["sentence"][] };
    result.sentences.forEach((sentence, index) =>
      paragraphs.push({ text: source[index]?.text || "", sentence }),
    );
  }
  return <AnalyseSample title={analysis?.title || "Analyse"} paragraphs={paragraphs} />;
}
