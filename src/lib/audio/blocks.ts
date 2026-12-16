// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { PREMIUM_BLOCK_LIMITS } from "./config";
import type { AudioInput } from "./types";

/** Splits a script into provider requests at line boundaries, keeping every line exactly. */
export function dialogueBlocks(inputs: AudioInput[]) {
  const blocks: AudioInput[][] = [];
  let block: AudioInput[] = [],
    length = 0;
  for (const input of inputs) {
    const size = [...input.text].length;
    if (size > PREMIUM_BLOCK_LIMITS.lineMax)
      throw new Error(
        "Une réplique dépasse la limite audio. Raccourcissez ce passage avant la synthèse.",
      );
    if (length + size > PREMIUM_BLOCK_LIMITS.blockMax && block.length) {
      blocks.push(block);
      block = [];
      length = 0;
    }
    block.push(input);
    length += size;
  }
  if (block.length) blocks.push(block);
  return blocks;
}

/** Credits for these blocks at this rate: each request is rounded up on its own. */
export function blocksCredits(blocks: AudioInput[][], rate: number) {
  return blocks.reduce(
    (sum, block) =>
      sum +
      Math.ceil(
        block.reduce((count, line) => count + [...line.text].length, 0) * rate,
      ),
    0,
  );
}
