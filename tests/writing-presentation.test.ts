// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assistResultSchema,
  assistCopyText,
} from "../src/lib/writing/assistance";
import {
  parseWritingBrief,
  exampleParagraphs,
  ideaCards,
  validateGeneratedAid,
} from "../src/lib/writing/presentation";

const old = {
  title: "Un modèle",
  englishTranslation:
    "Dear Sir or Madam,\n\nI am writing to request an appointment.\n\nKind regards.",
  content:
    "Madame, Monsieur,\n\nJe vous écris pour demander un rendez-vous.\n\nBien cordialement.",
};
const sections = [
  {
    label: "Demande",
    purpose: "Préciser le motif du message.",
    excerpt: "Je vous écris pour demander",
  },
  {
    label: "Conclusion",
    purpose: "Clore le message.",
    excerpt: "Bien cordialement.",
  },
  {
    label: "Ouverture",
    purpose: "S’adresser au destinataire.",
    excerpt: "Madame, Monsieur,",
  },
];
test("the brief counts real requirements, excluding introductory boilerplate and length", () => {
  const result = parseWritingBrief(
    "Vous êtes président d’une association. Écrivez au Maire pour proposer un projet.\nVotre lettre doit obligatoirement inclure les éléments suivants :\n- Monsieur le Maire\n- proposer des solutions\n- sensibilisation\nLongueur attendue : entre 60 et 120 mots.",
  );
  assert.equal(result.scene, "Vous êtes président d’une association.");
  assert.equal(result.task, "Écrivez au Maire pour proposer un projet.");
  assert.deepEqual(result.requirements, [
    "Monsieur le Maire",
    "proposer des solutions",
    "sensibilisation",
  ]);
  assert.deepEqual(result.lengthNotes, [
    "Longueur attendue : entre 60 et 120 mots.",
  ]);
});
test("model notes follow exact quoted passages even when metadata order differs", () => {
  const result = assistResultSchema.parse({ ...old, analysis: { sections } });
  assert.deepEqual(
    exampleParagraphs(result).map((p) => p.notes[0].label),
    ["Ouverture", "Demande", "Conclusion"],
  );
  assert.doesNotThrow(() => validateGeneratedAid("model_answer", result));
  const saved = assistResultSchema.parse({
    ...old,
    analysis: { sections: sections.slice(0, 2) },
  });
  assert.equal(exampleParagraphs(saved)[0].notes.length, 0);
  assert.equal(exampleParagraphs(saved)[1].notes[0].label, "Demande");
  assert.throws(
    () => validateGeneratedAid("model_answer", saved),
    /paragraphes/,
  );
});
test("a single paragraph can carry several distinct, verified explanation notes", () => {
  const oneParagraph = assistResultSchema.parse({
    ...old,
    content: "Nous avons visité le festival. Ensuite, nous avons partagé nos impressions.",
    englishTranslation:
      "We visited the festival. Afterwards, we shared our impressions.",
    analysis: {
      sections: [
        {
          label: "La sortie",
          purpose: "Présenter l’activité de la journée.",
          excerpt: "Nous avons visité le festival.",
        },
        {
          label: "Le bilan",
          purpose: "Terminer en évoquant les échanges du groupe.",
          excerpt: "nous avons partagé nos impressions.",
        },
      ],
    },
  });
  assert.equal(exampleParagraphs(oneParagraph).length, 1);
  assert.equal(exampleParagraphs(oneParagraph)[0].notes.length, 2);
  assert.doesNotThrow(() =>
    validateGeneratedAid("model_answer", oneParagraph),
  );
});
test("new models reject ambiguous or unmatched annotations before saving", () => {
  assert.throws(
    () =>
      validateGeneratedAid("model_answer", {
        ...old,
        analysis: {
          sections: sections.map((s, i) =>
            i === 0 ? { ...s, excerpt: "Un passage absent." } : s,
          ),
        },
      }),
    /paragraphes/,
  );
  const ambiguous = {
    ...old,
    content: "Bonjour.\n\nBonjour encore.",
    englishTranslation: "Hello.\n\nHello once again.",
    analysis: {
      sections: [
        { ...sections[0], excerpt: "Bonjour" },
        { ...sections[1], excerpt: "Texte absent" },
      ],
    },
  };
  assert.throws(
    () => validateGeneratedAid("model_answer", ambiguous),
    /paragraphes/,
  );
});
test("structured ideas include reasoning while old saved ideas remain faithful", () => {
  const ideas = Array.from({ length: 5 }, (_, i) => ({
    title: `Piste ${i + 1}`,
    proposal: "Planter des arbres.",
    benefit: "Créer des espaces ombragés.",
    example: "Ces arbres apporteront de l’ombre.",
  }));
  const result = validateGeneratedAid("ideas", { ...old, ideas });
  assert.equal(ideaCards(result).length, 5);
  assert.match(assistCopyText(result), /Pourquoi : Créer des espaces ombragés/);
  assert.match(assistCopyText(result), /Exemple : Ces arbres/);
  assert.throws(
    () => validateGeneratedAid("ideas", { ...old, ideas: ideas.slice(0, 4) }),
    /incomplètes/,
  );
  const saved = assistResultSchema.parse({
    ...old,
    content: "1. Planter des arbres.\n2. Créer un jardin.",
  });
  assert.deepEqual(
    ideaCards(saved).map((i) => [i.proposal, i.benefit]),
    [
      ["Planter des arbres.", ""],
      ["Créer un jardin.", ""],
    ],
  );
});

test("new examples require a complete translation while saved versions stay readable", () => {
  assert.equal(
    assistResultSchema.parse({ title: "Ancien modèle", content: old.content })
      .englishTranslation,
    "",
  );
  const complete = { ...old, analysis: { sections } };
  assert.throws(
    () =>
      validateGeneratedAid("model_answer", {
        ...complete,
        englishTranslation: "",
      }),
    /traduction/,
  );
  assert.throws(
    () =>
      validateGeneratedAid("model_answer", {
        ...complete,
        englishTranslation: "Only one translated paragraph is incomplete.",
      }),
    /traduction/,
  );
  assert.equal(
    validateGeneratedAid("model_answer", complete).englishTranslation,
    old.englishTranslation,
  );
});
