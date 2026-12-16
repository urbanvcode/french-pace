// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";

export const LAB_SCHEMA_VERSION = 1;
export const LAB_PROMPT_VERSION = "grammar-lab-2";
const id = z
  .string()
  .trim()
  .regex(/^[a-z][a-z0-9-]{0,69}$/);
const text = z.string().trim().min(1).max(2400);
export const labLevel = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);
export const labFamilies = [
  "tense",
  "mood",
  "verb",
  "pronoun",
  "structure",
  "determiner",
  "agreement",
  "preposition",
  "connector",
  "comparison",
  "condition",
  "voice",
  "reported",
  "nonfinite",
  "register",
  "other",
] as const;
export const labFamily = z.enum(labFamilies);
export const labOperations = [
  "explanation",
  "comparison",
  "construction",
  "transformation",
  "replacement",
  "agreement",
  "timeline",
  "table",
] as const;

export const labSentenceSchema = z.object({
  text,
  english: z.string().max(2400).default(""),
  annotations: z
    .array(
      z.object({
        text: z.string().min(1).max(300),
        conceptId: id,
        occurrence: z
          .number()
          .int()
          .min(0)
          .max(40)
          .default(0)
          .describe(
            "Zero-based exact substring index: 0 for the first occurrence, 1 for the second. Count matches inside other words too. Use 0 when text appears only once.",
          ),
      }),
    )
    .max(24)
    .default([]),
});
export type LabSentence = z.infer<typeof labSentenceSchema>;

export const labPlanSchema = z
  .object({
    title: text,
    titleEnglish: text,
    topic: text,
    level: labLevel,
    summary: z.string().trim().min(1).max(350),
    estimatedMinutes: z.number().int().min(3).max(60),
    families: z.array(labFamily).min(1).max(8),
    objectives: z.array(z.object({ id, text })).min(1).max(5),
    concepts: z
      .array(
        z.object({ id, label: text, description: text, family: labFamily }),
      )
      .min(1)
      .max(8),
    prerequisites: z
      .array(
        z.object({
          title: text,
          explanation: text,
          example: labSentenceSchema,
        }),
      )
      .max(5),
    steps: z
      .array(
        z.object({
          id,
          title: text,
          intent: text,
          objectiveIds: z.array(id).min(1).max(5),
          conceptIds: z.array(id).min(1).max(8),
          operations: z.array(z.enum(labOperations)).min(1).max(6),
          depth: z.enum(["core", "detail"]),
        }),
      )
      .min(3)
      .max(9),
    recap: z.array(text).min(1).max(5),
  })
  .superRefine((plan, ctx) => {
    const unique = (values: string[], path: string) => {
      if (new Set(values).size !== values.length)
        ctx.addIssue({
          code: "custom",
          path: [path],
          message: "Identifiants uniques obligatoires.",
        });
    };
    unique(
      plan.objectives.map((x) => x.id),
      "objectives",
    );
    unique(
      plan.concepts.map((x) => x.id),
      "concepts",
    );
    unique(
      plan.steps.map((x) => x.id),
      "steps",
    );
    const objectives = new Set(plan.objectives.map((x) => x.id));
    const concepts = new Set(plan.concepts.map((x) => x.id));
    for (const [index, step] of plan.steps.entries()) {
      if (
        step.objectiveIds.some((x) => !objectives.has(x)) ||
        step.conceptIds.some((x) => !concepts.has(x))
      )
        ctx.addIssue({
          code: "custom",
          path: ["steps", index],
          message: "Objectif ou concept inconnu.",
        });
    }
    if (plan.steps.filter((x) => x.depth === "core").length < 3)
      ctx.addIssue({
        code: "custom",
        path: ["steps"],
        message: "Au moins trois étapes essentielles.",
      });
    for (const objective of plan.objectives)
      if (
        !plan.steps.some(
          (s) => s.depth === "core" && s.objectiveIds.includes(objective.id),
        )
      )
        ctx.addIssue({
          code: "custom",
          path: ["objectives"],
          message: `Objectif non enseigné dans le parcours essentiel : ${objective.id}.`,
        });
  });
export type LabPlan = z.infer<typeof labPlanSchema>;

