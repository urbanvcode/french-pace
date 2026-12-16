// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import samples from "../src/app/design/quiz/choice-samples.json";
import { choiceKeyAnswer, choiceRowState, speakable, toChoiceQuestion } from "../src/components/quiz-system/choice";
import { quizKeyIntent } from "../src/components/quiz-system/quiz-keyboard";
import { fromActivityQuestion } from "../src/lib/quiz/activity-adapter";
import { choicePromptLayout, quizOptionRows, quizPromptLayout, splitSituation } from "../src/lib/quiz-question-text";

type Row = (typeof samples)[number];
const row = (key: string) => {
  const found = samples.find((item) => item.key === key);
  assert.ok(found, key);
  return found as Row & { instruction?: string; sourceText?: string; errorSpan?: string };
};
const layoutOf = (key: string) => {
  const item = row(key);
  return choicePromptLayout({
    text: item.question,
    instruction: item.instruction,
    sourceText: item.sourceText,
    errorSpan: item.errorSpan,
  });
};

test("a line that only asks the question is never a situation", () => {
  // The old rule put these in a box called « La situation ».
  const old = row("ask-sentence");
  assert.equal(quizPromptLayout({ question: old.question, instruction: old.instruction, sourceText: old.sourceText }).context, undefined);
  assert.equal(
    quizPromptLayout({ question: old.question, instruction: old.instruction, sourceText: old.sourceText }).ask,
    old.question,
  );
  for (const key of ["ask-sentence", "ask-dialogue", "framing-laquelle", "colon-laquelle", "plain", "short-options"])
    assert.equal(layoutOf(key).situation, undefined, key);
  assert.equal(layoutOf("ask-sentence").heading, "Quelle forme complète la phrase ?");
  assert.equal(layoutOf("ask-sentence").instruction, "Complétez la phrase.");
  assert.equal(layoutOf("framing-laquelle").heading, row("framing-laquelle").question);
  assert.equal(layoutOf("colon-laquelle").sentence, undefined);
});

test("a real situation gets its own place, and the task stays the question", () => {
  const onlyScene = layoutOf("situation-sentence");
  assert.match(onlyScene.situation ?? "", /^Le collègue voudrait/);
  assert.equal(onlyScene.heading, row("situation-sentence").instruction);
  assert.equal(onlyScene.instruction, undefined);
  assert.match(onlyScene.sentence ?? "", /___/);

  const sceneAndTask = layoutOf("situation-task-sentence");
  assert.equal(sceneAndTask.situation, "Les meubles ont été déplacés une fois, à huit heures précises.");
  assert.match(sceneAndTask.heading, /^Choisissez la forme qui présente/);
  assert.equal(sceneAndTask.instruction, "Complétez la phrase.");

  const long = layoutOf("long-stem");
  assert.match(long.situation ?? "", /^Un nouvel arrivant.*Il souhaite limiter/);
  assert.equal(long.heading, "Quelle conclusion est la plus prudente ?");
  assert.equal(layoutOf("listen-choose").instruction, "Écoutez et choisissez la phrase entendue.");
});

test("a statement with nothing else to ask stays the question, not a box repeating it", () => {
  const layout = choicePromptLayout({ text: "Il faut que la mairie ___ un local pour les ateliers." });
  assert.equal(layout.situation, undefined);
  assert.equal(layout.heading, "Il faut que la mairie ___ un local pour les ateliers.");
  assert.equal(choicePromptLayout({ text: "La motorisation désigne :" }).situation, undefined);
});

test("older shapes: the sentence loses only its outer marks, and quotations stay in one piece", () => {
  assert.deepEqual(layoutOf("old-straight-quotes"), {
    heading: "Complétez la phrase :",
    sentence: "Puis-je ______ ton stylo pour signer ce document ?",
  });
  assert.equal(layoutOf("old-dashes").sentence, "--- aiment le chocolat sont gourmands.");
  assert.equal(layoutOf("old-quote-question").sentence, "Nous constatons une erreur dans le rapport");
  assert.equal(layoutOf("guillemet-gap").heading, "Complétez la phrase avec le mot qui convient :");
  assert.doesNotMatch(layoutOf("guillemet-gap").sentence ?? "", /[«»]/u);
  const quoted = splitSituation("Un ami écrit : « Le marché ouvre tôt. Il ferme à midi. » Quelle réponse convient ?");
  assert.equal(quoted.situation, "Un ami écrit : « Le marché ouvre tôt. Il ferme à midi. »");
  assert.equal(quoted.ask, "Quelle réponse convient ?");
  assert.deepEqual(sentenceOfMister(), { ask: "Quelle réponse convient ?", situation: "M. Lenoir paie son loyer le lundi." });
  // A question inside a quotation doesn't end the situation, and « M. » doesn't end a sentence.
  assert.equal(
    splitSituation("Un ami demande : « Tu viens ? Il est tard. » Quelle réponse convient ?").ask,
    "Quelle réponse convient ?",
  );
  assert.deepEqual(splitSituation("Quelle réponse donner à M. Lenoir ?"), { ask: "Quelle réponse donner à M. Lenoir ?" });
});
const sentenceOfMister = () => splitSituation("M. Lenoir paie son loyer le lundi. Quelle réponse convient ?");

