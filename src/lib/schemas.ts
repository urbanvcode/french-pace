// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { parseGeneratedJson } from "./ai/parse-generated-json";
export const cefr = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);
const text = z.string().trim().min(1).max(12000);
export const sentenceSchema = z
  .object({
    frenchText: text,
    englishText: text,
    startTimeMs: z.number().int().nonnegative().nullable().default(null),
    endTimeMs: z.number().int().positive().nullable().default(null),
  })
  .refine(
    (s) =>
      (s.startTimeMs === null && s.endTimeMs === null) ||
      (s.startTimeMs !== null &&
        s.endTimeMs !== null &&
        s.endTimeMs > s.startTimeMs),
    "Both timestamps must be present and end must follow start",
  );
/** What a lesson can save: a part stands alone, so a lesson keeps the usable questions it has. */
export const analysisSchema = z.object({
  cefrLevel: cefr,
  sentences: z.array(sentenceSchema).min(1).max(500),
  vocabularies: z
    .array(
      z.object({
        french: text,
        english: text,
        definitionFrench: z.string().max(2000).optional(),
        grammarFrench: z.string().max(2000).optional(),
        partOfSpeech: text,
        cefrLevel: cefr,
        contextSentence: text,
        notes: z.string().max(4000),
      }),
    )
    .max(300),
  connectors: z
    .array(
      z.object({
        connector: text,
        category: z.enum([
          "cause",
          "consequence",
          "opposition",
          "concession",
          "condition",
          "but",
          "addition",
        ]),
        explanation: text,
        register: z.enum(["familier", "courant", "soutenu"]),
      }),
    )
    .max(100),
  quizQuestions: z
    .array(
      z.object({
        questionFrench: text,
        questionEnglish: z.string().default(""),
        optionA: text,
        optionB: text,
        optionC: text,
        optionD: text,
        correctOption: z.enum(["A", "B", "C", "D"]),
        targetSkill: z.enum([
          "main_idea",
          "detail",
          "inference",
          "tone_opinion",
          "author_purpose",
          "paraphrase",
          "reference",
          "sequence",
          "claim_evidence",
        ]).describe("Distribute question intents across overall idea, detail, inference, tone/opinion, author purpose, paraphrase, pronoun reference, sequence, and claim/evidence. Keep the four-option MCQ format."),
        cefrLevel: cefr,
        explanation: text,
        evidence: text,
        distractorNotes: z.object({
          A: z.string(),
          B: z.string(),
          C: z.string(),
          D: z.string(),
        }),
      }),
    )
    .min(1)
    .max(30),
});
export type Analysis = z.infer<typeof analysisSchema>;
/**
 * The old all-or-nothing analysis, which needs three questions. Its prompts carry this schema, so
 * every path that doesn't save by parts keeps exactly the rule and the wording it had.
 */
export const legacyAnalysisSchema = analysisSchema.extend({
  quizQuestions: analysisSchema.shape.quizQuestions.min(3),
});
export const evaluationSchema = z.object({
  estimatedCefr: cefr,
  estimatedNclc: z.number().int().min(1).max(12),
  scoreGrammar: z.number().int().min(0).max(100),
  scoreVocabulary: z.number().int().min(0).max(100),
  scoreCoherence: z.number().int().min(0).max(100),
  taskAchievement: text,
  summary: text,
  corrections: z
    .array(z.object({ original: text, corrected: text, explanation: text }))
    .max(100),
  connectorAudit: text,
  nextSteps: z.array(text).min(1).max(8),
  rewrite: text,
});
/** Same recovery as the activity pipeline: prose around the JSON and stray closers. */
export function parseJson(input: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- callers validate with their own schema, as with JSON.parse.
  return parseGeneratedJson(input) as any;
}

const skillAliases: Record<string, "main_idea" | "detail" | "inference" | "tone_opinion" | "author_purpose" | "paraphrase" | "reference" | "sequence" | "claim_evidence"> = {
  mainidea: "main_idea",
  main_idea: "main_idea",
  global: "main_idea",
  detail: "detail",
  vocabulary: "detail",
  vocabulary_in_context: "detail",
  inference: "inference",
  implied_meaning: "inference",
  tone: "tone_opinion",
  opinion: "tone_opinion",
  author_intent: "tone_opinion",
  author_purpose: "author_purpose",
  purpose: "author_purpose",
  paraphrase: "paraphrase",
  rephrasing: "paraphrase",
  reference: "reference",
  pronoun_reference: "reference",
  sequence: "sequence",
  chronology: "sequence",
  claim_evidence: "claim_evidence",
  evidence: "claim_evidence",
  tone_opinion: "tone_opinion",
};

