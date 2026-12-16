// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { keyLengthCounts, wilsonRange } from "../src/lib/generation/eval/key-length";
import { questionsPart } from "../src/lib/generation/recipes/questions";
import { checkQuizItems } from "../src/lib/quiz/checks";
import { fitOptionLengths, type LengthFit } from "../src/lib/quiz/option-length";
import { lengthOptionsRule, questionRepairPrompt, questionsPrompt } from "../src/lib/quiz/question-prompt";

// Chunk 6.5a: code picks the wordings, so the length of an option says nothing about the answer. Fake provider only.

const DOCUMENT = "Le marché ouvre à huit heures le samedi. Les commerçants arrivent une heure avant pour installer leurs stands.";
const QUOTE = "Le marché ouvre à huit heures le samedi";
const KEY = "Le marché ouvre à huit heures chaque samedi matin."; // 50
const WRONG = ["Le marché ferme à huit heures le samedi.", "Le marché ouvre à neuf heures le lundi.", "Le marché est fermé tous les samedis."]; // 40, 39, 37
const SHORT = "Le marché ouvre le samedi à huit."; // 33
const SPARE = "Les commerçants ouvrent seulement pendant les mois les plus chauds."; // 67

type Extras = { keyShort?: unknown; spare?: unknown } | null;
function item(id: string, extras: Extras = { keyShort: SHORT, spare: { answer: SPARE, why: "Le document ne parle jamais de l’été." } }, change: Record<string, unknown> = {}) {
  const options = [KEY, ...WRONG];
  return {
    v: 1,
    id,
    kind: "choice",
    prompt: { text: `Question ${id} : que dit le texte du marché ?` },
    options,
    correctIndex: 0,
    rationale: {
      whyCorrect: "Le texte donne l’heure et le jour.",
      perOption: options.map((answer, index) => ({ answer, why: index ? "Le texte dit autre chose sur ce point." : "Le texte donne cette heure et ce jour." })),
      evidence: [{ quote: QUOTE }],
    },
    targets: { skill: "detail" },
    ...(extras ? { lengthOptions: extras } : {}),
    ...change,
  };
}

type Shipped = ReturnType<typeof item>;
/** A kept question whose key has the given rank. */
const keptAt = (rank: number) => {
  const lengths = [10, 20, 30].map((length, index) => "x".repeat(index < rank ? length : length + 100));
  return { kind: "choice", options: ["k".repeat(50), ...lengths], correctIndex: 0 };
};
/** One question whose set already has every rank but `wanted`, so `wanted` is the least used. */
function fitOne(wanted: number, one = item("q1"), document = DOCUMENT) {
  const kept = [0, 1, 2, 3].filter((rank) => rank !== wanted).map(keptAt);
  const { items, fit } = fitOptionLengths([one], { seed: "one", document, kept });
  assert.equal(fit[0].rank, wanted);
  return { shipped: (items as Shipped[])[0], record: fit[0] };
}
const fitted = (one: ReturnType<typeof item>, document = DOCUMENT) => {
  const { items, fit } = fitOptionLengths([one], { seed: "s", document });
  return { shipped: (items as Shipped[])[0], record: fit[0] };
};
const rankShipped = ({ options, correctIndex }: Shipped) => options.filter((option, index) => index !== correctIndex && option.length < options[correctIndex].length).length;

test("the key reaches each rank from the prepared wordings", () => {
  // Written: key longest. Rank 3 keeps every word the model wrote.
  const top = fitOne(3);
  assert.equal(top.shipped.options[0], KEY);
  assert.deepEqual(top.shipped.options.slice(1), WRONG);
  assert.equal(rankShipped(top.shipped), 3);
  assert.equal(top.record.keyFrom, undefined);
  // Rank 1 can't be reached here: only one longer option on hand.
  assert.deepEqual(top.record.reachable, [0, 2, 3]);
  // Rank 2: the spare replaces a wrong option and the key stays whole.
  const two = fitOne(2);
  assert.equal(two.shipped.options[0], KEY);
  assert.ok(two.shipped.options.includes(SPARE));
  assert.equal(rankShipped(two.shipped), 2);
  // Rank 0: the short wording, and the wrong options are now all longer.
  const zero = fitOne(0);
  assert.equal(zero.shipped.options[0], SHORT);
  assert.equal(rankShipped(zero.shipped), 0);
  assert.equal(zero.record.keyFrom, KEY);
  assert.equal(zero.record.rank, 0);
});

