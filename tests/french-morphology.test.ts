// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addFrenchInflections,
  analyzeFrenchForm,
  frenchFormLabel,
  getFrenchInflections,
} from "../src/lib/french-morphology";

test("noun and adjective labels do not inherit a pronoun elsewhere in the sentence", async () => {
  for (const [form, partOfSpeech] of [
    ["soutien", "nom"],
    ["heureux", "adjectif"],
  ]) {
    const entry = (await analyzeFrenchForm(form)).find(
      (analysis) => analysis.partOfSpeech === partOfSpeech,
    )!;
    const label = frenchFormLabel(
      entry.features,
      "Nous souhaitons apporter un soutien aux élèves heureux.",
    );
    assert.doesNotMatch(label, /personne|avec|nous/);
  }
});

test("exact form lookup resolves participles and irregular verb forms to lemmas", async () => {
  for (const [form, lemma] of [
    ["signalant", "signaler"],
    ["prenant", "prendre"],
    ["allant", "aller"],
  ]) {
    const analyses = await analyzeFrenchForm(form);
    assert.ok(
      analyses.some(
        (analysis) =>
          analysis.lemma === lemma &&
          analysis.partOfSpeech === "verbe" &&
          analysis.features.includes("participe"),
      ),
      `${form} should resolve to the participle of ${lemma}`,
    );
  }
});

test("hover labels distinguish a gerund from the same present participle form", async () => {
  const analyses = await analyzeFrenchForm("signalant");
  const presentParticiple = analyses.find(
    (entry) =>
      entry.lemma === "signaler" && entry.features.includes("participe"),
  )!;
  assert.equal(
    frenchFormLabel(presentParticiple.features),
    "participe présent",
  );
  assert.equal(
    frenchFormLabel(presentParticiple.features, "en "),
    "gérondif présent",
  );
  const features = presentParticiple.features;
  assert.equal(frenchFormLabel(features, "Vous économisez en achetant votre billet en ligne.", "achetant"), "gérondif présent");
  assert.equal(frenchFormLabel(features, "Il passe en ne l’achetant pas.", "achetant"), "gérondif présent");
  assert.equal(frenchFormLabel(features, "Une personne achetant un billet attend en silence.", "achetant"), "participe présent");
});

test("hover labels identify the conjugated person from its sentence context", async () => {
  const analyses = await analyzeFrenchForm("finisse");
  const subjunctive = analyses.find(
    (entry) =>
      entry.lemma === "finir" &&
      entry.features.includes("subjonctif") &&
      entry.features.includes("présent"),
  )!;
  assert.equal(
    frenchFormLabel(subjunctive.features, "que je finisse"),
    "subjonctif présent · 1re personne du singulier",
  );
  const ayons = (await analyzeFrenchForm("ayons")).find(
    (entry) =>
      entry.lemma === "avoir" &&
      entry.features.includes("subjonctif") &&
      entry.features.includes("présent"),
  )!;
  assert.equal(
    frenchFormLabel(ayons.features, "que nous ayons"),
    "subjonctif présent · 1re personne du pluriel",
  );
});

test("the lexicon includes irregular noun plurals and adjective agreement", async () => {
  const horseForms = await getFrenchInflections("un cheval", "nom");
  assert.ok(
    horseForms.some(
      (form) => form.form === "chevaux" && form.features.includes("pluriel"),
    ),
  );

  const beautifulForms = await getFrenchInflections("beau", "adjectif");
  for (const [form, gender, number] of [
    ["beau", "masculin", "singulier"],
    ["belle", "féminin", "singulier"],
    ["beaux", "masculin", "pluriel"],
    ["belles", "féminin", "pluriel"],
  ]) {
    assert.ok(
      beautifulForms.some(
        (entry) =>
          entry.form === form &&
          entry.features.includes(gender) &&
          entry.features.includes(number),
      ),
      `${form} should be indexed with ${gender} ${number}`,
    );
  }

  const correctedNoun = await addFrenchInflections({
    french: "un cheval",
    partOfSpeech: "nom",
    gender: "masculin",
    plural: "chevals",
  });
  assert.equal(correctedNoun.gender, "masculin");
  assert.equal(correctedNoun.plural, "chevaux");
});

test("homographs retain distinct grammatical analyses", async () => {
  const analyses = await analyzeFrenchForm("pris");
  assert.ok(
    analyses.some(
      (entry) => entry.lemma === "prendre" && entry.partOfSpeech === "verbe",
    ),
  );
  assert.ok(analyses.length > 1, "ambiguous forms should keep all analyses");
});

