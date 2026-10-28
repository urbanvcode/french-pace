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
  assert.match(prompts[1].prompt, /JSON invalide/);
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
    /après 6 tentatives/,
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
