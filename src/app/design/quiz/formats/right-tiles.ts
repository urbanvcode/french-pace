// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Sample and test helper, with no imports so a Node test can load it: the tiles of a build that
 * make its right sentence, first by reading the sentence word by word and mark by mark (so a
 * learner would place them this way), then, if a word has no tile, by the app's own loose rule
 * that ignores marks and capitals.
 */
const PIECES = /[\p{L}\p{N}’']+(?:-[\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu;

export function rightTiles(tokens: string[], expected: string): number[] {
  const used = new Set<number>();
  const order: number[] = [];
  for (const piece of expected.match(PIECES) ?? []) {
    let at = tokens.findIndex((token, index) => !used.has(index) && token === piece);
    if (at < 0) at = tokens.findIndex((token, index) => !used.has(index) && token.toLocaleLowerCase("fr") === piece.toLocaleLowerCase("fr"));
    if (at < 0) {
      // A tile can hold several pieces, such as « qu'elle » or a word with its mark.
      at = tokens.findIndex((token, index) => !used.has(index) && expected.includes(token) && token.replace(PIECES, "").length === 0 && token.includes(piece));
    }
    if (at >= 0) {
      used.add(at);
      order.push(at);
    }
  }
  if (order.length === tokens.length) return order;
  return searchTiles(tokens, expected);
}

const norm = (value: string) =>
  value.normalize("NFC").toLocaleLowerCase("fr").replace(/[’‘]/g, "'").replace(/\s*'\s*/g, "'").replace(/[.!?,;:]/g, "").replace(/\s+/g, " ").trim();

function searchTiles(tokens: string[], expected: string): number[] {
  const goal = norm(expected);
  let budget = 20000;
  const visit = (used: number[], text: string): number[] | null => {
    if (--budget <= 0) return null;
    if (used.length === tokens.length) return norm(text) === goal ? used : null;
    for (let index = 0; index < tokens.length; index++) {
      if (used.includes(index)) continue;
      const next = `${text} ${tokens[index]}`;
      if (!goal.startsWith(norm(next))) continue;
      const found = visit([...used, index], next);
      if (found) return found;
    }
    return null;
  };
  return visit([], "") ?? tokens.map((_, index) => index);
}
