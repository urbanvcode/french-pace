// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  modernListeningExercise as exercise,
  approvedListeningReview,
} from "./fixtures/listening-modern";
import { listeningActivity } from "./fixtures/listening-activity";
import {
  listeningSimilarity,
  validateNewListeningExercise,
  reviewListeningExercise,
} from "../src/lib/schedule/listening-quality";
import {
  publicListeningTask,
  listeningAnswerComplete,
  assessListeningTask,
  listeningResponseText,
  validateListeningTask,
} from "../src/lib/listening-tasks";
import { preferredListeningScenes } from "../src/lib/schedule/listening-production";
import { listeningGenerationPrompt } from "../src/lib/schedule/listening-content";
import { validateListeningExercise } from "../src/lib/schedule/listening-content";
import { turnDelivery } from "../src/lib/listening-scene";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";

test("all listening modes and reviewer repairs share grounded inference requirements", async () => {
  for (const listeningQuestionMode of ["mcq", "mixed"] as const) {
    const prompt = listeningGenerationPrompt(
      { ...listeningActivity, listeningQuestionMode },
      [],
      "grounding",
    );
    assert.match(prompt, /Vérifie aussi les présupposés de la question/);
    assert.match(prompt, /repérage, pas une inférence/);
    assert.match(prompt, /les réponses d’inférence restent à déduire/);
  }
  let reviews = 0;
  await reviewListeningExercise(
    exercise,
    listeningActivity,
    [],
    async (prompt) => {
      reviews++;
      assert.match(prompt, /Vérifie aussi les présupposés de la question/);
      assert.match(prompt, /l’id de question ou le passage concerné/);
      return reviews === 1 ? "{}" : JSON.stringify(approvedListeningReview);
    },
  );
  assert.equal(reviews, 2);
});

test("chronology accepts two sequential events in one citation and retrospective narration, leaving semantic checks to review", async () => {
  const transcript =
    "Après avoir vérifié les horaires, on choisira ensemble, puis on réservera. Nous avons déjà comparé les prix.";
  const shared =
    "Après avoir vérifié les horaires, on choisira ensemble, puis on réservera.";
  const task = {
    kind: "chronology" as const,
    items: [
      {
        id: "cost",
        text: "Comparer les prix",
        evidence: "Nous avons déjà comparé les prix.",
      },
      { id: "check", text: "Vérifier les horaires", evidence: shared },
      { id: "choose", text: "Choisir ensemble", evidence: shared },
      { id: "book", text: "Réserver les billets", evidence: shared },
    ],
    correctOrder: ["cost", "check", "choose", "book"],
  };
  assert.doesNotThrow(() => validateListeningTask(task, transcript));
  await assert.rejects(
    () =>
      reviewListeningExercise(
        exercise,
        listeningActivity,
        [],
        async (prompt) => {
          assert.match(prompt, /jamais par la position des citations/);
          assert.match(prompt, /deux actions parallèles/);
          return JSON.stringify({
            ...approvedListeningReview,
            answerSupport: false,
            issues: [
              "Deux vérifications parallèles ne peuvent pas avoir un ordre imposé.",
            ],
          });
        },
      ),
    /answerSupport/,
  );
});

test("source references resolve question and task evidence from the actual dialogue and reject out-of-range references", () => {
  const input = {
    ...exercise,
    questions: exercise.questions.map((q) => ({
      ...q,
      evidence: "Citation à résoudre",
      evidenceTurnIndex: 0,
      ...(q.task
        ? {
            task: {
              ...q.task,
              items: q.task.items.map((item) => ({
                ...item,
                evidence: "À résoudre",
                evidenceTurnIndex: 1,
              })),
            },
          }
        : {}),
    })),
  };
  const result = validateActivityExercise(input, "listening");
  if (result.format !== "listening") throw new Error("wrong format");
  assert.ok(
    result.questions.every((q) => q.evidence === exercise.turns[0].text),
  );
  assert.ok(
    result.questions
      .filter((q) => q.task)
      .every((q) =>
        q.task!.items.every((item) => item.evidence === exercise.turns[1].text),
      ),
  );
  assert.deepEqual(
    result.turns,
    exercise.turns,
    "Citations never rewrite the script",
  );
  assert.throws(
    () =>
      validateActivityExercise(
        {
          ...input,
          questions: input.questions.map((q, i) =>
            i ? q : { ...q, evidenceTurnIndex: 39 },
          ),
        },
        "listening",
      ),
    /Indice de preuve invalide/,
  );
});