const base = {
  id,
  title: text,
  conceptIds: z.array(id).min(1).max(8),
  objectiveIds: z.array(id).min(1).max(5),
};
const explanation = z.object({
  ...base,
  type: z.literal("explanation"),
  paragraphs: z.array(labSentenceSchema).min(1).max(4),
  examples: z.array(labSentenceSchema).max(4),
});
const comparison = z.object({
  ...base,
  type: z.literal("comparison"),
  sides: z
    .array(
      z.object({
        conceptId: id,
        title: text,
        meaning: text,
        example: labSentenceSchema,
      }),
    )
    .min(2)
    .max(4),
  takeaway: text,
});
const construction = z.object({
  ...base,
  type: z.literal("construction"),
  patterns: z
    .array(
      z.object({
        label: text,
        conceptId: id,
        parts: z
          .array(
            z.object({
              label: text,
              text: z.string().min(1).max(500),
              role: z.enum([
                "subject",
                "verb",
                "auxiliary",
                "participle",
                "stem",
                "ending",
                "pronoun",
                "connector",
                "complement",
                "clause",
                "other",
              ]),
            }),
          )
          .min(1)
          .max(12),
        example: labSentenceSchema,
        note: text,
      }),
    )
    .min(1)
    .max(6),
});
const transformation = z.object({
  ...base,
  type: z.literal("transformation"),
  steps: z
    .array(
      z.object({
        instruction: text,
        before: labSentenceSchema,
        after: labSentenceSchema,
      }),
    )
    .min(1)
    .max(6),
  relation: z.enum(["equivalent", "meaning-change", "correction"]),
  note: text,
});
const replacement = z.object({
  ...base,
  type: z.literal("replacement"),
  mappings: z
    .array(
      z.object({
        before: labSentenceSchema,
        after: labSentenceSchema,
        from: text,
        to: text,
        conceptId: id,
        explanation: text,
        retained: z.array(text).max(5),
      }),
    )
    .min(1)
    .max(6),
});
const agreement = z.object({
  ...base,
  type: z.literal("agreement"),
  example: labSentenceSchema,
  controller: text,
  target: text,
  features: text,
  explanation: text,
});
const timeline = z.object({
  ...base,
  type: z.literal("timeline"),
  events: z
    .array(
      z.object({
        id,
        label: text,
        conceptId: id,
        position: z.enum(["earlier", "ongoing", "reference", "later"]),
        example: labSentenceSchema,
      }),
    )
    .min(2)
    .max(5),
  explanation: text,
});
const table = z.object({
  ...base,
  type: z.literal("table"),
  purpose: z.enum(["paradigm", "inventory", "agreement", "reference"]),
  columns: z.array(text).min(1).max(5),
  rows: z
    .array(
      z.object({ key: id, label: text, cells: z.array(text).min(1).max(5) }),
    )
    .min(1)
    .max(12),
  paradigm: z
    .object({
      lemma: text,
      mood: z.enum([
        "indicatif",
        "subjonctif",
        "conditionnel",
        "impératif",
        "infinitif",
        "participe",
        "gérondif",
      ]),
      tense: text,
    })
    .optional(),
  note: text,
});
export const labBlockSchema = z.discriminatedUnion("type", [
  explanation,
  comparison,
  construction,
  transformation,
  replacement,
  agreement,
  timeline,
  table,
]);
export type LabBlock = z.infer<typeof labBlockSchema>;

export function hasRenewableExamples(block: LabBlock) {
  return (
    block.type !== "table" &&
    (block.type !== "explanation" || block.examples.length > 0)
  );
}
/** Fields that an example refresh may not silently rewrite. */
export function labExampleScaffold(block: LabBlock): unknown {
  const base = {
    id: block.id,
    title: block.title,
    type: block.type,
    conceptIds: block.conceptIds,
    objectiveIds: block.objectiveIds,
  };
  switch (block.type) {
    case "explanation":
      return {
        ...base,
        paragraphs: block.paragraphs,
        count: block.examples.length,
      };
    case "comparison":
      return {
        ...base,
        takeaway: block.takeaway,
        sides: block.sides.map(({ example: _example, ...side }) => side),
      };
    case "construction":
      return {
        ...base,
        patterns: block.patterns.map((p) => ({
          label: p.label,
          conceptId: p.conceptId,
          note: p.note,
          parts: p.parts.map(({ text: _text, ...part }) => part),
        })),
      };
    case "transformation":
      return {
        ...base,
        relation: block.relation,
        note: block.note,
        instructions: block.steps.map((s) => s.instruction),
      };
    case "replacement":
      return { ...base, concepts: block.mappings.map((m) => m.conceptId) };
    case "agreement":
      return {
        ...base,
        features: block.features,
        explanation: block.explanation,
      };
    case "timeline":
      return {
        ...base,
        explanation: block.explanation,
        events: block.events.map(({ example: _example, ...event }) => event),
      };
    case "table":
      return block;
  }
}

