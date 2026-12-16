// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  studioSourceSpan,
  normalizeStudioAnnotations,
} from "../src/lib/grammar-lab/studio-annotations";
import { repairStudioSourceSpans } from "../src/lib/grammar-lab/studio-span-repair";
import { validateStudioGenerated } from "../src/lib/grammar-lab/studio-generation";
import { generatedStudioFixture } from "./helpers/studio-generated-fixture";

test("unique literal spans recover one-based model indices without guessing repeated fragments", () => {
  const sentence = {
    text: "Quand j’aurai fini, je partirai.",
    english: "",
    annotations: [],
  };
  for (const text of ["Quand", "aurai", "fini"])
    assert.deepEqual(studioSourceSpan(sentence, { text, occurrence: 1 }), {
      text,
      occurrence: 0,
    });
  assert.deepEqual(
    studioSourceSpan(sentence, { text: "absent", occurrence: 1 }),
    { text: "absent", occurrence: 1 },
  );
  const repeated = { ...sentence, text: "Il disait qu’il finirait." };
  assert.deepEqual(studioSourceSpan(repeated, { text: "ait", occurrence: 1 }), {
    text: "ait",
    occurrence: 1,
  });
  assert.deepEqual(studioSourceSpan(repeated, { text: "ait", occurrence: 2 }), {
    text: "ait",
    occurrence: 2,
  });
  const normalized = normalizeStudioAnnotations({
    ...sentence,
    annotations: [
      { text: "aurai", conceptId: "auxiliaire", occurrence: 1 },
      { text: "fini", conceptId: "participe", occurrence: 1 },
    ],
  });
  assert.deepEqual(
    normalized.annotations.map((a) => a.occurrence),
    [0, 0],
  );
});

test("whole lessons normalize unique annotation and breakdown indices while retaining strict missing-span validation", () => {
  const fixture = generatedStudioFixture();
  let changed = 0;
  const walk = (value: any) => {
    if (!value || typeof value !== "object") return;
    const set = (sentence: string, spans: any[]) => {
      for (const span of spans) {
        const start = sentence.indexOf(span.text);
        if (start >= 0 && sentence.indexOf(span.text, start + 1) < 0) {
          span.occurrence = 1;
          changed++;
        }
      }
    };
    if (typeof value.text === "string" && value.annotations)
      set(value.text, value.annotations);
    if (value.sentence && value.breakdown)
      set(value.sentence.text, value.breakdown);
    Object.values(value).forEach((child) =>
      Array.isArray(child) ? child.forEach(walk) : walk(child),
    );
  };
  walk(fixture);
  assert.ok(changed > 10);
  assert.doesNotThrow(() => validateStudioGenerated(fixture));
  fixture.workedExamples![0].sentence.annotations[0].text = "genuinely absent";
  assert.throws(() => validateStudioGenerated(fixture), /Annotation absente/);
});

test("focused repair batches invalid references and cannot rewrite teaching sentences or concepts", async () => {
  const draft = {
    workedExamples: [
      {
        sentence: {
          text: "Elle aura fini quand il sera arrivé.",
          english: "She will have finished when he arrives.",
          annotations: [
            { text: "finie", conceptId: "participe", occurrence: 0 },
          ],
        },
        breakdown: [
          {
            text: "arrivée",
            occurrence: 0,
            role: "Participe passé",
            explanation: "Accord avec le sujet masculin.",
            conceptId: "participe",
          },
        ],
      },
    ],
  };
  const stages: string[] = [];
  let calls = 0;
  const repaired = await repairStudioSourceSpans(
    draft,
    async (prompt) => {
      calls++;
      assert.ok(prompt.includes(draft.workedExamples[0].sentence.text));
      assert.ok(prompt.includes("annotations[0]"));
      assert.ok(prompt.includes("breakdown[0]"));
      return JSON.stringify({
        repairs: [
          {
            path: "lesson.workedExamples[0].sentence.annotations[0]",
            text: "fini",
            occurrence: 0,
            conceptId: "changed",
            sentence: "Unrelated replacement",
          },
          {
            path: "lesson.workedExamples[0].breakdown[0]",
            text: "arrivé",
            occurrence: 0,
          },
        ],
      });
    },
    (stage) => {
      stages.push(stage);
    },
  );
  assert.equal(calls, 1);
  assert.equal(stages.length, 1);
  assert.equal(
    repaired.workedExamples[0].sentence.text,
    draft.workedExamples[0].sentence.text,
  );
  assert.equal(
    repaired.workedExamples[0].sentence.annotations[0].conceptId,
    "participe",
  );
  assert.equal(repaired.workedExamples[0].sentence.annotations[0].text, "fini");
  assert.equal(repaired.workedExamples[0].breakdown[0].text, "arrivé");
  assert.equal(draft.workedExamples[0].sentence.annotations[0].text, "finie");
});

test("unique references require no AI; wrong or duplicate repair paths cannot pass validation", async () => {
  const sentence = {
    text: "Nous serons arrivés.",
    english: "",
    annotations: [{ text: "serons", occurrence: 1, conceptId: "auxiliaire" }],
  };
  const result = await repairStudioSourceSpans(sentence, async () => {
    throw new Error("No model call expected");
  });
  assert.equal(result.annotations[0].occurrence, 0);
  let calls = 0;
  await assert.rejects(
    () =>
      repairStudioSourceSpans(
        {
          ...sentence,
          annotations: [
            { text: "absent", occurrence: 0, conceptId: "auxiliaire" },
          ],
        },
        async () => {
          calls++;
          return JSON.stringify({
            repairs: [{ path: "lesson.other", text: "serons", occurrence: 0 }],
          });
        },
      ),
    /Fragment ou occurrence incorrect/,
  );
  assert.equal(calls, 2);
});

