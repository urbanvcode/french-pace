// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { GET } from "../src/app/api/text-workspace/history/route";
import { GET as openWriting } from "../src/app/api/writing/free/[id]/route";

const result = {
  estimatedCefr: "B1",
  estimatedNclc: 5,
  scoreGrammar: 75,
  scoreVocabulary: 80,
  scoreCoherence: 85,
  taskAchievement: "Le récit est clair.",
  summary: "Une progression claire.",
  connectorAudit: "Les idées sont bien liées.",
  nextSteps: ["Variez les temps du récit."],
  rewrite: "Je raconte une promenade au musée.",
  levelEvidence: "Le texte permet une première estimation.",
  corrections: [],
};
const date = (i: number) => new Date(Date.UTC(2026, 9, 15, 12, i));
const load = async (query = "") => {
  const response = await GET(
    new Request(`http://localhost/api/text-workspace/history?${query}`),
  );
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
};
before(async () => {
  await db.writingPrompt.createMany({
    data: [
      {
        id: "free",
        promptType: "free-writing",
        title: "Libre",
        instructions: "Écrivez librement.",
      },
      {
        id: "guided",
        promptType: "tcf_task1",
        title: "Guidé",
        instructions: "Rédigez une lettre.",
      },
    ],
  });
  const scores = {
    wordCount: 8,
    estimatedCefr: "B1",
    estimatedNclc: 5,
    scoreGrammar: 75,
    scoreVocabulary: 80,
    scoreCoherence: 85,
    feedbackJson: JSON.stringify(result),
  };
  await db.writingSubmission.createMany({
    data: [
      ...Array.from({ length: 35 }, (_, i) => ({
        ...scores,
        id: `free-${i}`,
        promptId: "free",
        userText: `Texte ${i} : une promenade au musée.`,
        submittedAt: date(i),
      })),
      {
        ...scores,
        id: "guided-one",
        promptId: "guided",
        userText: "Lettre qui doit rester hors de cet historique.",
        submittedAt: date(90),
      },
    ],
  });
  await db.textAnalysis.createMany({
    data: Array.from({ length: 12 }, (_, i) => ({
      id: `reading-${i}`,
      requestId: `history-${i}`,
      title: `Lecture ${i}`,
      source: `Un passage sur le cinéma ${i}.`,
      status: i === 0 ? "paused" : "complete",
      provider: "manual",
      createdAt: date(i * 3 + 1),
    })),
  });
});
after(async () => {
  await db.$disconnect();
});

test("combined history orders and paginates readings and free writing together", async () => {
  const first = await load();
  const second = await load("page=2");
  const third = await load("page=3");
  assert.equal(first.total, 47);
  assert.equal(first.items.length, 20);
  assert.equal(second.items.length, 20);
  assert.equal(third.items.length, 7);
  const all = [...first.items, ...second.items, ...third.items];
  assert.equal(new Set(all.map((row) => `${row.mode}:${row.id}`)).size, 47);
  assert.ok(all.some((row) => row.mode === "reading"));
  assert.ok(all.some((row) => row.mode === "writing"));
  assert.ok(all.every((row, i) => !i || row.date <= all[i - 1].date));
  assert.ok(
    all.every(
      (row) => !row.source && !row.feedbackJson && row.id !== "guided-one",
    ),
  );
  assert.equal(all.at(-1).id, "free-0");
});

test("history filters before pagination and searches titles and source texts safely", async () => {
  const writing = await load("mode=writing&page=2");
  assert.equal(writing.total, 35);
  assert.equal(writing.items.length, 15);
  assert.ok(
    writing.items.every((row: { mode: string }) => row.mode === "writing"),
  );
  const reading = await load("mode=reading&q=cinéma");
  assert.equal(reading.total, 12);
  assert.equal((await load("q=Lecture%2011")).items[0].id, "reading-11");
  assert.equal((await load("q=musée")).total, 35);
  assert.equal((await load("q=%27%20OR%201%3D1--")).total, 0);
  assert.equal(
    (
      await GET(
        new Request("http://localhost/api/text-workspace/history?page=-1"),
      )
    ).status,
    400,
  );
});

test("individual free-writing retrieval reopens older assessments and excludes guided work", async () => {
  const response = await openWriting(new Request("http://localhost"), {
    params: Promise.resolve({ id: "free-0" }),
  });
  assert.equal(response.status, 200);
  const item = await response.json();
  assert.equal(item.text, "Texte 0 : une promenade au musée.");
  assert.equal(item.result.estimatedCefr, "B1");
  for (const id of ["guided-one", "missing"]) {
    assert.equal(
      (
        await openWriting(new Request("http://localhost"), {
          params: Promise.resolve({ id }),
        })
      ).status,
      404,
    );
  }
});