export function normalizeLabAnswer(value: string) {
  // Accents, grammar endings, word order and hyphens remain significant.
  return value
    .normalize("NFC")
    .replace(/[’‘]/g, "'")
    .replace(/\s*'\s*/g, "'")
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/u, "")
    .trim()
    .toLocaleLowerCase("fr");
}
export const labCheckSchema = z
  .object({
    id,
    objectiveId: id,
    conceptIds: z.array(id).min(1).max(8),
    kind: z.enum(["choice", "gap", "order", "transform", "repair", "matching"]),
    prompt: text,
    sentence: z.string().max(1500).default(""),
    english: z.string().max(1500).default(""),
    options: z
      .array(z.object({ text, feedback: text }))
      .max(4)
      .default([]),
    correctIndex: z.number().int().min(0).max(3).optional(),
    expectedAnswer: z.string().max(1500).default(""),
    acceptedAnswers: z.array(text).max(8).default([]),
    tokens: z.array(text).max(24).default([]),
    pairs: z
      .array(z.object({ left: text, right: text, feedback: text }))
      .max(6)
      .default([]),
    completed: labSentenceSchema.optional(),
    explanation: text,
    hint: text,
    feedbackRules: z
      .array(z.object({ answer: text, explanation: text }))
      .max(8)
      .default([]),
  })
  .superRefine((check, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (check.kind === "choice") {
      if (
        check.options.length < 2 ||
        check.correctIndex === undefined ||
        check.correctIndex >= check.options.length
      )
        issue(
          "Deux à quatre choix et un indice correct valide sont obligatoires.",
        );
      if (
        new Set(check.options.map((x) => normalizeLabAnswer(x.text))).size !==
        check.options.length
      )
        issue("Les choix doivent être distincts.");
    } else if (check.kind === "matching") {
      if (
        check.pairs.length < 2 ||
        new Set(check.pairs.map((x) => x.left)).size !== check.pairs.length ||
        new Set(check.pairs.map((x) => x.right)).size !== check.pairs.length
      )
        issue("Deux à six associations uniques sont obligatoires.");
    } else if (!check.expectedAnswer.trim())
      issue("Réponse attendue obligatoire.");
    if (check.kind === "gap") {
      if ((check.sentence.match(/___/g) || []).length !== 1 || !check.completed)
        issue(
          "Une lacune ___ unique et sa phrase complétée sont obligatoires.",
        );
      else if (
        normalizeLabAnswer(
          check.sentence.replace("___", check.expectedAnswer),
        ) !== normalizeLabAnswer(check.completed.text)
      )
        issue(
          "La réponse doit reconstruire exactement la phrase complétée, sujet et élision inclus.",
        );
    }
    if (
      check.kind === "repair" &&
      normalizeLabAnswer(check.sentence) ===
        normalizeLabAnswer(check.expectedAnswer)
    )
      issue("Une correction doit modifier une vraie erreur.");
    if (check.kind === "order") {
      const signature = (s: string) =>
        normalizeLabAnswer(s).split(" ").sort().join("|");
      if (
        check.tokens.length < 2 ||
        signature(check.tokens.join(" ")) !== signature(check.expectedAnswer)
      )
        issue(
          "Les étiquettes doivent reconstruire la réponse sans mot manquant.",
        );
    }
  });
