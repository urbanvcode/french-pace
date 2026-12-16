// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  generateActivityJson,
  activityRepairPrompt,
} from "../src/lib/schedule/activity-generation";
import { listeningActivity } from "./fixtures/listening-activity";
import {
  modernListeningExercise,
  approvedListeningReview,
} from "./fixtures/listening-modern";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";
import { reviewListeningExercise } from "../src/lib/schedule/listening-quality";

test("activity generation repairs successive independent draft errors automatically and escalates repair reasoning", async () => {
  const issues = [
    "JSON",
    "citation q2",
    "chronology",
    "answerSupport",
    "dialoguePlan",
  ];
  const prompts: { prompt: string; repairing: boolean }[] = [];
  let validations = 0;
  const result = await generateActivityJson(
    "Full original schema",
    listeningActivity,
    async (prompt, repairing) => {
      prompts.push({ prompt, repairing });
      return prompts.length === 1
        ? '{"broken":'
        : JSON.stringify({ generation: prompts.length });
    },
    (value) => {
      validations++;
      const draft = value as { generation: number };
      if (draft.generation < 6) throw new Error(issues[draft.generation - 1]);
      return draft;
    },
  );
  assert.equal(result.generation, 6);
  assert.equal(prompts.length, 6);
  assert.equal(
    validations,
    5,
    "Malformed JSON never reaches the content validator",
  );
  assert.equal(prompts[0].repairing, false);
  assert.ok(prompts.slice(1).every((call) => call.repairing));
  assert.match(prompts[1].prompt, /JSON incomplet/);
  assert.match(prompts[2].prompt, /citation q2/);
  assert.match(prompts[4].prompt, /answerSupport/);
  assert.match(prompts[4].prompt, /Conserve le scénario/);
  assert.doesNotMatch(prompts[4].prompt, /Full original schema/);
});

test("mission failures realign content while novelty failures rebuild from the full constraints", () => {
  for (const issue of [
    "missionFit : wrong topic",
    "freshSituation : repeated context",
  ])
    assert.match(
      activityRepairPrompt(
        listeningActivity,
        issue,
        "draft",
        "original constraints",
      ),
      /CONTEXTE INITIAL : original constraints/,
    );
  const prompt = activityRepairPrompt(
    listeningActivity,
    "evidenceTurnIndex invalid",
    "draft",
    "original constraints",
  );
  assert.match(prompt, /evidenceTurnIndex/);
  assert.match(prompt, /Corrige seulement/);
  assert.doesNotMatch(prompt, /CONTEXTE INITIAL/);
  assert.match(
    activityRepairPrompt(
      listeningActivity,
      "missionFit : wrong topic",
      "draft",
      "constraints",
    ),
    /un objectif absent ou mal évalué ne demande pas à lui seul de reconstruire/,
  );
  assert.match(
    activityRepairPrompt(
      listeningActivity,
      "freshSituation : repeated context",
      "draft",
      "constraints",
    ),
    /reconstruis le scénario/,
  );
});

const unsupportedMotive =
  "Contrôle qualité de l’écoute (missionFit, answerSupport) : q1 attribue aux résidents une motivation non étayée. Le nombre de résidents qui utiliseraient le bac ne précise pas pourquoi. L’inférence doit être remplacée.";

test("unsupported quiz motives repair questions without deleting source facts or rebuilding the scenario", () => {
  const prompt = activityRepairPrompt(
    listeningActivity,
    unsupportedMotive,
    "draft",
    "original constraints",
  );
  assert.match(prompt, /Conserve le scénario, les faits, les répliques/);
  assert.match(prompt, /Remplace les questions signalées/);
  assert.match(
    prompt,
    /Une quantité, une utilisation prévue ou une préférence ne prouve pas à elle seule un motif/,
  );
  assert.match(prompt, /repérage, pas une inférence/);
  assert.doesNotMatch(
    prompt,
    /reconstruis le scénario|RÉPARATION FACTUELLE OBLIGATOIRE|CONTEXTE INITIAL/,
  );

  const factualPrompt = activityRepairPrompt(
    listeningActivity,
    "factualSupport : Une définition non étayée par la source.",
    "draft",
    "constraints",
  );
  assert.match(factualPrompt, /RÉPARATION FACTUELLE OBLIGATOIRE/);
});

test("past novelty and source failures remain regression constraints without widening the current repair", async () => {
  const failures = [
    "freshSituation : repeated context",
    "factualSupport : unsupported source fact",
    unsupportedMotive,
  ];
  let calls = 0;
  await generateActivityJson(
    "original constraints",
    listeningActivity,
    async (prompt) => {
      calls++;
      if (calls === 4) {
        assert.match(prompt, /DÉFAUTS ANTÉRIEURS À NE PAS RÉINTRODUIRE/);
        assert.match(prompt, /freshSituation : repeated context/);
        assert.match(prompt, /factualSupport : unsupported source fact/);
        assert.match(prompt, /Remplace les questions signalées/);
        assert.doesNotMatch(
          prompt,
          /reconstruis le scénario|RÉPARATION FACTUELLE OBLIGATOIRE|CONTEXTE INITIAL/,
        );
      }
      return JSON.stringify({ attempt: calls });
    },
    (value) => {
      const draft = value as { attempt: number };
      if (draft.attempt <= failures.length)
        throw new Error(failures[draft.attempt - 1]);
      return draft;
    },
  );
  assert.equal(calls, 4);
});

