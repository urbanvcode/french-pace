// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { storyDocuments } from "../src/lib/story-documents";

test("a story written as « Texte A — … : » sections becomes separate documents", () => {
  // As generated today for the vocabulary activity.
  const documents = storyDocuments({
    text: "Texte A — Les notes de Léo : La colocation est meublée et coûte 540 euros par mois. Il doit déménager le 15. Texte B — Le message de la gestionnaire : Pour réserver la colocation, chaque locataire verse une caution de 540 euros à la signature.",
  });
  assert.deepEqual(documents.map((item) => [item.kind, item.title]), [["note", "Les notes de Léo"], ["message", "Le message de la gestionnaire"]]);
  assert.equal(documents[1].text, "Pour réserver la colocation, chaque locataire verse une caution de 540 euros à la signature.");
});

test("structured documents win, and a plain story has none", () => {
  const given = [
    { kind: "note" as const, title: "Notes", text: "La colocation coûte 540 euros." },
    { kind: "message" as const, from: "Mme Martin", to: "Léo", text: "Versez la caution à la signature." },
  ];
  assert.equal(storyDocuments({ text: "Texte A — Autre : ignoré. Texte B — Autre : ignoré.", documents: given }), given);
  assert.deepEqual(storyDocuments({ text: "Léo hésite entre deux logements : il compare les prix. Il décide demain." }), []);
});
