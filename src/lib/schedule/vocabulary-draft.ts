export const vocabularyFocuses = ["balanced", "nouns", "verbs", "adjectives", "adverbs", "connectors", "expressions"] as const;
export type VocabularyDraft = { theme: string; focus: typeof vocabularyFocuses[number]; count: number };
export function vocabularyDraftFor(activity: { title: string; minutes: number; vocabularyDraft?: VocabularyDraft; focusItems?: string[] }): VocabularyDraft {
  const draft = activity.vocabularyDraft;
  const theme = (draft?.theme || activity.title).replace(/^(?:flashcards|cartes mémoire|vocabulaire)(?:\s+thématique)?\s*[:·—–-]\s*/i, "").trim().slice(0, 150);
  const focus = draft && vocabularyFocuses.includes(draft.focus) ? draft.focus : "balanced";
  const requested = draft?.count || activity.focusItems?.length || (activity.minutes >= 45 ? 10 : activity.minutes >= 25 ? 8 : 5);
  return { theme, focus, count: Math.max(1, Math.min(20, Math.round(requested))) };
}
export function vocabularyLaunchLink(activity: { title: string; minutes: number; guidance?: string; focusItems?: string[]; vocabularyDraft?: VocabularyDraft }) {
  const draft = vocabularyDraftFor(activity);
  const instructions = [activity.guidance, activity.focusItems?.length ? `Mots à inclure : ${activity.focusItems.join(", ")}.` : ""].filter(Boolean).join("\n").slice(0, 4000);
  return `/vocabulary?${new URLSearchParams({ mode: "daily", theme: draft.theme, focus: draft.focus, count: String(draft.count), instructions })}`;
}