export type LabCheck = z.infer<typeof labCheckSchema>;
/**
 * The formats a learner answers with a click. `labCheckSchema` still accepts `gap`, `transform` and
 * `repair` so a lesson or series stored before this rule opens as it was (only to be read); new
 * content is checked with `assertClickOnlyChecks` and never uses them.
 */
export const LAB_CLICK_KINDS = ["choice", "order", "matching"] as const;
export const isLabClickKind = (kind: LabCheck["kind"]) =>
  (LAB_CLICK_KINDS as readonly string[]).includes(kind);
export function assertClickOnlyChecks(checks: readonly Pick<LabCheck, "id" | "kind">[]) {
  const typed = checks.filter((check) => !isLabClickKind(check.kind));
  if (typed.length)
    throw new Error(
      `Chaque question doit se répondre d’un clic : utilisez uniquement choice, order ou matching (à remplacer : ${typed.map((check) => `${check.id} (${check.kind})`).join(", ")}).`,
    );
}
export const labContentSchema = z.object({
  steps: z
    .array(
      z.object({
        id,
        blocks: z.array(labBlockSchema).min(1).max(7),
        checks: z.array(labCheckSchema).max(4),
      }),
    )
    .min(3)
    .max(9),
});

export function annotationRange(
  sentence: LabSentence,
  annotation: LabSentence["annotations"][number],
) {
  let start = -1;
  for (let n = 0; n <= annotation.occurrence; n++) {
    start = sentence.text.indexOf(annotation.text, start + 1);
    if (start < 0) return null;
  }
  return {
    start,
    end: start + annotation.text.length,
    conceptId: annotation.conceptId,
  };
}

