// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const testPath = path.join(
  mkdtempSync(path.join(tmpdir(), "frenchprep-rfi-")),
  "test.db",
);
process.env.FRENCHPREP_TEST_DATABASE_URL = `file:${testPath.replaceAll("\\", "/")}`;
const source = new DatabaseSync(process.env.FRENCHPREP_TEST_TEMPLATE_DATABASE!, {
  readOnly: true,
});
const target = new DatabaseSync(testPath);
for (const row of source
  .prepare(
    "SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END",
  )
  .all() as Array<{ sql: string }>) {
  target.exec(row.sql);
}
source.close();
target.close();

test("RFI import saves transcript and audio without passing publisher media fields to Prisma", async () => {
  const { POST } = await import("../src/app/api/ingest/route");
  const { db } = await import("../src/lib/db");
  const originalFetch = globalThis.fetch;
  const url =
    "https://francaisfacile.rfi.fr/fr/podcasts/journal-en-fran%C3%A7ais-facile/20261021-le-journal";
  globalThis.fetch = async (input) => {
    assert.equal(String(input), url);
    return new Response(
      `
      <h1>Le journal en français facile</h1>
      <meta property="og:image" content="https://francaisfacile.rfi.fr/image.jpg">
      <div class="m-transcription__content"><p>Bonjour, voici le journal.</p><p>À Paris, il est dix-huit heures.</p></div>
      <script type="application/ld+json">{"audio":{"contentUrl":"https://aod-fle.akamaized.net/journal.mp3"}}</script>
    `,
      { headers: { "Content-Type": "text/html" } },
    );
  };
  try {
    const response = await POST(
      new Request("http://localhost/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "rfi",
          url,
          level: "B1",
          skill: "listening",
          exam: "tcf",
        }),
      }),
    );
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    const lesson = await db.lesson.findUniqueOrThrow({
      where: { id: body.id },
      include: { sentences: { orderBy: { orderIndex: "asc" } } },
    });
    assert.equal(lesson.title, "Le journal en français facile");
    assert.equal(lesson.sourceUrl, url);
    assert.equal(lesson.sourceType, "rfi");
    assert.equal(lesson.audioUrl, "https://aod-fle.akamaized.net/journal.mp3");
    assert.equal(lesson.primarySkill, "listening");
    assert.equal(lesson.cefrLevel, "B1");
    assert.deepEqual(JSON.parse(lesson.tagsJson), [
      "TCF Canada",
      "Compréhension orale",
    ]);
    assert.deepEqual(
      lesson.sentences.map((sentence) => sentence.frenchText),
      ["Bonjour, voici le journal.", "À Paris, il est dix-huit heures."],
    );
    assert.equal(
      lesson.rawText,
      lesson.sentences.map((sentence) => sentence.frenchText).join("\n\n"),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

after(async () => {
  const { db } = await import("../src/lib/db");
  await db.$disconnect();
});
