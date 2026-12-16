// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../src/lib/db";
import { sampleTitle, sampleText, sampleAnalysis } from "../src/lib/sample";
import { saveAnalysis } from "../src/lib/lessons";
async function seed() {
  const existing = await db.lesson.findUnique({ where: { id: "sample-city" } });
  if (!existing) {
    await db.lesson.create({
      data: {
        id: "sample-city",
        title: sampleTitle,
        rawText: sampleText,
        sourceType: "text",
        cefrLevel: "B1",
      },
    });
    await saveAnalysis("sample-city", sampleAnalysis);
  }
  console.log(
    "Original practice lesson is ready. New activities are generated inside the app.",
  );
}
seed()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
