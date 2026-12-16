// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readReply, type ReplyLimits, type TutorPart } from "./parts";

/**
 * Reads a tutor reply while it is still being written: the `{"parts":[...]}` object arrives a few
 * characters at a time. What it returns is only a preview. The finished reply is read again in full by
 * `askForReply`, so the saved message never depends on this reader.
 */
export type ReplyPreview = {
  /** Every part whose object has closed and holds up on its own, quizzes left out until they're checked. */
  parts: TutorPart[];
  /** The text part still being written, as far as it goes. Null when the open part is not text. */
  writing: string | null;
};

/** The kinds a preview holds back: the quiz check reads them before the learner may. */
const HELD_KINDS = new Set(["quiz"]);

type Scan = { closed: string[]; open: string };

/** Splits the text of the `parts` array into closed elements and the one still open. */
function scanParts(text: string): Scan | null {
  const key = text.search(/"parts"\s*:\s*\[/u);
  if (key < 0) return null;
  let index = text.indexOf("[", key) + 1;
  const closed: string[] = [];
  let depth = 0;
  let start = -1;
  let quoted = false;
  let escaped = false;
  for (; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
      continue;
    }
    if (char === '"') {
      quoted = true;
      if (depth === 0 && start < 0) start = index;
      continue;
    }
    if (char === "{" || char === "[") {
      if (depth === 0) start = index;
      depth++;
    } else if (char === "}" || char === "]") {
      if (depth === 0) return { closed, open: "" }; // the array itself closed
      depth--;
      if (depth === 0 && start >= 0) {
        closed.push(text.slice(start, index + 1));
        start = -1;
      }
    }
  }
  return { closed, open: start >= 0 ? text.slice(start) : "" };
}

/** The value of a JSON string as far as it has arrived; a half-written escape is left for later. */
export function partialString(raw: string): string {
  let out = "";
  for (let index = 0; index < raw.length; index++) {
    const char = raw[index];
    if (char === '"') return out;
    if (char !== "\\") {
      out += char;
      continue;
    }
    const next = raw[index + 1];
    if (next === undefined) return out;
    if (next === "u") {
      const hex = raw.slice(index + 2, index + 6);
      if (!/^[0-9a-fA-F]{4}$/u.test(hex)) return out;
      out += String.fromCharCode(parseInt(hex, 16));
      index += 5;
      continue;
    }
    out += ({ n: "\n", t: "\t", r: "", b: "", f: "" } as Record<string, string>)[next] ?? next;
    index++;
  }
  return out;
}

/** The text of an open `{"kind":"text","text":"...` element, or null when it is any other kind. */
function writingOf(open: string): string | null {
  if (!/"kind"\s*:\s*"text"/u.test(open)) return null;
  const match = /"text"\s*:\s*"/u.exec(open.replace(/"kind"\s*:\s*"text"/u, (found) => " ".repeat(found.length)));
  return match ? partialString(open.slice(match.index + match[0].length)).trim() : null;
}

/** A preview of the reply so far. Never throws: a prefix that can't be read yet previews as nothing. */
export function previewReply(text: string, limits: ReplyLimits): ReplyPreview {
  const scan = scanParts(text);
  if (!scan) return { parts: [], writing: null };
  const items: unknown[] = [];
  for (const element of scan.closed) {
    try {
      const value = JSON.parse(element) as { kind?: unknown } | null;
      if (value && typeof value === "object" && !HELD_KINDS.has(String(value.kind))) items.push(value);
    } catch {
      // A model's stray closer: the finished reply's own reader may repair it; the preview skips it.
    }
  }
  let parts: TutorPart[] = [];
  if (items.length) {
    try {
      parts = readReply({ parts: items }, limits).parts;
    } catch {
      parts = [];
    }
  }
  return { parts, writing: writingOf(scan.open) };
}
