// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export const vocabularyFocuses = [
  "balanced",
  "nouns",
  "verbs",
  "adjectives",
  "adverbs",
  "connectors",
  "expressions",
] as const;
export type VocabularyDraft = {
  theme: string;
  focus: (typeof vocabularyFocuses)[number];
  count: number;
};
function topicOnly(value: string) {
  const parts = value.split(/\s*·\s*/);
  const staged =
    /^(?:découverte|repérage|mise en pratique|correction|rappel espacé|simulation)$/i.test(
      parts[0],
    );
  return (
    staged && parts.length >= 3
      ? parts[2].split(/\s+—\s+/)[0].split(/\s*:\s*/)[0]
      : value
  )
    .replace(
      /^(?:flashcards|cartes mémoire|vocabulaire)(?:\s+thématique)?\s*[:·—–-]\s*/i,
      "",
    )
    .trim()
    .slice(0, 150);
}
export function vocabularyDraftFor(activity: {
  title: string;
  minutes: number;
  vocabularyDraft?: VocabularyDraft;
  focusItems?: string[];
}): VocabularyDraft {
  const draft = activity.vocabularyDraft;
  const theme = topicOnly(draft?.theme || activity.title);
  const focus =
    draft && vocabularyFocuses.includes(draft.focus) ? draft.focus : "balanced";
  const requested =
    draft?.count ||
    activity.focusItems?.length ||
    (activity.minutes >= 45 ? 10 : activity.minutes >= 25 ? 8 : 5);
  return {
    theme,
    focus,
    count: Math.max(1, Math.min(20, Math.round(requested))),
  };
}
export function vocabularyLaunchLink(activity: {
  title: string;
  minutes: number;
  guidance?: string;
  focusItems?: string[];
  vocabularyDraft?: VocabularyDraft;
  learningStage?: string;
}) {
  const draft = vocabularyDraftFor(activity);
  const instructions = [
    activity.guidance,
    activity.focusItems?.length
      ? `Mots à inclure : ${activity.focusItems.join(", ")}.`
      : "",
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 4000);
  return `/vocabulary?${new URLSearchParams({ mode: "daily", schedule: "1", stage: activity.learningStage || "discovery", theme: draft.theme, focus: draft.focus, count: String(draft.count), instructions, activityWords: (activity.focusItems || []).join("|") })}`;
}