test("word-card generation replaces simple verb tables with lexicon forms", async () => {
  const pronouns = [
    "je",
    "tu",
    "il/elle/on",
    "nous",
    "vous",
    "ils/elles",
  ] as const;
  const makeForms = (prefix: string) =>
    pronouns.map((pronoun) => ({ pronoun, form: `${prefix}-${pronoun}` }));
  const generated = [
    "présent",
    "passé composé",
    "imparfait",
    "futur simple",
    "conditionnel présent",
    "subjonctif présent",
  ].map((tense) => ({ tense, forms: makeForms(`AI-${tense}`) }));

  const result = await addFrenchInflections({
    french: "signaler",
    partOfSpeech: "verbe",
    wordFamily: ["signalement", "signalant"],
    wordFamilyRelations: [
      {
        form: "signalant",
        relationType: "related",
        partOfSpeech: "adjectif",
        note: "participe présent",
      },
    ],
    conjugations: generated,
  });

  assert.ok(result.inflections.length > 0);
  assert.ok(result.inflections.some((entry) => entry.form === "signalant"));
  assert.deepEqual(result.wordFamily, ["signalement"]);
  assert.deepEqual(result.wordFamilyRelations, []);
  assert.deepEqual(
    result.conjugations
      ?.find((table) => table.tense === "présent")
      ?.forms.map((entry) => entry.form),
    ["signale", "signales", "signale", "signalons", "signalez", "signalent"],
  );
  assert.deepEqual(
    result.conjugations?.find((table) => table.tense === "passé composé")
      ?.forms,
    generated[1].forms,
    "the compound tense remains intact because it needs an auxiliary and agreement",
  );
});

test("expanded conjugation reference includes moods, compounds, imperatives, and non-personal forms", async () => {
  const pronouns = [
    "je",
    "tu",
    "il/elle/on",
    "nous",
    "vous",
    "ils/elles",
  ] as const;
  const compoundForms = [
    "ai signalé",
    "as signalé",
    "a signalé",
    "avons signalé",
    "avez signalé",
    "ont signalé",
  ];
  const word = await addFrenchInflections({
    french: "signaler",
    partOfSpeech: "verbe",
    conjugations: [
      {
        tense: "passé composé",
        forms: pronouns.map((pronoun, index) => ({
          pronoun,
          form: compoundForms[index],
        })),
      },
    ],
  });
  const reference = word.conjugationReference || [];
  for (const label of [
    "Présent",
    "Imparfait",
    "Futur simple",
    "Passé simple · littéraire",
    "Conditionnel présent",
    "Subjonctif présent",
    "Impératif présent",
    "Formes non personnelles",
    "Plus-que-parfait",
    "Futur antérieur",
    "Conditionnel passé",
    "Subjonctif passé",
    "Passé antérieur · littéraire",
    "Conditionnel passé · 2e forme",
    "Subjonctif plus-que-parfait · littéraire",
    "Impératif passé",
    "Présent continu · être en train de",
    "Imparfait progressif · être en train de",
    "Futur proche",
    "Futur proche dans le passé",
    "Passé récent",
    "Passé récent dans le passé",
  ]) {
    assert.ok(
      reference.some((entry) => entry.label === label),
      `${label} should be available`,
    );
  }
  assert.equal(
    reference.find((entry) => entry.label === "Plus-que-parfait")?.forms[0]
      ?.form,
    "avais signalé",
  );
  assert.equal(
    reference.find((entry) => entry.label === "Conditionnel passé · 2e forme")
      ?.forms[0]?.form,
    "eusse signalé",
  );
  assert.equal(
    reference.find((entry) => entry.label === "Impératif présent")?.forms
      .length,
    3,
  );
  assert.ok(
    reference
      .find((entry) => entry.label === "Formes non personnelles")
      ?.forms.some((entry) => entry.form === "en signalant"),
  );
  assert.ok(
    reference
      .find((entry) => entry.label === "Formes non personnelles")
      ?.forms.some((entry) => entry.form === "avoir signalé"),
  );
  assert.equal(
    reference.find((entry) => entry.label === "Futur proche")?.forms[0]?.form,
    "vais signaler",
  );
  assert.equal(
    reference.find((entry) => entry.label === "Passé récent")?.forms[0]?.form,
    "viens de signaler",
  );
  assert.equal(
    reference.find(
      (entry) => entry.label === "Présent continu · être en train de",
    )?.forms[0]?.form,
    "suis en train de signaler",
  );
  assert.equal(
    reference.find((entry) => entry.label === "Futur proche dans le passé")
      ?.forms[0]?.form,
    "allais signaler",
  );
});

