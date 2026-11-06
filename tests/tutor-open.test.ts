import { test } from "node:test";
import assert from "node:assert/strict";
import { contextPackSchema } from "../src/lib/tutor/context";
import { contextTitle, fitContext, legacyPrompt, OPEN_TUTOR_EVENT, openTutor } from "../src/lib/tutor/open";

test("whatever a screen hands over fits what the route accepts", () => {
  const fitted = fitContext({
    kind: "selection",
    title: `Un titre\n  ${"très long ".repeat(40)}`,
    text: "x".repeat(10_000),
    learnerAnswer: "a".repeat(900),
    rightAnswer: "b".repeat(900),
  });
  assert.equal(contextPackSchema.safeParse(fitted).success, true);
  assert.ok(fitted.title.length <= 120);
  assert.doesNotMatch(fitted.title, /\n/);
  assert.ok(fitted.text!.length <= 4000);
  assert.ok(fitted.learnerAnswer!.length <= 500);
});

test("a link leaving the app is dropped; one inside it stays", () => {
  for (const href of ["https://ailleurs.test", "//ailleurs.test", "javascript:alert(1)"])
    assert.equal(fitContext({ kind: "screen", title: "t", href }).href, undefined, href);
  assert.equal(fitContext({ kind: "screen", title: "t", href: "/study/1" }).href, "/study/1");
});

test("a chip's title is short and on one line", () => {
  const title = contextTitle("Passage", `Depuis septembre,\n une ville ${"longue ".repeat(30)}`);
  assert.match(title, /^Passage : Depuis septembre, une ville/);
  assert.ok(title.length <= 72);
  assert.match(title, /…$/);
  assert.equal(contextTitle("Mot", "billet"), "Mot : billet");
});

test("openTutor sends one event, with its context fitted", () => {
  const seen: Event[] = [];
  const target = new EventTarget();
  target.addEventListener(OPEN_TUTOR_EVENT, (event) => seen.push(event));
  const realWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = target;
  try {
    openTutor({ draft: "Bonjour", context: { kind: "word", title: "m".repeat(300) } });
    openTutor();
  } finally {
    (globalThis as { window?: unknown }).window = realWindow;
  }
  assert.equal(seen.length, 2);
  const first = (seen[0] as CustomEvent).detail;
  assert.equal(first.draft, "Bonjour");
  assert.ok(first.context.title.length <= 120);
  assert.equal((seen[1] as CustomEvent).detail.context, undefined);
});

test("the old mini gets everything as text while it's still live", () => {
  assert.equal(
    legacyPrompt({
      draft: "Pourquoi ?",
      context: { kind: "quiz-question", title: "Question", text: "Que veut la ville ?", learnerAnswer: "B", rightAnswer: "A" },
    }),
    "Pourquoi ? Contexte : « Que veut la ville ? » Ma réponse : B La bonne réponse : A",
  );
  assert.equal(legacyPrompt({ draft: "Seul" }), "Seul");
  assert.equal(legacyPrompt({}), "");
});
