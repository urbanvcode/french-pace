// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { reviewHints } from "@/lib/quiz/checks";
import type { QuestionDocument, QuestionKind } from "@/lib/quiz/question-prompt";
import {
  ReviewReplyError,
  codedFindings,
  needsSecondLook,
  readReviewReply,
  readSecondLook,
  reviewPrompt,
  reviewReplySchemaFor,
  secondLookPrompt,
  secondLookReplySchema,
  type ReviewFinding,
} from "@/lib/quiz/review";
import { quizItemSchema, type QuizItem } from "@/lib/quiz/schema";
import { parseGeneratedJson } from "@/lib/ai/parse-generated-json";
import { guessPrompt, type GuessItem } from "@/lib/atelier/guess";
import type { CodexReasoning } from "../config";
import { PartDefectError, type DefectDraft } from "../engine/defects";
import type { RecipePart } from "../engine/recipe";

/**
 * The required AI review. An audit part: its critical findings name a question, and the
 * engine repairs that question alone, re-checks it and drops it if it still fails. If the
 * review itself can't run, its row fails and the job with it: nothing ships as reviewed.
 */
export const REVIEW_PART = "review";
/** Where the audit's reasoning starts (audit section 8). A try after an unreadable reply stays here. */
export const REVIEW_REASONING: CodexReasoning = "medium";

type ReviewOptions = {
  /** The part whose items are reviewed. */
  target?: string;
  read(output: unknown): unknown;
  allowedKinds(jobInput: unknown): readonly QuestionKind[];
  /** Findings of these codes are kept as notes: they neither block nor cost a second reading. */
  asNotes?: readonly string[];
  /** Only for measuring a lower setting on the seeded test. */
  reasoning?: CodexReasoning;
};

const toDraft =
  (target: string) =>
  ({ id, code, severity, quote, reason }: ReviewFinding): DefectDraft => ({
    code,
    severity: severity === "blocking" ? "critical" : "note",
    partKey: target,
    path: id,
    message: quote ? `${reason} (passage : « ${quote} »)` : reason,
  });

export const questionReviewPart = ({ target = "questions", read, allowedKinds, asNotes = [], reasoning = REVIEW_REASONING }: ReviewOptions): RecipePart => ({
  key: REVIEW_PART,
  stage: "review",
  audit: true,
  needs: ["document", target],
  async run({ deps, jobInput, changed, complete }) {
    const document = deps.document as QuestionDocument;
    const kinds = allowedKinds(jobInput);
    const parsed = z.array(quizItemSchema).safeParse(read(deps[target]));
    if (!parsed.success)
      throw new PartDefectError([
        { code: "review_invalid", severity: "critical", message: "La relecture ne peut pas lire les questions." },
      ]);
    const only = changed?.[target];
    const items = only ? parsed.data.filter((item) => only.includes(item.id)) : parsed.data;
    const kept = only ? parsed.data.filter((item) => !only.includes(item.id)) : [];
    const soften = (finding: ReviewFinding): ReviewFinding =>
      finding.severity === "blocking" && asNotes.includes(finding.code)
        ? { ...finding, code: "note", severity: "note", reason: `Non bloquant ici (${finding.code}) : ${finding.reason}` }
        : finding;
    const coded = codedFindings(items, kinds, kept).map(soften);
    const blocked = new Set(coded.filter((finding) => finding.severity === "blocking").map((finding) => finding.id));
    // A question code already found has to go back whatever else it says, so it isn't worth reading.
    const toRead = items.filter((item) => !blocked.has(item.id));
    if (!toRead.length) return coded.map(toDraft(target));
    coded.push(...(await guessFindings(toRead, complete)));
    const { text } = await complete({
      prompt: reviewPrompt({ document, items: toRead, kept, hints: reviewHints(toRead, document, kept), allowedKinds: kinds }),
      responseFormat: { type: "json-schema", name: "question_review", schema: reviewReplySchemaFor(toRead) },
      // The engine's repair ladder starts low. A reviewer that tries again must not read less closely.
      reasoning,
    });
    try {
      const read_ = readReviewReply({ reply: text, document, items: toRead, kept: [...kept, ...items.filter((item) => blocked.has(item.id))] });
      const verdict = { ...read_, findings: read_.findings.map(soften) };
      const doubtful = verdict.findings.filter((finding) => needsSecondLook(finding, verdict, parsed.data));
      if (!doubtful.length) return [...coded, ...verdict.findings].map(toDraft(target));
      const second = await complete({
        prompt: secondLookPrompt({ document, items: toRead, findings: doubtful }),
        responseFormat: { type: "json-schema", name: "question_review_second_look", schema: secondLookReplySchema },
        reasoning,
      });
      const weighed = readSecondLook(second.text, doubtful);
      const settled = verdict.findings.map((finding) => {
        const at = doubtful.indexOf(finding);
        return at < 0 ? finding : weighed[at];
      });
      return [...coded, ...settled].map(toDraft(target));
    } catch (error) {
      if (!(error instanceof ReviewReplyError)) throw error;
      throw new PartDefectError([{ code: error.code, severity: "critical", message: error.message }]);
    }
  },
});

/**
 * The guess test (the user, 11 Dec 2026: « i can easily do this in seconds »): a reader that sees a
 * question's options only, never the question or the document, looks for surface clues. If one leads
 * it to the key, the question goes back to be repaired. A reply it can't read costs nothing.
 */
export async function guessFindings(items: QuizItem[], complete: (request: { prompt: string }) => Promise<{ text: string }>): Promise<ReviewFinding[]> {
  const asked: (GuessItem & { key: number })[] = items.flatMap((item) =>
    item.kind === "choice"
      ? [{ id: item.id, move: 0, options: item.options, key: item.correctIndex }]
      : item.kind === "gapText"
        ? item.gaps.map((gap, index) => ({ id: item.id, move: index, options: gap.options, key: gap.correctIndex }))
        : [],
  );
  if (!asked.length) return [];
  let reply: unknown;
  try {
    reply = parseGeneratedJson((await complete({ prompt: guessPrompt(asked.map(({ key: _key, ...rest }) => rest)) })).text);
  } catch {
    return [];
  }
  const parsed = z.object({ moves: z.array(z.object({ id: z.string(), move: z.number().int(), pick: z.number().int(), clue: z.string().default("") })) }).safeParse(reply);
  if (!parsed.success) return [];
  return parsed.data.moves.flatMap((guess) => {
    const item = asked.find((entry) => entry.id === guess.id && entry.move === guess.move);
    if (!item || guess.pick < 0 || guess.pick !== item.key) return [];
    return [
      {
        id: item.id,
        code: "answer_leak",
        severity: "blocking",
        quote: "",
        reason: `Se devine sans lire la question (${guess.clue.trim() || "indice de surface"}) : rendez les options égales, même longueur et même forme, toutes plausibles${item.move ? ` (trou ${item.move + 1})` : ""}.`,
      } satisfies ReviewFinding,
    ];
  });
}
