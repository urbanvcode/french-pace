// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// The one call to the model. Server only: it runs through the AI queue.
import { generateValidatedJson } from "@/lib/ai/validated-json";
import {
  finalizeReply,
  maxRounds,
  quoteRepairRounds,
  type Judged,
} from "./finalize";
import { sayPlainly } from "./plain-words";
import { judgementPrompt, judgementRepairPrompt } from "./prompt";
import type { JudgementExtension, JudgementInput } from "./types";

/**
 * The one entry point. `generate` sends a prompt and returns the model's text: the route's provider call,
 * or a fake in tests. Faults get repair rounds; a quote not in the text gets one, then is dropped.
 * `reword` then says the finished judgement in plain words; it can change nothing that was marked.
 */
export async function judgeWriting<T = undefined>(
  input: JudgementInput,
  generate: (prompt: string) => Promise<string>,
  extension?: JudgementExtension<T>,
  reword?: (prompt: string) => Promise<string>,
): Promise<Judged<T>> {
  const prompt = judgementPrompt(input, extension);
  let round = 0;
  const judged = await generateValidatedJson(
    prompt,
    generate,
    (raw) => {
      round++;
      return finalizeReply(raw, input, extension, round > quoteRepairRounds);
    },
    (issue, previous) => judgementRepairPrompt(prompt, issue, previous),
    { maxAttempts: maxRounds },
  );
  return { ...judged, judgement: await sayPlainly(judged.judgement, reword) };
}
