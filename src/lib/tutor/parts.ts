// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";

/**
 * The tutor's reply as typed parts, replacing text patterns the old renderer had to guess. Safe in
 * the browser: nothing here touches the database or a provider.
 */
export const SKILLS = ["listening", "reading", "writing", "speaking", "grammar", "vocabulary"] as const;
const skill = z.enum(SKILLS);
const line = (max: number) => z.string().trim().min(1).max(max);

/** Why a correction is one short line, not a lesson. */
export const CORRECTION_WHY_MAX = 160;

const textPart = z.object({ kind: z.literal("text"), text: line(8000) });
const correctionPart = z.object({
  kind: z.literal("correction"),
  wrong: line(120),
  right: line(120),
  why: line(CORRECTION_WHY_MAX),
});
const wordPart = z.object({
  kind: z.literal("word"),
  word: line(80),
  grammar: line(60),
  meaning: line(400),
  register: line(40).optional(),
  near: z.array(line(60)).max(6).optional(),
});
const examplePart = z.object({ kind: z.literal("example"), french: line(400), note: line(200).optional() });
const rulePart = z.object({
  kind: z.literal("rule"),
  title: line(100),
  lines: z.array(z.object({ use: line(160), sample: line(200) })).min(1).max(6),
});
const trapPart = z.object({ kind: z.literal("trap"), title: line(100), text: line(400) });
const tipPart = z.object({ kind: z.literal("tip"), title: line(100), text: line(400) });
/** Choices only: there is no field a typed answer could live in. */
const quizPart = z
  .object({
    kind: z.literal("quiz"),
    question: line(300),
    sentence: line(300).optional(),
    options: z.array(line(160)).min(2).max(4),
    answer: z.number().int().min(0),
    why: line(400),
  })
  .superRefine((quiz, context) => {
    if (quiz.answer >= quiz.options.length)
      context.addIssue({ code: "custom", path: ["answer"], message: "aucune option à cet indice" });
    if (new Set(quiz.options.map(comparable)).size !== quiz.options.length)
      context.addIssue({ code: "custom", path: ["options"], message: "options en double" });
    // `\b` doesn't see "É" as a letter, so the word edges are spelled out.
    if (/(?<!\p{L})(écrivez|écris|tapez|tape|saisissez|rédigez|complétez par écrit)(?!\p{L})/iu.test(quiz.question))
      context.addIssue({ code: "custom", path: ["question"], message: "réponse à écrire interdite" });
  });
/** Put the words back in order: the words come in the right order and the screen shuffles them. */
const orderPart = z
  .object({
    kind: z.literal("order"),
    prompt: line(200),
    words: z.array(line(40)).min(3).max(10),
    why: line(300).optional(),
  })
  .superRefine((part, context) => {
    if (new Set(part.words.map(comparable)).size < 2)
      context.addIssue({ code: "custom", path: ["words"], message: "rien à remettre en ordre" });
  });
/** Match each left item with its partner; the screen shuffles the right column. */
const matchPart = z
  .object({
    kind: z.literal("match"),
    prompt: line(200),
    pairs: z.array(z.tuple([line(80), line(80)])).min(3).max(5),
  })
  .superRefine((part, context) => {
    for (const side of [0, 1] as const)
      if (new Set(part.pairs.map((pair) => comparable(pair[side]))).size !== part.pairs.length)
        context.addIssue({ code: "custom", path: ["pairs"], message: "paires en double" });
  });