test("reported speech keeps who speaks, and a highlight is promised only when it can be drawn", () => {
  const speech = layoutOf("reported-speech");
  assert.equal(speech.speaker, "Mina raconte");
  assert.equal(speech.sentence, "J’avais prévu de repeindre la cuisine.");
  assert.match(speech.heading, /^Quelle interprétation/);
  const notice = layoutOf("notice-and-situation");
  assert.equal(notice.speaker, "Une affiche annonce");
  assert.match(notice.situation ?? "", /^Votre voisine/);

  const marked = layoutOf("error-span");
  assert.ok(marked.errorSpan && marked.sentence?.includes(marked.errorSpan));
  const gone = choicePromptLayout({
    text: "Corrigez le passage surligné.",
    sourceText: "Il part.",
    errorSpan: "absent",
  });
  assert.equal(gone.errorSpan, undefined);
  assert.equal(gone.heading, "Corrigez la phrase ci-dessous.");
});

test("every real shape keeps every word of its question", () => {
  const words = (text: string) => text.toLocaleLowerCase("fr").match(/[\p{L}\p{N}]+/gu) ?? [];
  assert.ok(samples.length >= 20);
  for (const item of samples) {
    const layout = layoutOf(item.key);
    const shown = new Set(
      words([layout.situation, layout.heading, layout.instruction, layout.speaker, layout.sentence].filter(Boolean).join(" ")),
    );
    assert.deepEqual(words(item.question).filter((word) => !shown.has(word)), [], item.key);
    assert.ok(layout.heading.trim(), item.key);
  }
});

test("answers keep their stacked layouts: a schedule and true pairs, never other prose", () => {
  assert.deepEqual(quizOptionRows("lundi : courses ; mardi : ménage"), {
    kind: "schedule",
    rows: [
      { day: "lundi", task: "courses" },
      { day: "mardi", task: "ménage" },
    ],
  });
  assert.deepEqual(quizOptionRows("billet : nom ; porte : nom").rows.length, 2);
  assert.deepEqual(quizOptionRows("Il part ; elle reste.").rows, ["Il part ; elle reste."]);
});

const stored = (key: string) => {
  const item = fromActivityQuestion({ ...row(key), id: key } as unknown as Parameters<typeof fromActivityQuestion>[0]);
  assert.equal(item.kind, "choice");
  return item as Extract<typeof item, { kind: "choice" }>;
};

test("what reaches the page holds no key and no explanation", () => {
  const item = stored("english-options");
  const question = toChoiceQuestion(item);
  const text = JSON.stringify(question);
  assert.ok(!("correctIndex" in question));
  assert.ok(!("rationale" in question));
  assert.ok(!text.includes(item.rationale.whyCorrect));
  assert.deepEqual(question.optionsEnglish, item.optionsEnglish);
  assert.equal(question.prompt.textEnglish, row("english-options").questionEnglish);
});

test("the sound to recognise and its wording come through", () => {
  assert.equal(toChoiceQuestion(stored("listen-choose")).audioText, row("listen-choose").audioText);
  assert.equal(toChoiceQuestion(stored("plain")).audioText, undefined);
  assert.equal(toChoiceQuestion(stored("plain"), "other").id, "other");
});

const state = (index: number, answer: number | undefined, revealed: boolean, grade: Parameters<typeof choiceRowState>[0]["grade"]) =>
  choiceRowState({ index, answer, revealed, grade });
const wrong = { verdict: "incorrect" as const, correctIndex: 2 };

test("before the correction, a row is only picked or not, whatever the grade says", () => {
  assert.deepEqual(state(1, 1, false, null), { state: "picked", picked: true });
  assert.deepEqual(state(2, 1, false, null), { state: "idle", picked: false });
  // Exam and batch mode: even a grade that reaches this code draws nothing until revealed.
  assert.deepEqual(state(2, 1, false, wrong), { state: "idle", picked: false });
  assert.deepEqual(state(1, 1, false, wrong), { state: "picked", picked: true });
  assert.deepEqual(state(2, 1, true, null), { state: "idle", picked: false });
});