test("a key written shortest moves up through a shorter spare", () => {
  const key = "Le marché ouvre le samedi matin."; // 32
  const others = ["Le marché ferme à huit heures le samedi.", "Le marché ouvre à neuf heures le lundi.", "Le marché est fermé tous les samedis."];
  const one = item("q1", { spare: { answer: "Les stands ferment à midi.", why: "Le document ne parle pas de midi." } }, {
    options: [key, ...others],
    rationale: { whyCorrect: "Le texte le dit.", perOption: [key, ...others].map((answer) => ({ answer, why: "Le texte dit autre chose ici." })), evidence: [{ quote: QUOTE }] },
  });
  const { shipped, record } = fitOne(1, one);
  assert.deepEqual(record.reachable, [0, 1]);
  assert.equal(record.writtenRank, 0);
  assert.equal(rankShipped(shipped), 1);
  assert.deepEqual(record.droppedOption !== undefined, true);
});

/** A question whose wordings can reach all four ranks. */
const FLEX_SHORT = "Le marché ouvre à huit heures, samedi."; // 38: above one wrong option, below two
const flexible = (id: string) => item(id, { keyShort: FLEX_SHORT, spare: { answer: SPARE, why: "Le document ne parle jamais de l’été." } });

test("a set spreads the key over the ranks, whichever way the model leaned", () => {
  assert.equal(FLEX_SHORT.length, 38);
  const ids = ["a", "b", "c", "d"];
  const ranks: number[] = [];
  const changed = new Set<string>();
  for (let seed = 0; seed < 50; seed++) {
    const { items, fit } = fitOptionLengths(ids.map(flexible), { seed: `n${seed}`, document: DOCUMENT });
    assert.deepEqual(fit[0].reachable, [0, 1, 2, 3]);
    assert.deepEqual((items as Shipped[]).map(rankShipped).sort(), [0, 1, 2, 3], "every set of four has each rank once");
    ranks.push(...(items as Shipped[]).map(rankShipped));
    fit.forEach((record) => changed.add(`${record.id}:${record.rank}`));
  }
  assert.ok(changed.size > 4, "which question gets which rank changes with the document");
  const share = (rank: number) => ranks.filter((value) => value === rank).length / ranks.length;
  assert.equal(share(3), 0.25, "longest as often as chance");
  assert.equal(share(0), 0.25, "the shortest must not become the giveaway");
  // The same document gives the same choices on replay.
  assert.deepEqual(fitOptionLengths(ids.map(flexible), { seed: "set", document: DOCUMENT }).fit, fitOptionLengths(ids.map(flexible), { seed: "set", document: DOCUMENT }).fit);
});

test("questions with fewer choices choose first, and the others make room", () => {
  // One question can only be longest; the others can then take the other ranks.
  const fixed = item("stuck", null);
  const { items, fit } = fitOptionLengths([flexible("a"), flexible("b"), fixed, flexible("c")], { seed: "room", document: DOCUMENT });
  assert.equal(fit[2].rank, 3);
  assert.deepEqual((items as Shipped[]).map(rankShipped).sort(), [0, 1, 2, 3]);
});

test("sets of six or seven don't lean to the rank the model wrote", () => {
  const ranks: number[] = [];
  for (let seed = 0; seed < 400; seed++) {
    const ids = ["a", "b", "c", "d", "e", "f"];
    const { fit } = fitOptionLengths(ids.map(flexible), { seed: `six${seed}`, document: DOCUMENT });
    ranks.push(...fit.map((record) => record.rank));
  }
  const share = (rank: number) => ranks.filter((value) => value === rank).length / ranks.length;
  // All written longest, which a plain "keep the written rank" would double.
  assert.ok(Math.abs(share(3) - 0.25) < 0.04, `longest ${share(3)}`);
  assert.ok(Math.abs(share(0) - 0.25) < 0.04, `shortest ${share(0)}`);
});

test("a repair balances against the questions it keeps", () => {
  // Kept: the key longest three times. The replacement should not make it four.
  const kept = [item("k1", null), item("k2", null), item("k3", null)];
  for (let seed = 0; seed < 20; seed++) {
    const { fit } = fitOptionLengths([flexible("r")], { seed: `r${seed}`, document: DOCUMENT, kept });
    assert.notEqual(fit[0].rank, 3);
  }
});

