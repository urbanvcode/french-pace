// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  assertClickOnlyChecks,
  labCheckSchema,
  labLessonSchema,
  normalizeLabAnswer,
  type GrammarLabLesson,
  type LabCheck,
  type LabPlan,
} from "./schema";

function assertElisions(asserted: string[]) {
  const missing = asserted
    .map((t) =>
      t.match(
        /(?<![\p{L}-])(?:l|d|j|n|c|qu)\s+(?:[aàâeéèêëiîïoôuùûühœæ][\p{L}]*)/iu,
      ),
    )
    .find(Boolean);
  if (missing)
    throw new Error(
      `Élision manquante : « ${missing[0]} ». Rétablissez les apostrophes françaises dans tous les champs concernés (par exemple l’infinitif, d’un, c’est).`,
    );
}
export function assertLabPlanIntegrity(plan: LabPlan) {
  assertElisions([
    plan.title,
    plan.summary,
    ...plan.concepts.flatMap((c) => [c.label, c.description]),
    ...plan.steps.flatMap((s) => [s.title, s.intent]),
    ...plan.recap,
  ]);
  return plan;
}

/** Narrow, reviewed regressions supplement (and never replace) editorial review. */
export function assertLabTeachingIntegrity(lesson: GrammarLabLesson) {
  labLessonSchema.parse(lesson);
  const rules = lesson.steps
    .flatMap((s) =>
      s.blocks.flatMap((b) =>
        b.type === "explanation" ? b.paragraphs.map((p) => p.text) : [],
      ),
    )
    .join(" ");
  // Common elisions are structural French, not optional punctuation. Incorrect
  // distractors and correction sources are intentionally excluded from this check.
  const asserted: string[] = [
    lesson.plan.title,
    lesson.plan.summary,
    ...lesson.plan.concepts.flatMap((c) => [c.label, c.description]),
    ...lesson.plan.steps.flatMap((s) => [s.title, s.intent]),
    ...lesson.plan.recap,
  ];
  for (const step of lesson.steps) {
    for (const block of step.blocks) {
      asserted.push(block.title);
      if (block.type === "explanation")
        asserted.push(
          ...block.paragraphs.map((p) => p.text),
          ...block.examples.map((e) => e.text),
        );
      if (block.type === "comparison")
        asserted.push(
          block.takeaway,
          ...block.sides.flatMap((s) => [s.title, s.meaning, s.example.text]),
        );
      if (block.type === "construction")
        asserted.push(
          ...block.patterns.flatMap((p) => [p.label, p.note, p.example.text]),
        );
      if (block.type === "replacement")
        asserted.push(
          ...block.mappings.flatMap((m) => [m.explanation, m.after.text]),
        );
      if (block.type === "transformation")
        asserted.push(
          block.note,
          ...block.steps.flatMap((s) => [s.instruction, s.after.text]),
        );
      if (block.type === "agreement")
        asserted.push(block.explanation, block.example.text);
      if (block.type === "timeline")
        asserted.push(
          block.explanation,
          ...block.events.map((e) => e.example.text),
        );
      if (block.type === "table") asserted.push(block.note);
    }
    for (const check of step.checks)
      asserted.push(
        check.prompt,
        check.explanation,
        check.hint,
        ...(check.completed ? [check.completed.text] : []),
      );
  }
  assertElisions(asserted);
  if (/se placent toujours avant le verbe conjugué/iu.test(rules))
    throw new Error(
      "Position des pronoms : supprimer cette généralisation et traiter les infinitifs et l’impératif pertinents.",
    );
  // Inspect asserted rules, not intentionally incorrect choices being explained.
  if (
    /demain est trop (?:loin|lointain)|2050 est un futur lointain,? (?:donc|on utilise)|futur proche (?:est réservé|se limite) à aujourd/iu.test(
      rules,
    )
  )
    throw new Error(
      "Le choix du futur ne se déduit pas uniquement de la distance temporelle.",
    );
  for (const step of lesson.steps)
    for (const check of step.checks) {
      if (
        check.completed &&
        /(?:^|[.!?]\s*|Oui,\s*)(?:y|en)\s+(?:vais|veux|ai|avons|allons)\b/iu.test(
          check.completed.text,
        )
      )
        throw new Error("La phrase complétée omet son sujet devant Y ou EN.");
      if (
        check.kind === "repair" &&
        /film dont j[’']ai aimé l[’']histoire/iu.test(check.sentence)
      )
        throw new Error(
          "Ce DONT complète histoire : ne présentez pas cette phrase correcte comme une erreur.",
        );
    }
  const demonstrations = new Set<string>();
  const collect = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if (
      "text" in value &&
      "annotations" in value &&
      typeof value.text === "string"
    )
      demonstrations.add(normalizeLabAnswer(value.text));
    for (const child of Object.values(value))
      if (Array.isArray(child)) child.forEach(collect);
      else if (child && typeof child === "object") collect(child);
  };
  lesson.steps.forEach((step) => step.blocks.forEach(collect));
  const finalCore = lesson.plan.steps.filter((s) => s.depth === "core").at(-1);
  const finalChecks =
    lesson.steps.find((s) => s.id === finalCore?.id)?.checks || [];
  for (const check of finalChecks) {
    const answer =
      check.completed?.text ||
      (check.kind === "choice"
        ? check.options[check.correctIndex!]?.text
        : check.expectedAnswer);
    if (
      answer &&
      answer.length > 15 &&
      demonstrations.has(normalizeLabAnswer(answer))
    )
      throw new Error(
        "La dernière application doit transférer la règle à une nouvelle phrase, pas recopier une démonstration de la leçon.",
      );
  }
  return lesson;
}

export function validateAdditionalChecks(
  lesson: GrammarLabLesson,
  values: unknown,
  count?: number,
): LabCheck[] {
  const checks = labCheckSchema.array().min(1).max(12).parse(values);
  // A learner clicks every new question: only an old series holds a typed one.
  assertClickOnlyChecks(checks);
  if (count !== undefined && checks.length !== count)
    throw new Error(`Fournissez exactement ${count} questions.`);
  if (new Set(checks.map((c) => c.id)).size !== checks.length)
    throw new Error(
      "Chaque question supplémentaire doit avoir un identifiant unique.",
    );
  // Reuse full lesson validation: reference integrity, taught concepts and completed examples.
  const copy = structuredClone(lesson);
  const originalIds = new Set(
    lesson.steps.flatMap((s) => s.checks.map((c) => c.id)),
  );
  for (const check of checks) {
    if (originalIds.has(check.id))
      throw new Error(
        "Les nouvelles questions doivent avoir de nouveaux identifiants.",
      );
    const step = copy.plan.steps.findLast(
      (s) =>
        s.depth === "core" &&
        s.objectiveIds.includes(check.objectiveId) &&
        check.conceptIds.every((c) => s.conceptIds.includes(c)),
    );
    if (!step)
      throw new Error("Question hors des objectifs ou notions enseignés.");
    const content = copy.steps.find((s) => s.id === step.id)!;
    // Existing questions already establish the core coverage; validate additions in bounded groups.
    const base = structuredClone(copy);
    base.steps.find((s) => s.id === step.id)!.checks = [check];
    // Preserve other objective checks in this step when there are multiple objectives.
    const additional = content.checks.filter(
      (c) => c.objectiveId !== check.objectiveId,
    );
    base.steps
      .find((s) => s.id === step.id)!
      .checks.push(...additional.slice(0, 3));
    assertLabTeachingIntegrity(base);
  }
  return checks;
}