test("a wrong answer shows the right one from the grade, each with its words", () => {
  assert.deepEqual(state(1, 1, true, wrong), { state: "wrong", note: "Votre réponse", picked: true });
  assert.deepEqual(state(2, 1, true, wrong), { state: "right", note: "Bonne réponse", picked: false });
  assert.deepEqual(state(0, 1, true, wrong), { state: "idle", picked: false });
});

test("a right answer is marked once, and a blank answer still shows the right one", () => {
  const right = { verdict: "correct" as const, correctIndex: 1 };
  assert.deepEqual(state(1, 1, true, right), { state: "right", note: "Votre réponse, juste", picked: true });
  assert.deepEqual(state(2, 1, true, right), { state: "idle", picked: false });
  assert.deepEqual(state(2, undefined, true, wrong), { state: "right", note: "Bonne réponse", picked: false });
  assert.deepEqual(state(1, undefined, true, wrong), { state: "idle", picked: false });
});

test("a grade without a key gives nothing away, and a bad key is ignored", () => {
  const noKey = { verdict: "incorrect" as const };
  assert.deepEqual(state(1, 1, true, noKey), { state: "wrong", note: "Votre réponse", picked: true });
  for (const index of [0, 2, 3]) assert.deepEqual(state(index, 1, true, noKey), { state: "idle", picked: false });
  for (const correctIndex of [-1, 4, 1.5])
    assert.deepEqual(state(0, 1, true, { verdict: "incorrect", correctIndex }), { state: "idle", picked: false });
  // A right verdict means the pick, even if a stored key disagrees.
  const conflict = { verdict: "correct" as const, correctIndex: 3 };
  assert.equal(state(1, 1, true, conflict).state, "right");
  assert.equal(state(3, 1, true, conflict).state, "idle");
  const partial = { verdict: "partial" as const, correctIndex: 2 };
  assert.deepEqual(state(1, 1, true, partial), { state: "picked", note: "Votre réponse, en partie juste", picked: true });
});

test("numbers pick only the answers that exist", () => {
  const question = { id: "q", prompt: { text: "?" }, options: ["a", "b", "c"] };
  assert.equal(choiceKeyAnswer(question, 1), 0);
  assert.equal(choiceKeyAnswer(question, 3), 2);
  assert.equal(choiceKeyAnswer(question, 4), undefined);
});

test("a sentence with a blank isn't read aloud, in any of its stored forms", () => {
  assert.equal(speakable("Il part demain."), true);
  for (const text of ["", "  ", "Il ___ demain.", "Il --- demain.", "Il .......... demain.", "Il {{0}} demain."])
    assert.equal(speakable(text), false, text);
});

test("Enter on the chosen row goes on; on another row it still chooses", () => {
  const radio = (checked: boolean) => ({
    tagName: "BUTTON",
    closest: (selector: string) => {
      if (selector === "[role=radio][aria-checked='true']") return checked ? {} : null;
      return selector.split(",").includes("[role=radio]") ? {} : null;
    },
  });
  assert.deepEqual(quizKeyIntent({ key: "Enter", target: radio(true) }, () => true), { kind: "primary" });
  assert.equal(quizKeyIntent({ key: "Enter", target: radio(false) }, () => true), null);
});

test("the renderer stays inside the system", () => {
  const code = fs.readFileSync("src/components/quiz-system/ChoiceQuestion.tsx", "utf8");
  const css = fs.readFileSync("src/components/quiz-system/ChoiceQuestion.module.css", "utf8");
  const types = fs.readFileSync("src/components/quiz-system/choice.ts", "utf8");
  assert.doesNotMatch(code, /<button|<input|<textarea|contentEditable/);
  assert.doesNotMatch(code, /from "lucide-react"/);
  assert.doesNotMatch(code, /\.correctIndex|correctOption|assessInteractiveAnswer/);
  assert.doesNotMatch(css, /#[\da-f]{3,8}\b|rgba?\(|gradient|state-correct|--green|border-left/i);
  assert.doesNotMatch(css, /font-size:\s*\d|border-radius:\s*[1-9]/);
  assert.match(types, /export type ChoiceQuestionData/);
  assert.doesNotMatch(types.slice(0, types.indexOf("export type ChoiceAnswer")), /correctIndex/);
});