/** One verb, one to three tenses, the six persons in order. */
const conjugationPart = z.object({
  kind: z.literal("conjugation"),
  verb: line(40),
  meaning: line(120).optional(),
  tenses: z.array(z.object({ tense: line(40), forms: z.array(line(60)).length(6) })).min(1).max(3),
  note: line(300).optional(),
});
/** A role-play: the tutor speaks as a character; the learner's possible lines come as choices. */
const scenePart = z.object({
  kind: z.literal("scene"),
  title: line(80),
  setting: line(200).optional(),
  character: line(40),
  line: line(400),
});
/** The learner wrote in another language: how a French speaker would say it, in its own box. */
const rephrasePart = z.object({ kind: z.literal("rephrase"), french: line(300), note: line(200).optional() });
/** A sentence pattern as blocks, with an example cut the same way under it. */
const formulaPart = z
  .object({
    kind: z.literal("formula"),
    title: line(100),
    blocks: z.array(line(60)).min(2).max(8),
    example: z.array(line(80)).min(2).max(8),
    note: line(300).optional(),
  })
  .superRefine((part, context) => {
    if (part.example.length !== part.blocks.length)
      context.addIssue({ code: "custom", path: ["example"], message: "exemple et blocs de longueurs différentes" });
  });
/** How to build a text (a letter, an essay, a message): numbered steps, each with ready phrases. */
const outlinePart = z.object({
  kind: z.literal("outline"),
  title: line(120),
  steps: z
    .array(z.object({ label: line(80), phrases: z.array(line(160)).min(1).max(4) }))
    .min(2)
    .max(7),
});
/** Error hunt: one wrong word in a sentence; tap it, then pick its fix. */
const spotPart = z
  .object({
    kind: z.literal("spot"),
    sentence: line(240),
    wrong: line(60),
    options: z.array(line(60)).min(2).max(4),
    answer: z.number().int().min(0),
    why: line(300),
  })
  .superRefine((part, context) => {
    if (part.answer >= part.options.length)
      context.addIssue({ code: "custom", path: ["answer"], message: "aucune option à cet indice" });
    if (!comparable(part.sentence).includes(comparable(part.wrong)))
      context.addIssue({ code: "custom", path: ["wrong"], message: "le mot fautif n'est pas dans la phrase" });
    if (comparable(part.options[part.answer] ?? "") === comparable(part.wrong))
      context.addIssue({ code: "custom", path: ["options"], message: "la correction est le mot fautif" });
  });
/** One meaning in three registers. */
const registerPart = z.object({
  kind: z.literal("register"),
  meaning: line(160).optional(),
  familiar: line(240),
  standard: line(240),
  formal: line(240),
  note: line(240).optional(),
});
/** A word and its family: noun, verb, adjective, adverb… */
const familyPart = z.object({
  kind: z.literal("family"),
  root: line(60),
  members: z.array(z.object({ word: line(60), grammar: line(40), meaning: line(160).optional() })).min(2).max(8),
});
/** Hear a sentence and rebuild it from its words: tap only. */
const dictationPart = z.object({
  kind: z.literal("dictation"),
  sentence: line(200),
  why: line(300).optional(),
});
const exercisePart = z.object({
  kind: z.literal("exercise"),
  title: line(100),
  skill,
  minutes: z.number().int().min(1).max(120).optional(),
  questions: z.number().int().min(1).max(60).optional(),
});

/**
 * What a button can do. Each one acts only when the learner presses it. "Ouvrir dans Activités" and
 * starting an activity are one type; so are "Ajouter à mon plan" and adding a task.
 */
const startActivity = z.object({
  type: z.literal("start-activity"),
  label: line(60),
  skill,
  topic: line(120),
  minutes: z.number().int().min(1).max(120).optional(),
});
/** `ref` must name a link the server offered; `href` is set by the server, never by the model. */
const openLesson = z.object({
  type: z.literal("open-lesson"),
  label: line(60),
  ref: line(40),
  href: z.string().startsWith("/").optional(),
});
const addToPlan = z.object({
  type: z.literal("add-to-plan"),
  label: line(60),
  title: line(120),
  skill: skill.optional(),
  minutes: z.number().int().min(1).max(120).optional(),
});
const saveNote = z.object({ type: z.literal("save-note"), label: line(60), text: line(500) });
export const tutorActionSchema = z.discriminatedUnion("type", [startActivity, openLesson, addToPlan, saveNote]);
export type TutorAction = z.infer<typeof tutorActionSchema>;
const actionsPart = z.object({ kind: z.literal("actions"), items: z.array(tutorActionSchema).min(1).max(4) });