export const labLessonSchema = z
  .object({
    schemaVersion: z.literal(LAB_SCHEMA_VERSION),
    plan: labPlanSchema,
    ...labContentSchema.shape,
  })
  .superRefine((lesson, ctx) => {
    const concepts = new Map(lesson.plan.concepts.map((c) => [c.id, c]));
    const objectives = new Set(lesson.plan.objectives.map((o) => o.id));
    const blockIds = new Set<string>(),
      checkIds = new Set<string>(),
      taught = new Set<string>(),
      checked = new Set<string>();
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path, message });
    const sentence = (
      value: LabSentence,
      path: (string | number)[],
      requireAnnotation = false,
    ) => {
      const ranges = value.annotations
        .flatMap((a) => {
          const range = annotationRange(value, a);
          if (!concepts.has(a.conceptId) || !range)
            issue(
              path,
              "Annotation inconnue ou absente de la phrase à cette occurrence.",
            );
          return range ? [range] : [];
        })
        .sort((a, b) => a.start - b.start);
      if (ranges.some((r, i) => i > 0 && r.start < ranges[i - 1].end))
        issue(path, "Les annotations ne doivent pas se chevaucher.");
      if (requireAnnotation && !ranges.length)
        issue(
          path,
          "Un exemple doit identifier exactement la notion enseignée.",
        );
    };
    if (
      lesson.steps.length !== lesson.plan.steps.length ||
      lesson.steps.some((s, i) => s.id !== lesson.plan.steps[i].id)
    )
      issue(["steps"], "Les étapes doivent suivre exactement le plan validé.");
    for (const [i, step] of lesson.steps.entries()) {
      const planned = lesson.plan.steps[i];
      for (const [j, block] of step.blocks.entries()) {
        const path = ["steps", i, "blocks", j];
        if (blockIds.has(block.id))
          issue(path, "Identifiant de bloc dupliqué.");
        blockIds.add(block.id);
        if (
          block.conceptIds.some(
            (c) => !concepts.has(c) || !planned?.conceptIds.includes(c),
          ) ||
          block.objectiveIds.some(
            (o) => !objectives.has(o) || !planned?.objectiveIds.includes(o),
          )
        )
          issue(path, "Bloc hors du périmètre de son étape.");
        if (!planned?.operations.includes(block.type))
          issue(path, "Opération absente du plan de cette étape.");
        block.conceptIds.forEach((c) => taught.add(c));
        switch (block.type) {
          case "explanation":
            block.paragraphs.forEach((s) => sentence(s, path));
            block.examples.forEach((s) => sentence(s, path, true));
            break;
          case "comparison":
            for (const side of block.sides) {
              if (!block.conceptIds.includes(side.conceptId))
                issue(path, "Concept de comparaison inconnu.");
              sentence(side.example, path, true);
            }
            break;
          case "construction":
            for (const pattern of block.patterns) {
              if (!block.conceptIds.includes(pattern.conceptId))
                issue(path, "Concept de formule inconnu.");
              if (
                pattern.parts.map((p) => p.text).join("") !==
                pattern.example.text
              )
                issue(
                  path,
                  "Les composants doivent reconstruire exactement la phrase, espaces et apostrophes inclus.",
                );
              sentence(pattern.example, path, true);
            }
            break;
          case "transformation":
            for (const transformation of block.steps) {
              sentence(transformation.before, path, true);
              sentence(transformation.after, path, true);
              if (
                block.relation === "correction" &&
                normalizeLabAnswer(transformation.before.text) ===
                  normalizeLabAnswer(transformation.after.text)
              )
                issue(path, "Correction identique à la source.");
            }
            break;
          case "replacement":
            for (const m of block.mappings) {
              sentence(m.before, path, true);
              sentence(m.after, path, true);
              if (
                !block.conceptIds.includes(m.conceptId) ||
                !m.before.text.includes(m.from) ||
                !m.after.text.includes(m.to) ||
                m.retained.some((t) => !m.after.text.includes(t))
              )
                issue(
                  path,
                  "Remplacement ou élément conservé absent de sa phrase.",
                );
            }
            break;
          case "agreement":
            sentence(block.example, path, true);
            if (
              !block.example.text.includes(block.controller) ||
              !block.example.text.includes(block.target)
            )
              issue(path, "Donneur ou receveur d’accord absent.");
            break;
          case "timeline":
            for (const event of block.events) {
              if (!block.conceptIds.includes(event.conceptId))
                issue(path, "Concept de chronologie inconnu.");
              sentence(event.example, path, true);
            }
            if (
              new Set(block.events.map((e) => e.id)).size !==
              block.events.length
            )
              issue(path, "Événements dupliqués.");
            break;
          case "table": {
            if (
              new Set(block.rows.map((r) => r.key)).size !==
                block.rows.length ||
              block.rows.some((r) => r.cells.length !== block.columns.length)
            )
              issue(
                path,
                "Lignes uniques et nombre de cellules correspondant aux colonnes obligatoires.",
              );
            if (block.purpose === "paradigm") {
              if (
                !block.paradigm ||
                !block.conceptIds.some((c) =>
                  ["tense", "mood", "verb", "nonfinite"].includes(
                    concepts.get(c)?.family || "",
                  ),
                )
              )
                issue(
                  path,
                  "Un paradigme doit enseigner explicitement une forme verbale pertinente.",
                );
              const persons =
                block.paradigm?.mood === "impératif"
                  ? ["tu", "nous", "vous"]
                  : ["infinitif", "participe", "gérondif"].includes(
                        block.paradigm?.mood || "",
                      )
                    ? ["forme"]
                    : ["je", "tu", "il", "nous", "vous", "ils"];
              if (
                block.rows.length !== persons.length ||
                persons.some((p) => !block.rows.some((r) => r.key === p))
              )
                issue(
                  path,
                  "Les personnes doivent correspondre au mode : six personnes, trois à l’impératif, une forme impersonnelle.",
                );
            } else if (block.paradigm)
              issue(
                path,
                "Une liste de formes n’est pas un paradigme complet.",
              );
            break;
          }
        }
      }
      for (const [j, check] of step.checks.entries()) {
        const path = ["steps", i, "checks", j];
        if (checkIds.has(check.id))
          issue(path, "Identifiant de question dupliqué.");
        checkIds.add(check.id);
        if (
          !planned?.objectiveIds.includes(check.objectiveId) ||
          check.conceptIds.some((c) => !taught.has(c))
        )
          issue(
            path,
            "La question doit évaluer un objectif de l’étape et des notions déjà expliquées.",
          );
        if (planned?.depth === "core") checked.add(check.objectiveId);
        if (check.completed) sentence(check.completed, path, true);
      }
    }
    lesson.plan.prerequisites.forEach((p) =>
      sentence(p.example, ["plan", "prerequisites"]),
    );
    for (const objective of objectives)
      if (!checked.has(objective))
        issue(
          ["steps"],
          `Objectif sans vérification dans le parcours essentiel : ${objective}.`,
        );
  });
