// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { GET as readBackup, POST as restoreBackup } from "../src/app/api/data/backup/route";
import { GET as contextRoute } from "../src/app/api/tutor/context/route";
import { db } from "../src/lib/db";
import { readDataStatistics } from "../src/lib/server/data-statistics";
import { composeStarters, FIXED_STARTERS, screenStarters, type TutorStarter } from "../src/lib/tutor/starters";

const study = (id: string): TutorStarter => ({ id, skill: "grammar", group: "Étude", text: `Message ${id}` });

beforeEach(async () => {
  await db.tutorNote.deleteMany();
  await db.tutorConversation.deleteMany();
  await db.vocabularyItem.deleteMany({ where: { english: "t3e-test" } });
});

async function seedTutor() {
  const conversation = await db.tutorConversation.create({
    data: {
      title: "Bien que",
      messages: {
        create: [
          { role: "learner", text: "Bien que j’ai du travail." },
          { role: "tutor", text: "Il faut le subjonctif.", partsJson: "[]" },
        ],
      },
    },
  });
  await db.tutorNote.create({ data: { text: "Bien que + subjonctif", conversationId: conversation.id } });
  return conversation;
}

test("with nothing known, the fixed list is what's offered", () => {
  assert.deepEqual(composeStarters(null, [], 4), [...FIXED_STARTERS]);
});

test("the screen comes first, then study, then the fixed list, up to the limit", () => {
  const pack = { kind: "word", title: "néanmoins" } as const;
  const ids = composeStarters(pack, [study("a"), study("b")], 4).map((item) => item.id);
  assert.deepEqual(ids, ["mot-exemples", "a", "b", FIXED_STARTERS[0].id]);
  assert.equal(composeStarters(pack, [study("a"), study("b")], 3).length, 3);
});

test("a starter that repeats is offered once", () => {
  const ids = composeStarters(null, [study("a"), study("a"), FIXED_STARTERS[0]], 4).map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, 4);
});

test("every kind of screen context has something to suggest", () => {
  for (const kind of ["quiz-question", "lesson-sentence", "word", "selection", "activity", "screen"] as const)
    assert.ok(screenStarters({ kind, title: "x" }).length, kind);
});

test("the study snapshot suggests from real data, with no AI call", async () => {
  await db.vocabularyItem.create({ data: { french: "néanmoins", english: "t3e-test", saved: true } });
  const response = await contextRoute(new Request("http://localhost/api/tutor/context?provider=manual"));
  const body = (await response.json()) as { attached: { key: string; starter?: TutorStarter }[] };
  const words = body.attached.find((item) => item.key === "words");
  assert.equal(words?.starter?.group, "Vos mots");
  assert.match(words?.starter?.text ?? "", /Faites-moi réviser/u);
});

test("the backup carries conversations, messages and notes, and brings them back", async () => {
  const conversation = await seedTutor();
  const archive = await (await readBackup()).json();
  assert.equal(archive.version, 6);
  assert.equal(archive.database.tutorConversation.length, 1);
  assert.equal(archive.database.tutorMessage.length, 2);
  assert.equal(archive.database.tutorNote.length, 1);

  await db.tutorConversation.deleteMany();
  await db.tutorNote.deleteMany();
  const response = await restoreBackup(
    new Request("http://localhost/api/data/backup", { method: "POST", body: JSON.stringify(archive) }),
  );
  assert.equal(response.status, 200, await response.clone().text());

  const back = await db.tutorConversation.findUnique({
    where: { id: conversation.id },
    include: { messages: true, notes: true },
  });
  assert.equal(back?.title, "Bien que");
  assert.equal(back?.messages.length, 2);
  assert.equal(back?.notes[0].text, "Bien que + subjonctif");
});

test("an older archive still restores, with an empty tutor as it had none", async () => {
  const archive = await (await readBackup()).json();
  for (const name of ["tutorConversation", "tutorMessage", "tutorNote"]) delete archive.database[name];
  archive.version = 5;
  await seedTutor();
  const response = await restoreBackup(
    new Request("http://localhost/api/data/backup", { method: "POST", body: JSON.stringify(archive) }),
  );
  assert.equal(response.status, 200, await response.clone().text());
  assert.equal(await db.tutorConversation.count(), 0);
  assert.equal(await db.tutorNote.count(), 0);
});

test("a version 6 archive missing a tutor table is refused, and nothing changes", async () => {
  const archive = await (await readBackup()).json();
  delete archive.database.tutorNote;
  await seedTutor();
  const response = await restoreBackup(
    new Request("http://localhost/api/data/backup", { method: "POST", body: JSON.stringify(archive) }),
  );
  assert.equal(response.status, 400);
  assert.equal(await db.tutorConversation.count(), 1);
});

test("the third reading size survives a backup's preferences", async () => {
  const archive = await (await readBackup()).json();
  archive.preferences = { "frenchprep:learning-preferences": JSON.stringify({ textSize: "largest" }) };
  const response = await restoreBackup(
    new Request("http://localhost/api/data/backup", { method: "POST", body: JSON.stringify(archive) }),
  );
  assert.equal(response.status, 200, await response.clone().text());
});

test("Réglages counts the conversations and notes in the database", async () => {
  await seedTutor();
  const stats = await readDataStatistics();
  const tutor = stats.tutor.metrics;
  assert.equal(tutor.find((item) => item.fr === "conversations")?.value, 1);
  assert.equal(tutor.find((item) => item.fr === "notes")?.value, 1);
});