test("a complete dialogue can append its uncovered closing replies to the plan, but internal plan gaps remain invalid", () => {
  const withPlan = (indexes: number[]) => ({
    ...exercise,
    dialoguePlan: {
      ...exercise.dialoguePlan!,
      beats: [{ purpose: "Préparer la sortie", turnIndexes: indexes }],
    },
  });
  const closing = validateActivityExercise(
    withPlan(exercise.turns.slice(0, -1).map((_, i) => i)),
    "listening",
  );
  assert.equal(closing.format, "listening");
  if (closing.format !== "listening") throw new Error("wrong format");
  assert.deepEqual(closing.turns, exercise.turns);
  assert.deepEqual(closing.dialoguePlan!.beats.at(-1)!.turnIndexes, [
    exercise.turns.length - 1,
  ]);
  assert.doesNotThrow(() =>
    validateNewListeningExercise(closing, listeningActivity),
  );
  const gap = validateActivityExercise(withPlan([0, 2]), "listening");
  if (gap.format !== "listening") throw new Error("wrong format");
  assert.throws(
    () => validateNewListeningExercise(gap, listeningActivity),
    /Chaque réplique/,
  );
});

test("listening generation recovers provider format and emotion variants without weakening evidence checks", () => {
  const input = {
    ...exercise,
    format: "écoute",
    turns: exercise.turns.map((turn) => ({ ...turn, emotion: "friendly" })),
    questions: exercise.questions.map((q) => ({
      ...q,
      practiceFormat: "translation",
    })),
  };
  const parsed = validateActivityExercise(input, "listening");
  assert.equal(parsed.format, "listening");
  if (parsed.format !== "listening") throw new Error("wrong format");
  assert.ok(parsed.turns.every((turn) => turn.emotion === "neutral"));
  assert.ok(
    parsed.questions.every(
      (q) =>
        q.practiceFormat ===
        (q.responseType === "choice" ? "choice" : "typed_gap"),
    ),
  );
  assert.throws(
    () =>
      validateActivityExercise(
        {
          ...input,
          questions: input.questions.map((q, i) =>
            i
              ? q
              : { ...q, evidence: "An invented statement that nobody said" },
          ),
        },
        "listening",
      ),
    /preuve/,
  );
  const classification = exercise.questions.find(
    (q) => q.task?.kind === "classification",
  )!;
  if (classification.task?.kind !== "classification")
    throw new Error("missing classification");
  const originalTask = classification.task;
  const items = [
    originalTask.items.find(
      (item) =>
        originalTask.kind === "classification" &&
        originalTask.correctCategories[item.id] === "obligation",
    )!,
    originalTask.items.find(
      (item) =>
        originalTask.kind === "classification" &&
        originalTask.correctCategories[item.id] === "recommendation",
    )!,
  ];
  const task = {
    ...originalTask,
    items,
    correctCategories: Object.fromEntries(
      items.map((item) => [
        item.id,
        originalTask.kind === "classification"
          ? originalTask.correctCategories[item.id]
          : "",
      ]),
    ),
  };
  assert.doesNotThrow(() =>
    validateListeningExercise({
      ...exercise,
      questions: exercise.questions.map((q) =>
        q.id === classification.id ? { ...q, task } : q,
      ),
    }),
  );
});

