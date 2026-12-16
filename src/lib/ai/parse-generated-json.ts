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
