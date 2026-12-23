// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { quizKeyIntent, type QuizKeyEvent } from "../src/components/quiz-system/quiz-keyboard";
import {
  QuizConflictError,
  createQuizSession,
  type QuizAdapter,
  type QuizLoaded,
  type QuizMode,
  type QuizSessionConfig,
  type QuizSnapshot,
} from "../src/components/quiz-system/quiz-session";

/* The quiz shell (Chunk 10.1): its rules with fake adapters, its keys, and its files against the design rules. */

type Q = { id: string };
type G = { verdict: "correct" | "partial" | "incorrect" };
type R = { score: number };

const questions: Q[] = [{ id: "a" }, { id: "b" }, { id: "c" }];

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fakeAdapter(loaded: Partial<QuizLoaded<Q, number, G, R>> = {}) {
  const saves: QuizSnapshot<number, G>[] = [];
  const grades: { questionId: string; answer: number; attempt: number }[] = [];
  const finishes: QuizSnapshot<number, G>[] = [];
  const control = {
    saves,
    grades,
    finishes,
    loads: 0,
    failSave: false as boolean | "conflict",
    failGrade: false,
    failFinish: false,
    failLoad: false,
    holdSave: null as Promise<void> | null,
    holdGrade: null as Promise<void> | null,
    holdFinish: null as Promise<void> | null,
  };
  const adapter: QuizAdapter<Q, number, G, R> = {
    load: async () => {
      control.loads += 1;
      if (control.failLoad) throw new Error("load");
      return { questions, ...loaded };
    },
    save: async (snapshot) => {
      saves.push(snapshot);
      if (control.holdSave) await control.holdSave;
      if (control.failSave === "conflict") throw new QuizConflictError();
      if (control.failSave) throw new Error("save");
    },
    grade: async (input) => {
      grades.push(input);
      if (control.holdGrade) await control.holdGrade;
      if (control.failGrade) throw new Error("grade");
      return { verdict: input.answer === 1 ? "correct" : "incorrect" };
    },
    finish: async (snapshot) => {
      finishes.push(snapshot);
      if (control.holdFinish) await control.holdFinish;
      if (control.failFinish) throw new Error("finish");
      return { result: { score: 2 }, grades: { a: { verdict: "correct" }, b: { verdict: "incorrect" } } };
    },
  };
  return { adapter, control };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

async function open(mode: QuizMode, loaded: Partial<QuizLoaded<Q, number, G, R>> = {}, extra: { retryable?: boolean } = {}) {
  const { adapter, control } = fakeAdapter(loaded);
  const session = createQuizSession<Q, number, G, R>({ mode, adapter, ...extra } as QuizSessionConfig<Q, number, G, R>);
  await session.load();
  return { session, control };
}

/* ---- Modes ---- */

test("practice-immediate reveals only once the adapter has graded, and locks that answer", async () => {
  const { session, control } = await open("practice-immediate");
  session.answer("a", 1);
  assert.equal(session.view("a").revealed, false);
  assert.equal(session.view("a").grade, null);
  await session.check();
  assert.deepEqual(control.grades, [{ questionId: "a", answer: 1, attempt: 0 }]);
  assert.equal(session.view("a").revealed, true);
  assert.equal(session.view("a").grade?.verdict, "correct");
  assert.equal(session.view("b").revealed, false);
  session.answer("a", 2);
  assert.equal(session.getState().answers.a, 1, "a graded answer can't change");
});

test("practice-immediate asks for an answer before grading, and never calls the adapter without one", async () => {
  const { session, control } = await open("practice-immediate");
  await session.check();
  assert.equal(control.grades.length, 0);
  assert.deepEqual(session.getState().notice, { kind: "no-answer" });
});

test("a failed grade keeps the answer, shows no verdict, and can be retried", async () => {
  const { session, control } = await open("practice-immediate");
  control.failGrade = true;
  session.answer("a", 1);
  await session.check();
  assert.equal(session.getState().gradeFailed, "a");
  assert.equal(session.getState().answers.a, 1);
  assert.equal(session.view("a").grade, null);
  control.failGrade = false;
  await session.check();
  assert.equal(session.getState().gradeFailed, null);
  assert.equal(session.view("a").grade?.verdict, "correct");
});

for (const mode of ["exam", "practice-batch"] as const) {
  test(`${mode} never holds or shows a grade before the end, even a restored one, and never grades one question`, async () => {
    const { session, control } = await open(mode, {
      saved: { answers: { a: 1 }, grades: { a: { verdict: "correct" } } },
    });
    assert.deepEqual(session.getState().grades, {}, "restored grades are dropped");
    assert.equal(session.view("a").revealed, false);
    assert.equal(session.view("a").grade, null);
    session.answer("b", 2);
    await session.check();
    assert.equal(control.grades.length, 0);
    session.answer("c", 2);
    assert.equal(session.view("b").revealed, false);
    await session.finish();
    assert.equal(session.getState().phase, "finished");
    session.startReview();
    assert.equal(session.getState().phase, "reviewing");
    assert.equal(session.view("a").revealed, true);
    assert.equal(session.view("a").grade?.verdict, "correct");
    assert.equal(session.view("b").grade?.verdict, "incorrect");
    session.answer("a", 3);
    assert.equal(session.getState().answers.a, 1, "nothing changes once over");
  });
}

test("an exam can end with blanks; practice-batch goes to the first open question and says how many", async () => {
  const exam = await open("exam");
  exam.session.answer("a", 1);
  await exam.session.finish();
  assert.equal(exam.control.finishes.length, 1);
  assert.equal(exam.session.getState().phase, "finished");

  const batch = await open("practice-batch");
  batch.session.answer("a", 1);
  batch.session.moveTo(2);
  await batch.session.finish();
  assert.equal(batch.control.finishes.length, 0);
  assert.equal(batch.session.getState().phase, "active");
  assert.equal(batch.session.getState().index, 1);
  assert.deepEqual(batch.session.getState().notice, { kind: "incomplete", missing: 2 });
});

test("review only reads: it shows corrections, moves, and never saves, grades or finishes", async () => {
  const { session, control } = await open("review", {
    saved: { answers: { a: 1 }, grades: { a: { verdict: "correct" } } },
  });
  assert.equal(session.getState().phase, "reviewing");
  assert.equal(session.view("a").grade?.verdict, "correct");
  assert.equal(session.view("a").locked, true);
  session.answer("b", 1);
  session.toggleFlag("a");
  session.moveTo(1);
  await session.check();
  await session.finish();
  await settle();
  assert.equal(session.getState().index, 1);
  assert.equal(session.getState().answers.b, undefined);
  assert.deepEqual(session.getState().flags, []);
  assert.equal(control.saves.length + control.grades.length + control.finishes.length, 0);
});

test("the main action follows the mode, for the button and Enter alike", async () => {
  const immediate = await open("practice-immediate");
  assert.equal(immediate.session.primaryAction(), "check");
  immediate.session.answer("a", 1);
  await immediate.session.check();
  assert.equal(immediate.session.primaryAction(), "next");

  const batch = await open("practice-batch");
  assert.equal(batch.session.primaryAction(), "next");
  batch.session.moveTo(2);
  assert.equal(batch.session.primaryAction(), "finish");

  const exam = await open("exam", { saved: { answers: { a: 1, b: 1, c: 1 } } });
  assert.equal(exam.session.primaryAction(), "finish", "all answered: no need to step to the end");

  const review = await open("review");
  assert.equal(review.session.primaryAction(), "next");
  review.session.moveTo(2);
  assert.equal(review.session.primaryAction(), "exit");
});

test("another try is only there when offered, and counts as a new try", async () => {
  const plain = await open("practice-immediate");
  plain.session.answer("a", 2);
  await plain.session.check();
  plain.session.tryAgain("a");
  assert.equal(plain.session.getState().answers.a, 2);

  const { session, control } = await open("practice-immediate", {}, { retryable: true });
  session.answer("a", 2);
  await session.check();
  session.tryAgain("a");
  assert.equal(session.getState().answers.a, undefined);
  assert.equal(session.view("a").revealed, false);
  session.answer("a", 1);
  await session.check();
  assert.deepEqual(control.grades.map((grade) => grade.attempt), [0, 1]);
});

/* ---- Double presses and races ---- */

test("a double press on check grades once", async () => {
  const { session, control } = await open("practice-immediate");
  const hold = deferred();
  control.holdGrade = hold.promise;
  session.answer("a", 1);
  const first = session.check();
  const second = session.check();
  session.answer("a", 2);
  assert.equal(session.getState().answers.a, 1, "no change while grading");
  hold.resolve();
  await Promise.all([first, second]);
  await session.check();
  assert.equal(control.grades.length, 1);
});

test("a double press on finish finishes once", async () => {
  const { session, control } = await open("exam");
  const hold = deferred();
  control.holdFinish = hold.promise;
  session.answer("a", 1);
  const first = session.finish();
  const second = session.finish();
  hold.resolve();
  await Promise.all([first, second]);
  await session.finish();
  assert.equal(control.finishes.length, 1);
});

test("pressing the same answer twice saves once", async () => {
  const { session, control } = await open("practice-batch");
  session.answer("a", 1);
  session.answer("a", 1);
  await settle();
  assert.equal(control.saves.length, 1);
});

test("saves never overlap, and the latest answers win", async () => {
  const saves: QuizSnapshot<number, G>[] = [];
  const holds = [deferred(), deferred()];
  let running = 0;
  let most = 0;
  const session = createQuizSession<Q, number, G, R>({
    mode: "practice-batch",
    adapter: {
      load: async () => ({ questions }),
      finish: async () => ({ result: { score: 0 } }),
      save: async (snapshot) => {
        const hold = holds[saves.length];
        saves.push(snapshot);
        running += 1;
        most = Math.max(most, running);
        await hold.promise;
        running -= 1;
      },
    },
  });
  await session.load();
  session.answer("a", 1);
  session.answer("a", 2);
  session.answer("a", 3);
  session.answer("b", 4);
  assert.equal(saves.length, 1, "the rest wait for the first");
  holds[0].resolve();
  await settle();
  assert.equal(saves.length, 2, "they merge into one more save");
  assert.deepEqual(saves[1].answers, { a: 3, b: 4 });
  holds[1].resolve();
  await settle();
  assert.equal(most, 1);
  assert.equal(session.getState().save, "saved");
});

test("a change made as a save ends is not lost", async () => {
  const { session, control } = await open("practice-batch");
  const hold = deferred();
  control.holdSave = hold.promise;
  session.answer("a", 1);
  control.holdSave = null;
  hold.resolve();
  await Promise.resolve();
  session.answer("b", 2);
  await settle();
  assert.deepEqual(control.saves.at(-1)?.answers, { a: 1, b: 2 });
  assert.equal(session.getState().save, "saved");
});

/* ---- Failed saves ---- */

test("a failed save says so and keeps the answer; retrying sends the latest", async () => {
  const { session, control } = await open("practice-batch");
  control.failSave = true;
  session.answer("a", 1);
  await settle();
  assert.equal(session.getState().save, "failed");
  assert.equal(session.getState().answers.a, 1);
  session.answer("b", 2);
  await settle();
  assert.equal(session.getState().save, "failed", "the next change tries again, and still fails");
  assert.equal(session.getState().answers.b, 2);
  control.failSave = false;
  await session.retrySave();
  assert.equal(session.getState().save, "saved");
  assert.deepEqual(control.saves.at(-1)?.answers, { a: 1, b: 2 });
});

test("a conflict stops saving, because a retry would overwrite the other tab", async () => {
  const { session, control } = await open("practice-batch");
  control.failSave = "conflict";
  session.answer("a", 1);
  await settle();
  assert.equal(session.getState().save, "conflict");
  const count = control.saves.length;
  session.answer("b", 2);
  await session.retrySave();
  await settle();
  assert.equal(control.saves.length, count);
  assert.equal(session.getState().answers.b, 2);
});

test("finish waits for the running save, then sends what was saved", async () => {
  const { session, control } = await open("exam");
  const hold = deferred();
  control.holdSave = hold.promise;
  session.answer("a", 1);
  const finishing = session.finish();
  await settle();
  assert.equal(control.finishes.length, 0, "not while a save is running");
  assert.equal(session.getState().phase, "finishing");
  session.answer("b", 2);
  assert.equal(session.getState().answers.b, undefined, "no more changes while finishing");
  hold.resolve();
  await finishing;
  assert.equal(control.finishes.length, 1);
  assert.deepEqual(control.finishes[0].answers, { a: 1 });
});

test("finish tries a failed save once more, and doesn't go ahead if it fails again", async () => {
  const { session, control } = await open("exam");
  control.failSave = true;
  session.answer("a", 1);
  await settle();
  const before = control.saves.length;
  await session.finish();
  assert.equal(control.saves.length, before + 1);
  assert.equal(control.finishes.length, 0);
  assert.equal(session.getState().phase, "active");
  assert.equal(session.getState().answers.a, 1);
  control.failSave = false;
  await session.finish();
  assert.equal(session.getState().phase, "finished");
});

test("a failed finish keeps every answer and can be pressed again", async () => {
  const { session, control } = await open("exam");
  control.failFinish = true;
  session.answer("a", 1);
  await session.finish();
  assert.equal(session.getState().phase, "active");
  assert.equal(session.getState().finishFailed, true);
  assert.equal(session.getState().answers.a, 1);
  assert.equal(session.view("a").revealed, false);
  control.failFinish = false;
  await session.finish();
  assert.equal(session.getState().phase, "finished");
  assert.equal(session.getState().finishFailed, false);
});

/* ---- Restoring ---- */

test("saved progress comes back through the adapter", async () => {
  const { session } = await open("practice-immediate", {
    saved: {
      answers: { a: 1, b: 2 },
      grades: { a: { verdict: "correct" } },
      flags: ["b"],
      attempts: { a: 1 },
      index: 1,
    },
  });
  const state = session.getState();
  assert.equal(state.phase, "active");
  assert.equal(state.index, 1);
  assert.deepEqual(state.answers, { a: 1, b: 2 });
  assert.deepEqual(state.flags, ["b"]);
  assert.equal(session.view("a").revealed, true, "already graded: shown, not graded again");
  assert.equal(session.view("b").revealed, false);
});

test("restoring doesn't call save or grade again", async () => {
  const { control } = await open("practice-immediate", {
    saved: { answers: { a: 1 }, grades: { a: { verdict: "correct" } } },
  });
  await settle();
  assert.equal(control.saves.length, 0);
  assert.equal(control.grades.length, 0);
});

test("bad saved progress can't break the quiz: old questions are dropped, the position is kept in range", async () => {
  const late = await open("practice-batch", {
    saved: { answers: { gone: 1, a: 1 }, flags: ["gone"], index: 99 },
  });
  assert.equal(late.session.getState().index, 2);
  assert.deepEqual(late.session.getState().answers, { a: 1 });
  assert.deepEqual(late.session.getState().flags, []);
  const negative = await open("practice-batch", { saved: { index: -3 } });
  assert.equal(negative.session.getState().index, 0);
  const notNumber = await open("practice-batch", { saved: { index: "2" as unknown as number } });
  assert.equal(notNumber.session.getState().index, 0);
});

test("a finished attempt opens on its results, with its grades", async () => {
  const { session } = await open("exam", {
    saved: { answers: { a: 1 } },
    finished: { result: { score: 1 }, grades: { a: { verdict: "correct" } } },
  });
  assert.equal(session.getState().phase, "finished");
  assert.deepEqual(session.getState().result, { score: 1 });
  assert.equal(session.view("a").grade?.verdict, "correct");
});

test("loading runs once for React's double effects; a failed load can be retried; no questions is its own state", async () => {
  const { adapter, control } = fakeAdapter();
  const session = createQuizSession<Q, number, G, R>({ mode: "exam", adapter });
  await Promise.all([session.load(), session.load()]);
  await session.load();
  assert.equal(control.loads, 1);

  const failing = fakeAdapter();
  failing.control.failLoad = true;
  const broken = createQuizSession<Q, number, G, R>({ mode: "exam", adapter: failing.adapter });
  await broken.load();
  assert.equal(broken.getState().phase, "load-failed");
  failing.control.failLoad = false;
  await broken.retryLoad();
  assert.equal(broken.getState().phase, "active");

  const none = await open("exam", { questions: [] });
  assert.equal(none.session.getState().phase, "empty");
});

test("a caller's own idea of a complete answer decides what counts", async () => {
  const { adapter, control } = fakeAdapter();
  const session = createQuizSession<Q, number, G, R>({
    mode: "practice-batch",
    adapter,
    isAnswered: (_question, answer) => (answer ?? 0) >= 10,
  });
  await session.load();
  session.answer("a", 5);
  assert.equal(session.doneCount(), 0);
  session.answer("a", 10);
  assert.equal(session.doneCount(), 1);
  await session.finish();
  assert.equal(control.finishes.length, 0);
});

/* ---- Keys ---- */

const element = (tagName: string, matches: string[] = [], inside = true) => ({
  tagName,
  inside,
  closest: (selector: string) =>
    selector
      .split(",")
      .some((part) => matches.includes(part.trim()) || part.trim().toLowerCase() === tagName.toLowerCase())
      ? {}
      : null,
});
const inQuiz = (target: unknown) => Boolean((target as { inside?: boolean }).inside);
const press = (key: string, target: unknown, extra: Partial<QuizKeyEvent> = {}) =>
  quizKeyIntent({ key, target, ...extra }, inQuiz);

test("1 to 4, the side arrows and Enter mean their quiz action inside the quiz", () => {
  const box = element("DIV");
  assert.deepEqual(press("1", box), { kind: "pick", number: 1 });
  assert.deepEqual(press("4", box), { kind: "pick", number: 4 });
  assert.equal(press("5", box), null);
  assert.equal(press("0", box), null);
  assert.deepEqual(press("ArrowLeft", box), { kind: "move", by: -1 });
  assert.deepEqual(press("ArrowRight", box), { kind: "move", by: 1 });
  assert.deepEqual(press("Enter", box), { kind: "primary" });
  assert.deepEqual(press("2", element("BODY", [], false)), { kind: "pick", number: 2 });
});

test("up and down stay with the page, so long texts still scroll", () => {
  assert.equal(press("ArrowUp", element("DIV")), null);
  assert.equal(press("ArrowDown", element("DIV")), null);
});

test("no shortcut fires in a text field, however it is built", () => {
  for (const target of [
    element("INPUT"),
    element("TEXTAREA"),
    element("SELECT"),
    element("DIV", ["[contenteditable]:not([contenteditable='false'])"]),
    element("DIV", ["[role=textbox]"]),
    element("DIV", ["[role=combobox]"]),
  ])
    for (const key of ["1", "ArrowLeft", "Enter"]) assert.equal(press(key, target), null, `${target.tagName} ${key}`);
});

test("another layer, an opted-out region or a control elsewhere keeps its keys", () => {
  for (const target of [
    element("BUTTON", ["dialog"]),
    element("BUTTON", ["[popover]"]),
    element("DIV", ["[data-quiz-keys='off']"]),
    element("BUTTON", [], false),
    element("A", [], false),
  ])
    assert.equal(press("1", target), null);
});

test("Enter presses a focused button, not the quiz's main action", () => {
  assert.equal(press("Enter", element("BUTTON")), null);
  assert.equal(press("Enter", element("A", ["a[href]"])), null);
  assert.equal(press("Enter", element("DIV", ["[role=radio]"])), null);
  assert.deepEqual(press("Enter", element("DIV", ["[role=radio]", "[role=radio][aria-checked='true']"])), { kind: "primary" });
  assert.deepEqual(press("1", element("BUTTON")), { kind: "pick", number: 1 }, "numbers still pick from a button");
});

test("a control with its own arrow keys keeps them", () => {
  for (const role of ["[role=slider]", "[role=tab]", "[role=menu]", "[role=listbox]"]) {
    assert.equal(press("ArrowRight", element("DIV", [role])), null, role);
  }
  assert.equal(press("ArrowLeft", element("AUDIO")), null);
  assert.equal(press("ArrowLeft", element("DIV", ["[data-quiz-keys='arrows']"])), null);
});

test("browser shortcuts, a held key, typing in another alphabet and a handled key are left alone", () => {
  const box = element("DIV");
  for (const extra of [
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { shiftKey: true },
    { repeat: true },
    { isComposing: true },
    { defaultPrevented: true },
  ]) {
    assert.equal(press("1", box, extra), null, JSON.stringify(extra));
    assert.equal(press("ArrowLeft", box, extra), null, JSON.stringify(extra));
    assert.equal(press("Enter", box, extra), null, JSON.stringify(extra));
  }
});

/* ---- Files ---- */

const folder = "src/components/quiz-system";
const read = (file: string) => fs.readFileSync(file, "utf8");
const own = fs.readdirSync(folder).map((name) => path.join(folder, name).replaceAll("\\", "/"));

test("the shell can't grade: no grader, answer key or expected answer anywhere in it", () => {
  for (const file of own) {
    const source = read(file);
    assert.doesNotMatch(source, /(assess|grade)(Interactive|Written|Exam)|interactive-practice|listening-tasks/, file);
    // The choice renderer's types name the key a grade may carry; tests/choice-renderer.test.ts holds its rules.
    // The same for the other renderers' types and read-only views (10.3); tests/format-renderers.test.ts holds their rules.
    const namesKey = ["/choice.ts", "/formats.ts", "/FormatReview.tsx", "/ReviewViews.tsx"].some((name) => file.endsWith(name));
    if (!namesKey) assert.doesNotMatch(source, /correctIndex|expectedAnswer|acceptedAnswers/, file);
  }
});

test("the shell's files follow the design rules", () => {
  for (const file of own) {
    const source = read(file);
    assert.doesNotMatch(source, /gradient/i, `${file}: gradient`);
    assert.doesNotMatch(source, /#[\da-f]{3,8}\b|\brgba?\(|\bhsla?\(/i, `${file}: colour literal`);
    // Right answers are the one place green is allowed: the 10.3 formats paint them in this one file, the results in theirs, the shell's path marks each right question, and the wide card's corrections mark theirs.
    if (!file.endsWith("/FormatQuestion.module.css") && !file.endsWith("/QuizResults.module.css") && !file.endsWith("/QuizShell.module.css") && !file.endsWith("/StageBody.module.css")) assert.doesNotMatch(source, /green|state-correct/i, `${file}: green`);
    assert.doesNotMatch(source, /@keyframes/, `${file}: own animation`);
    assert.doesNotMatch(source, /transition:[^;]*\d+m?s/, `${file}: literal duration`);
    assert.doesNotMatch(source, /font-size:\s*\d|border-radius:\s*\d/, `${file}: size outside the scale`);
    assert.doesNotMatch(source, /<button|<input|<textarea|from ["']lucide-react/, `${file}: raw control or icon`);
  }
  const words = own.filter((file) => file.endsWith(".tsx")).map(read).join("\n");
  assert.doesNotMatch(words, /Error:|\bprovider\b|\bserver\b|\bHTTP\b|localhost|API/, "no technical wording");
});

test("the sample keeps its keys out of what the shell receives, and grades on the single path", () => {
  const sample = read("src/app/design/quiz/sample-adapter.ts");
  assert.match(sample, /assessInteractiveAnswer/);
  assert.match(sample, /delete question\.correctIndex;/);
  assert.doesNotMatch(read("src/app/design/quiz/QuizSample.tsx"), /correctIndex/);
});

test("a quiz inside a popup keeps its keys there; another popup over the quiz still takes them", () => {
  const holder = { id: "holder" };
  const other = { id: "other" };
  const inside = (layer: unknown) => ({ tagName: "DIV", closest: (selector: string) => (selector.includes("dialog") ? layer : null) });
  const holds = (layer: unknown) => layer === holder;
  assert.deepEqual(quizKeyIntent({ key: "2", target: inside(holder) }, () => true, holds), { kind: "pick", number: 2 });
  assert.deepEqual(quizKeyIntent({ key: "ArrowRight", target: inside(holder) }, () => true, holds), { kind: "move", by: 1 });
  // On the popup's own close button, outside the shell: numbers and arrows still reach the quiz.
  assert.deepEqual(quizKeyIntent({ key: "1", target: inside(holder) }, () => false, holds), { kind: "pick", number: 1 });
  assert.equal(quizKeyIntent({ key: "2", target: inside(other) }, () => true, holds), null);
  assert.equal(quizKeyIntent({ key: "2", target: inside(holder) }, () => true), null);
});

/* ---- A paced exam (13.7): listening holds answers during the audio and only moves forward ---- */

async function openPaced(pace: NonNullable<QuizSessionConfig<Q, number, G, R>["pace"]>) {
  const { adapter } = fakeAdapter();
  const config = { mode: "exam", adapter, pace } as QuizSessionConfig<Q, number, G, R>;
  const session = createQuizSession<Q, number, G, R>(config);
  await session.load();
  return { session, config };
}

test("pace.hold: no answer and no move while the screen's step runs, and no main button", async () => {
  const { session, config } = await openPaced({ hold: true, forwardOnly: true });
  session.answer("a", 1);
  assert.equal(session.getState().answers.a, undefined, "answers wait during the audio");
  assert.equal(session.view("a").locked, true);
  assert.equal(session.primaryAction(), "none");
  session.moveTo(1);
  assert.equal(session.getState().index, 0);
  session.updateConfig({ ...config, pace: { forwardOnly: true } });
  session.answer("a", 1);
  assert.equal(session.getState().answers.a, 1, "answers open once the hold ends");
  assert.equal(session.primaryAction(), "next");
});

test("pace.forwardOnly: only the next question, never back or a jump, while open; free once finished", async () => {
  const { session } = await openPaced({ forwardOnly: true });
  assert.equal(session.forwardOnly(), true);
  session.moveTo(2);
  assert.equal(session.getState().index, 0, "no jump ahead");
  session.moveTo(1);
  assert.equal(session.getState().index, 1);
  session.moveTo(0);
  assert.equal(session.getState().index, 1, "no way back");
  await session.finish();
  session.startReview("a");
  assert.equal(session.forwardOnly(), false);
  session.moveTo(2);
  assert.equal(session.getState().index, 2, "a finished attempt reads freely");
});

test("pace.beforeNext: the move waits for the screen's step, stays when it says no, and ignores a double press", async () => {
  const gate = deferred<boolean>();
  let calls = 0;
  const { session } = await openPaced({
    forwardOnly: true,
    beforeNext: async () => {
      calls += 1;
      return gate.promise;
    },
  });
  session.moveTo(1);
  session.moveTo(1);
  assert.equal(calls, 1, "a second press while the step runs does nothing");
  assert.equal(session.getState().advancing, true);
  assert.equal(session.getState().index, 0);
  gate.resolve(true);
  await settle();
  await settle();
  assert.equal(session.getState().index, 1);
  assert.equal(session.getState().advancing, false);

  const { session: staying } = await openPaced({ forwardOnly: true, beforeNext: async () => false });
  staying.moveTo(1);
  await settle();
  await settle();
  assert.equal(staying.getState().index, 0, "the screen kept the question");
  assert.equal(staying.getState().advancing, false);
});
