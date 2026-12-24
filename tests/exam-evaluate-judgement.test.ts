// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk M.2: the exam route on the real database, with the model stubbed. Written tasks go through the one
// writing judgement; the oral exam keeps its own prompt and path (its own check, as the plan asks).
import "./helpers/server-only-stub";
import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { POST } from "../src/app/api/exams/evaluate/route";
import { GENERATION_PROVIDERS } from "../src/lib/generation/providers";
import { resetCallLimits } from "../src/lib/generation/providers/call-limits";
import type { CompletionRequest } from "../src/lib/generation/providers/types";
import type { AttemptState } from "../src/lib/exam-attempt";

const codex = GENERATION_PROVIDERS["codex-cli"];
const original = codex.complete;
const savedBlock = process.env.FRENCHPREP_BLOCK_AI;
let prompts: string[] = [];
let reworded = 0;
let replyTo: (prompt: string) => string = () => "{}";
beforeEach(() => {
  prompts = [];
  reworded = 0;
  process.env.FRENCHPREP_BLOCK_AI = "0";
  resetCallLimits();
  codex.complete = async (request: CompletionRequest) => {
    // Saying the marking in plain words comes after it and is counted apart; an unreadable reply changes nothing.
    if (request.prompt.startsWith("Un professeur a corrigé")) {
      reworded++;
      return { text: "{}", finish: "stop" as const, model: "stub-model", usage: null, timing: { totalMs: 1, attempts: 1, slow: false } };
    }
    prompts.push(request.prompt);
    return {
      text: replyTo(request.prompt),
      finish: "stop" as const,
      model: "stub-model",
      usage: null,
      timing: { totalMs: 1, attempts: 1, slow: false },
    };
  };
});
afterEach(() => {
  codex.complete = original;
  process.env.FRENCHPREP_BLOCK_AI = savedBlock;
});

const drafts: Record<string, string> = {
  u1: "Bonjour Paul, je te propose un déjeuner samedi. Je suis aller au marché, donc il pleuvait.",
  u2: "Hier, j'ai aidé à la banque alimentaire de mon quartier avec des amis.",
  u3: "Le premier document défend le télétravail, le second le critique. Pour ma part, je préfère un mélange.",
};
const crit = (score: number, band: string) => ({
  score,
  band,
  explanation: "Explication claire.",
  evidence: "Bonjour",
});
function judgementFor(text: string, over: Record<string, unknown> = {}) {
  return {
    onTopic: { verdict: "on_topic", reason: "Le texte répond." },
    level: {
      cefr: "B1",
      evidence: "Phrases simples et liées, quelques erreurs.",
    },
    criteria: {
      task: crit(14, "B1"),
      register: crit(13, "B1"),
      coherence: crit(12, "B1"),
      vocabulary: crit(12, "B1"),
      accuracy: crit(10, "A2"),
    },
    requirements: [
      { requirement: "Répondre", status: "met", evidence: text.slice(0, 12) },
    ],
    corrections: text.includes("donc il pleuvait")
      ? [
          {
            original: "Je suis aller",
            corrected: "Je suis allé",
            explanation: "Participe passé.",
            kind: "error",
            category: "tense",
          },
          {
            original: "donc il pleuvait",
            corrected: "alors qu'il pleuvait",
            explanation: "Pas une conséquence.",
            kind: "error",
            category: "connector",
          },
        ]
      : [],
    connectorAudit: "Contrôlé.",
    taskAchievement: "Réussi.",
    summary: "Clair.",
    nextSteps: ["Relisez les participes."],
    rewrite: text,
    ...over,
  };
}
const draftIn = (prompt: string) =>
  Object.values(drafts).find((text) => prompt.includes(JSON.stringify(text)))!;