test("the model's own wording ships whenever it is already at its target", () => {
  const key = "Le marché ouvre à huit heures."; // 30: shorter than all three wrong options
  const one = item("q1", { keyShort: "Il ouvre à huit heures.", spare: { answer: SPARE, why: "Le document ne parle jamais de l’été." } }, {
    options: [key, ...WRONG],
    rationale: { whyCorrect: "Le texte le dit.", perOption: [key, ...WRONG].map((answer) => ({ answer, why: "Le texte dit autre chose ici." })), evidence: [{ quote: QUOTE }] },
  });
  const { shipped, record } = fitOne(0, one);
  assert.deepEqual(shipped.options, [key, ...WRONG]);
  assert.equal(record.keyFrom, undefined);
  assert.equal(record.droppedOption, undefined);
});

test("no exact tie is chosen when another wording reaches the same rank", () => {
  // Rank 2 two ways: with a wrong option exactly as long as the key, or with the spare in its place.
  const tied = "Le marché ouvre à neuf heures le lundi matin, ici."; // same length as KEY
  assert.equal(tied.length, KEY.length);
  const options = [KEY, tied, WRONG[0], WRONG[1]];
  const one = item("q1", { spare: { answer: SPARE, why: "Le document ne parle jamais de l’été." } }, {
    options,
    rationale: { whyCorrect: "Le texte le dit.", perOption: options.map((answer) => ({ answer, why: "Le texte dit autre chose ici." })), evidence: [{ quote: QUOTE }] },
  });
  const { shipped } = fitOne(2, one);
  assert.ok(!shipped.options.includes(tied));
  assert.ok(shipped.options.includes(SPARE));
  assert.equal(rankShipped(shipped), 2);
});

test("explanations follow what ships, so the checks ask for no repair", async () => {
  for (const wanted of [0, 1, 2, 3]) {
    const { shipped, record } = fitOne(wanted, flexible("q1"));
    const answers = shipped.rationale.perOption.map((entry) => entry.answer);
    assert.deepEqual([...answers].sort(), [...shipped.options].sort(), `rank ${wanted}`);
    assert.equal(record.lengths[0], shipped.options[0].length);
    assert.deepEqual(await checkQuizItems([shipped], { mode: "new", document: DOCUMENT }), [], `rank ${wanted}`);
  }
  const { shipped } = fitOne(2);
  assert.equal(shipped.rationale.perOption.find((entry) => entry.answer === SPARE)?.why, "Le document ne parle jamais de l’été.");
  assert.ok(shipped.rationale.perOption.every((entry) => !("hadWhy" in entry)));
  assert.equal(shipped.correctIndex, 0);
});

test("extras never reach what ships, on any kind of question", () => {
  const sorting = { id: "o", kind: "order", lengthOptions: { keyShort: "x" } };
  const { items, fit } = fitOptionLengths([item("q1"), sorting, item("q2", null)], { seed: "s", document: DOCUMENT });
  assert.ok((items as Record<string, unknown>[]).every((entry) => !("lengthOptions" in entry)));
  // Sorting questions have no options: nothing to fit and nothing recorded.
  assert.deepEqual(fit.map((record) => record.id), ["q1", "q2"]);
});