test("compound paradigms use être for être-verbs and reflexive verbs", async () => {
  const pronouns = [
    "je",
    "tu",
    "il/elle/on",
    "nous",
    "vous",
    "ils/elles",
  ] as const;
  const aller = await addFrenchInflections({
    french: "aller",
    partOfSpeech: "verbe",
    conjugations: [
      {
        tense: "passé composé",
        forms: pronouns.map((pronoun, index) => ({
          pronoun,
          form: [
            "suis allé",
            "es allé",
            "est allé",
            "sommes allés",
            "êtes allés",
            "sont allés",
          ][index],
        })),
      },
    ],
  });
  assert.equal(
    aller.conjugationReference?.find(
      (entry) => entry.label === "Futur antérieur",
    )?.forms[0]?.form,
    "serai allé",
  );

  const reflexive = await addFrenchInflections({
    french: "se laver",
    partOfSpeech: "verbe",
  });
  const reflexiveForms = reflexive.conjugationReference || [];
  assert.equal(
    reflexiveForms.find((entry) => entry.label === "Plus-que-parfait")?.forms[0]
      ?.form,
    "m’étais lavé",
  );
  assert.ok(
    reflexiveForms
      .find((entry) => entry.label === "Formes non personnelles")
      ?.forms.some((entry) => entry.form === "s'être lavé"),
  );
  assert.ok(
    !reflexiveForms.some((entry) => entry.label === "Impératif passé"),
    "the incomplete reflexive imperative is omitted",
  );
  assert.equal(
    reflexiveForms.find((entry) => entry.label === "Futur proche")?.forms[0]
      ?.form,
    "vais me laver",
  );
  assert.equal(
    reflexiveForms.find(
      (entry) => entry.label === "Présent continu · être en train de",
    )?.forms[0]?.form,
    "suis en train de me laver",
  );
});

test("compound paradigms use lexical auxiliary rules instead of trusting generated mistakes", async () => {
  const pronouns = [
    "je",
    "tu",
    "il/elle/on",
    "nous",
    "vous",
    "ils/elles",
  ] as const;
  const wrongGeneratedParadigm = {
    tense: "passé composé",
    forms: pronouns.map((pronoun, index) => ({
      pronoun,
      form: [
        "ai allé",
        "as allé",
        "a allé",
        "avons allé",
        "avez allé",
        "ont allé",
      ][index],
    })),
  };
  const aller = await addFrenchInflections({
    french: "aller",
    partOfSpeech: "verbe",
    conjugations: [wrongGeneratedParadigm],
  });
  assert.equal(
    aller.conjugationReference?.find((entry) => entry.label === "Passé composé")
      ?.forms[0]?.form,
    "suis allé",
  );
  assert.match(
    aller.conjugationReference?.find((entry) => entry.label === "Passé composé")
      ?.note || "",
    /accorde généralement avec le sujet/,
  );

  const sortir = await addFrenchInflections({
    french: "sortir",
    partOfSpeech: "verbe",
    conjugations: [
      {
        tense: "passé composé",
        forms: pronouns.map((pronoun, index) => ({
          pronoun,
          form: [
            "ai sorti",
            "as sorti",
            "a sorti",
            "avons sorti",
            "avez sorti",
            "ont sorti",
          ][index],
        })),
      },
    ],
  });
  assert.equal(
    sortir.conjugationReference?.find(
      (entry) => entry.label === "Passé composé",
    )?.forms[0]?.form,
    "ai sorti",
  );
  assert.match(
    sortir.conjugationReference?.find(
      (entry) => entry.label === "Passé composé",
    )?.note || "",
    /peut changer selon le sens/,
  );
});

test("structured verb tabs account for every unique LEFFF form without a raw inventory", async () => {
  for (const french of [
    "signaler",
    "aller",
    "prendre",
    "être",
    "se laver",
    "monter",
    "sortir",
  ]) {
    const inflections = await getFrenchInflections(french, "verbe");
    const word = await addFrenchInflections({ french, partOfSpeech: "verbe" });
    const represented = new Set(
      (word.conjugationReference || []).flatMap((paradigm) =>
        paradigm.forms.map((entry) =>
          entry.form
            .replace(/^en\s+/i, "")
            .trim()
            .toLocaleLowerCase("fr"),
        ),
      ),
    );
    for (const form of new Set(
      inflections.map((entry) => entry.form.trim().toLocaleLowerCase("fr")),
    )) {
      assert.ok(
        represented.has(form),
        `${french}: ${form} should be present in a structured mood or form table`,
      );
    }
  }
});
