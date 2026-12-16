// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";

test("activity series require their exact words and reuse saved cards without duplicates", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-series-test-"));
  const schema = path.join(dir, "schema.prisma");
  const url = `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "isolated.db"), "");
  writeFileSync(
    schema,
    readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url),
  );
  execFileSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "db",
      "push",
      "--schema",
      schema,
      "--skip-generate",
    ],
    { stdio: "pipe" },
  );
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const { createCardJob, advanceCardJob } =
    await import("../src/lib/vocabulary-jobs");
  const { saveDailyWords, wordDetailsSchema } = await import("../src/lib/vocabulary");
  const { POST } = await import("../src/app/api/vocabulary/daily/route");
  const { card } = await import("./fixtures/vocabulary-card");
  try {
    const savedCard = card("un billet");
    const existing = await db.vocabularyItem.create({
      data: {
        french: savedCard.french,
        english: savedCard.english,
        detailsJson: JSON.stringify(savedCard),
        normalizedKey: "billet",
        saved: true,
      },
    });
    const job = await createCardJob("series", "gemini", [], {
      count: 2,
      theme: "Culture",
      requiredWords: ["le billet", "découvrir"],
    });
    const requests: string[] = [];
    const generate = async (_provider: unknown, prompt: string) => {
      requests.push(prompt);
      return JSON.stringify(card("découvrir", "verbe"));
    };
    let result = await advanceCardJob(job.id, "gemini", undefined, generate);
    assert.equal(
      requests.length,
      0,
      "existing card must be reused without an AI call",
    );
    assert.equal(result.words?.[0]?.french, "un billet");
    for (let step = 0; !result.ready && step < 8; step++)
      result = await advanceCardJob(job.id, "gemini", undefined, generate);
    assert.equal(result.ready, true);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].includes("découvrir"));
    const set = await saveDailyWords(
      "2099-10-20",
      "Rappel espacé · Culture et loisirs : un trajet, les émissions",
      2,
      { words: result.words },
      true,
    );
    assert.ok(JSON.parse(set.wordIdsJson).includes(existing.id));
    const stored = await db.vocabularyItem.findMany({ where: { id: { in: JSON.parse(set.wordIdsJson) } } });
    for (const word of stored) {
      const parsed = wordDetailsSchema.parse(JSON.parse(word.detailsJson!));
      assert.ok(parsed.tags.every((tag) => tag.length <= 50), "a full activity title must not be appended as a new topic tag");
    }
    assert.equal(await db.vocabularyItem.count(), 2);
    const unrelated = await db.vocabularyItem.create({ data: { french: "un vélo", english: "bicycle" } });
    await db.dailyWordSet.create({ data: { dateKey: "2099-10-23", cefrLevel: "B1", theme: "Culture", wordIdsJson: JSON.stringify([unrelated.id]) } });
    const { activityResources } = await import("../src/lib/server/scheduled-activities");
    const resources = await activityResources("test-activity", { id: "culture", skill: "vocabulary", title: "Culture", minutes: 20, focusItems: ["le billet", "découvrir"] });
    assert.equal(resources.candidates.length, 1, "exclude unrelated series even when their theme matches");
    assert.ok(resources.candidates.every((candidate) => candidate.words.some((word) => word === "un billet")));
    const another = await saveDailyWords(
      "2099-10-21",
      "Culture",
      2,
      { words: result.words },
      true,
    );
    assert.deepEqual(
      JSON.parse(another.wordIdsJson),
      JSON.parse(set.wordIdsJson),
    );
    assert.equal(await db.vocabularyItem.count(), 3);
    const charge = { ...card("la charge"), plural: "les charges" };
    const pluralSave = await POST(
      new Request("http://localhost/api/vocabulary/daily", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          dateKey: "2099-10-24",
          count: 1,
          theme: "Logement",
          requiredWords: ["les charges"],
          words: { words: [charge] },
        }),
      }),
    );
    assert.equal(pluralSave.status, 200, JSON.stringify(await pluralSave.clone().json()));
    const chargeSet = await db.dailyWordSet.findUniqueOrThrow({ where: { id: (await pluralSave.json()).id } });
    const chargeItem = await db.vocabularyItem.findUniqueOrThrow({ where: { id: JSON.parse(chargeSet.wordIdsJson)[0] } });
    assert.equal(chargeItem.french, "la charge");
    const invalid = await POST(
      new Request("http://localhost/api/vocabulary/daily", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          dateKey: "2099-10-22",
          count: 1,
          theme: "Culture",
          requiredWords: ["réserver"],
          words: { words: [savedCard] },
        }),
      }),
    );
    assert.equal(invalid.status, 400);
    assert.match((await invalid.json()).error, /manquants/);
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
    rmSync(dir, { recursive: true, force: true });
  }
});
