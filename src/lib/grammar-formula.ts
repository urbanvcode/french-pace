// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Split formula operators only outside grouped explanations. Unknown or
// unbalanced content stays intact rather than losing punctuation or words.
export function splitFormula(text: string, separators: string): string[] {
  const pairs: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
  const stack: string[] = [];
  const parts: string[] = [];
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (pairs[character]) stack.push(pairs[character]);
    else if (character === stack.at(-1)) stack.pop();
    else if (!stack.length && separators.includes(character)) {
      parts.push(text.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts.filter(Boolean);
}

export function unwrapFormulaGroup(text: string): string {
  if (!text.startsWith("[") || !text.endsWith("]")) return text;
  let depth = 0;
  for (let index = 0; index < text.length; index++) {
    if (text[index] === "[") depth++;
    if (text[index] === "]") depth--;
    if (depth === 0 && index < text.length - 1) return text;
  }
  return depth === 0 ? text.slice(1, -1).trim() : text;
}
