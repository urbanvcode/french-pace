// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  lessonExampleHighlights,
  conjugationSegments,
} from "../src/lib/grammar-highlights";
const lesson = {
  titleFrench: "Le plus-que-parfait",
  lessonType: "tense" as const,
  conjugation: [],
  conjugationTables: [],
};
test("compound tense targets include both auxiliary and participle, agreement and adverbs", () => {
  for (const [text, expected] of [
    ["Elle avait mangé / Elle était partie", ["avait mangé", "était partie"]],
    ["Elles étaient allées", ["étaient allées"]],
    [
      "J'ai mangé vs J'avais mangé quand il est venu",
      ["ai mangé", "avais mangé", "est venu"],
    ],
    ["Elle était déjà partie", ["était déjà partie"]],
  ] as const)
    for (const target of expected)
      assert.ok(
        lessonExampleHighlights(lesson, text).some((x) => x.text === target),
        target,
      );
  assert.equal(
    lessonExampleHighlights(
      { ...lesson, titleFrench: "Les articles", lessonType: "other" },
      "Elle avait mangé",
    ).length,
    0,
  );
});
test("conjugation colours use compound roles and safe simple stems", () => {
  const forms = [
    "avais mangé",
    "avais mangé",
    "avait mangé",
    "avions mangé",
    "aviez mangé",
    "avaient mangé",
  ];
  const parts = conjugationSegments(forms.map((form) => ({ form })));
  parts.forEach((row, i) => {
    assert.equal(row.map((p) => p.text).join(""), forms[i]);
    assert.deepEqual(
      row.map((p) => p.role),
      ["auxiliary", "space", "participle"],
    );
  });
  assert.deepEqual(
    conjugationSegments(
      [
        "finisse",
        "finisses",
        "finisse",
        "finissions",
        "finissiez",
        "finissent",
      ].map((form) => ({ form })),
    )[0],
    [
      { text: "finiss", role: "stem" },
      { text: "e", role: "ending" },
    ],
  );
  assert.deepEqual(
    conjugationSegments([{ form: "suis" }, { form: "es" }, { form: "est" }]),
    [[], [], []],
  );
  assert.equal(
    conjugationSegments([
      { form: "travaille", stem: "travaill", ending: "e" },
    ])[0].length,
    2,
  );
  assert.equal(
    conjugationSegments([{ form: "travaille", stem: "wrong", ending: "e" }])[0]
      .length,
    0,
  );
});
