// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { automaticQuestionCount, listeningFormatFor } from "@/lib/ai/prompts";
import { parseGeneratedJson } from "@/lib/ai/parse-generated-json";
import { balanceAnswerPositions, answerPositionCounts } from "@/lib/quiz/positions";
import { documentText, type QuestionDocument } from "@/lib/quiz/question-prompt";
import { quizItemSchema, type QuizItem } from "@/lib/quiz/schema";
import { analysisSchema, checkQuizQuestions, normalizeAnalysisInput, type Analysis } from "@/lib/schemas";
import { PartDefectError } from "../engine/defects";
import { endsTheJob } from "./link-enrichment";
import type { GenerationRecipe, PartRepair, PartRunContext, RecipePart } from "../engine/recipe";
import type { GenerationProvider } from "../providers/types";
import { REVIEW_PART, questionReviewPart } from "./question-review";
import { listeningQuestionRules } from "./listening-questions";
import { questionsPart } from "./questions";
import { readingQuestionRules, tidyReply } from "./reading";

/**
 * The first part of a link lesson (7.3): click-only questions from the source itself, read by
 * the required review. The sentences it gets are the lesson's own rows, whose IDs never change,
 * and every proof ends up as an exact slice of one of them. Off the API allowlist, and only
 * reached with `link-lesson` on v2.
 */
export const LINK_QUESTIONS_RECIPE = "link-questions";

/** A question needs this many words of source behind it, however many the setting asks for. */
const WORDS_PER_QUESTION = 20;
/** The fewest questions a lesson keeps. Anything failing below this fails the part. */
export const QUESTION_FLOOR = 2;

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** `target` is the learner's setting. Automatic follows the document's length, as it always has. */
export function questionCountFor(rawText: string, target?: number) {
  const max = Math.max(QUESTION_FLOOR, Math.min(target || automaticQuestionCount(rawText), Math.floor(words(rawText) / WORDS_PER_QUESTION)));
  return { min: Math.max(QUESTION_FLOOR, Math.ceil(max * 0.75)), max };
}

export const linkQuestionsInputSchema = z.object({
  kind: z.enum(["reading", "listening"]),
  title: z.string().min(1),
  level: z.string().min(1),
  exam: z.enum(["tcf", "tef", "general"]).default("general"),
  /** The lesson's text, which the save checks each proof against. */
  rawText: z.string().min(1),
  sentences: z.array(z.object({ id: z.string().min(1), text: z.string().min(1) })).min(1),
  targetQuestionCount: z.number().int().optional(),
});
export type LinkQuestionsInput = z.input<typeof linkQuestionsInputSchema>;