/** Repairs harmless provider variations before strict validation. */
export function normalizeAnalysisInput(input: unknown) {
  if (!input || typeof input !== "object") return input;
  const value = structuredClone(input) as Record<string, unknown>;
  if (!Array.isArray(value.quizQuestions)) return value;
  value.quizQuestions = value.quizQuestions.map((item) => {
    if (!item || typeof item !== "object") return item;
    const question = item as Record<string, unknown>;
    const rawSkill = String(question.targetSkill || "detail").toLowerCase().replace(/[ -]/g, "_");
    question.targetSkill = skillAliases[rawSkill] || "detail";
    const notes = question.distractorNotes && typeof question.distractorNotes === "object"
      ? { ...(question.distractorNotes as Record<string, unknown>) }
      : {};
    for (const letter of ["A", "B", "C", "D"])
      if (typeof notes[letter] !== "string" || !String(notes[letter]).trim())
        notes[letter] = letter === question.correctOption
          ? "Cette option correspond à la preuve citée dans le texte."
          : "Cette option ne correspond pas précisément à la preuve citée dans le texte.";
    question.distractorNotes = notes;
    return question;
  });
  return value;
}

export const TRANSLATION_MISSING = "Translation not available.";

export function alignAnalysisToSource(
  input: unknown,
  sourceSegments: Array<{ frenchText: string; startTimeMs?: number | null; endTimeMs?: number | null }>,
) {
  const value = normalizeAnalysisInput(input) as Record<string, unknown>;
  if (!value || !Array.isArray(value.sentences) || !sourceSegments.length) return value;
  const generated = value.sentences as Array<Record<string, unknown>>;
  const normalizedLength = (text: string) => text.replace(/\s+/g, " ").trim().length;
  let cursor = 0;
  value.sentences = sourceSegments.map((source, sourceIndex) => {
    const english: string[] = [];
    let consumed = 0;
    const target = normalizedLength(source.frenchText);
    while (cursor < generated.length && (consumed < target || !english.length)) {
      const item = generated[cursor++];
      consumed += normalizedLength(String(item.frenchText || ""));
      if (typeof item.englishText === "string" && item.englishText.trim()) english.push(item.englishText.trim());
      if (sourceIndex < sourceSegments.length - 1 && consumed >= target * 0.88) break;
    }
    return {
      frenchText: source.frenchText,
      englishText: english.join(" ") || TRANSLATION_MISSING,
      startTimeMs: source.startTimeMs ?? null,
      endTimeMs: source.endTimeMs ?? null,
    };
  });
  return value;
}

export function alignQuizEvidence(input: unknown, rawText: string) {
  const value = normalizeAnalysisInput(input) as Record<string, unknown>;
  if (!value || !Array.isArray(value.quizQuestions)) return value;
  const normalize = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").trim();
  const source = normalize(rawText);
  const candidates = rawText.split(/(?<=[.!?…])\s+|\n+/).map((sentence) => sentence.trim()).filter((sentence) => sentence.length > 12);
  const words = (text: string) => new Set(normalize(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
  value.quizQuestions = (value.quizQuestions as Array<Record<string, unknown>>).map((question) => {
    const evidence = String(question.evidence || "");
    if (evidence && source.includes(normalize(evidence))) return question;
    const sought = words(`${evidence} ${question.explanation || ""} ${question[`option${question.correctOption}`] || ""}`);
    let best = candidates[0] || rawText.trim();
    let bestScore = -1;
    for (const candidate of candidates) {
      const score = [...words(candidate)].filter((word) => sought.has(word)).length;
      if (score > bestScore) { best = candidate; bestScore = score; }
    }
    return { ...question, evidence: best };
  });
  return value;
}
export function checkQuizQuestions(questions: Analysis["quizQuestions"], rawText: string) {
  const normalize = (s: string) =>
    s.normalize("NFC").replace(/\s+/g, " ").trim();
  const source = normalize(rawText);
  for (const q of questions) {
    if (!source.includes(normalize(q.evidence)))
      throw new Error("Quiz evidence must be an exact quote from the source.");
    if (new Set([q.optionA, q.optionB, q.optionC, q.optionD]).size !== 4)
      throw new Error("Quiz options must be distinct.");
    for (const key of ["A", "B", "C", "D"] as const)
      if (key !== q.correctOption && !q.distractorNotes[key].trim())
        throw new Error("Each distractor needs an explanation.");
  }
}
export function validateAnalysis(input: unknown, rawText: string) {
  const a = legacyAnalysisSchema.parse(normalizeAnalysisInput(input));
  const normalize = (s: string) =>
    s.normalize("NFC").replace(/\s+/g, " ").trim();
  const source = normalize(rawText);
  if (normalize(a.sentences.map((s) => s.frenchText).join(" ")) !== source)
    throw new Error(
      "Transcript sentences must reproduce the entire source text in order, without rewriting it.",
    );
  checkQuizQuestions(a.quizQuestions, rawText);
  let end = 0;
  for (const s of a.sentences)
    if (s.startTimeMs !== null && s.endTimeMs !== null) {
      if (s.startTimeMs < end)
        throw new Error("Timestamps must be ordered and non-overlapping.");
      end = s.endTimeMs;
    }
  return a;
}
export const wordCount = (text: string) =>
  (text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || []).length;
