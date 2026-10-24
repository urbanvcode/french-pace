import { z } from "zod";

export const contextHelpSchema = z.object({
  construction: z.string().trim().min(1).max(250),
  role: z.string().trim().min(1).max(500),
  meaning: z.string().trim().min(1).max(500),
  explanation: z.string().trim().min(1).max(1200),
});
export type WordContextResult = {
  word: string;
  sentence: string;
  help: z.infer<typeof contextHelpSchema>;
};

/** Reconstruct old and new queue results from their saved request and response. */
export function savedWordContextResult(
  path: string,
  request: string,
  response?: string,
): WordContextResult | undefined {
  if (path !== "/api/vocabulary/context" || !response) return;
  try {
    const input = JSON.parse(request);
    const output = JSON.parse(response);
    const help = contextHelpSchema.safeParse(output.help);
    if (
      help.success &&
      typeof input.word === "string" &&
      typeof input.sentence === "string"
    )
      return { word: input.word, sentence: input.sentence, help: help.data };
  } catch {}
}