export type GrammarLabLesson = z.infer<typeof labLessonSchema>;
export type PublicLabCheck = Omit<
  LabCheck,
  | "correctIndex"
  | "expectedAnswer"
  | "acceptedAnswers"
  | "explanation"
  | "feedbackRules"
  | "completed"
  | "options"
  | "pairs"
> & {
  options: { text: string }[];
  pairs: { left: string }[];
  matchOptions: string[];
};
export function publicLabCheck(check: LabCheck): PublicLabCheck {
  const {
    correctIndex: _correct,
    expectedAnswer: _answer,
    acceptedAnswers: _variants,
    explanation: _explanation,
    feedbackRules: _feedback,
    completed: _completed,
    options,
    pairs,
    ...publicFields
  } = check;
  return {
    ...publicFields,
    // Models occasionally populate fields belonging to another response format.
    // Do not let those fields reveal a typed solution or a finished ordering task.
    sentence: check.kind === "order" ? "" : check.sentence,
    tokens:
      check.kind === "order"
        ? normalizeLabAnswer(check.tokens.join(" ")) ===
          normalizeLabAnswer(check.expectedAnswer)
          ? [...check.tokens.slice(1), check.tokens[0]]
          : check.tokens
        : [],
    options:
      check.kind === "choice" ? options.map((o) => ({ text: o.text })) : [],
    pairs:
      check.kind === "matching" ? pairs.map((p) => ({ left: p.left })) : [],
    matchOptions:
      check.kind === "matching" ? pairs.map((p) => p.right).reverse() : [],
  };
}
export function publicLabLesson(lesson: GrammarLabLesson) {
  return {
    ...lesson,
    steps: lesson.steps.map((s) => ({
      ...s,
      checks: s.checks.map(publicLabCheck),
    })),
  };
}
export type PublicLabLesson = ReturnType<typeof publicLabLesson>;

export function gradeLabCheck(
  check: LabCheck,
  input: {
    answer?: string;
    choice?: number;
    pairs?: { left: string; right: string }[];
  },
) {
  let correct = false;
  if (check.kind === "choice") {
    if (
      !Number.isInteger(input.choice) ||
      input.choice! < 0 ||
      input.choice! >= check.options.length
    )
      throw new Error("Choisissez une réponse.");
    correct = input.choice === check.correctIndex;
  } else if (check.kind === "matching") {
    if (
      input.pairs?.length !== check.pairs.length ||
      new Set(input.pairs.map((p) => p.left)).size !== check.pairs.length ||
      new Set(input.pairs.map((p) => p.right)).size !== check.pairs.length
    )
      throw new Error("Complétez chaque association une seule fois.");
    correct = check.pairs.every((p) =>
      input.pairs!.some((a) => a.left === p.left && a.right === p.right),
    );
  } else {
    if (!input.answer?.trim()) throw new Error("Complétez votre réponse.");
    correct = [check.expectedAnswer, ...check.acceptedAnswers].some(
      (a) => normalizeLabAnswer(a) === normalizeLabAnswer(input.answer!),
    );
  }
  const matched = check.feedbackRules.find(
    (r) =>
      normalizeLabAnswer(r.answer) === normalizeLabAnswer(input.answer || ""),
  );
  return {
    correct,
    explanation:
      check.kind === "choice"
        ? check.options[input.choice!].feedback
        : check.kind === "matching" && !correct
          ? check.pairs
              .filter(
                (p) =>
                  !input.pairs!.some(
                    (a) => a.left === p.left && a.right === p.right,
                  ),
              )
              .map((p) => `${p.left} : ${p.feedback}`)
              .join(" ")
          : matched?.explanation || check.explanation,
    expectedAnswer:
      check.kind === "choice"
        ? check.options[check.correctIndex!].text
        : check.kind === "matching"
          ? check.pairs.map((p) => `${p.left} → ${p.right}`).join(" ; ")
          : check.expectedAnswer,
    completed: check.completed,
    acceptedAnswers: check.acceptedAnswers,
  };
}
