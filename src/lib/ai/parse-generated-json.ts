// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export const INCOMPLETE_JSON = "Incomplete generated JSON";

// Dependency-free on purpose: browser bundles import this through schemas.ts.

/** Accept complete JSON with a harmless introduction or Markdown wrapper.
 * Never invent missing fields or close a truncated response. */
export function parseGeneratedJson(text: string): unknown {
  const clean = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return parseJsonPayload(clean);
  } catch (error) {
    // Models sometimes close one object too many deep inside a long answer
    // ("]}},{" for "]},{"), and repeat it when shown their output. A closer
    // that matches nothing open is dropped; the schema still checks the result.
    const repaired = dropStrayClosers(clean);
    if (repaired === clean) throw error;
    return parseJsonPayload(repaired);
  }
}

/** For a caller whose own checks prove the answer is whole: also puts back the closers a model forgets
 * at the end of a long answer or between two of its parts, and drops a stray `","` before one. Text cut
 * off inside a word is still refused, and so is anything the strict reading refuses once closed.
 * Ateliers threw away 13 complete drafts for one missing bracket (22 Dec 2026). */
export function parseClosedJson(text: string): unknown {
  try {
    return parseGeneratedJson(text);
  } catch (error) {
    const clean = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    const start = clean.search(/[{[]/);
    if (start < 0 || !/[}\]]$/.test(clean)) throw error;
    for (const candidate of [clean.slice(start), clean.slice(start).replaceAll('","},"', '"},"')]) {
      const closed = addMissingClosers(candidate);
      if (!closed) continue;
      try {
        return JSON.parse(closed);
      } catch {
        /* the next reading, or the first error */
      }
    }
    throw error;
  }
}

function addMissingClosers(text: string) {
  const stack: string[] = [];
  const closerOf = (open: string) => (open === "{" ? "}" : "]");
  let out = "",
    quoted = false,
    escaped = false,
    lastString = 0;
  for (const char of text) {
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') {
      quoted = true;
      lastString = out.length;
    } else if (char === ":") {
      // A key inside a list: the list was left open before it.
      while (stack.at(-1) === "[") {
        const comma = out.lastIndexOf(",", lastString);
        if (comma < 0 || out.slice(comma + 1, lastString).trim()) return null;
        out = `${out.slice(0, comma)}]${out.slice(comma)}`;
        lastString++;
        stack.pop();
      }
    }
    if (quoted) {
      out += char;
      continue;
    }
    if (char === "{" || char === "[") stack.push(char);
    else if (char === "}" || char === "]") {
      const open = char === "}" ? "{" : "[";
      if (!stack.includes(open)) continue;
      while (stack.at(-1) !== open) out += closerOf(stack.pop()!);
      stack.pop();
    }
    out += char;
  }
  if (quoted) return null;
  while (stack.length) out += closerOf(stack.pop()!);
  return out;
}

function dropStrayClosers(text: string) {
  const stack: string[] = [];
  let out = "",
    quoted = false,
    escaped = false;
  for (const char of text) {
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === "{" || char === "[") stack.push(char);
    else if (char === "}" || char === "]") {
      if (stack.at(-1) !== (char === "}" ? "{" : "[")) continue;
      stack.pop();
    }
    out += char;
  }
  return out;
}

function parseJsonPayload(clean: string): unknown {
  try {
    return JSON.parse(clean);
  } catch {
    /* inspect complete containers */
  }
  for (let start = 0; start < clean.length; start++) {
    if (clean[start] !== "{" && clean[start] !== "[") continue;
    const stack: string[] = [];
    let quoted = false,
      escaped = false;
    for (let end = start; end < clean.length; end++) {
      const char = clean[end];
      if (quoted) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') quoted = false;
        continue;
      }
      if (char === '"') {
        quoted = true;
        continue;
      }
      if (char === "{" || char === "[") stack.push(char);
      if (char === "}" || char === "]") {
        if (stack.pop() !== (char === "}" ? "{" : "["))
          throw new SyntaxError("Invalid generated JSON");
        if (!stack.length) {
          try {
            return JSON.parse(clean.slice(start, end + 1));
          } catch {
            // Never accept a nested plan/question from a malformed outer answer.
            throw new SyntaxError("Invalid generated JSON");
          }
        }
      }
    }
    // Do not salvage a nested object from an incomplete outer payload.
    if (stack.length || quoted)
      throw new SyntaxError(INCOMPLETE_JSON);
  }
  throw new SyntaxError("Invalid generated JSON");
}