test("listening generation accepts a question repair only after a new independent review", async () => {
  const unsupported = structuredClone(modernListeningExercise);
  unsupported.questions[0] = {
    ...unsupported.questions[0],
    question: "Pourquoi Léa veut-elle aller au musée ?",
    options: [
      "Pour son prix réduit.",
      "Pour retrouver un ami.",
      "Pour une exposition.",
      "Pour éviter le cinéma.",
    ],
    evidence: unsupported.turns[1].text,
    explanation: "Le prix du musée expliquerait le choix de Léa.",
  };
  const repaired = structuredClone(modernListeningExercise);
  repaired.questions[0] = {
    ...repaired.questions[0],
    question: "Que peut-on déduire de la limite de retour de Léa ?",
    options: [
      "Toutes les séances ne leur conviennent pas.",
      "Elle préfère le musée.",
      "Le cinéma ferme à vingt-deux heures.",
      "Elle a déjà réservé.",
    ],
    correctIndex: 0,
    listeningObjective: "inference",
    evidence: repaired.turns[2].text,
    explanation:
      "Le retour avant vingt-deux heures impose de choisir un horaire compatible ; toutes les séances ne conviennent donc pas.",
  };
  let calls = 0;
  let reviews = 0;
  const result = await generateActivityJson(
    "original constraints",
    listeningActivity,
    async (prompt) => {
      calls++;
      if (calls === 2) {
        assert.match(prompt, /Remplace les questions signalées/);
        assert.doesNotMatch(prompt, /reconstruis le scénario/);
      }
      return JSON.stringify(calls === 1 ? unsupported : repaired);
    },
    async (value) => {
      const draft = validateActivityExercise(value, "listening");
      if (draft.format !== "listening") throw new Error("Wrong format");
      await reviewListeningExercise(draft, listeningActivity, [], async () => {
        reviews++;
        assert.equal(
          draft.questions[0].question,
          reviews === 1
            ? unsupported.questions[0].question
            : repaired.questions[0].question,
        );
        return JSON.stringify(
          reviews === 1
            ? {
                ...approvedListeningReview,
                missionFit: false,
                answerSupport: false,
                issues: [
                  "q1 attribue une motivation non étayée ; remplacez cette question par une inférence défendable.",
                ],
              }
            : approvedListeningReview,
        );
      });
      return draft;
    },
  );
  assert.equal(calls, 2);
  assert.equal(reviews, 2);
  assert.deepEqual(result.turns, modernListeningExercise.turns);
  assert.deepEqual(result.questions[0], repaired.questions[0]);
  assert.deepEqual(
    result.questions.slice(1),
    JSON.parse(JSON.stringify(modernListeningExercise.questions.slice(1))),
  );
});

test("persistent unsupported answers still exhaust the bounded repairs and never bypass review", async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      generateActivityJson(
        "prompt",
        listeningActivity,
        async () => {
          calls++;
          return JSON.stringify({ attempt: calls });
        },
        () => {
          throw new Error(unsupportedMotive);
        },
      ),
    /après 6 essais/,
  );
  assert.equal(calls, 6);
});

test("activity generation stops on provider failures without consuming semantic-repair retries", async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      generateActivityJson(
        "prompt",
        listeningActivity,
        async () => {
          calls++;
          throw new Error("Provider offline");
        },
        (value) => value,
      ),
    /Provider offline/,
  );
  assert.equal(calls, 1);
});


test("grammar editorial repairs replace only flagged questions and keep decision rules", async () => {
  const activity = { id: "grammar-recall", skill: "grammar", title: "Le plus-que-parfait", minutes: 10 };
  const issue = "editorialQuality : questions[id=etapes-demenagement].question et options : la question donne déjà les événements dans l’ordre attendu ; questions[id=depart-camion].question et options : deux temps sont défendables";
  const prompt = activityRepairPrompt(activity, issue, "draft", "original constraints");
  assert.match(prompt, /RÉPARATION CIBLÉE DES QUESTIONS/);
  assert.match(prompt, /changer ensemble l’énoncé, les options, correctIndex et l’explication/);
  assert.match(prompt, /même verbe/);
  assert.doesNotMatch(prompt, /Le défaut porte sur le contenu et son organisation/);
  let calls = 0;
  const result = await generateActivityJson("original", activity, async () => JSON.stringify({ repaired: ++calls > 1 }), (value) => {
    const draft = value as { repaired: boolean };
    if (!draft.repaired) throw new Error(issue);
    return draft;
  });
  assert.equal(result.repaired, true);
  assert.equal(calls, 2);
});


