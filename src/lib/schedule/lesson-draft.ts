type Draft = {
  skill: string;
  theme?: string;
  instructions?: string;
  exam?: string;
  task?: string;
  deliverable?: string;
  focusItems?: string[];
};

/** Match the production goal rather than defaulting every planned task to task 1. */
export function plannerWritingTask(exam: string, instructions: string) {
  const text = instructions
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  const comparison =
    /deux (?:documents|points de vue)|compar(?:ez|er).*points de vue|synthese/.test(
      text,
    );
  const correspondence =
    /lettre|courriel|email|message|maire|destinataire|reclamation/.test(text);
  const narrative =
    /recit|raconte|relate|compte rendu|experience|fait divers|suite.*article/.test(
      text,
    );
  const opinion =
    /argument|point de vue|opinion|convainc|persuas|pour ou contre/.test(text);
  if (exam === "tcf")
    return comparison
      ? "task3"
      : correspondence
        ? "task1"
        : narrative
          ? "task2"
          : opinion
            ? "task3"
            : "task1";
  if (exam === "tef")
    return narrative && !opinion && !correspondence ? "sectionA" : "sectionB";
  return correspondence
    ? "email"
    : /resume|synthese/.test(text)
      ? "summary"
      : "opinion";
}

/** Choose an oral task from the activity's communicative objective. */
export function plannerSpeakingTask(exam: string, instructions: string) {
  const text = instructions
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  const opinion =
    /convainc|dissuad|defend|argument|opinion|point de vue|negoci/.test(text);
  if (exam === "tef") return opinion ? "sectionB" : "sectionA";
  if (exam === "general") return opinion ? "opinion" : "dialogue";
  if (opinion) return "task3";
  return /present(?:ez|er)|parcours personnel|entretien dirige/.test(text)
    ? "task1"
    : "task2";
}

export function preparePlannerLesson<T extends Draft>(
  draft: T,
  activity?: { title?: string; deliverable?: string; focusItems?: string[] },
) {
  const deliverable = activity?.deliverable || draft.deliverable;
  const focusItems = activity?.focusItems || draft.focusItems || [];
  const instructions = [
    draft.instructions,
    deliverable ? `Résultat attendu : ${deliverable}` : "",
    focusItems.length ? `Éléments à travailler : ${focusItems.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 4000);
  const theme = (draft.theme || activity?.title || "")
    .replace(
      /^(?:expression (?:ecrite|écrite|orale)|compréhension de l['’](?:écrit|oral)|écrit|oral|lecture|écoute)\s*:\s*/i,
      "",
    )
    .slice(0, 180);
  return {
    ...draft,
    origin: "planner" as const,
    activityTitle: activity?.title || theme,
    theme,
    instructions,
    task:
      draft.task ||
      (draft.skill === "writing"
        ? plannerWritingTask(draft.exam || "general", instructions)
        : draft.skill === "speaking"
          ? plannerSpeakingTask(draft.exam || "general", instructions)
          : undefined),
  };
}

export function grammarLaunchLink(activity: {
  grammarTopicId?: string;
  learningStage?: string;
  guidance?: string;
  deliverable?: string;
}) {
  // The Studio at /grammar ignores planner context; the lesson page keeps topic, stage and focus.
  return `/grammar/legacy?${new URLSearchParams({ topic: activity.grammarTopicId || "", stage: activity.learningStage || "application", practiceFocus: [activity.guidance?.slice(0, 390), `Résultat attendu : ${(activity.deliverable || "").slice(0, 180)}`].filter(Boolean).join("\n").slice(0, 600) })}`;
}