test("freshness review preserves the failing check name for scenario-specific retries", async () => {
  await assert.rejects(
    () =>
      reviewListeningExercise(
        exercise,
        listeningActivity,
        [exercise],
        async () =>
          JSON.stringify({
            ...approvedListeningReview,
            freshSituation: false,
            issues: ["Le contexte est trop proche."],
          }),
      ),
    /freshSituation/,
  );
});

test("new listening variants require a planned dialogue and every mission-specific task", () => {
  assert.equal(
    validateNewListeningExercise(exercise, listeningActivity),
    exercise,
  );
  assert.throws(
    () =>
      validateNewListeningExercise(
        { ...exercise, dialoguePlan: undefined },
        listeningActivity,
      ),
    /dialoguePlan/,
  );
  assert.throws(
    () =>
      validateNewListeningExercise(
        {
          ...exercise,
          questions: exercise.questions.filter(
            (q) => q.task?.kind !== "chronology",
          ),
        },
        listeningActivity,
      ),
    /remise en ordre/,
  );
  assert.throws(
    () =>
      validateNewListeningExercise(
        {
          ...exercise,
          questions: exercise.questions.filter(
            (q) => q.task?.kind !== "classification",
          ),
        },
        listeningActivity,
      ),
    /classement effectif/,
  );
  assert.throws(
    () =>
      validateNewListeningExercise(
        {
          ...exercise,
          questions: exercise.questions.map((q) => ({
            ...q,
            purpose: undefined,
          })),
        },
        listeningActivity,
      ),
    /résumé/,
  );
  assert.throws(
    () =>
      validateNewListeningExercise(
        {
          ...exercise,
          turns: exercise.turns.map((turn) => ({ ...turn, intent: undefined })),
        },
        listeningActivity,
      ),
    /intention/,
  );
});

test("renaming an old dialogue does not pass the novelty check", () => {
  const renamed = {
    ...exercise,
    title: "Un autre titre",
    instructions: "Une autre consigne de compréhension.",
  };
  assert.throws(
    () => validateNewListeningExercise(renamed, listeningActivity, [exercise]),
    /variante récente/,
  );
  assert.equal(
    listeningSimilarity(
      "Un dialogue répété avec un autre titre",
      "Un dialogue répété avec un autre titre",
    ),
    1,
  );
  assert.ok(
    listeningSimilarity(
      "Bonjour, le départ du train est annulé.",
      "Nous visitons le musée cet après-midi.",
    ) < 0.2,
  );
});

test("independent quality review rejects unsupported answers and accepts a clean review", async () => {
  let inspected = "";
  await assert.rejects(
    reviewListeningExercise(exercise, listeningActivity, [], async (prompt) => {
      inspected = prompt;
      return JSON.stringify({
        ...approvedListeningReview,
        answerSupport: false,
        issues: ["La contrainte budgétaire n’est pas étayée."],
      });
    }),
    /budgétaire/,
  );
  assert.match(inspected, /chaque bonne réponse/);
  assert.match(inspected, /niveau CECR/);
  await reviewListeningExercise(exercise, listeningActivity, [], async () =>
    JSON.stringify(approvedListeningReview),
  );
});

