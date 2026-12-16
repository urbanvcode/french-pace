// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { vocabularySeriesSummaries } from "../src/lib/server/vocabulary-series";
import { PATCH } from "../src/app/api/vocabulary/daily/route";

test(
  "series have distinct content names and renaming preserves topic matching and word search",
  { skip: !process.env.FRENCHPREP_TEST_DATABASE_URL },
  async () => {
    const words = await Promise.all(
      ["emprunter", "circuler", "une piste cyclable"].map((french, i) =>
        db.vocabularyItem.create({
          data: {
            french,
            english: ["borrow", "travel", "cycle lane"][i],
            cefrLevel: "B1",
          },
        }),
      ),
    );
    const first = await db.dailyWordSet.create({
      data: {
        dateKey: "2099-01-01",
        cefrLevel: "B1",
        theme: "Mobilité et environnement",
        wordIdsJson: JSON.stringify(words.slice(0, 2).map((word) => word.id)),
      },
    });
    const second = await db.dailyWordSet.create({
      data: {
        dateKey: "2099-01-02",
        cefrLevel: "B1",
        theme: first.theme,
        wordIdsJson: JSON.stringify([words[2].id]),
      },
    });
    try {
      const before = await vocabularySeriesSummaries();
      assert.notEqual(before[0].title, before[1].title);
      assert.ok(
        before
          .find((row) => row.id === first.id)
          ?.searchText.includes("borrow"),
      );
      const response = await PATCH(
        new Request("http://localhost/api/vocabulary/daily", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: first.id,
            title: "Mes verbes de déplacement",
          }),
        }),
      );
      assert.equal(response.status, 200);
      const after = (await vocabularySeriesSummaries()).find(
        (row) => row.id === first.id,
      )!;
      assert.equal(after.title, "Mes verbes de déplacement");
      assert.equal(after.theme, "Mobilité et environnement");
      assert.equal(after.wordCount, 2);
      assert.ok(after.searchText.includes("emprunter"));
      assert.ok(after.searchText.includes("deplacement"));
    } finally {
      await db.dailyWordSet.deleteMany({
        where: { id: { in: [first.id, second.id] } },
      });
      await db.vocabularyItem.deleteMany({
        where: { id: { in: words.map((word) => word.id) } },
      });
      await db.$disconnect();
    }
  },
);
