// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { parseGeneratedJson } from "../ai/parse-generated-json";
import { TutorError } from "./errors";
import { readReply, type DroppedPart, type ReplyLimits, type TutorPart } from "./parts";
import { repairPrompt } from "./prompt";

export type TutorReplyStats = {
  promptChars: number;
  /** Model calls for this reply: 1 when the first was usable. */
  calls: number;
  dropped: DroppedPart[];
  /** The model answered in prose, kept as one text part. */
  plainFallback: boolean;
  ms: number;
};

/** Prose, as opposed to JSON that broke: only prose can be shown as it is. */
function isProse(reply: string) {
  const text = reply.trim();
  return text.length > 0 && !/^[{[`]/u.test(text) && !/"parts"\s*:/u.test(text);
}

/**
 * Asks once and, only if nothing in the reply is usable, once more. Takes the model call as an
 * argument, so it depends on no queue: today the route's call goes through `generate()`.
 */
export async function askForReply(
  prompt: string,
  call: (prompt: string) => Promise<string>,
  limits: ReplyLimits,
): Promise<{ parts: TutorPart[]; raw: unknown; stats: TutorReplyStats }> {
  const started = Date.now();
  let calls = 0;
  let last = "";
  let issue = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    last = await call(attempt === 0 ? prompt : repairPrompt(prompt, issue, last));
    calls++;
    try {
      const raw = parseGeneratedJson(last);
      const { parts, dropped } = readReply(raw, limits);
      return {
        parts,
        // Read again for its next steps, which ride in the same object.
        raw,
        stats: { promptChars: prompt.length, calls, dropped, plainFallback: false, ms: Date.now() - started },
      };
    } catch (error) {
      issue = error instanceof Error ? error.message.slice(0, 300) : "réponse illisible";
    }
  }
  if (isProse(last)) {
    const { parts } = readReply({ parts: [{ kind: "text", text: last }] }, limits);
    return {
      parts,
      raw: null,
      stats: { promptChars: prompt.length, calls, dropped: [], plainFallback: true, ms: Date.now() - started },
    };
  }
  throw new TutorError("invalid_reply");
}