test("each bad extra is refused, with its reason, and the question still ships", async () => {
  const why = "Le document ne parle jamais de l’été.";
  const refusedFor = (extras: Extras, document = DOCUMENT): LengthFit => fitted(item("q1", extras), document).record;
  assert.deepEqual(refusedFor({ keyShort: `${KEY} Vraiment.` }).refused, ["short_not_shorter"]);
  assert.deepEqual(refusedFor({ keyShort: WRONG[0] }).refused, ["short_repeats_option"]);
  assert.deepEqual(refusedFor({ keyShort: "Il ouvre à huit heures" }).refused, ["short_other_shape"]);
  assert.deepEqual(refusedFor({ spare: { answer: SPARE, why: "Faux." } }).refused, ["spare_without_why"]);
  assert.deepEqual(refusedFor({ spare: { answer: SPARE } }).refused, ["spare_without_why"]);
  assert.deepEqual(refusedFor({ spare: { answer: WRONG[2], why } }).refused, ["spare_repeats_option"]);
  assert.deepEqual(refusedFor({ spare: { answer: "Les commerçants ouvrent seulement pendant les mois les plus chauds", why } }).refused, ["spare_other_shape"]);
  assert.deepEqual(refusedFor({ spare: { answer: `Les commerçants ${"installent leurs stands en été ".repeat(4)}chaque année.`, why } }).refused, ["spare_too_long"]);
  // The key with a bit added: near twins point at the answer, however true the rest of the set.
  assert.deepEqual(refusedFor({ spare: { answer: `${KEY.slice(0, -1)} et ferme à midi.`, why } }).refused, ["spare_copies_key"]);
  assert.deepEqual(refusedFor({ spare: { answer: `Selon la mairie, ${KEY[0].toLowerCase()}${KEY.slice(1)}`, why } }).refused, ["spare_copies_key"]);
  assert.deepEqual(refusedFor({ spare: { answer: "Rien.", why } }).refused, ["spare_too_short"]);
  // A near twin of a wrong option adds nothing: neither of the two tempts.
  assert.deepEqual(refusedFor({ spare: { answer: `${WRONG[0].slice(0, -1)} en été.`, why } }).refused, ["spare_copies_option"]);
  // Junk of the wrong type is as good as nothing.
  const junk = fitted(item("q1", { keyShort: 3, spare: "x" }));
  assert.deepEqual(junk.shipped.options, [KEY, ...WRONG]);
  assert.equal(junk.record.hadShort, false);
  assert.equal(junk.record.hadSpare, false);
  assert.deepEqual(await checkQuizItems([junk.shipped], { mode: "new", document: DOCUMENT }), []);
});

test("a key that quotes the document is only replaced by a quote", () => {
  const document = `${DOCUMENT} ${KEY}`;
  assert.deepEqual(fitted(item("q1", { keyShort: SHORT }), document).record.refused, ["short_not_a_quote"]);
  assert.deepEqual(fitted(item("q1", { keyShort: SHORT }), `${document} ${SHORT}`).record.refused, []);
});

test("a short wording with no explanation to carry over is refused", () => {
  const one = item("q1", { keyShort: SHORT }, { rationale: { whyCorrect: "Le texte le dit.", perOption: [], evidence: [{ quote: QUOTE }] } });
  assert.deepEqual(fitted(one).record.refused, ["short_key_unexplained"]);
});

test("questions whose wording is the point stay exactly as written", () => {
  const leftAlone = (change: Record<string, unknown>, reason: LengthFit["skipped"]) => {
    const one = item("q1", undefined, change);
    const { shipped, record } = fitted(one);
    assert.deepEqual(shipped.options, one.options);
    assert.equal(record.skipped, reason);
    assert.deepEqual(record.reachable, [record.writtenRank]);
    assert.ok(!("lengthOptions" in shipped));
  };
  leftAlone({ targets: { skill: "dictation" } }, "dictation");
  leftAlone({ prompt: { text: "Quelle phrase emploie correctement le mot marché ?" } }, "same_word");
  leftAlone({ prompt: { text: "Chaque option doit contenir le mot marché : laquelle convient ?" } }, "same_word");
  leftAlone({ options: [KEY, WRONG[0], WRONG[1], "A et B"] }, "points_at_options");
  leftAlone({ options: [KEY, WRONG[0]] }, "not_four_options");
});

test("a skipped question doesn't take a place in the spread, and a question with no extras ships as it came", () => {
  const { fit } = fitOptionLengths(
    [item("d", undefined, { targets: { skill: "dictation" } }), flexible("a"), flexible("b"), flexible("c"), flexible("e")],
    { seed: "set", document: DOCUMENT },
  );
  assert.deepEqual(fit.slice(1).map((record) => record.rank).sort(), [0, 1, 2, 3]);
  const { shipped, record } = fitted(item("q1", null));
  assert.deepEqual(shipped.options, [KEY, ...WRONG]);
  assert.equal(record.rank, 3);
});

test("English options written for the old wording don't ship beside the new one", () => {
  const english = { optionsEnglish: ["a", "b", "c", "d"] };
  const changed = fitOne(0, item("q1", undefined, english)).shipped as Shipped & { optionsEnglish?: string[] };
  assert.equal(changed.optionsEnglish, undefined);
  const kept = fitOne(3, item("q1", undefined, english)).shipped as Shipped & { optionsEnglish?: string[] };
  assert.deepEqual(kept.optionsEnglish, ["a", "b", "c", "d"]);
});