const partSchemas = {
  text: textPart,
  correction: correctionPart,
  word: wordPart,
  example: examplePart,
  rule: rulePart,
  trap: trapPart,
  tip: tipPart,
  quiz: quizPart,
  order: orderPart,
  match: matchPart,
  conjugation: conjugationPart,
  scene: scenePart,
  rephrase: rephrasePart,
  formula: formulaPart,
  outline: outlinePart,
  spot: spotPart,
  register: registerPart,
  family: familyPart,
  dictation: dictationPart,
  exercise: exercisePart,
  actions: actionsPart,
} as const;
export const PART_KINDS = Object.keys(partSchemas) as (keyof typeof partSchemas)[];

export type TutorPart =
  | z.infer<typeof textPart>
  | z.infer<typeof correctionPart>
  | z.infer<typeof wordPart>
  | z.infer<typeof examplePart>
  | z.infer<typeof rulePart>
  | z.infer<typeof trapPart>
  | z.infer<typeof tipPart>
  | z.infer<typeof quizPart>
  | z.infer<typeof orderPart>
  | z.infer<typeof matchPart>
  | z.infer<typeof conjugationPart>
  | z.infer<typeof scenePart>
  | z.infer<typeof rephrasePart>
  | z.infer<typeof formulaPart>
  | z.infer<typeof outlinePart>
  | z.infer<typeof spotPart>
  | z.infer<typeof registerPart>
  | z.infer<typeof familyPart>
  | z.infer<typeof dictationPart>
  | z.infer<typeof exercisePart>
  | z.infer<typeof actionsPart>;

export const tutorPartSchema: z.ZodType<TutorPart> = z.custom<TutorPart>((value) => {
  const kind = (value as { kind?: unknown } | null)?.kind;
  return (
    typeof kind === "string" &&
    kind in partSchemas &&
    partSchemas[kind as keyof typeof partSchemas].safeParse(value).success
  );
});

