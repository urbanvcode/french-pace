// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export type ReadableBlock = { text: string; heading?: boolean };

/**
 * A text part as blocks. New replies are plain already. Old conversations imported from the browser
 * hold one text part in the old Markdown, whose marks would otherwise show as symbols.
 */
export function readableText(text: string): ReadableBlock[] {
  const blocks: ReadableBlock[] = [];
  for (const raw of text.split(/\n+/u)) {
    const line = raw.trim();
    if (!line || /^([-*_])\1{2,}$/u.test(line)) continue;
    const heading = line.match(/^#{1,6}\s+(.+)$/u);
    const clean = (heading?.[1] ?? line)
      .replace(/\*\*([^*]+)\*\*/gu, "« $1 »")
      .replace(/^[-*•]\s+/u, "• ")
      .trim();
    if (clean) blocks.push(heading ? { text: clean, heading: true } : { text: clean });
  }
  return blocks;
}

/** A quiz choosing between whole sentences can arrive with a bare blank, which says nothing. */
export const hasSentence = (sentence: string | undefined) => /[^_\s]/u.test(sentence ?? "");
