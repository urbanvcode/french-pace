/** The colour of each word card action's icon (12.19), by meaning: token references from tokens.css. */
export const wordActionTone = {
  audio: "var(--word-action-listen)",
  verify: "var(--word-action-check)",
  context: "var(--word-action-sentence)",
  translate: "var(--word-action-translate)",
  explain: "var(--word-action-check)",
  grammar: "var(--word-action-check)",
  simplify: "var(--word-action-sentence)",
  examples: "var(--word-action-examples)",
  card: "var(--word-action-card)",
  consult: "var(--word-action-card)",
  tutor: "var(--word-action-tutor)",
} as const;

export type WordAction = keyof typeof wordActionTone;
