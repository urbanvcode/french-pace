// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  documentHasName,
  documentWords,
  isStepLabel,
  missingNames,
  namesIn,
  stepCategories,
} from "../src/lib/generation/recipes/question-text-checks";
import { questionTextDefects } from "../src/lib/generation/recipes/listening-questions";

test("step labels: the words of a sequence and their close forms", () => {
  for (const label of ["D’abord", "d'abord", "Tout d’abord", "Ensuite", "Puis", "Enfin", "Premier", "Première étape", "Deuxième temps", "En premier lieu", "Pour finir", "À la fin", "Finalement", "Étape 2", "1re étape", "Dernier", "« Ensuite »", "Ensuite :"]) {
    assert.ok(isStepLabel(label), label);
  }
});

test("step labels: real categories pass, time included", () => {
  for (const label of ["Arguments pour", "Arguments contre", "Avant", "Après", "Avant la réforme", "Après la réforme", "Ce qui est confirmé", "Ce qui reste à décider", "Premier ministre", "Inquiétude", "Usage possible", "Ensuite il faudra payer", "X", "Y"]) {
    assert.ok(!isStepLabel(label), label);
  }
});

test("a sorting question is an order only when two or more categories are steps", () => {
  assert.deepEqual(stepCategories(["D’abord", "Ensuite", "Enfin"]), ["D’abord", "Ensuite", "Enfin"]);
  assert.deepEqual(stepCategories(["Premier temps", "Deuxième temps"]), ["Premier temps", "Deuxième temps"]);
  assert.deepEqual(stepCategories(["Enfin", "Ce qui reste à faire"]), []);
  assert.deepEqual(stepCategories(["Avant la réunion", "Après la réunion"]), []);
});

test("names: capitals inside a sentence, not at its starts", () => {
  assert.deepEqual(namesIn("Quelles conditions le vélo de Lina doit-il respecter ?"), ["Lina"]);
  assert.deepEqual(namesIn("Pour moi, c’est utile. Bien sûr, on peut craindre le pire !"), []);
  assert.deepEqual(namesIn("« Bien sûr, on peut craindre que l’organisation soit compliquée. »"), []);
  assert.deepEqual(namesIn("Selon Nadia : Les créneaux seraient répartis."), ["Nadia"]);
  assert.deepEqual(namesIn("Que pense-t-elle d’Inès et de l’Union européenne ?"), ["Inès", "Union"]);
  assert.deepEqual(namesIn("Inès parle à Madame Martin."), ["Martin"], "a title isn't a name, its sentence start isn't either");
  assert.deepEqual(namesIn("Il prend le train pour Saint-Étienne."), ["Saint", "Étienne"]);
  assert.deepEqual(namesIn("Ils joignent un RIB au dossier."), ["RIB"]);
});

test("the document has a name in another case, accents or form", () => {
  const words = documentWords(["Nadia et Ines vivent à Lyon, près de Saint-Étienne.", "Les Européens joignent un relevé d’identité bancaire."]);
  assert.ok(documentHasName("Inès", words), "accents differ");
  assert.ok(documentHasName("NADIA", words), "case differs");
  assert.ok(documentHasName("Lyonnais", words), "another form of Lyon");
  assert.ok(documentHasName("Europe", words), "the shorter form of Européens");
  assert.ok(documentHasName("Étienne", words));
  assert.ok(documentHasName("RIB", words), "an acronym the document spells out");
  assert.ok(!documentHasName("Lina", words));
  assert.ok(!documentHasName("Marseille", words));
  assert.ok(!documentHasName("CAF", words), "an acronym it doesn't spell");
  assert.ok(!documentHasName("Marion", documentWords(["Le mariage a lieu samedi."])), "a long name needs more than its first letters");
});

test("missing names, each once", () => {
  const words = documentWords(["Nadia parle avec Malik."]);
  assert.deepEqual(missingNames(["Que propose Lina ?", "Lina et Nadia.", "Malik refuse."], words), ["Lina"]);
  assert.deepEqual(missingNames(["Que propose Nadia ?", "Pour moi, rien."], words), []);
});

const doc = {
  title: "Une aide pour le vélo",
  speakers: [{ name: "Nadia" }],
  turns: [{ text: "La mairie aide à acheter un vélo neuf. Il faut joindre la facture." }, { text: "Ensuite, le serment des députés, puis le discours d’Herzog." }],
};
const choiceItem = (stem: string, options: string[]) => ({
  v: 1,
  id: "q2",
  kind: "choice",
  prompt: { text: stem },
  options,
  correctIndex: 0,
  rationale: { whyCorrect: "L’explication cite Lina, qui n’est pas lue.", perOption: options.map((answer) => ({ answer, why: "x" })), evidence: [{ quote: "un vélo neuf", turnIndex: 0 }] },
  targets: { skill: "details" },
});
const classifyItem = (labels: string[]) => ({
  v: 1,
  id: "q7",
  kind: "classify",
  prompt: { text: "Classez chaque événement dans l’ordre où le bulletin le présente." },
  items: [
    { id: "a", text: "Discours d’Herzog." },
    { id: "b", text: "Serment des députés." },
    { id: "c", text: "Annonce d’une commission." },
  ],
  categories: labels.map((label, at) => ({ id: `c${at}`, label })),
  correctCategories: { a: "c0", b: "c1", c: labels.length > 2 ? "c2" : "c1" },
  rationale: { whyCorrect: "x", perOption: [], evidence: [{ quote: "le serment des députés", turnIndex: 1 }] },
  targets: { skill: "details" },
});

test("the part's check: the two cases of 6.5f are refused per question", () => {
  const found = questionTextDefects([choiceItem("Quelles conditions le vélo de Lina doit-il respecter ?", ["Il doit être neuf.", "Il doit être vieux.", "Il doit être rouge.", "Il doit être petit."]), classifyItem(["D’abord", "Ensuite", "Enfin"])], doc);
  assert.deepEqual(found.map((defect) => [defect.code, defect.questionId]), [["name_not_in_document", "q2"], ["sorting_as_order", "q7"]]);
  assert.match(found[0].message, /« Lina »/u);
  assert.match(found[1].message, /remise en ordre/u);
});

test("the part's check: a name only in an option, or only in a category, is refused too", () => {
  const inOption = questionTextDefects([choiceItem("Qui aide à acheter le vélo ?", ["La mairie.", "Le voisin de Lina.", "La banque.", "Personne."])], doc);
  assert.deepEqual(inOption.map((defect) => defect.code), ["name_not_in_document"]);
  const inCategory = questionTextDefects([classifyItem(["Ce que dit Nadia", "Ce que dit Lina"])], doc);
  assert.deepEqual(inCategory.map((defect) => defect.code), ["name_not_in_document"]);
});

test("the part's check: clean questions pass, explanations aren't read", () => {
  const clean = [
    choiceItem("Que doit-on joindre pour l’aide de la mairie ?", ["La facture du vélo.", "Une photo.", "Un devis.", "Rien."]),
    choiceItem("Pourquoi Nadia parle-t-elle d’Herzog ?", ["Pour présenter son discours.", "Pour le critiquer.", "Pour le remplacer.", "Pour l’oublier."]),
    classifyItem(["Ce qui est annoncé", "Ce qui reste à confirmer"]),
  ];
  assert.deepEqual(questionTextDefects(clean, doc), []);
  assert.deepEqual(questionTextDefects("not a list", doc), []);
  assert.deepEqual(questionTextDefects([{ kind: "unknown" }], doc), []);
});
