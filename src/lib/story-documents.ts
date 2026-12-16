// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export type StoryDocument = {
  kind: "message" | "note" | "text";
  title?: string;
  from?: string;
  to?: string;
  text: string;
};

const MESSAGE = /message|courriel|e-?mail|mail|sms|lettre/iu;
const NOTE = /notes?|liste|carnet|brouillon/iu;
/** « Texte A — Le message de la gestionnaire : … », « Document 2 – Les notes de Léo : … » */
const LABEL = /(?:^|\s)(?:Texte|Document|Message)\s+[A-Z0-9]\s*[—–-]\s*([^:\n]{2,80}?)\s*:\s+/gu;

/** The documents a story is made of: the ones the generator gave, or, for a
 * story written before they existed, the « Texte A — titre : … » sections of
 * its text. A plain story has none and keeps its usual single block. */
export function storyDocuments(story: { text: string; documents?: StoryDocument[] }): StoryDocument[] {
  if (story.documents && story.documents.length >= 2) return story.documents;
  const labels = [...story.text.matchAll(LABEL)];
  if (labels.length < 2) return [];
  return labels.map((label, index) => {
    const title = label[1].trim();
    const end = index + 1 < labels.length ? labels[index + 1].index! : story.text.length;
    const text = story.text.slice(label.index! + label[0].length, end).trim();
    const kind = MESSAGE.test(title) ? "message" : NOTE.test(title) ? "note" : "text";
    // The title already says who wrote it (« Le message de la gestionnaire »).
    return { kind, title, text };
  });
}
