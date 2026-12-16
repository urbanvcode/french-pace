// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { demoLesson } from "../src/lib/grammar-lab/fixtures";
import {
  filterLabTopics,
  topicTags,
  categoryForFamilies,
} from "../src/lib/grammar-lab/catalogue";
import { GRAMMAR_TOPICS } from "../src/lib/grammar-topics";

test("catalogue combines category, level and accent-tolerant search without inventing pronoun tags", () => {
  const list = filterLabTopics("passe", "temps", "all", "level");
  assert.ok(list.length > 0);
  assert.ok(list.every((t) => t.category === "temps"));
  const a1 = filterLabTopics("", "all", "A1", "az");
  assert.ok(a1.length);
  assert.ok(a1.every((t) => t.level === "A1"));
  assert.deepEqual(
    [...a1].sort((a, b) => a.title.localeCompare(b.title, "fr")),
    a1,
  );
  assert.ok(
    !topicTags(
      GRAMMAR_TOPICS.find((t) => t.id === "articles-definis-indefinis") ||
        GRAMMAR_TOPICS.find((t) => t.type === "agreement")!,
    ).includes("EN"),
  );
  assert.ok(
    !topicTags(
      GRAMMAR_TOPICS.find((t) => t.title.startsWith("Il y a"))!,
    ).includes("Y"),
  );
  assert.equal(categoryForFamilies(["pronoun", "tense"]), "pronoms");
});
test("history pages metadata on the server, combines filters and safely deletes only the current lab revision", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "frenchprep-lab-history-"));
  process.env.FRENCHPREP_TEST_DATABASE_URL = `file:${path.join(dir, "test.db").replaceAll("\\", "/")}`;
  const { db } = await import("../src/lib/db");
  try {
    const sql = await readFile(
      path.join(
        process.cwd(),
        "prisma/migrations/20261216000000_baseline/migration.sql",
      ),
      "utf8",
    );
    for (const statement of sql
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean))
      await db.$executeRawUnsafe(statement);
    for (let i = 0; i < 18; i++) {
      const lesson = structuredClone(
        demoLesson(i % 2 ? "demo-y-en" : "demo-past-contrast")!.lesson,
      );
      const id = `history-${String(i).padStart(2, "0")}`,
        revisionId = `${id}-v1`,
        level = i % 3 === 0 ? "A2" : "B1";
      lesson.plan.level = level;
      await db.grammarLabLesson.create({
        data: {
          id,
          title: `Historique ${String(i).padStart(2, "0")}`,
          topic: lesson.plan.topic,
          level,
          activeRevisionId: revisionId,
          revisions: {
            create: {
              id: revisionId,
              number: 1,
              contentJson: JSON.stringify(lesson),
              metadataJson: JSON.stringify({ provider: "test" }),
            },
          },
        },
      });
    }
    const { materializeLabDemo } = await import("../src/lib/grammar-lab/store");
    await materializeLabDemo("demo-y-en");
    const { readLabHistory } = await import("../src/lib/grammar-lab/history");
    const first = await readLabHistory({ sort: "az" });
    assert.equal(first.total, 18);
    assert.equal(first.items.length, 8);
    assert.equal(first.pageCount, 3);
    assert.ok(
      first.items.every((i) => !("lesson" in i) && !("contentJson" in i)),
    );
    const second = await readLabHistory({ sort: "az", page: 2 });
    assert.equal(second.items.length, 8);
    assert.ok(
      second.items.every((i) => !first.items.some((f) => f.id === i.id)),
    );
    const last = await readLabHistory({ page: 999 });
    assert.equal(last.page, 3);
    assert.equal(last.items.length, 2);
    const filtered = await readLabHistory({
      category: "pronoms",
      level: "A2",
      tag: "Y",
    });
    assert.equal(filtered.total, 3);
    assert.ok(
      filtered.items.every((i) => i.level === "A2" && i.category === "pronoms"),
    );
    assert.equal((await readLabHistory({ q: "' OR 1=1 --" })).total, 0);
    const { DELETE } = await import("../src/app/api/grammar-lab/[id]/route");
    const req = (revisionId: string) =>
      new Request("http://localhost/api/grammar-lab/history-00", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ revisionId }),
      });
    assert.equal(
      (
        await DELETE(req("history-01-v1"), {
          params: Promise.resolve({ id: "history-00" }),
        })
      ).status,
      409,
    );
    await db.grammarLabSession.create({
      data: { revisionId: "history-00-v1", mode: "guided" },
    });
    assert.equal(
      (
        await DELETE(req("history-00-v1"), {
          params: Promise.resolve({ id: "history-00" }),
        })
      ).status,
      200,
    );
    assert.equal(await db.grammarLabSession.count(), 0);
    assert.equal(
      await db.grammarLabRevision.count({ where: { lessonId: "history-00" } }),
      0,
    );
    assert.equal(await db.grammarLabLesson.count(), 18);
    assert.equal(
      (
        await DELETE(req("demo-y-en-v1"), {
          params: Promise.resolve({ id: "demo-y-en" }),
        })
      ).status,
      400,
    );
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
    await rm(dir, { recursive: true, force: true });
  }
});

test("a Studio lesson's own category, concepts and families give its family before its title does (12.11)", async () => {
  const { lessonCategory } = await import("../src/lib/grammar-lab/history");
  // The plan's families lead.
  assert.equal(lessonCategory(["pronoun"], "Temps", [], "Le passé composé"), "pronoms");
  // A Studio lesson names its category, in either case or as the short title.
  assert.equal(lessonCategory([], "Pronoms", [], "Y et EN"), "pronoms");
  assert.equal(lessonCategory([], "temps", [], "Passé composé ou imparfait ?"), "temps");
  // Else its concepts' families, else what its title says; never « Phrases » by default alone.
  assert.equal(lessonCategory([], null, ["agreement"], "Une leçon"), "accords");
  assert.equal(lessonCategory([], "", [], "Introduction au subjonctif présent"), "modes");
});
