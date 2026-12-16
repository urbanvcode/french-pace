// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Replays every saved Studio lesson draft through the current validation
 * (read-only on prisma/dev.db) to see which AI slips would still fail.
 * Run: node --import tsx scripts/replay-studio-drafts.ts */
import { DatabaseSync } from "node:sqlite";
import { parseGeneratedJson } from "../src/lib/ai/validated-json";
import { alignStudioConcepts, studioAuthorResponse, studioTeachingSchema, validateStudioGenerated, finalizeStudioLesson } from "../src/lib/grammar-lab/studio-generation";
(async () => {
  const db = new DatabaseSync("prisma/dev.db", { readOnly: true });
  const rows = db.prepare("select id, metaJson from PracticeSession where kind='ai_queue_checkpoint' and metaJson like '%workedExamples%' and metaJson like '%introduction%'").all() as any[];
  const tally: Record<string, number> = {};
  for (const row of rows) {
    let verdict: string;
    try {
      const output = JSON.parse(row.metaJson).output;
      const raw: any = parseGeneratedJson(output);
      if (!raw.introduction || !raw.concepts) verdict = "partial repair (skipped)";
      else {
        const parsed = studioTeachingSchema.parse(alignStudioConcepts(studioAuthorResponse(raw), raw.concepts));
        await finalizeStudioLesson(validateStudioGenerated(parsed));
        verdict = "PASS";
      }
    } catch (e) {
      const m = (e as Error).message;
      let detail = m;
      try { detail = JSON.parse(m).slice(0, 3).map((i: any) => i.path.join(".") + ": " + i.message).join(" | "); } catch {}
      verdict = "FAIL " + detail.slice(0, 220);
    }
    tally[verdict] = (tally[verdict] || 0) + 1;
  }
  console.log("drafts", rows.length);
  for (const [k, v] of Object.entries(tally).sort((a, b) => b[1] - a[1])) console.log(v, k);
})();