test("ordering and sorting keep answers private, persist structured responses and compute fair verdicts", () => {
  const order = exercise.questions.find(
    (q) => q.task?.kind === "chronology",
  )!.task!;
  if (order.kind !== "chronology") throw new Error("Missing chronology");
  const visible = publicListeningTask(order, "attempt");
  assert.ok(!("correctOrder" in visible));
  assert.ok(!("evidence" in visible.items[0]));
  assert.notDeepEqual(
    visible.items.map((item) => item.id),
    order.correctOrder,
  );
  const correct = JSON.stringify({ order: order.correctOrder });
  assert.equal(listeningAnswerComplete({ task: visible }, correct), true);
  assert.equal(assessListeningTask(order, correct).verdict, "correct");
  assert.equal(
    listeningAnswerComplete(
      { task: visible },
      JSON.stringify({ order: ["budget", "budget", "hours", "booking"] }),
    ),
    false,
  );
  assert.match(
    listeningResponseText({ task: visible }, correct),
    /Vérifier le budget → Vérifier les horaires/,
  );
  const classify = exercise.questions.find(
    (q) => q.task?.kind === "classification",
  )!.task!;
  if (classify.kind !== "classification")
    throw new Error("Missing classification");
  assert.equal(
    listeningAnswerComplete(
      { task: classify },
      JSON.stringify({ categories: { budget: "obligation" } }),
    ),
    false,
  );
  const partial = JSON.stringify({
    categories: { ...classify.correctCategories, place: "obligation" },
  });
  assert.equal(assessListeningTask(classify, partial).verdict, "partial");
  assert.ok(
    !assessListeningTask(classify, partial).correction.includes('"categories"'),
  );
  assert.throws(
    () =>
      validateListeningExercise({
        ...exercise,
        questions: exercise.questions.map((q) =>
          q.task?.kind === "chronology"
            ? {
                ...q,
                task: {
                  ...q.task,
                  correctOrder: q.task.correctOrder.map(
                    () => q.task!.items[0].id,
                  ),
                },
              }
            : q,
        ),
      }),
    /exactement une fois/,
  );
  assert.equal(
    turnDelivery({ text: "Tu viens ?", intent: "question" }).pitch,
    4,
  );
  assert.equal(
    turnDelivery({ text: "Tout ira bien.", intent: "reassure" }).pitch,
    -2,
  );
});


test("emotional coherence is independently reviewed and failures request targeted delivery repair", async () => {
  await assert.rejects(() => reviewListeningExercise(exercise, listeningActivity, [], async prompt => {
    assert.match(prompt, /deliveryFit/);
    assert.match(prompt, /aucune diversité émotionnelle obligatoire/);
    return JSON.stringify({ ...approvedListeningReview, deliveryFit: false, issues: ["Le soulagement précède la résolution du problème."] });
  }), /deliveryFit.*soulagement/);
});


test("scene suggestions favour unused families without treating a busy café as a new location", () => {
  const recent = [{ exercise: { scene: { setting: "cafe" } } }, { scene: { setting: "busycafe" } }];
  const suggestions = preferredListeningScenes(recent, ["cafe", "busycafe", "home", "bus", "train", "market", "supermarket", "car", "studio"], "new-scene");
  assert.equal(suggestions.length, 6);
  assert.ok(!suggestions.includes("cafe") && !suggestions.includes("busycafe"));
  assert.ok(!suggestions.includes("studio"));
  assert.deepEqual(preferredListeningScenes(recent, [], "none"), []);
  assert.deepEqual(preferredListeningScenes([], ["studio"], "quiet"), ["studio"]);
});

test("generation plans usable group roles, audio perspective and coherent emotion rather than random effects", () => {
  const prompt = listeningGenerationPrompt(listeningActivity, [], "production-test");
  assert.match(prompt, /de 1 à 4 interlocuteurs/);
  assert.match(prompt, /communicationMode/);
  assert.match(prompt, /listeningPerspective/);
  assert.match(prompt, /ne filtre pas automatiquement tout le groupe/);
  assert.match(prompt, /aucune obligation de variété/);
  for (const scene of ["busycafe", "bus", "train", "market", "supermarket", "reception", "car", "cinema"]) assert.ok(prompt.includes(`"${scene}"`));
});

test("production review rejects mismatched phone perspective alongside emotional incoherence", async () => {
  await assert.rejects(() => reviewListeningExercise(exercise, listeningActivity, [], async prompt => {
    assert.match(prompt, /phone uniquement pour les personnes distantes/);
    assert.match(prompt, /setting décrit le lieu réel au point d’écoute/);
    return JSON.stringify({ ...approvedListeningReview, deliveryFit: false, issues: ["Les voix locales sont filtrées comme des voix distantes."] });
  }), /deliveryFit.*voix locales/);
});