/** Keeps each character's place, so a position found here is a position in the source. */
const folded = (value: string) =>
  value
    .normalize("NFC")
    .toLocaleLowerCase("fr")
    .replace(/[’ʼ‘`]/gu, "'")
    .replace(/[  ]/gu, " ")
    .replace(/[‑–—]/gu, "-");
const collapsed = (value: string) => value.normalize("NFC").replace(/\s+/gu, " ").trim();
const wordEdge = /[\p{L}\p{N}]/u;

/**
 * The sentence that holds a quote, and the quote as that sentence writes it. Case, spaces and
 * typography may differ; the words may not, and a piece of a word doesn't count.
 */
export function locateEvidence(quote: string, sentences: readonly { id: string; text: string }[]) {
  const wanted = folded(collapsed(quote)).replace(/^[\s«"'(\[]+/u, "").replace(/[\s.,;:!?…»"')\]]+$/u, "");
  if (!wanted) return null;
  for (const sentence of sentences) {
    const text = collapsed(sentence.text);
    const source = folded(text);
    for (let at = source.indexOf(wanted); at >= 0; at = source.indexOf(wanted, at + 1)) {
      const end = at + wanted.length;
      if ((at > 0 && wordEdge.test(source[at - 1]) && wordEdge.test(wanted[0])) || (wordEdge.test(source[end] ?? "") && wordEdge.test(wanted.at(-1)!))) continue;
      return { sentenceId: sentence.id, quote: text.slice(at, end) };
    }
  }
  return null;
}

const MOST_OF_A_QUOTE = 0.6;

type Evidence = { quote?: unknown; sourceId?: unknown; turnIndex?: unknown; snappedFrom?: string };

/** Anchors every quote it can to a real sentence. One it can't stays as written, for the checks. */
function anchorEvidence(reply: string, sentences: readonly { id: string; text: string }[], listening: boolean) {
  let parsed: unknown;
  try {
    parsed = parseGeneratedJson(reply);
  } catch {
    return reply;
  }
  const record = parsed as { questions?: unknown; kind?: unknown } | null;
  const list = Array.isArray(parsed) ? parsed : Array.isArray(record?.questions) ? record.questions : typeof record?.kind === "string" ? [record] : null;
  if (!list) return reply;
  for (const raw of list as ({ rationale?: { evidence?: Evidence[] } } | null)[]) {
    const evidence = raw?.rationale?.evidence;
    if (!Array.isArray(evidence)) continue;
    for (const entry of evidence) {
      if (typeof entry?.quote !== "string") continue;
      const given = entry.quote;
      // A quote cut with an ellipsis proves what its longest piece says.
      const longest = given.split(/…|\.\.\.|\[…\]/u).map((piece) => piece.trim()).sort((a, b) => b.length - a.length)[0] ?? given;
      // One run over a line into the next row, only if most of it is in one row: two halves are sent back.
      const line = given.split(/\n+/u).map((piece) => piece.trim()).sort((a, b) => b.length - a.length)[0] ?? given;
      const found = locateEvidence(given, sentences) ?? locateEvidence(longest, sentences) ?? (line.length >= given.length * MOST_OF_A_QUOTE ? locateEvidence(line, sentences) : null);
      if (!found) continue;
      if (found.quote.toLocaleLowerCase("fr") !== given.toLocaleLowerCase("fr") && !entry.snappedFrom) entry.snappedFrom = given;
      entry.quote = found.quote;
      entry.sourceId = found.sentenceId;
      if (listening) entry.turnIndex = sentences.findIndex((sentence) => sentence.id === found.sentenceId);
      else delete entry.turnIndex;
    }
  }
  return JSON.stringify(parsed);
}

/**
 * A link question is always a choice. One with its four options and its key that says `kind: "inference"`,
 * or nothing, has only put its skill in the wrong field: on a real lesson that cost two repairs and 105 s.
 */
function withChoiceKind(reply: string) {
  const list = repliedQuestions(reply);
  if (!list?.some((item) => item.kind !== "choice" && Array.isArray(item.options) && typeof item.correctIndex === "number" && item.kind !== "legacyTyped")) return reply;
  return JSON.stringify(
    list.map((item) => {
      if (item.kind === "choice" || !Array.isArray(item.options) || typeof item.correctIndex !== "number" || item.kind === "legacyTyped") return item;
      const targets = (item.targets ?? {}) as { skill?: unknown };
      return { ...item, kind: "choice", targets: { ...targets, ...(typeof item.kind === "string" && !targets.skill ? { skill: item.kind } : {}) } };
    }),
  );
}

/** The reply as the stage should read it: quotes on their sentences, and the schema version ours. */
export function tidyLinkReply(reply: string, sentences: readonly { id: string; text: string }[], document: string, listening: boolean) {
  const anchored = anchorEvidence(withChoiceKind(reply), sentences, listening);
  return anchorEvidence(tidyReply(anchored, document), sentences, listening);
}

const SOURCE_RULES = (spread: string) => `
SOURCE RÉELLE : ce document n’a pas été écrit pour un exercice. Pose des questions sur ce qu’il dit vraiment, jamais sur ce qu’il ne dit pas, et ignore ce qui ne fait pas partie du contenu (crédits, renvois vers d’autres pages). Une preuve est copiée d’un seul paragraphe ou d’une seule réplique.${spread} Si le document ne porte pas le nombre demandé, écris moins de questions : n’en invente jamais.`;
const WHOLE_SPREAD = " Répartis les questions du début à la fin du document.";

/** The reading rules already ask for this; the listening ones are shared with activities that don't. */
const LISTENING_ENGLISH = `
TRADUCTION : chaque prompt a aussi le champ textEnglish, traduction anglaise naturelle de son énoncé.`;

/** A set this long goes out as one call. Above it, one call per section (7.7): the time follows what a call writes. */
const SINGLE_CALL_QUESTIONS = 6;
const QUESTIONS_PER_CALL = 5;
const EDGE_WORDS = 8;

export type QuestionSection = { from: number; to: number; max: number };

/** How a set is cut: the document in runs of rows of about the same length, the questions shared out evenly. */
export function questionSections(sentences: readonly { text: string }[], max: number): QuestionSection[] {
  const calls = max <= SINGLE_CALL_QUESTIONS ? 1 : Math.min(sentences.length, Math.ceil(max / QUESTIONS_PER_CALL));
  const lengths = sentences.map(({ text }) => text.length);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const sections: QuestionSection[] = [];
  let from = 0;
  let reached = 0;
  for (let index = 0; index < calls; index += 1) {
    const share = Math.floor(max / calls) + (index < max % calls ? 1 : 0);
    const left = calls - index - 1;
    let to = from;
    reached += lengths[to];
    // Each section stops at its share of the text, and leaves a row for each one after it.
    while (to + 1 < sentences.length - left && (index === calls - 1 || reached + lengths[to + 1] / 2 <= (total * (index + 1)) / calls)) reached += lengths[++to];
    sections.push({ from, to, max: share });
    from = to + 1;
  }
  return sections;
}

const opening = (text: string) => collapsed(text).split(" ").slice(0, EDGE_WORDS).join(" ");
const closing = (text: string) => collapsed(text).split(" ").slice(-EDGE_WORDS).join(" ");

/** What one call of a split set is asked. Everything else in its prompt is the whole set's. */
function sectionRule(section: QuestionSection, index: number, calls: number, sentences: readonly { text: string }[], listening: boolean) {
  const where = listening
    ? `les répliques [${section.from}] à [${section.to}]`
    : `le passage qui va de « ${opening(sentences[section.from].text)} » à « ${closing(sentences[section.to].text)} »`;
  return `
PARTIE ${index + 1} SUR ${calls} : cet appel n’écrit qu’une partie de la série ; les autres parties sont écrites à part, sur les autres passages. Le NOMBRE donné plus haut vaut pour toute la série : ici, écris ${section.max} questions sur ${where} (moins seulement si ce passage ne les porte pas), réparties dans ce passage. Chaque preuve est copiée de ce passage et d’aucun autre, même si un autre endroit du document en parle : une autre partie s’en charge. Le reste du document sert seulement de contexte : une bonne réponse doit rester la seule défendable au regard de tout le document. ${index === 0 ? "Une question de cette partie peut porter sur l’idée générale du document." : "Ne pose pas de question sur l’idée générale du document : la première partie s’en charge."}
Retourne uniquement le tableau JSON.`;
}

/** The questions in a reply, or null if it holds none in a form that can be read. */
function repliedQuestions(text: string) {
  let parsed: unknown;
  try {
    parsed = parseGeneratedJson(text);
  } catch {
    return null;
  }
  const record = parsed as { questions?: unknown; kind?: unknown } | null;
  const list = Array.isArray(parsed) ? parsed : Array.isArray(record?.questions) ? record.questions : typeof record?.kind === "string" ? [record] : null;
  return list && (list as unknown[]).filter((item): item is Record<string, unknown> => !!item && typeof item === "object" && !Array.isArray(item));
}

/** Two calls can't see each other, so they can land on one point of the source. Measured on the 7 real lessons. */
const REPEAT_OVERLAP = 0.6;
const REPEAT_MIN_WORDS = 3;
const contentWords = (text: unknown) =>
  new Set(typeof text === "string" ? folded(text).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3) : []);
function samePoint(a: unknown, b: unknown) {
  const [first, second] = [contentWords(a), contentWords(b)];
  if (Math.min(first.size, second.size) < REPEAT_MIN_WORDS) return false;
  const shared = [...first].filter((word) => second.has(word)).length;
  return shared / (first.size + second.size - shared) >= REPEAT_OVERLAP;
}

type WrittenChoice = { options?: unknown; correctIndex?: unknown; rationale?: { evidence?: { quote?: unknown }[] } };
const proofOf = (item: WrittenChoice) => item.rationale?.evidence?.[0]?.quote;
const keyOf = (item: WrittenChoice) => (Array.isArray(item.options) && typeof item.correctIndex === "number" ? item.options[item.correctIndex] : undefined);

/** One quote twice is one point, however short it is. */
function sameProof(a: unknown, b: unknown) {
  return typeof a === "string" && typeof b === "string" && !!a.trim() && (folded(collapsed(a)) === folded(collapsed(b)) || samePoint(a, b));
}

/** The places of the questions that prove the same thing as an earlier one, or give the same answer. */
export function repeatedQuestions(items: readonly WrittenChoice[]) {
  return items.flatMap((item, at) =>
    items.slice(0, at).some((earlier) => sameProof(proofOf(item), proofOf(earlier)) || samePoint(keyOf(item), keyOf(earlier))) ? [at] : [],
  );
}

/** A replacement sees the kept questions' stems. Without their proofs it can land on the same passage, as one real repair did. */
function takenProofs(repair: PartRepair) {
  const items = (repair.previous as { items?: unknown } | null)?.items;
  const quotes = (Array.isArray(items) ? (items as (WrittenChoice & { id?: unknown })[]) : [])
    .filter((item) => !repair.targets!.includes(String(item?.id)))
    .map((item) => proofOf(item))
    .filter((quote): quote is string => typeof quote === "string" && !!quote.trim());
  return quotes.length ? `\nPREUVES DÉJÀ PRISES par les questions conservées : pose la question remplacée sur un autre point, avec une autre preuve.\n${quotes.map((quote) => `- ${quote}`).join("\n")}` : "";
}

/** What became of a split set's calls: how many, which were asked twice, which sections gave nothing, how many repeats went. */
export type QuestionCalls = { sections: number; askedAgain: number[]; lost: number[]; repeatsDropped: number };

type QuestionsOutput = { items: unknown; found: { code: string; questionId?: string; message: string }[]; calls?: QuestionCalls };

const baseQuestions = questionsPart();

/** Real rows hold line breaks and odd spaces. The model and the checks read them plain, as the proofs are written. */
const documentOf = (input: z.output<typeof linkQuestionsInputSchema>): QuestionDocument =>
  input.kind === "listening"
    ? {
        kind: "listening",
        title: input.title,
        speakers: [{ id: "source", name: "Document" }],
        turns: input.sentences.map(({ text }) => ({ speakerId: "source", text: collapsed(text) })),
      }
    : { kind: "reading", title: input.title, passages: [{ title: input.title, text: input.sentences.map(({ text }) => collapsed(text)).join("\n\n") }] };

/** Whatever its checks passed, a question's proof must sit in a real sentence, and in four options. */
function linkDefects(items: unknown, sentences: readonly { id: string; text: string }[]) {
  if (!Array.isArray(items)) return [];
  return (items as { id?: unknown; kind?: unknown; options?: unknown; rationale?: { evidence?: Evidence[] } }[]).flatMap((item) => {
    const questionId = typeof item?.id === "string" ? item.id : undefined;
    const found: QuestionsOutput["found"] = [];
    if (item?.kind === "choice" && Array.isArray(item.options) && item.options.length !== 4)
      found.push({ code: "options_not_four", questionId, message: "Il faut exactement quatre options." });
    for (const entry of item?.rationale?.evidence ?? [])
      if (typeof entry?.quote === "string" && !locateEvidence(entry.quote, sentences))
        found.push({
          code: "evidence_not_in_sentence",
          questionId,
          message: `La preuve doit tenir dans un seul paragraphe du document, mot pour mot : ${JSON.stringify(entry.quote)}.`,
        });
    return found;
  });
}

/** The document, and what assembling needs of the lesson: assemble doesn't read the job input. */
type LinkDocument = QuestionDocument & { lesson: { rawText: string; level: string; targetQuestionCount?: number } };

export const linkDocumentPart = (): RecipePart => ({
  key: "document",
  stage: "document",
  run: async ({ jobInput }) => {
    const input = linkQuestionsInputSchema.parse(jobInput);
    return {
      ...documentOf(input),
      lesson: { rawText: input.rawText, level: input.level, targetQuestionCount: input.targetQuestionCount },
    } satisfies LinkDocument;
  },
});

export const linkQuestionsPart = (): RecipePart => ({
  ...baseQuestions,
  async run(context: PartRunContext) {
    const { complete, repair } = context;
    const input = linkQuestionsInputSchema.parse(context.jobInput);
    const document = documentOf(input);
    const listening = input.kind === "listening";
    const count = questionCountFor(input.rawText, input.targetQuestionCount);
    const wholeSet = !repair?.targets;
    const rules = listening
      ? listeningQuestionRules({ listeningQuestionMode: "mcq" } as Parameters<typeof listeningQuestionRules>[0], wholeSet)
      : readingQuestionRules(1, wholeSet);
    const tidied = (text: string) => tidyLinkReply(text, input.sentences, documentText(document), listening);
    const english = listening ? LISTENING_ENGLISH : "";
    // Only a first try is cut. A repair of named questions writes little; a repair of a whole set
    // is what is left when even the sections gave too little.
    const sections = repair ? [] : questionSections(input.sentences, count.max);
    let calls: QuestionCalls | undefined;
    const repeats: QuestionsOutput["found"] = [];
    const output = (await baseQuestions.run({
      ...context,
      jobInput: {
        document,
        level: input.level,
        ...(listening ? { mission: listeningFormatFor(input.exam) } : {}),
        ...count,
        allowedKinds: ["choice"],
      },
      complete: async (request) => {
        if (sections.length < 2) {
          const result = await complete({ ...request, prompt: request.prompt + SOURCE_RULES(WHOLE_SPREAD) + english + rules + (repair?.targets ? takenProofs(repair) : "") });
          return { ...result, text: tidied(result.text) };
        }
        const askedAgain = new Set<number>();
        const askOnce = async (section: QuestionSection, index: number) => {
          const prompt = request.prompt + SOURCE_RULES("") + english + rules + sectionRule(section, index, sections.length, input.sentences, listening);
          const result = await complete({ ...request, prompt });
          const list = repliedQuestions(result.text);
          // An empty list is no answer either: it would leave a third of the document without a question.
          if (!list?.length) throw new PartDefectError([{ code: "malformed_output", severity: "critical", message: "La réponse ne contient aucune question." }]);
          return { result, list: list.slice(0, section.max) };
        };
        // A section is asked once more alone: the others keep what they wrote.
        const settled = await Promise.allSettled(
          sections.map(async (section, index) => {
            try {
              return await askOnce(section, index);
            } catch (error) {
              if (endsTheJob(error, context.signal)) throw error;
              askedAgain.add(index);
              return askOnce(section, index);
            }
          }),
        );
        const failed = settled.flatMap((outcome, index) => (outcome.status === "rejected" ? [{ index, error: outcome.reason as unknown }] : []));
        const ending = failed.find(({ error }) => endsTheJob(error, context.signal));
        if (ending || failed.length === sections.length) throw (ending ?? failed[0]).error;
        const replies = settled.flatMap((outcome) => (outcome.status === "fulfilled" ? [outcome.value] : []));
        // In the document's order and numbered by the code, so two calls' ids can never meet.
        const merged = replies.flatMap(({ list }) => list).map((item, index) => ({ ...item, id: `q${index + 1}` }));
        // Read on the anchored proofs. A repeat goes while the set stays in range, at no call; past that it is repaired alone.
        const anchored = (repliedQuestions(tidied(JSON.stringify(merged))) ?? merged) as (WrittenChoice & { id: string })[];
        const repeated = repeatedQuestions(anchored);
        const spare = Math.max(0, anchored.length - count.min);
        const dropped = new Set(repeated.slice(-spare || anchored.length));
        for (const at of repeated)
          if (!dropped.has(at))
            repeats.push({
              code: "repeated_point",
              questionId: anchored[at].id,
              message: "Cette question reprend la preuve ou la réponse d’une autre : pose-la sur un autre point du passage.",
            });
        calls = { sections: sections.length, askedAgain: [...askedAgain], lost: failed.map(({ index }) => index), repeatsDropped: dropped.size };
        return { ...replies[0].result, text: JSON.stringify(anchored.filter((_, at) => !dropped.has(at))) };
      },
    })) as QuestionsOutput;
    const written = Array.isArray(output.items) ? output.items.length : 0;
    return {
      ...output,
      ...(calls ? { calls } : {}),
      found: [
        // Fewer than asked isn't a fault while they stand up: a lesson keeps what the source can carry.
        ...output.found.filter((defect) => !(defect.code === "question_count" && written >= QUESTION_FLOOR && written <= count.max)),
        ...repeats,
        ...linkDefects(output.items, input.sentences),
      ],
    } satisfies QuestionsOutput;
  },
  items: {
    ...baseQuestions.items!,
    minimum: () => QUESTION_FLOOR,
    earlyMinimum: (jobInput) => {
      const { rawText, targetQuestionCount } = linkQuestionsInputSchema.parse(jobInput);
      return questionCountFor(rawText, targetQuestionCount).min;
    },
  },
});

type WrittenQuestion = { id?: unknown; prompt?: { text?: unknown }; options?: unknown; rationale?: { whyCorrect?: unknown; perOption?: { why?: unknown }[] } };

/** What the model wrote itself in a question. Its proof isn't in here: that is the source's words. */
function writtenByModel(item: WrittenQuestion | undefined) {
  const texts = [item?.prompt?.text, ...(Array.isArray(item?.options) ? item.options : []), item?.rationale?.whyCorrect, ...(item?.rationale?.perOption ?? []).map((entry) => entry?.why)];
  return texts.filter((text): text is string => typeof text === "string").map((text) => folded(collapsed(text)));
}

/**
 * A learner's real source can't be corrected, so a French fault in its own words is a note and
 * costs nothing. A fault in anything the model wrote blocks as usual, even if the model copied the
 * source's words into it. This reads the reply before the review does, so a note needs no second look.
 */
export function sourceFrenchAsNotes(reply: string, items: unknown, sentences: readonly { id: string; text: string }[]) {
  let parsed: { findings?: { id?: unknown; code?: unknown; severity?: unknown; quote?: unknown; reason?: unknown }[] } | null;
  try {
    parsed = parseGeneratedJson(reply) as typeof parsed;
  } catch {
    return reply;
  }
  if (!Array.isArray(parsed?.findings)) return reply;
  const questions = (Array.isArray(items) ? items : []) as WrittenQuestion[];
  for (const finding of parsed.findings) {
    if (finding?.code !== "french_error" || finding.severity !== "blocking" || typeof finding.quote !== "string") continue;
    if (!locateEvidence(finding.quote, sentences)) continue;
    const wanted = folded(collapsed(finding.quote)).replace(/[\s.,;:!?…»"')\]]+$/u, "");
    if (writtenByModel(questions.find((item) => item?.id === finding.id)).some((text) => text.includes(wanted))) continue;
    finding.severity = "note";
    finding.reason = `Texte de la source, qui ne se corrige pas : ${String(finding.reason ?? "")}`;
  }
  return JSON.stringify(parsed);
}

const baseReview = questionReviewPart({
  read: (output) => (output as QuestionsOutput).items,
  allowedKinds: () => ["choice"],
});

export const linkReviewPart = (): RecipePart => ({
  ...baseReview,
  run(context: PartRunContext) {
    const { complete } = context;
    const { sentences } = linkQuestionsInputSchema.parse(context.jobInput);
    const items = (context.deps.questions as QuestionsOutput).items;
    return baseReview.run({
      ...context,
      complete: async (request) => {
        const result = await complete(request);
        const format = request.responseFormat;
        return format?.type === "json-schema" && format.name === "question_review" ? { ...result, text: sourceFrenchAsNotes(result.text, items, sentences) } : result;
      },
    });
  },
});

const CEFR = ["A1", "A2", "B1", "B2", "C1", "C2"];
const LETTERS = ["A", "B", "C", "D"] as const;

/** The questions as a lesson saves them, with the proof the save checks against the source. */
export function lessonQuestionRows(items: QuizItem[], level: string): Analysis["quizQuestions"] {
  const rows = items.flatMap((item) => {
    if (item.kind !== "choice") return [];
    const noteFor = (option: string) => item.rationale.perOption.find((entry) => entry.answer === option)?.why ?? "";
    return [
      {
        questionFrench: item.prompt.text,
        questionEnglish: item.prompt.textEnglish ?? "",
        optionA: item.options[0],
        optionB: item.options[1],
        optionC: item.options[2],
        optionD: item.options[3],
        correctOption: LETTERS[item.correctIndex],
        targetSkill: item.targets.skill ?? "detail",
        cefrLevel: CEFR.includes(level) ? level : "B1",
        explanation: item.rationale.whyCorrect,
        evidence: item.rationale.evidence.find((entry) => entry.quote)?.quote ?? "",
        distractorNotes: Object.fromEntries(LETTERS.map((letter, index) => [letter, noteFor(item.options[index])])),
      },
    ];
  });
  // Skill names go through the same aliases as every other analysis.
  return analysisSchema.shape.quizQuestions.parse((normalizeAnalysisInput({ quizQuestions: rows }) as { quizQuestions: unknown }).quizQuestions);
}

export type LinkQuestionsResult = {
  rows: Analysis["quizQuestions"];
  /** Which sentence row proves each question, on IDs that never change. */
  evidence: { questionId: string; sentenceId: string; quote: string }[];
  /** True only when the AI review finished on these questions. */
  reviewed: boolean;
  positionsBalanced: true;
  positions: number[];
  /** What the setting asked for, against what the source carried. */
  count: { wanted: number; written: number };
  /** A set written in several calls. */
  calls?: QuestionCalls;
};

/** `provider` is a test seam. The default is the job's own provider. */
export function createLinkQuestionsRecipe(provider?: GenerationProvider): GenerationRecipe {
  return {
    name: LINK_QUESTIONS_RECIPE,
    ...(provider ? { provider } : {}),
    // A question that fails its re-read goes while the set stays in range: a second round cost 30 to 60 s.
    auditRepairRounds: 1,
    parts: [linkDocumentPart(), linkQuestionsPart(), linkReviewPart()],
    assemble: {
      async run({ outputs, audited }) {
        const items = z.array(quizItemSchema).parse((outputs.questions as QuestionsOutput).items);
        const document = outputs.document as LinkDocument;
        const { rawText, level, targetQuestionCount } = document.lesson;
        // The seed is the final document, so the same document gives the same positions on replay.
        const balanced = balanceAnswerPositions(items, `${document.title}\n${documentText(document)}`);
        try {
          const rows = lessonQuestionRows(balanced, level);
          // What the save will ask. Failing here keeps a set that can't be saved from counting as made.
          checkQuizQuestions(rows, rawText);
          return {
            rows,
            evidence: balanced.flatMap((item) => {
              const entry = item.rationale.evidence.find((proof) => proof.quote && proof.sourceId);
              return entry ? [{ questionId: item.id, sentenceId: entry.sourceId!, quote: entry.quote! }] : [];
            }),
            reviewed: audited.includes(REVIEW_PART),
            positionsBalanced: true,
            positions: answerPositionCounts(balanced),
            count: { wanted: questionCountFor(rawText, targetQuestionCount).max, written: rows.length },
            ...((outputs.questions as QuestionsOutput).calls ? { calls: (outputs.questions as QuestionsOutput).calls } : {}),
          } satisfies LinkQuestionsResult;
        } catch (error) {
          throw new PartDefectError([
            { code: "questions_invalid", severity: "critical", message: error instanceof Error ? error.message.slice(0, 500) : "Questions invalides." },
          ]);
        }
      },
      check(result) {
        const { rows, reviewed, evidence } = result as LinkQuestionsResult;
        if (!reviewed) return [{ code: "review_missing", severity: "critical", message: "La relecture n’a pas eu lieu." }];
        return evidence.length === rows.length
          ? []
          : [{ code: "evidence_not_in_sentence", severity: "critical", message: "Une question n’a pas de preuve dans une phrase de la leçon." }];
      },
    },
  };
}

export const linkQuestionsRecipe = createLinkQuestionsRecipe();