async function attempt(
  skill: "writing" | "speaking",
  state: Partial<AttemptState> = {},
) {
  const types =
    skill === "writing"
      ? ["task1", "task2", "task3"]
      : ["task1", "task2", "task3"];
  const units = types.map((type, index) => ({
    id: `u${index + 1}`,
    title: `Tâche ${index + 1}`,
    instructions: `Consigne ${index + 1}`,
    documents: [],
    plan: { id: `u${index + 1}`, type, min: 60, max: 120 },
  }));
  const set = await db.practiceSession.create({
    data: {
      kind: "m2_exam_set",
      questionsJson: JSON.stringify(units),
      metaJson: JSON.stringify({
        config: {
          exam: "tcf",
          skill,
          scope: "full",
          level: "B1",
          theme: "",
          instructions: "",
        },
      }),
    },
  });
  const row = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      status: "completed",
      reference: set.id,
      questionsJson: "[]",
      metaJson: JSON.stringify({
        drafts: skill === "writing" ? drafts : {},
        turns: {},
        recordings: {},
        interrupted: false,
        ...state,
      }),
    },
  });
  return row.id;
}
const call = async (body: object) => {
  const response = await POST(
    new Request("http://127.0.0.1/api/exams/evaluate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return {
    status: response.status,
    body: (await response.json()) as Record<string, unknown>,
  };
};
type Stored = {
  evaluation: {
    tasks: {
      id: string;
      cefr: string;
      criteria: { label: string }[];
      corrections?: { category?: string }[];
    }[];
  };
  result: { estimate: { cefr?: string; status?: string } };
};

test("a written exam: one judgement per task, fixed labels, corrections and a stored level per task", async () => {
  replyTo = (prompt) => JSON.stringify(judgementFor(draftIn(prompt)));
  const id = await attempt("writing");
  const { status, body } = await call({ sessionId: id, provider: "codex-cli" });
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(prompts.length, 3, "one call per task");
  assert.equal(reworded, 3, "then its words, once per task");
  assert.ok(
    prompts.every((prompt) => !/Pas de niveau cible du candidat/.test(prompt)),
    "not the old exam prompt",
  );
  const { evaluation, result } = body as unknown as Stored;
  assert.deepEqual(
    evaluation.tasks.map((t) => t.cefr),
    ["B1", "B1", "B1"],
  );
  assert.deepEqual(
    evaluation.tasks[2].criteria.map((c) => c.label)[0],
    "Comparaison des documents et opinion",
  );
  assert.deepEqual(
    evaluation.tasks[0].criteria.map((c) => c.label),
    [
      "Respect de la consigne",
      "Registre et destinataire",
      "Organisation",
      "Vocabulaire",
      "Grammaire et orthographe",
    ],
  );
  assert.ok(
    evaluation.tasks[0].corrections!.some((c) => c.category === "connector"),
  );
  assert.equal(result.estimate.cefr, "B1");
  const saved = JSON.parse(
    (await db.practiceSession.findUniqueOrThrow({ where: { id } })).metaJson!,
  ) as AttemptState;
  assert.equal(saved.evaluation!.tasks.length, 3);
});

test("a written exam reply with four criteria is repaired instead of failing the evaluation", async () => {
  let first = true;
  replyTo = (prompt) => {
    const value = judgementFor(draftIn(prompt));
    if (first) {
      first = false;
      const { register: _r, ...four } = value.criteria;
      return JSON.stringify({ ...value, criteria: four });
    }
    return JSON.stringify(value);
  };
  const { status } = await call({
    sessionId: await attempt("writing"),
    provider: "codex-cli",
  });
  assert.equal(status, 200);
  assert.equal(prompts.length, 4);
});

test("manual mode for a written exam: one prompt, then the pasted reply goes through the core", async () => {
  const id = await attempt("writing");
  const asked = await call({ sessionId: id, provider: "manual" });
  assert.match(String(asked.body.prompt), /TÂCHE "u1"[\s\S]*TÂCHE "u3"/);
  const response = JSON.stringify({
    tasks: Object.entries(drafts).map(([unit, text]) => ({
      id: unit,
      ...judgementFor(text),
    })),
  });
  const { status, body } = await call({
    sessionId: id,
    provider: "manual",
    response,
  });
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal((body as unknown as Stored).evaluation.tasks.length, 3);
});

test("a manual reply in the earlier exam format is still read the earlier way", async () => {
  const id = await attempt("writing");
  const old = (unit: string) => ({
    id: unit,
    cefr: "B2",
    criteria: Array.from({ length: 5 }, (_, i) => ({
      label: `Critère ${i}`,
      band: "B2",
      feedback: "Bien.",
      evidence: "Bonjour",
    })),
    summary: "Bien.",
  });
  const { status, body } = await call({
    sessionId: id,
    provider: "manual",
    response: JSON.stringify({ tasks: ["u1", "u2", "u3"].map(old) }),
  });
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(
    (body as unknown as Stored).evaluation.tasks[0].criteria[0].label,
    "Critère 0",
  );
});

test("an empty written task is not sent and the estimate is withheld, as before", async () => {
  replyTo = (prompt) => JSON.stringify(judgementFor(draftIn(prompt)));
  const id = await attempt("writing", {
    drafts: { u1: drafts.u1, u2: "", u3: drafts.u3 },
  } as never);
  const { status, body } = await call({ sessionId: id, provider: "codex-cli" });
  assert.equal(status, 200);
  assert.equal(prompts.length, 2);
  assert.equal(
    (body as unknown as Stored).result.estimate.status,
    "insufficient",
  );
});

test("the oral exam keeps its own prompt and path: no audio means content feedback and no level", async () => {
  const speakingTask = (id: string) => ({
    id,
    cefr: "B1",
    criteria: Array.from({ length: 5 }, (_, i) => ({
      label: `Interaction ${i}`,
      band: "B1",
      feedback: "Bien.",
      evidence: "oui",
    })),
    summary: "Échange clair.",
  });
  replyTo = () =>
    JSON.stringify({ tasks: ["u1", "u2", "u3"].map(speakingTask) });
  const id = await attempt("speaking", {
    turns: { u1: [{ role: "candidate", text: "oui" }], u2: [], u3: [] },
  } as never);
  const asked = await call({ sessionId: id, provider: "manual" });
  assert.match(
    String(asked.body.prompt),
    /Évaluation formative TCF Canada speaking/,
  );
  assert.match(
    String(asked.body.prompt),
    /prononciation UNIQUEMENT si l'audio est fourni/,
  );
  const { status, body } = await call({ sessionId: id, provider: "codex-cli" });
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(
    prompts.length,
    1,
    "one call for the whole oral exam, as before",
  );
  const stored = body as unknown as Stored & {
    evaluation: { audioAssessed: boolean };
  };
  assert.equal(stored.evaluation.audioAssessed, false);
  assert.equal(stored.evaluation.tasks[0].criteria[0].label, "Interaction 0");
  assert.equal(stored.result.estimate.status, "insufficient");
});

test("the oral exam still refuses a reply missing a task", async () => {
  replyTo = () => JSON.stringify({ tasks: [] });
  const { status } = await call({
    sessionId: await attempt("speaking"),
    provider: "codex-cli",
  });
  assert.ok(status >= 400);
});