test("options-only feedback with a question id gets a coherent local replacement", () => {
  const activity = { id: "past", skill: "grammar", title: "Le plus-que-parfait", minutes: 10 };
  for (const path of ["questions[id=chronologie-cartons].options", "questions[2].options", "questions[id=chronologie-cartons].explanation"]) {
    const prompt = activityRepairPrompt(activity, `editorialQuality : ${path} : l’imparfait reste compatible avec les faits ; remplacez cette option.`, "draft", "original");
    assert.match(prompt, /RÉPARATION CIBLÉE DES QUESTIONS/);
    assert.match(prompt, /changer ensemble l’énoncé, les options, correctIndex et l’explication/);
    assert.doesNotMatch(prompt, /Le défaut porte sur le contenu et son organisation/);
    assert.match(prompt, /action en cours/);
  }
});

test("a missionFit-only listening rejection adds the missing question instead of rewriting the scenario", () => {
  const prompt = activityRepairPrompt(
    listeningActivity,
    "Contrôle qualité de l’écoute (missionFit) : « un bail » n’est évoqué que dans la réplique 3 et aucune question ne vérifie que l’élève l’a repéré. Ajoutez une question du quiz portant sur le document signé en juin.",
    "draft",
    "original constraints",
  );
  assert.match(prompt, /Remplace les questions signalées/);
  assert.doesNotMatch(prompt, /reconstruis le scénario|CONTEXTE INITIAL/);
});

test("editorial re-reviews re-check earlier defects and never reject for the planned duration", async () => {
  const { reviewActivityEditorial } = await import("../src/lib/schedule/activity-editorial");
  const prompts: string[] = [];
  await reviewActivityEditorial({ format: "interactive" }, listeningActivity, async (p) => {
    prompts.push(p);
    return JSON.stringify({ approved: true, issues: [] });
  }, ["editorialQuality : titre hors sujet"]);
  assert.match(prompts[0], /VERSION CORRIGÉE APRÈS REVUE/);
  assert.match(prompts[0], /titre hors sujet/);
  assert.match(prompts[0], /ne refuse jamais l’activité pour sa durée/);
  await reviewActivityEditorial({ format: "interactive" }, listeningActivity, async (p) => {
    prompts.push(p);
    return JSON.stringify({ approved: true, issues: [] });
  });
  assert.doesNotMatch(prompts[1], /VERSION CORRIGÉE APRÈS REVUE/);
});

test("editorial suggestions never block; only listed blocking issues reject", async () => {
  const { reviewActivityEditorial } = await import("../src/lib/schedule/activity-editorial");
  const vocabulary = { ...listeningActivity, skill: "vocabulary" };
  let prompt = "";
  await reviewActivityEditorial({ format: "interactive" }, vocabulary, async (p) => {
    prompt = p;
    return JSON.stringify({ approved: false, issues: [], suggestions: ["Les questions 2 et 4 se recoupent."] });
  });
  assert.match(prompt, /issues contient UNIQUEMENT des défauts bloquants/);
  assert.match(prompt, /le principe de la pratique/);
  await assert.rejects(
    () => reviewActivityEditorial({ format: "interactive" }, vocabulary, async () =>
      JSON.stringify({ approved: false, issues: ["Question 1 : deux bonnes réponses."], suggestions: [] })),
    /editorialQuality : Question 1/,
  );
});

test("a draft rejected only for quality ships when rounds run out; critical rejections never ship", async () => {
  const { AcceptableDraftRejection, QualityReviewError } = await import("../src/lib/ai/validated-json");
  let calls = 0;
  const shipped = await generateActivityJson(
    "original",
    listeningActivity,
    async () => JSON.stringify({ version: ++calls }),
    (value) => {
      throw new AcceptableDraftRejection("editorialQuality : titre perfectible", value);
    },
  );
  assert.deepEqual(shipped, { version: 6 });
  await assert.rejects(
    () =>
      generateActivityJson("original", listeningActivity, async () => "{}", () => {
        throw new QualityReviewError("Contrôle qualité de l’écoute (answerSupport) : q1 a deux bonnes réponses", true);
      }),
    /n’a pas pu être validée après 6 essais/,
  );
});

test("once the time budget is spent, the latest quality-only draft ships without another round", async () => {
  const { AcceptableDraftRejection, generateValidatedJson } = await import("../src/lib/ai/validated-json");
  let calls = 0;
  const shipped = await generateValidatedJson(
    "prompt",
    async () => JSON.stringify({ version: ++calls }),
    (value) => {
      throw new AcceptableDraftRejection("editorialQuality : redondance", value);
    },
    undefined,
    { maxAttempts: 6, deadline: Date.now() - 1 },
  );
  assert.equal(calls, 1);
  assert.deepEqual(shipped, { version: 1 });
});