test("a reply that isn't a list, or a question with no usable key, goes on for the checks", () => {
  assert.equal(fitOptionLengths("oops", { seed: "s", document: DOCUMENT }).items, "oops");
  assert.deepEqual(fitOptionLengths("oops", { seed: "s", document: DOCUMENT }).fit, []);
  const { items, fit } = fitOptionLengths([item("q1", undefined, { correctIndex: 9 }), null, 3], { seed: "s", document: DOCUMENT });
  assert.equal((items as Shipped[])[0].correctIndex, 9);
  assert.ok(!("lengthOptions" in (items as Shipped[])[0]));
  assert.deepEqual((items as unknown[]).slice(1), [null, 3]);
  assert.deepEqual(fit, []);
});

// The shared stage: fake completions, counted.
const stageInput = { document: { kind: "reading", title: "Le marché", passages: [{ title: "Le marché", text: DOCUMENT }] }, level: "B1", min: 4, max: 8 };
const stageDeps = { document: stageInput.document };
function runStage(reply: unknown[], repair?: unknown) {
  const prompts: string[] = [];
  const part = questionsPart();
  return part
    .run({
      deps: stageDeps,
      jobInput: stageInput,
      repair,
      complete: async ({ prompt }: { prompt: string }) => {
        prompts.push(prompt);
        return { text: JSON.stringify(reply) };
      },
    } as never)
    .then((output) => ({ output: output as { items: Shipped[]; found: { code: string }[]; lengthFit: LengthFit[] }, prompts, part }));
}

test("the shared stage fits a whole set in its one call and raises no defect for length", async () => {
  // All four keys written longest: a prompt rule alone would leave them there.
  const { output, prompts, part } = await runStage(["q1", "q2", "q3", "q4"].map(flexible));
  assert.equal(prompts.length, 1);
  assert.ok(prompts[0].includes("lengthOptions"));
  assert.deepEqual(output.found, []);
  assert.deepEqual(output.items.map(rankShipped).sort(), [0, 1, 2, 3]);
  assert.equal(output.lengthFit.length, 4);
  assert.ok(output.items.every((entry) => !("lengthOptions" in entry)));
  assert.deepEqual(part.check!(output, {} as never), []);
});

test("a set the model wrote with no extras is left alone: no defect, no repair, no extra call", async () => {
  const { output, prompts, part } = await runStage(["q1", "q2", "q3", "q4"].map((id) => item(id, null)));
  assert.equal(prompts.length, 1);
  assert.deepEqual(output.found, []);
  assert.deepEqual(part.check!(output, {} as never), []);
  assert.ok(output.items.every((entry) => entry.options[0] === KEY));
});

test("a repair of single questions fits the replacements too, and asks for the extras", async () => {
  const previous = { items: ["q1", "q2", "q3", "q4"].map((id) => item(id, null)), found: [], lengthFit: [] };
  const repair = { targets: ["q2", "q3", "q4"], defects: ["q2", "q3", "q4"].map((path) => ({ code: "wrong_key", message: "Faux.", path })), previous };
  const { output, prompts } = await runStage(["q2", "q3", "q4"].map(flexible), repair);
  assert.equal(prompts.length, 1);
  assert.ok(prompts[0].includes("lengthOptions"));
  assert.deepEqual(output.lengthFit.map((record) => record.id), ["q2", "q3", "q4"]);
  assert.ok(output.items.every((entry) => !("lengthOptions" in entry)));
  assert.ok(output.lengthFit.some((record) => record.keyFrom || record.droppedOption));
});

test("both prompts carry the same length rule", () => {
  const document = stageInput.document as Parameters<typeof questionsPrompt>[0]["document"];
  for (const prompt of [questionsPrompt({ document, level: "B1" }), questionRepairPrompt({ document, level: "B1", rejected: [], keptStems: [] })]) {
    assert.ok(prompt.includes(lengthOptionsRule));
    assert.match(prompt, /keyShort/u);
    assert.match(prompt, /"spare"/u);
    assert.match(prompt, /jamais par remplissage/u);
  }
});

