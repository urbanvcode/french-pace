// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** A source document a writing task asks the learner to read (TCF task 3,
 * TEF section A/B, a synthesis). Shown as its own card, never inside the
 * consigne paragraph. */
export type WritingDocument = { title?: string; text: string };

const HEADER = /^(?:Document|Texte)\s+(\d+|[A-C])\b\s*(?:[—–:-]\s*)?(.*)$/u;

const unquote = (text: string) =>
  text
    .trim()
    .replace(/^[«"“]\s*/u, "")
    .replace(/\s*[»"”]$/u, "")
    .trim();

/** Older tasks store their documents after the consigne as « Document 1 — Titre »
 * blocks. Separate them so each one can be read on its own. */
export function splitWritingDocuments(instructions: string): {
  instructions: string;
  documents: WritingDocument[];
} {
  const lines = instructions.replace(/\r\n?/g, "\n").split("\n");
  const first = lines.findIndex((line) => HEADER.test(line.trim()));
  if (first < 0) return { instructions, documents: [] };
  const documents: WritingDocument[] = [];
  let current: { title?: string; body: string[] } | null = null;
  const close = () => {
    if (!current) return;
    const text = unquote(current.body.join("\n"));
    if (text) documents.push({ title: current.title, text });
  };
  for (const raw of lines.slice(first)) {
    const line = raw.trim();
    const header = line.match(HEADER);
    if (header) {
      close();
      const rest = header[2].trim();
      // A long remainder is the document itself, not its title.
      current =
        rest.length > 90
          ? { body: [rest] }
          : { title: rest || undefined, body: [] };
    } else current?.body.push(line);
  }
  close();
  if (!documents.length) return { instructions, documents: [] };
  return { instructions: lines.slice(0, first).join("\n").trim(), documents };
}

/** One text the evaluation and the AI helpers can read in full. */
export function composeWritingInstructions(
  instructions: string,
  documents: WritingDocument[] = [],
) {
  return [
    instructions.trim(),
    ...documents.map(
      (document, index) =>
        `Document ${index + 1}${document.title ? ` — ${document.title}` : ""}\n« ${document.text.trim()} »`,
    ),
  ].join("\n\n");
}
