// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  generateReadingJson,
  generateReadingBatch,
} from "../src/lib/reading-generation-json";
import {
  examConfigSchema,
  makeBlueprint,
  batchPrompt,
} from "../src/lib/reading-exam";

test("TEF medium has 20 questions in 15 units and uses the selected subject", () => {
  const config = examConfigSchema.parse({
    exam: "tef",
    scope: "medium",
    level: "B1",
    theme: "L’intelligence artificielle à l’école",
    instructions: "Comparer les usages pédagogiques.",
  });
  const plan = makeBlueprint(config);
  assert.equal(plan.length, 15);
  assert.equal(
    plan.reduce((sum, unit) => sum + unit.count, 0),
    20,
  );
  const prompt = batchPrompt(config, plan.slice(0, 3), []);
  assert.ok(prompt.includes(config.theme));
  assert.ok(prompt.includes(config.instructions));
  assert.match(prompt, /à adapter au format choisi/);
  assert.match(prompt, /ne prétends pas reproduire l’article cité/);
  assert.match(prompt, /ne limite pas les documents au sujet du programme/);
});
test("reading generation retries truncated and schema-invalid batches", async () => {
  const prompts: string[] = [];
  const schema = z.object({
    units: z.array(z.object({ id: z.literal("u1") })).length(1),
  });
  const result = await generateReadingJson(
    "Plan u1",
    async (prompt) => {
      prompts.push(prompt);
      return [
        '{"units":',
        '{"units":[{"id":"wrong"}]}',
        'Voici le JSON :\n{"units":[{"id":"u1"}]}',
      ][prompts.length - 1];
    },
    (value) => schema.parse(value),
  );
  assert.equal(result.units[0].id, "u1");
  assert.equal(prompts.length, 3);
  assert.match(prompts[1], /JSON complet/);
  assert.match(prompts[2], /wrong/);
});
test("independent review receives the same bounded JSON validation", async () => {
  let calls = 0;
  const review = z.object({
    answers: z
      .array(z.object({ id: z.string(), option: z.enum(["A", "B", "C", "D"]) }))
      .length(1),
  });
  const result = await generateReadingJson(
    "Review u1q1",
    async () =>
      ++calls === 1 ? "not JSON" : '{"answers":[{"id":"u1q1","option":"A"}]}',
    (value) => review.parse(value),
  );
  assert.equal(result.answers[0].option, "A");
  assert.equal(calls, 2);
});
test("exhausted retries report an AI generation error and preserve resumability", async () => {
  let calls = 0;
  await assert.rejects(
    generateReadingJson(
      "Plan",
      async () => {
        calls++;
        return '{"units":';
      },
      (value) => value,
    ),
    /trois essais.*déjà vérifiées sont conservées/,
  );
  assert.equal(calls, 3);
});
test("invalid multi-unit batches fall back to independently validated smaller requests", async () => {
  const requests: string[] = [];
  const result = await generateReadingBatch(
    ["u7", "u8", "u9"],
    (plans, recovered: string[]) => JSON.stringify({ plans, recovered }),
    async (prompt) => {
      requests.push(prompt);
      return requests.length <= 3
        ? '{"units":'
        : JSON.stringify({ units: [JSON.parse(prompt).plans[0]] });
    },
    (value, plans) =>
      z
        .object({
          units: z
            .array(z.enum(plans as [string, ...string[]]))
            .length(plans.length),
        })
        .parse(value).units,
  );
  assert.deepEqual(result, ["u7", "u8", "u9"]);
  assert.equal(requests.length, 6);
  assert.deepEqual(JSON.parse(requests[5]).recovered, ["u7", "u8"]);
});
test("provider failures do not trigger additional smaller-batch requests", async () => {
  let calls = 0;
  await assert.rejects(
    generateReadingBatch(
      ["u7", "u8"],
      () => "Generate",
      async () => {
        calls++;
        throw new Error("Provider unavailable");
      },
      () => [],
    ),
    /Provider unavailable/,
  );
  assert.equal(calls, 1);
});
test("exhausted validation exposes the failing field without losing the retry message", async () => {
  await assert.rejects(
    generateReadingJson(
      "Generate",
      async () => '{"units":[{"id":3}]}',
      (value) =>
        z.object({ units: z.array(z.object({ id: z.string() })) }).parse(value),
    ),
    /déjà vérifiées sont conservées.*units.0.id/,
  );
});

test("a single reading text drops the Texte A prefix", async () => {
  const { readingPassageTitle } = await import("../src/lib/schedule/reading-passage-title");
  assert.equal(readingPassageTitle("Texte A — Une application pour le quartier", 1), "Une application pour le quartier");
  assert.equal(readingPassageTitle("Texte A — Une application", 2), "Texte A — Une application");
  assert.equal(readingPassageTitle("Le marché", 1), "Le marché");
});

test("a reading dialogue in « Prénom : réplique » form shows as a conversation", async () => {
  const { conversationIn } = await import("../src/lib/schedule/student-copy");
  const { turns } = conversationIn("Nadia : Bonjour Julien, ça va ?\nJulien : Oui, très bien.");
  assert.deepEqual(turns.map((turn) => turn.speaker), ["Nadia", "Julien"]);
});

test("messages keep who wrote and when, and no word of a text is ever left out", async () => {
  const { conversationIn } = await import("../src/lib/schedule/student-copy");
  const french = "**Chantal, groupe des bénévoles — 8 h 42**\nBonne nouvelle : une place vient de se libérer !\n\n**Karim — 8 h 49**\nPetite précision : il y avait deux repas.\nPensez à prévenir la personne.";
  assert.deepEqual(conversationIn(french).turns, [
    { speaker: "Chantal", about: "groupe des bénévoles · 8 h 42", text: "Bonne nouvelle : une place vient de se libérer !" },
    { speaker: "Karim", about: "8 h 49", text: "Petite précision : il y avait deux repas.\nPensez à prévenir la personne." },
  ]);
  const english = conversationIn("**Chantal, volunteers’ group — 8:42 a.m.**\nGood news: a place has just become available!\n\n**Karim — 8:49 a.m.**\nA small clarification: two meals were available.");
  assert.deepEqual(english.turns.map((turn) => turn.speaker), ["Chantal", "Karim"]);
  // A line before the first name, and one without a name, stay.
  const talk = conversationIn("Au guichet.\nNadia : Bonjour.\nJulien : Bonjour, je vous écoute.\nIl cherche un stylo.\nNadia : Merci.");
  assert.deepEqual(talk.lead, ["Au guichet."]);
  assert.match(talk.turns[1].text, /Il cherche un stylo/);
  // An article or a notice with a few « mot : » lines is no conversation: it stays whole.
  assert.equal(conversationIn("Fermeture de la piscine.\nLieu : rue Verte.\nDates : du 2 au 9 mai.\nMotif : travaux.").turns.length, 0);
});
