import assert from "node:assert/strict";
import test from "node:test";
import { listeningQuestionRules } from "../src/lib/generation/recipes/listening-questions";
import type { QuestionDocument } from "../src/lib/quiz/question-prompt";
import { needsSecondLook, neutralSortingIds, orderIsStated, readReviewReply, reviewPrompt, reviewReplySchemaFor } from "../src/lib/quiz/review";
import type { QuizItem } from "../src/lib/quiz/schema";
import type { Activity } from "../src/lib/schedule/planner";

const document: QuestionDocument = {
  kind: "listening",
  title: "Une journée",
  speakers: [{ id: "a", name: "Nora" }],
  turns: [{ speakerId: "a", text: "Je lis le matin et je cours le soir. Le voisin arrose ses plantes." }],
};
const order = (over: Partial<QuizItem> = {}) =>
  ({
    v: 1,
    id: "q1",
    kind: "order",
    prompt: { text: "Dans quel ordre Nora fait-elle ces choses ?" },
    items: [
      { id: "a", text: "Zéro : elle lit" },
      { id: "b", text: "Milieu : elle cuisine" },
      { id: "c", text: "Avant tout : elle court" },
    ],
    correctOrder: ["a", "b", "c"],
    rationale: { whyCorrect: "Le document suit cet ordre.", perOption: [], evidence: [] },
    targets: {},
    ...over,
  }) as QuizItem;
const choice = {
  v: 1,
  id: "q2",
  kind: "choice",
  prompt: { text: "Que fait le voisin ?" },
  options: ["Il court", "Il arrose ses plantes", "Il lit", "Il dort"],
  correctIndex: 1,
  rationale: { whyCorrect: "Il arrose.", perOption: [], evidence: [{ quote: "Le voisin arrose ses plantes", turnIndex: 0 }] },
  targets: {},
} as unknown as QuizItem;
const reply = (entry: object) => JSON.stringify({ solved: [{ id: "q1", answer: null, quote: "Je lis le matin", ...entry }, { id: "q2", answer: 1, quote: "Le voisin arrose ses plantes" }], findings: [] });
const read = (entry: object) => readReviewReply({ reply: reply(entry), document, items: [order(), choice] });

test("order not stated blocks that question, with no second reader", () => {
  const verdict = read({ order: null, orderStated: false });
  const found = verdict.findings.filter((finding) => finding.severity === "blocking");
  assert.deepEqual(found.map(({ id, code }) => ({ id, code })), [{ id: "q1", code: "order_not_stated" }]);
  assert.equal(needsSecondLook(found[0], verdict, [order(), choice]), false);
});

test("every step needs a mark found in the document, whatever orderStated says", () => {
  const stated = (links: (string | null)[]) => read({ order: ["e3", "e2", "e1"], orderStated: true, orderLinks: links }).findings.map((finding) => finding.code);
  assert.deepEqual(stated(["le matin", "le soir"]), []);
  assert.deepEqual(stated(["le matin", null]), ["order_not_stated"]);
  assert.deepEqual(stated(["le matin", "le lendemain"]), ["order_not_stated"]);
  assert.deepEqual(stated(["le matin"]), ["order_not_stated"]);
  assert.equal(orderIsStated({ orderStated: true }, 3, "texte"), true);
  assert.equal(orderIsStated({ orderStated: null, orderLinks: null }, 3, "texte"), true);
  assert.equal(orderIsStated({ orderStated: false, orderLinks: ["texte", "texte"] }, 3, "texte"), false);
});

test("a mark has to be a word of time or sequence, not the event's own words", () => {
  const text = "Je leur ai expliqué les priorités et on a fait un point. Le lendemain, je pars le 3 mai, puis en quittant la ville, j’appelle.";
  assert.equal(orderIsStated({ orderLinks: ["Je leur ai expliqué les priorités", "on a fait un point"] }, 3, text), false);
  assert.equal(orderIsStated({ orderLinks: ["Le lendemain", "puis"] }, 3, text), true);
  assert.equal(orderIsStated({ orderLinks: ["le 3 mai", "en quittant la ville"] }, 3, text), true);
  assert.equal(orderIsStated({ orderLinks: ["puis", "aussi"] }, 3, `${text} aussi`), false);
  assert.equal(orderIsStated({ orderLinks: ["mainte", "puis"] }, 3, `${text} mainte`), false);
});

