// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { cutFiner, giveaways, wholeForm } from "../src/lib/atelier/giveaways";
import { gameById } from "../src/lib/atelier/games";
import type { Atelier } from "../src/lib/atelier/schema";

test("a mistake to find stands among pieces of its own size, and its place says nothing", () => {
  const real: [string[], number][] = [
    [["Salut Sonia, en arrivant au centre, j’ai compris que Basile ", "a laissé", " nos dossiers à l’hôtel : on a dû les récupérer."], 1],
    [["Le gardien a rendu le badge à Laurent, puis celui-ci ", "l’avait remercié", "."], 1],
    [["Pendant le trajet du retour, Amandine a raconté une anecdote tandis que Basile ", "avait regardé", " par la fenêtre."], 1],
    [["Hier, nous ", "partions", " à huit heures et le train est arrivé en avance."], 1],
  ];
  const places = new Set<number>();
  for (const [parts, wrong] of real) {
    const cut = cutFiner(parts, wrong);
    assert.equal(cut.parts.join(""), parts.join(""), "the sentence stays whole");
    assert.equal(cut.parts[cut.wrong], parts[wrong]);
    assert.ok(cut.parts.length >= 5 && cut.parts.length <= 12, `${cut.parts.length} pieces`);
    // « ai compris » is one thing to press.
    assert.equal(cut.parts.some((part) => /(?:^|[\s’'])(?:ai|a|est)\s*$/u.test(part)), false, cut.parts.join("|"));
    places.add(cut.wrong);
  }
  assert.ok(places.size > 2, "it isn't always the same one");
});

const step = (id: string, point: string, text: string) => ({ id, point, text, result: "x", moves: [] });
const found = (use: object[]) => giveaways({ points: [{ id: "a", label: "Avant" }, { id: "b", label: "La suite" }], discover: { steps: [] }, play: { steps: [] }, use: { steps: use } } as unknown as Atelier).map(({ id }) => id);
test("a gap whose verb is already told, one small word everywhere, or clocks everywhere: written again", () => {
  assert.deepEqual(found([step("u6", "a", "Le formateur a terminé de ranger ses documents. Quand le groupe a quitté la salle, il ___ (ranger) ses documents.")]), ["u6"]);
  assert.deepEqual(found([step("u1", "a", "En ouvrant son sac, Amandine a vu qu’elle ___ (oublier) le chargeur.")]), []);
  const puis = ["Sophie a fermé la fenêtre, puis elle ___ (reprendre) l’activité.", "Le groupe est entré, puis Claire ___ (lancer) l’exercice.", "Claire a retrouvé le câble, puis elle ___ (rallumer) l’écran."].map((text, index) => step(`u${index}`, "b", text));
  assert.deepEqual(found(puis), ["u1", "u2"], "one « puis » is natural, three give it away");
  assert.deepEqual(found(["À 8 h 10, il ___ (partir).", "À 9 h, elle ___ (manger).", "À 10 h 30, on ___ (dormir)."].map((text, index) => step(`u${index}`, "a", text))), ["u1", "u2"]);
});

test("the two witnesses are never named in what they say", () => {
  const atelier = (text: string) => ({ play: { start: "Claire | Malik", steps: [{ id: "p1", point: "a", text, result: "x", moves: [{ kind: "choice", ask: "Qui peut dire cela ?", options: ["Claire", "Malik"], correct: 0, why: "x" }] }] } }) as unknown as Atelier;
  assert.match(gameById("temoins")!.check!(atelier("Quand je suis arrivée, Malik rangeait encore les câbles.")).join(), /nomme un des deux/u);
  assert.deepEqual(gameById("temoins")!.check!(atelier("Quand je suis entrée, les câbles étaient encore par terre.")), []);
});

test("no lone sign to press, no verb cut from its ending, and an auxiliary keeps its participle", () => {
  const cut = cutFiner(["Quand Lina est arrivée, Marc ", "a imprimé", " les fiches", " ; ", "elles étaient sur la table", "."], 1);
  assert.ok(cut.parts.every((part) => /\p{L}/u.test(part)), cut.parts.join("|"));
  assert.equal(cut.parts[cut.wrong], "a imprimé");
  assert.equal(wholeForm("confirm ait"), "confirmait");
  assert.equal(wholeForm("avait confirmé"), "avait confirmé");
  const lone = { play: { steps: [{ id: "p1", text: "Marc a rangé les listes.", result: "Marc avait rangé les listes.", moves: [{ kind: "spot", ask: "", parts: ["Marc ", "a", " rangé", " les listes."], correct: 1, why: "" }, { kind: "type", ask: "", answer: "avait", accepted: [], choices: ["avait", "rangeait"], why: "" }] }] } } as unknown as Atelier;
  assert.match(gameById("reparer")!.check!(lone).join(), /auxiliaire ET le participe/u);
});