test("surface variants bind only to unique original spans without erasing accents or guessing elisions", () => {
  const sentence = (text: string) => ({ text, english: "", annotations: [] });
  for (const [source, label, expected] of [
    ["Bien qu’elle soit fatiguée, elle vient.", "bien que", "Bien qu’"],
    ["Même si elle travaille, elle viendra.", "même si", "Même si"],
    ["Il vient alors qu’il est fatigué.", "ALORS QUE", "alors qu’"],
    ["Elle n’a pas répondu.", "n'a", "n’a"],
    ["Même s’il travaille, il viendra.", "Même si", "Même s’"],
    ["Même s’ils travaillent, ils viendront.", "même si", "Même s’"],
    ["Le symbole est a+b.", "A+B", "a+b"],
  ]) {
    assert.deepEqual(
      studioSourceSpan(sentence(source), { text: label, occurrence: 0 }),
      { text: expected, occurrence: 0 },
    );
  }
  for (const [source, label] of [
    ["Même si elle vient.", "meme si"],
    ["Même s’elle vient.", "Même si"],
    [
      "Bien qu’il pleuve, elle sort. Bien que le ciel soit gris, elle sourit.",
      "bien que",
    ],
    ["aaaa", "AAA"],
  ]) {
    assert.deepEqual(
      studioSourceSpan(sentence(source), { text: label, occurrence: 9 }),
      { text: label, occurrence: 9 },
    );
  }
});

test("five valid repairs survive a partial response and retry asks only for the sixth", async () => {
  const draft = {
    sentences: Array.from({ length: 6 }, (_, index) => ({
      text: `Ceci est fragment${index}.`,
      english: "",
      annotations: [{ text: `absent${index}`, occurrence: 0, conceptId: "c" }],
    })),
  };
  const repair = (index: number) => ({
    path: `lesson.sentences[${index}].annotations[0]`,
    text: `fragment${index}`,
    occurrence: 0,
  });
  let calls = 0;
  const result = await repairStudioSourceSpans(draft, async (prompt) => {
    calls++;
    if (calls === 1)
      return JSON.stringify({ repairs: [0, 1, 2, 3, 4].map(repair) });
    const currentRequest = prompt.split("\nCorrige uniquement")[0];
    assert.ok(currentRequest.includes("lesson.sentences[5].annotations[0]"));
    assert.equal(
      currentRequest.includes("lesson.sentences[0].annotations[0]"),
      false,
    );
    // An unsolicited change to an already accepted span cannot overwrite it.
    return JSON.stringify({
      repairs: [{ ...repair(0), text: "Ceci" }, repair(5)],
    });
  });
  assert.equal(calls, 2);
  assert.deepEqual(
    result.sentences.map((s) => s.annotations[0].text),
    [0, 1, 2, 3, 4, 5].map((i) => `fragment${i}`),
  );
  assert.deepEqual(
    draft.sentences.map((s) => s.annotations[0].text),
    [0, 1, 2, 3, 4, 5].map((i) => `absent${i}`),
  );
});

test("partial repair exhaustion names the missing reference and never mutates the source draft", async () => {
  const draft = {
    text: "Deux fragments réels.",
    english: "",
    annotations: [
      { text: "absent1", conceptId: "c", occurrence: 0 },
      { text: "absent2", conceptId: "c", occurrence: 0 },
    ],
  };
  let calls = 0;
  await assert.rejects(
    () =>
      repairStudioSourceSpans(draft, async () => {
        calls++;
        return JSON.stringify({
          repairs: [
            { path: "lesson.annotations[0]", text: "fragments", occurrence: 0 },
          ],
        });
      }),
    /lesson.annotations\[1\]/,
  );
  assert.equal(calls, 2);
  assert.equal(draft.annotations[0].text, "absent1");
});

test("an unrepairable fragment is dropped when its example keeps two others", async () => {
  const lesson = {
    workedExamples: [
      {
        context: "À la gare.",
        sentence: {
          text: "Les voyageurs avaient déjà pris leurs places.",
          english: "",
          annotations: [],
        },
        breakdown: [
          { text: "avaient déjà pris", occurrence: 0, role: "Forme", explanation: "." },
          { text: "leurs places", occurrence: 0, role: "Objet", explanation: "." },
          { text: "avaient pris", occurrence: 0, role: "Forme", explanation: "." },
        ],
      },
    ],
  };
  // The repair keeps answering with a discontinuous fragment.
  const call = async () =>
    JSON.stringify({
      repairs: [
        { path: "lesson.workedExamples[0].breakdown[2]", text: "avaient pris", occurrence: 0 },
      ],
    });
  const repaired = await repairStudioSourceSpans(lesson, call);
  assert.deepEqual(
    repaired.workedExamples[0].breakdown.map((part) => part.text),
    ["avaient déjà pris", "leurs places"],
  );
  // With only two parts, removing one would leave too little: the error stands.
  const short = structuredClone(lesson);
  short.workedExamples[0].breakdown.splice(1, 1);
  await assert.rejects(
    repairStudioSourceSpans(short, async () =>
      JSON.stringify({
        repairs: [
          { path: "lesson.workedExamples[0].breakdown[1]", text: "avaient pris", occurrence: 0 },
        ],
      }),
    ),
    /Fragment ou occurrence/,
  );
});
