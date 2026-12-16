// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import { card } from "../fixtures/vocabulary-card";
import { CARD_CONTENT_VERSION } from "../../src/lib/vocabulary-content-version";

test.skip(!process.env.FRENCHPREP_TEST_DATABASE_URL, "Requires isolated database.");
test("series and list refresh only their fixed members, including current cards", async ({ request }) => {
  const token = `collection-refresh-${Date.now()}`;
  const details = card(token);
  const root = await db.vocabularyItem.create({ data: {
    french: token, english: details.english, partOfSpeech: details.partOfSpeech,
    cefrLevel: details.cefrLevel, detailsJson: JSON.stringify(details),
    saved: true, notes: "Personal note", favorite: true, repetitions: 7,
  } });
  const other = await db.vocabularyItem.create({ data: {
    french: `${token}-other`, english: "other", cefrLevel: "B1", saved: true,
  } });
  await db.$executeRaw`UPDATE VocabularyItem SET cardContentVersion=${CARD_CONTENT_VERSION} WHERE id=${root.id}`;
  const series = await db.dailyWordSet.create({ data: {
    dateKey: token, cefrLevel: "B1", theme: token, wordIdsJson: JSON.stringify([root.id, root.id]),
  } });
  const list = await db.vocabularyList.create({ data: {
    name: token, words: { create: [{ wordId: root.id }] },
  } });
  const jobIds: string[] = [];
  try {
    for (const scope of [{ seriesId: series.id }, { listId: list.id }]) {
      const created = await request.post("/api/vocabulary/updates", { data: { action: "create", provider: "manual", ...scope } });
      expect(created.ok(), await created.text()).toBe(true);
      let job = await created.json();
      jobIds.push(job.jobId);
      expect(job.total).toBe(1);
      const prompted = await request.post("/api/vocabulary/updates", { data: { action: "advance", jobId: job.jobId, provider: "manual" } });
      job = await prompted.json();
      expect(job.prompt).toContain(token);
      const changed = { ...details, definitionFrench: "Une définition renouvelée pour cette collection." };
      const applied = await request.post("/api/vocabulary/updates", { data: {
        action: "advance", jobId: job.jobId, provider: "manual", response: JSON.stringify(changed),
      } });
      expect(applied.ok(), await applied.text()).toBe(true);
      job = await applied.json();
      expect(job.ready).toBe(true);
      expect(job.completed).toBe(1);
      const kept = await db.vocabularyItem.findUniqueOrThrow({ where: { id: root.id } });
      expect(kept).toMatchObject({ french: token, notes: "Personal note", favorite: true, repetitions: 7 });
      expect(kept.definitionFrench).toBe(changed.definitionFrench);
      expect((await db.vocabularyItem.findUniqueOrThrow({ where: { id: other.id } })).detailsJson).toBeNull();
    }
    expect(await db.vocabularyListWord.count({ where: { listId: list.id } })).toBe(1);
  } finally {
    await db.practiceSession.deleteMany({ where: { id: { in: jobIds } } });
    await db.dailyWordSet.delete({ where: { id: series.id } });
    await db.vocabularyList.delete({ where: { id: list.id } });
    await db.vocabularyItem.deleteMany({ where: { id: { in: [root.id, other.id] } } });
  }
});
