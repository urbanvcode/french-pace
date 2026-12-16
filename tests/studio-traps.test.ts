// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { trapChanges, trapIssue, trapSentence } from "../src/lib/grammar-lab/studio-traps";

const trap = (before: string, after: string, why: string) =>
  trapIssue({ before, after: { text: after }, why }, "traps.items[0]");

test("traps reject instructions presented as learner errors", () => {
  assert.match(
    trap(
      "Aujourd’hui, Lina est malade. Transpose cette phrase dans un récit situé la semaine dernière.",
      "La semaine dernière, Lina était malade.",
      "Pour décrire un état passé, on emploie l’imparfait.",
    )!,
    /consigne/,
  );
});

test("trap explanations must account for every change", () => {
  assert.deepEqual(
    trapChanges(
      "Paul a déjà partir.",
      "Paul était déjà parti.",
    ),
    [
      { removed: ["a"], added: ["etait"] },
      { removed: ["partir"], added: ["parti"] },
    ],
  );
  assert.match(
    trap(
      "Paul a déjà partir.",
      "Paul était déjà parti.",
      "Après l’auxiliaire, il faut un participe passé : parti.",
    )!,
    /« a → etait »/,
  );
  assert.equal(
    trap(
      "Paul a déjà partir.",
      "Paul était déjà parti.",
      "Partir se conjugue avec être : était parti, pas l’infinitif.",
    ),
    null,
  );
  assert.equal(
    trap(
      "Les clés qu’elle avait oublié étaient sur la table.",
      "Les clés qu’elle avait oubliées étaient sur la table.",
      "Avec avoir, le COD placé avant le verbe commande l’accord du participe.",
    ),
    null,
    "an ending change is explained in grammatical terms",
  );
  assert.match(
    trap(
      "Hier, elle a oublié ses clé.",
      "Hier, elle avait oublié ses clés.",
      "L’oubli précède le départ, et clés prend un s au pluriel.",
    )!,
    /« a → avait »/,
    "with several changes, a different auxiliary form must be named",
  );
  assert.equal(
    trap(
      "Nous avons déjà mangé quand il est arrivé.",
      "Nous avions déjà mangé quand il est arrivé.",
      "L’auxiliaire se met à l’imparfait pour marquer l’antériorité.",
    ),
    null,
    "avons → avions is an ending change",
  );
  assert.equal(
    trap(
      "Les voyageuses étaient arrivé avant nous.",
      "Les voyageuses étaient arrivées avant nous.",
      "Avec être, le participe s’accorde avec le sujet : arrivées.",
    ),
    null,
  );
});

test("trap sentences are the learner sentence alone", () => {
  assert.equal(
    trapSentence("Choisir le subjonctif après parce que : « Je pars parce qu’il soit tard. »"),
    "Je pars parce qu’il soit tard.",
  );
  // A quoted gloss is not the learner's error: it is sent back for repair.
  const gloss = "Allez-y-en chercher. (pour dire « allez chercher des pommes là-bas »)";
  assert.equal(trapSentence(gloss), gloss);
  assert.match(trap(gloss, "Allez en chercher là-bas.", "Un seul pronom ici.")!, /sans flèche, guillemets/);
  assert.match(
    trap(
      "Les factures que nous avons reçues sont dans le courrier. → « reçus »",
      "Les factures que nous avons reçues sont dans le courrier.",
      "Le COD placé avant commande l’accord.",
    )!,
    /sans flèche/,
  );
  // One change: the explanation is about it, even without quoting the forms.
  assert.equal(
    trap(
      "Je pars parce qu’il soit tard.",
      "Je pars parce qu’il est tard.",
      "Parce que introduit une cause réelle : on emploie l’indicatif.",
    ),
    null,
  );
});