/** For comparing what a learner wrote with what a model quotes: case, apostrophes, spaces. */
export function comparable(text: string) {
  return text
    .normalize("NFC")
    .replace(/[’ʼ`´]/gu, "'")
    .replace(/\s+/gu, " ")
    .trim()
    .toLocaleLowerCase("fr");
}

export type DroppedPart = { kind: string; reason: string };
export type ReplyLimits = {
  maxParts: number;
  /** The learner's message this replies to. A correction must quote it. */
  learnerText: string;
  /** Links the server offered, by ref. An action naming any other is dropped. */
  targets?: Readonly<Record<string, string>>;
};

/** Strips what models add out of habit, without touching the French. */
function tidy(value: unknown): unknown {
  if (typeof value === "string")
    return value
      .replace(/\p{Extended_Pictographic}️?/gu, "")
      .replace(/\*\*([^*]+)\*\*/gu, "« $1 »")
      .replace(/^#{1,6}\s+/gmu, "")
      .replace(/[ \t]{2,}/gu, " ")
      .trim();
  if (Array.isArray(value)) return value.map(tidy);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, tidy(item)]));
  return value;
}

const elisionKey = (option: string) => comparable(option).replace(/que$/u, "qu'").replace(/(^|\s)si$/u, "$1s'");

/**
 * "Bien que" and "Bien qu'" are one word, and so are "si" and "s'". Only one fits the word after the
 * blank, and offering both gives the answer away, which is a mistake models make often. This corrects
 * the form to fit the sentence and keeps one of each, the right answer among them, with no second call.
 */
function tidyQuizOptions(item: Record<string, unknown>) {
  const { options, answer, sentence } = item;
  if (!Array.isArray(options) || typeof answer !== "number" || !options.every((o) => typeof o === "string")) return item;
  // A sentence with several blanks has options that fill several places: left as written.
  const blanks = typeof sentence === "string" ? (sentence.match(/_{2,}/gu) ?? []).length : 0;
  const next = blanks === 1 ? (sentence as string).match(/_{2,}\s*(\p{L}+)/u)?.[1] : undefined;
  const fitted = (options as string[]).map((option) => {
    if (!next) return option;
    const vowel = /^[aeiouyàâéèêëîïôûh]/iu.test(next);
    const withQue = vowel ? option.replace(/que$/iu, "qu’") : option.replace(/qu['’]$/iu, "que");
    return /^ils?$/iu.test(next)
      ? withQue.replace(/(^|\s)si$/iu, "$1s’")
      : withQue.replace(/(^|\s)s['’]$/iu, "$1si");
  });
  const right = fitted[answer];
  if (right === undefined) return item;
  const kept: string[] = [];
  for (const option of fitted) {
    const twin = kept.findIndex((other) => elisionKey(other) === elisionKey(option));
    if (twin < 0) kept.push(option);
    else if (option === right) kept[twin] = option;
  }
  return { ...item, options: kept, answer: kept.indexOf(right) };
}

/** One quiz on its own, read as one in a reply is. Null when it doesn't hold up. */
export function readQuiz(value: unknown): z.infer<typeof quizPart> | null {
  if (!value || typeof value !== "object") return null;
  const parsed = quizPart.safeParse(tidyQuizOptions(tidy({ ...value, kind: "quiz" }) as Record<string, unknown>));
  return parsed.success ? parsed.data : null;
}

/** Long explanations belong in a rule. A correction keeps its first sentence. */
function shortWhy(why: unknown) {
  if (typeof why !== "string" || why.length <= CORRECTION_WHY_MAX) return why;
  return why.match(/^[^.!?]+[.!?]/u)?.[0] ?? why;
}

function correctionProblem(part: z.infer<typeof correctionPart>, learnerText: string) {
  if (comparable(part.wrong) === comparable(part.right)) return "rien à corriger";
  if (/aucune? (faute|erreur)|félicitations|sans faute/iu.test(`${part.wrong} ${part.right} ${part.why}`))
    return "pas une faute";
  if (!comparable(learnerText).includes(comparable(part.wrong))) return "absent du message";
  return "";
}

function actionAllowed(action: TutorAction, targets: Readonly<Record<string, string>>) {
  return action.type !== "open-lesson" || Object.hasOwn(targets, action.ref);
}

/**
 * Keeps every part that holds up and drops the rest, so one bad quiz doesn't cost the learner the
 * whole answer. Throws only when nothing usable is left, which is what earns a second call.
 */
export function readReply(value: unknown, limits: ReplyLimits): { parts: TutorPart[]; dropped: DroppedPart[] } {
  const raw = (value as { parts?: unknown } | null)?.parts;
  if (!Array.isArray(raw)) throw new Error('le champ "parts" manque');
  const targets = limits.targets ?? {};
  const dropped: DroppedPart[] = [];
  const parts: TutorPart[] = [];
  for (const entry of raw) {
    const item = tidy(entry) as Record<string, unknown> | null;
    const kind = typeof item?.kind === "string" ? item.kind : "";
    if (!(kind in partSchemas)) {
      dropped.push({ kind: kind || "inconnu", reason: "type inconnu" });
      continue;
    }
    const candidate =
      kind === "correction"
        ? { ...item, why: shortWhy(item?.why) }
        : kind === "quiz" && item
          ? tidyQuizOptions(item)
          : item;
    const parsed = partSchemas[kind as keyof typeof partSchemas].safeParse(candidate);
    if (!parsed.success) {
      dropped.push({ kind, reason: parsed.error.issues[0]?.message ?? "invalide" });
      continue;
    }
    const part = parsed.data as TutorPart;
    if (part.kind === "correction") {
      const problem = correctionProblem(part, limits.learnerText);
      if (problem) {
        dropped.push({ kind, reason: problem });
        continue;
      }
    }
    if (part.kind === "actions") {
      const items = part.items
        .filter((action) => {
          const allowed = actionAllowed(action, targets);
          if (!allowed) dropped.push({ kind, reason: `lien inconnu` });
          return allowed;
        })
        .map((action) => (action.type === "open-lesson" ? { ...action, href: targets[action.ref] } : action));
      if (!items.length) continue;
      parts.push({ ...part, items });
      continue;
    }
    parts.push(part);
  }
  // A correction opens the reply, and there are never many.
  const corrections = parts.filter((part) => part.kind === "correction");
  for (const extra of corrections.slice(3)) dropped.push({ kind: extra.kind, reason: "trop de corrections" });
  const ordered = [...corrections.slice(0, 3), ...parts.filter((part) => part.kind !== "correction")];
  for (const extra of ordered.slice(limits.maxParts)) dropped.push({ kind: extra.kind, reason: "trop de parts" });
  const kept = ordered.slice(0, limits.maxParts);
  // A reply that is only buttons says nothing.
  if (!kept.some((part) => part.kind !== "actions"))
    // Named, because this text becomes the repair request.
    throw new Error(
      `aucune part utilisable${dropped.length ? ` (${dropped.slice(0, 4).map((item) => `${item.kind} : ${item.reason}`).join(" ; ")})` : ""}`,
    );
  return { parts: kept, dropped };
}

/** A reply as plain text: for the next prompt, for search and for copying. */
export function replyToText(parts: readonly TutorPart[]) {
  return parts
    .map((part) => {
      switch (part.kind) {
        case "text":
          return part.text;
        case "correction":
          return `Correction : ${part.wrong} → ${part.right}. ${part.why}`;
        case "word":
          return `Mot : ${part.word} (${part.grammar}). ${part.meaning}`;
        case "example":
          return `Exemple : ${part.french}`;
        case "rule":
          return `Règle : ${part.title}. ${part.lines.map((item) => `${item.use} : ${item.sample}`).join(" ; ")}`;
        case "trap":
          return `Piège : ${part.title}. ${part.text}`;
        case "tip":
          return `Conseil : ${part.title}. ${part.text}`;
        case "quiz":
          return `Quiz : ${part.question}${part.sentence ? ` ${part.sentence}` : ""} (${part.options.join(" / ")}). Réponse : ${part.options[part.answer]}.`;
        case "order":
          return `Remettre dans l'ordre : ${part.prompt} (${part.words.join(" ")})`;
        case "match":
          return `Associer : ${part.prompt} (${part.pairs.map(([left, right]) => `${left} = ${right}`).join(" ; ")})`;
        case "conjugation":
          return `Conjugaison de ${part.verb} : ${part.tenses.map((tense) => `${tense.tense} : ${tense.forms.join(", ")}`).join(" ; ")}`;
        case "scene":
          return `Jeu de rôle (${part.title}). ${part.character} : ${part.line}`;
        case "rephrase":
          return `En français : ${part.french}`;
        case "formula":
          return `Formule : ${part.title}. ${part.blocks.join(" + ")}. Exemple : ${part.example.join(" ")}`;
        case "outline":
          return `${part.title} : ${part.steps.map((step, index) => `${index + 1}. ${step.label} (${step.phrases.join(" / ")})`).join(" ")}`;
        case "spot":
          return `Trouver l'erreur : ${part.sentence} (${part.wrong} → ${part.options[part.answer]})`;
        case "register":
          return `Registres : familier « ${part.familiar} », courant « ${part.standard} », soutenu « ${part.formal} »`;
        case "family":
          return `Famille de ${part.root} : ${part.members.map((member) => `${member.word} (${member.grammar})`).join(", ")}`;
        case "dictation":
          return `Dictée : ${part.sentence}`;
        case "exercise":
          return `Exercice proposé : ${part.title}`;
        case "actions":
          return "";
      }
    })
    .filter(Boolean)
    .join("\n");
}

/** The two buttons on an exercise, as the same action types the chat can offer. */
export function exerciseActions(part: Extract<TutorPart, { kind: "exercise" }>): TutorAction[] {
  return [
    {
      type: "start-activity",
      label: "Ouvrir dans Activités",
      skill: part.skill,
      topic: part.title,
      ...(part.minutes ? { minutes: part.minutes } : {}),
    },
    {
      type: "add-to-plan",
      label: "Ajouter à mon plan",
      title: part.title,
      skill: part.skill,
      ...(part.minutes ? { minutes: part.minutes } : {}),
    },
  ];
}
