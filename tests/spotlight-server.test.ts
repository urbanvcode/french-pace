// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";

test("search indexes real saved metadata, resolves inflections and offers missing grammar without generating", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-search-"));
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
  const { searchEverywhere } = await import("../src/lib/server/spotlight");
  try {
    await db.vocabularyItem.create({
      data: {
        id: "saved",
        french: "prévoir",
        english: "to foresee",
        normalizedKey: "prevoir",
        saved: true,
      },
    });
    await db.vocabularyItem.create({
      data: {
        id: "preview",
        french: "imprimeur",
        english: "printer",
        normalizedKey: "imprimeur",
        saved: false,
      },
    });
    await db.grammarLesson.create({
      data: {
        id: "grammar",
        concept: "Le passé composé",
        titleFrench: "Le passé composé",
        level: "A2",
        summaryFrench: "Raconter un voyage",
        lessonJson: "{}",
      },
    });
    await db.lesson.create({
      data: {
        id: "lesson",
        title: "Voyage au Québec",
        sourceType: "text",
        rawText: "Texte privé qui ne doit pas sortir dans les résultats.",
      },
    });
    await db.vocabularyList.create({ data: { id: "list", name: "Voyage" } });
    await db.vocabularyPack.create({
      data: {
        id: "pack",
        title: "Voyage",
        cefrLevel: "A2",
        focus: "theme",
        wordIdsJson: "[]",
      },
    });
    await db.dailyWordSet.create({
      data: {
        id: "daily",
        dateKey: "2026-10-25",
        theme: "Voyage",
        cefrLevel: "B1",
        wordIdsJson: "[]",
      },
    });
    await db.dailyConversation.create({
      data: {
        id: "conversation",
        seriesKey: "voyage",
        topic: "Voyage",
        category: "voyage",
        level: "B1",
        titleFrench: "Un voyage à Montréal",
        settingFrench: "À la gare",
        objectiveFrench: "Voyager",
        conversationJson: "{}",
      },
    });
    await db.newsStory.create({
      data: {
        id: "news",
        sourceKey: "test",
        sourceName: "Journal",
        sourceUrl: "https://example.com/travel",
        title: "Voyage en train",
      },
    });
    await db.studySchedule.create({
      data: {
        id: "plan",
        title: "Programme",
        track: "learning",
        currentLevel: "A2",
        targetLevel: "B1",
        planMode: "pace",
        hoursPerDay: 1,
        startDate: "2026-10-25",
        endDate: "2026-11-25",
        profileJson: "{}",
        summaryJson: "{}",
        days: {
          create: {
            dateKey: "2026-10-25",
            weekNumber: 1,
            dayLabel: "Lundi",
            totalMinutes: 15,
            activitiesJson: JSON.stringify([
              {
                id: "travel",
                title: "Voyage : les pronoms",
                minutes: 15,
                skill: "grammar",
              },
            ]),
          },
        },
      },
    });
    await db.writingPrompt.create({
      data: {
        id: "writing",
        title: "Raconter un voyage",
        instructions: "Votre séjour",
        promptType: "tcf_task1",
        generated: true,
      },
    });
    await db.speakingPrompt.create({
      data: {
        id: "speaking",
        title: "Décrire un voyage",
        scenario: "Votre séjour",
        promptType: "tcf_task2",
        generated: true,
      },
    });
    const oral = await searchEverywhere("voyage", "lesson", "speaking");
    assert.equal(oral.results.length, 1);
    assert.equal(oral.results[0].skill, "speaking");
    assert.equal(
      oral.results[0].href,
      "/speaking?mode=lesson&promptId=speaking",
    );
    assert.equal(
      (await searchEverywhere("voyage", "lesson", "writing")).results[0].href,
      "/writing?prompt=writing",
    );
    assert.equal(
      (await searchEverywhere("voyage", "activity", "listening")).results
        .length,
      0,
    );
    const inflection = await searchEverywhere("prévues", "word");
    assert.equal(inflection.results[0].wordId, "saved");
    assert.equal(inflection.results[0].href, undefined);
    assert.ok(!inflection.suggestions.some((item) => item.create === "word"));
    const preview = await searchEverywhere("imprimeur", "word");
    assert.equal(preview.results.length, 0);
    assert.equal(preview.suggestions[0].create, "word");
    const travel = await searchEverywhere("voyage");
    for (const kind of [
      "grammar",
      "lesson",
      "list",
      "series",
      "conversation",
      "news",
      "activity",
    ])
      assert.ok(
        travel.results.some((item) => item.kind === kind),
        `Missing ${kind}`,
      );
    assert.ok(
      travel.results.some(
        (item) =>
          item.href ===
          "/flashcards?tab=activities&schedule=plan&activity=travel",
      ),
    );
    assert.ok(!JSON.stringify(travel).includes("Texte privé"));
    const saved = await searchEverywhere("grammaire: passé composé");
    assert.equal(saved.results[0].id, "grammar:grammar");
    assert.ok(
      !saved.suggestions.some(
        (item) => item.create === "grammar" && item.id === "create:grammar",
      ),
    );
    const missing = await searchEverywhere("grammaire: subjonctif");
    assert.ok(missing.suggestions.some((item) => item.id.startsWith("topic:")));
    assert.equal(await db.grammarLesson.count(), 1);
    assert.equal(await db.practiceSession.count(), 0);
    // A new save is immediately discoverable, without a stale global cache.
    await db.vocabularyItem.create({
      data: {
        french: "imprimeur",
        english: "printer",
        normalizedKey: "new-printer",
        saved: true,
      },
    });
    assert.equal(
      (await searchEverywhere("printer", "word")).results[0].title,
      "imprimeur",
    );
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
    rmSync(dir, { recursive: true, force: true });
  }
});