test("MCQ-only listening keeps the chosen goal and rejects written or draggable responses", () => {
  const activity = { ...listeningActivity, listeningQuestionMode: "mcq" as const };
  const mcq = { ...exercise, questions: exercise.questions.filter(question => question.responseType === "choice" && !question.task) };
  assert.equal(validateNewListeningExercise(mcq, activity), mcq);
  assert.throws(() => validateNewListeningExercise(exercise, activity), /QCM uniquement/);
  assert.throws(() => validateNewListeningExercise({ ...mcq, questions: mcq.questions.map((question, index) => index ? question : { ...question, options: question.options.slice(0, 3) }) }, activity), /quatre choix/);
  const prompt = listeningGenerationPrompt(activity, [], "mcq-listening");
  assert.match(prompt, /QCM UNIQUEMENT/);
  assert.match(prompt, /propose quatre séquences/);
  assert.ok(!prompt.includes("MISSIONS INTERACTIVES :"));
  assert.match(listeningGenerationPrompt({ ...listeningActivity, listeningQuestionMode: "mixed" }, [], "mixed-listening"), /FORMATS VARIÉS/);
});


test("combined listening objectives require actual question coverage for every selected goal", () => {
  const activity = { ...listeningActivity, listeningQuestionMode: "mcq" as const, listeningObjectives: ["details", "comparison"] as (typeof exercise.listeningType)[] };
  const combined = { ...exercise, questions: exercise.questions.filter(question => question.responseType === "choice" && !question.task).map((question, index) => ({ ...question, listeningObjective: index % 2 ? "comparison" as const : "details" as const })) };
  assert.equal(validateNewListeningExercise(combined, activity), combined);
  assert.throws(() => validateNewListeningExercise({ ...combined, questions: combined.questions.map(question => ({ ...question, listeningObjective: "details" as const })) }, activity), /comparison/);
  assert.throws(() => validateNewListeningExercise({ ...combined, questions: combined.questions.map((question, index) => index ? question : { ...question, listeningObjective: "chronology" as const }) }, activity), /parmi les objectifs/);
  assert.match(listeningGenerationPrompt(activity, [], "combined"), /OBJECTIFS CHOISIS/);
});

test("a dictation question within a combined listening activity must transcribe exact heard words", () => {
  const combined = { ...exercise, questions: exercise.questions.filter(question => question.responseType === "choice" && !question.task).map((question, index) => index ? question : {
    ...question, listeningObjective: "dictation" as const, responseType: "text" as const, practiceFormat: "typed_gap" as const, options: [], correctIndex: 0, expectedAnswer: exercise.turns[0].text,
  }) };
  assert.equal(validateListeningExercise(combined), combined);
  assert.throws(() => validateListeningExercise({ ...combined, questions: combined.questions.map((question, index) => index ? question : { ...question, expectedAnswer: "Des mots jamais prononcés." }) }), /extrait exact/);
});

test("reviewer typo fixes apply locally and re-reviews only re-check earlier defects", async () => {
  const draft = structuredClone(exercise);
  const original = draft.questions[0].question;
  const typo = original.slice(0, Math.min(12, original.length));
  let prompt = "";
  await reviewListeningExercise(
    draft,
    listeningActivity,
    [],
    async (p) => {
      prompt = p;
      return JSON.stringify({ ...approvedListeningReview, textFixes: [{ from: typo, to: `${typo}✓` }] });
    },
    ["Contrôle qualité de l’écoute (missionFit) : q1 hors sujet"],
  );
  assert.equal(draft.questions[0].question, original.replace(typo, `${typo}✓`));
  assert.match(prompt, /VERSION CORRIGÉE APRÈS CONTRÔLE/);
  assert.match(prompt, /q1 hors sujet/);
  await assert.rejects(
    () =>
      reviewListeningExercise(structuredClone(exercise), listeningActivity, [], async () =>
        JSON.stringify({ ...approvedListeningReview, textFixes: [{ from: "texte absent du brouillon", to: "x" }] }),
      ),
    /Correction de formulation non appliquée/,
  );
});