test("named only as a finding, it is a note: only the blind solve blocks on this", () => {
  const verdict = readReviewReply({
    reply: JSON.stringify({
      solved: [{ id: "q1", answer: null, quote: "Je lis le matin", order: ["e3", "e2", "e1"], orderStated: true }, { id: "q2", answer: 1 }],
      findings: [{ id: "q1", code: "order_not_stated", severity: "blocking", quote: "Je lis le matin", reason: "Pas d’ordre." }],
    }),
    document,
    items: [order(), choice],
  });
  assert.deepEqual(verdict.findings.map(({ code, severity }) => ({ code, severity })), [{ code: "note", severity: "note" }]);
});

test("order not stated wins over an order given anyway, and over a reader's own wrong_key", () => {
  const verdict = readReviewReply({
    reply: JSON.stringify({
      solved: [{ id: "q1", answer: null, quote: "Je lis le matin", order: ["e3", "e2", "e1"], orderStated: false }, { id: "q2", answer: 1 }],
      findings: [{ id: "q1", code: "wrong_key", severity: "blocking", quote: "Je lis le matin", reason: "Faux." }],
    }),
    document,
    items: [order(), choice],
  });
  assert.deepEqual(verdict.findings.map((finding) => finding.code), ["order_not_stated"]);
});

test("a stated order is compared with the key as before, through the neutral ids", () => {
  // Sorted by text: c is e1, b is e2, a is e3. So the key a, b, c reads e3, e2, e1.
  assert.deepEqual(read({ order: ["e3", "e2", "e1"], orderStated: true }).findings, []);
  assert.deepEqual(read({ order: ["e1", "e2", "e3"], orderStated: true }).findings.map((finding) => finding.code), ["wrong_key"]);
});

test("a reply with no orderStated, or in the real ids, reads as it did", () => {
  assert.deepEqual(read({ order: ["a", "b", "c"] }).findings, []);
  assert.deepEqual(read({ order: ["b", "a", "c"], orderStated: null }).findings.map((finding) => finding.code), ["wrong_key"]);
});

test("orderStated false means nothing on a question that doesn't put things in order", () => {
  const classify = {
    ...order(),
    kind: "classify",
    categories: [{ id: "x", label: "X" }, { id: "y", label: "Y" }],
    correctCategories: { a: "x", b: "x", c: "y" },
    correctOrder: undefined,
  } as unknown as QuizItem;
  const verdict = readReviewReply({
    reply: JSON.stringify({ solved: [{ id: "q1", answer: null, quote: "Je lis le matin", orderStated: false, categories: [{ item: "e3", category: "x" }, { item: "e2", category: "x" }, { item: "e1", category: "y" }] }], findings: [] }),
    document,
    items: [classify],
  });
  assert.deepEqual(verdict.findings, []);
});

test("the prompt shows neutral ids in a neutral order, and asks about the order only when one is there", () => {
  const prompt = reviewPrompt({ document, items: [order(), choice], allowedKinds: ["choice", "order"] });
  assert.ok(prompt.includes('{"id":"e1","text":"Avant tout : elle court"}'));
  assert.ok(prompt.includes('{"id":"e3","text":"Zéro : elle lit"}'));
  assert.ok(!prompt.includes('"id":"a"'));
  assert.match(prompt, /orderStated vaut false/u);
  assert.doesNotMatch(prompt, /order_not_stated/u);
  assert.doesNotMatch(reviewPrompt({ document, items: [choice], allowedKinds: ["choice"] }), /orderStated/u);
});

test("the strict reply schema asks for orderStated only on a set with something to sort", () => {
  const solved = (schema: Record<string, unknown>) => (schema as { properties: { solved: { items: { required: string[] } } } }).properties.solved.items.required;
  assert.ok(solved(reviewReplySchemaFor([order(), choice])).includes("orderStated"));
  assert.ok(!solved(reviewReplySchemaFor([choice])).includes("orderStated"));
});

test("neutral ids don't depend on the order the items came in", () => {
  const items = [{ id: "a", text: "B" }, { id: "b", text: "A" }];
  const { shown, toReal } = neutralSortingIds(items);
  assert.deepEqual(shown, neutralSortingIds([...items].reverse()).shown);
  assert.deepEqual(shown.map(({ id }) => toReal(id)), ["b", "a"]);
  assert.equal(toReal("a"), "a");
});

test("the writing rule asks for marked order only, and names what never has one", () => {
  const rules = listeningQuestionRules({ listeningType: "chronology", title: "", objective: "" } as unknown as Activity, true);
  assert.match(rules, /marque l’ordre/u);
  assert.match(rules, /d’abord, puis, ensuite/u);
  assert.match(rules, /une date ou une heure/u);
  assert.match(rules, /Jamais pour des habitudes, des définitions ou l’ordre des phrases/u);
});