test("the report counts longest as the gates do, with ties and shortest apart", () => {
  const q = (lengths: number[], correctIndex = 0) => ({ options: lengths.map((length) => "x".repeat(length)), correctIndex });
  const counts = keyLengthCounts([q([50, 40, 39, 38]), q([40, 40, 30, 20]), q([10, 40, 30, 20]), q([20, 20, 30, 40]), q([25, 40, 30, 20])]);
  assert.equal(counts.questions, 5);
  assert.equal(counts.longest, 1);
  assert.equal(counts.tiedLongest, 1);
  assert.equal(counts.shortest, 1);
  assert.equal(counts.tiedShortest, 1);
  assert.deepEqual(counts.ranks, [2, 1, 1, 1]);
  // The same test as `keysLongest` in the gates.
  const gate = (question: ReturnType<typeof q>) => question.options[question.correctIndex].length > Math.max(...question.options.filter((_, index) => index !== question.correctIndex).map((option) => option.length));
  assert.equal([q([50, 40, 39, 38]), q([40, 40, 30, 20]), q([10, 40, 30, 20]), q([20, 20, 30, 40]), q([25, 40, 30, 20])].filter(gate).length, counts.longest);
  // 50 ≥ 40 × 1.2 is visibly longest; 40 and 40 are not. Second question's top is a tie.
  assert.deepEqual(counts.visiblyLongest, { questions: 4, keys: 1 });
  assert.equal(counts.visiblyShortest.keys, 1);
});

test("the 95% range matches a known value and survives no data", () => {
  assert.deepEqual(wilsonRange(76, 132), { low: 49, high: 66 });
  assert.deepEqual(wilsonRange(20, 20), { low: 84, high: 100 });
  assert.deepEqual(wilsonRange(0, 0), { low: 0, high: 100 });
});

// ---- 6.5c: a short key that loses the opening the wrong options share --------------------------

test("a short key can't lose the opening every option shares, so it never stands alone", () => {
  const because = {
    options: ["Parce que les résultats permettront de choisir un lieu.", "Parce que le maire a déjà choisi.", "Parce que les habitants refusent tout.", "Parce que la salle est trop petite."],
  };
  const record = (keyShort: string, change: { options: string[] }) => {
    const raw = item("q1", { keyShort }, change);
    const perOption = change.options.map((answer) => ({ answer, why: "Le texte le dit ou dit autre chose." }));
    return fitted({ ...raw, rationale: { ...raw.rationale, perOption } }).record;
  };
  assert.deepEqual(record("Les résultats permettront de choisir.", because).refused, ["short_loses_opening"]);
  // Keeping the opening is fine, and so is a new opening where the options never agreed.
  assert.deepEqual(record("Parce que les résultats guideront.", because).refused, []);
  const mixed = { options: ["Les résultats permettront de choisir un lieu.", "Le maire a déjà choisi.", "Parce que les habitants refusent.", "Parce que la salle est petite."] };
  assert.deepEqual(record("Ils permettront de choisir un lieu.", mixed).refused, []);
  // By case or accent the opening is the same.
  const lower = { options: ["Pour éviter un long trajet en voiture.", "Pour payer moins cher.", "Pour voir ses amis.", "Pour gagner du temps."] };
  assert.deepEqual(record("POUR éviter un long trajet.", lower).refused, []);
});

test("the eval counts a key alone in its opening, and only that", () => {
  const alone = keyLengthCounts([{ options: ["Les résultats aident.", "Parce que a.", "Parce que b.", "Parce que c."], correctIndex: 0 }]);
  assert.equal(alone.keyAloneInOpening, 1);
  assert.equal(keyLengthCounts([{ options: ["Parce que x.", "Parce que a.", "Parce que b.", "Parce que c."], correctIndex: 0 }]).keyAloneInOpening, 0);
  assert.equal(keyLengthCounts([{ options: ["Le x.", "Parce que a.", "Le b.", "Parce que c."], correctIndex: 0 }]).keyAloneInOpening, 0);
  assert.equal(keyLengthCounts([{ options: ["Ils x.", "Parce que a.", "Le b.", "Parce que c."], correctIndex: 0 }]).keyAloneInOpening, 0, "the wrong options must agree");
});

test("the record says what a spare replaced, for the with-and-without comparison", () => {
  const spared = fitOptionLengths([item("q1"), item("q2"), item("q3"), item("q4")], { seed: "seed", document: DOCUMENT }).fit.find((entry) => entry.droppedOption);
  assert.ok(spared, "at least one spare shipped");
  assert.equal(spared.spareShipped, SPARE);
  assert.equal(spared.droppedWhy, "Le texte dit autre chose sur ce point.");
});
