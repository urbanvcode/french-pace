// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { NonRetryableValidationError, generateValidatedJson, parseClosedJson } from "@/lib/ai/validated-json";
import { quoteInDocument, snapQuote } from "@/lib/quiz/quote";
import { sentenceErrors } from "@/lib/schedule/french-checks";
import { listeningSimilarity } from "@/lib/schedule/listening-quality";
import { normalize, wordStem } from "@/lib/schedule/vocabulary-ladder";
import { heavyWording } from "@/lib/quiz/plain-questions";
import { blindPrompt, fewTextsPrompt, mendPrompt, repairPrompt, setTextsPrompt, solvePrompt, textQuestionsPrompt, type SetRequest } from "./prompt";
import { SET_LEAST, SET_SHAPE, THINKING, countWords, wordRange } from "./shape";

export type SetCall = (prompt: string, phase: "texts" | "writing" | "solving" | "repairing") => Promise<string>;

const line = (max: number) => z.string().trim().min(1).max(max);
const questionSchema = z.object({
  question: line(400),
  english: z.string().trim().max(400).default(""),
  options: z.array(line(300)).length(4),
  optionsEnglish: z.array(z.string().trim().max(300)).length(4).optional().catch(undefined),
  correct: z.number().int().min(0).max(3),
  why: z.array(line(400)).length(4),
  proof: line(600),
  kind: z.enum(["detail", "reason", "deduction", "attitude", "purpose", "meaning"]).catch("detail"),
});
const textSchema = z.object({ genre: line(40).pipe(z.string().min(3)), title: line(180).pipe(z.string().min(3)), text: line(5000), english: line(8000), questions: z.array(questionSchema).min(1).max(10) });
export type SetQuestion = z.infer<typeof questionSchema>;
export type SetText = z.infer<typeof textSchema>;
const bareSchema = z.object({ genre: textSchema.shape.genre, title: textSchema.shape.title, text: z.string().trim().min(120).max(9000) });
/** A text as it is written, before anyone asks anything about it. */
export type BareText = z.infer<typeof bareSchema>;
export type ReadingSet = { title: string; mission: string; texts: SetText[] };

export const solvedSchema = z.object({
  texts: z.array(z.object({ n: z.number().int(), problem: z.string().default("") })).default([]),
  questions: z.array(z.object({ id: z.string(), valid: z.array(z.number().int()).max(4), problem: z.string().default("") })),
});
export const blindSchema = z.object({ questions: z.array(z.object({ id: z.string(), pick: z.number().int().min(-1).max(3), clue: z.string().default("") })) });

export const hash = (text: string) => [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);
/** The model puts the right answer first too often: its place is chosen here, evenly, before anyone reads the question. */
export function seated(question: SetQuestion, target: number): SetQuestion {
  const order = [0, 1, 2, 3].map((_, index) => (index - target + question.correct + 8) % 4);
  const move = <T,>(items: T[]) => order.map((from) => items[from]);
  return { ...question, options: move(question.options), why: move(question.why), ...(question.optionsEnglish ? { optionsEnglish: move(question.optionsEnglish) } : {}), correct: target };
}

type Faults = { text: string[]; questions: Map<number, string[]> };
/** What code can prove, before anyone reads. */
export function textFaults(text: SetText, n: number, level: string): Faults {
  const { size } = SET_SHAPE[n - 1];
  const faults: Faults = { text: [], questions: new Map() };
  const flag = (index: number, fault: string) => faults.questions.set(index, [...(faults.questions.get(index) ?? []), fault]);
  if (text.english.length < text.text.length * 0.6) faults.text.push("english doit être la traduction complète du texte");
  const proofs: string[] = [];
  text.questions.forEach((question, index) => {
    const { options, correct } = question, key = options[correct], others = options.filter((_, at) => at !== correct);
    if (new Set(options.map((option) => normalize(option))).size < 4) flag(index, "deux options sont identiques");
    const heavy = heavyWording(question.question, options, level);
    if (heavy) flag(index, heavy);
    question.proof = snapQuote(question.proof, text.text);
    if (!quoteInDocument(question.proof, text.text)) flag(index, "proof n’est pas une citation exacte du texte");
    else if (proofs.some((proof) => listeningSimilarity(proof, question.proof) > 0.7)) flag(index, "la même preuve sert déjà à une autre question");
    proofs.push(question.proof);
    if (countWords(key) >= 4 && normalize(text.text).includes(normalize(key).replace(/[.!?]$/u, ""))) flag(index, "la bonne option recopie le texte : dis la même idée avec d’autres mots simples");
    const longest = Math.max(...others.map((option) => option.length));
    if (key.length > longest * 1.35 && key.length - longest > 12) flag(index, "la bonne option est nettement la plus longue");
    if (question.kind === "detail" && size !== "short" && text.questions.slice(0, index).filter((other) => other.kind === "detail").length) flag(index, "encore un simple repérage : demande une déduction, une attitude ou un but");
    if (text.questions.slice(0, index).some((other) => listeningSimilarity(other.question, question.question) > 0.75)) flag(index, "cette question ressemble à une autre du même texte");
  });
  // Finding a fact is too easy there: the plainest questions make room.
  const thinking = text.questions.filter(({ kind }) => kind !== "detail" && kind !== "reason").length;
  text.questions.map((question, index) => ({ question, index })).filter(({ question }) => question.kind === "reason").slice(0, Math.max(0, Math.min(THINKING[size], text.questions.length) - thinking - [...faults.questions.keys()].length)).forEach(({ index }) => flag(index, "trop peu de questions font réfléchir : demande une déduction, une attitude ou un but"));
  return faults;
}

/** The questions that read, out of a reply where one may be broken. */
export const readable = (value: unknown) => (Array.isArray(value) ? value : []).flatMap((item) => { const read = questionSchema.safeParse(item); return read.success ? [read.data] : []; });

/** What code can prove about a text alone. A little short or long is still worth reading. */
export function bareFaults(text: BareText, words: { min: number; max: number }) {
  const count = countWords(text.text);
  return [...(count < words.min * 0.75 || count > words.max * 1.35 ? [`${count} mots, il en faut ${words.min} à ${words.max}`] : []), ...sentenceErrors(text.text)];
}
const listed = (reply: string) => {
  try { const value = parseClosedJson(reply) as Record<string, unknown> | null; return { value, texts: Array.isArray(value?.texts) ? (value.texts as unknown[]) : [] }; } catch { return { value: null, texts: [] }; }
};
const said = (value: unknown, least: number, most: number) => (typeof value === "string" && value.trim().length >= least ? value.trim().slice(0, most) : "");

/** The seven texts in one request; only those that can't be kept are asked for once more. */
async function writeTexts(request: SetRequest, call: SetCall, seed: string) {
  const done = new Map<number, BareText>(), all = SET_SHAPE.map((_, index) => index + 1);
  let title = "", mission = "", faults: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const left = all.filter((n) => !done.has(n));
    if (!left.length) break;
    const { value, texts } = listed(await call(setTextsPrompt(request, done.size ? { numbers: left, faults, titles: [...done.values()].map((text) => text.title) } : null, hash(seed) % 3 === 0), "texts"));
    title ||= said(value?.title, 3, 160);
    mission ||= said(value?.mission, 20, 400);
    faults = [];
    for (const n of left) {
      const read = bareSchema.safeParse(texts.find((item) => (item as { n?: unknown } | null)?.n === n) ?? (texts.length === left.length ? texts[left.indexOf(n)] : null));
      const own = read.success ? bareFaults(read.data, wordRange(SET_SHAPE[n - 1].size, request.level)) : ["il manque ou ne se lit pas"];
      if (read.success && !own.length) done.set(n, read.data);
      else faults.push(`texte ${n} : ${own.join(", ")}`);
    }
  }
  if (done.size < all.length) throw new NonRetryableValidationError(`Les textes n’ont pas pu être écrits : ${faults.slice(0, 4).join(" ; ")}`);
  return { title: title || done.get(7)!.title, mission: mission || "Vous allez lire sept textes sur un même thème et comprendre ce que chacun veut vraiment dire.", texts: done };
}

/** One or two texts for a shorter reading, or null: the earlier way then writes its own. */
export async function writeFewTexts(input: Parameters<typeof fewTextsPrompt>[0], call: (prompt: string) => Promise<string>): Promise<BareText[] | null> {
  const prompt = fewTextsPrompt(input);
  let faults: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const read = z.array(bareSchema).length(input.count).safeParse(listed(await call(attempt ? `${prompt}\n\nUne première version a été refusée : ${faults.slice(0, 4).join(" ; ")}. Écris-en une autre.` : prompt)).texts);
    if (!read.success) { faults = ["le JSON ne se lisait pas ou il manquait un texte"]; continue; }
    faults = read.data.flatMap((text) => bareFaults(text, input.words));
    if (!faults.length) return read.data;
  }
  return null;
}
const mendSchema = z.object({ from: z.string(), to: z.string() });
/** A reader's remark may change a few words of a text, never rewrite it. */
export function applyMend(text: string, mend: { from: string; to: string }) {
  const from = mend.from.trim(), to = mend.to.trim(), before = countWords(from), after = countWords(to);
  return from && to && text.split(from).length === 2 && before <= 40 && after <= before + 12 ? text.replace(from, () => to) : text;
}

/** Which texts go in one request: the short ones by two, the others alone. */
const WRITTEN = [[1, 2], [3, 4], [5], [6], [7]];
const READ = [[1, 2, 3, 4], [5, 6], [7]];
export const READING_SET_ROUNDS = 5;

export async function writeReadingSet(request: SetRequest, call: SetCall, seed: string): Promise<ReadingSet> {
  const { title, mission, texts: written } = await writeTexts(request, call, seed);
  const texts = new Map<number, SetText>(), mended = new Set<number>();
  const ok = new Set<string>();
  const print = (n: number, question: SetQuestion) => `${n}|${JSON.stringify([question.question, question.options])}`;
  const seat = (n: number, list: SetQuestion[]) => list.map((question, index) => seated(question, (hash(`${seed}${n}`) + index * 3 + Math.floor(index / 4)) % 4));
  const write = async (numbers: number[]) => {
    const { texts: list } = listed(await call(textQuestionsPrompt(request, numbers.map((n) => ({ n, text: written.get(n)! }))), "writing"));
    numbers.forEach((n, index) => {
      const item = (list.find((one) => (one as { n?: unknown } | null)?.n === n) ?? list[index]) as { english?: unknown; questions?: unknown } | undefined, questions = readable(item?.questions).slice(0, SET_SHAPE[n - 1].questions);
      if (questions.length) texts.set(n, { ...written.get(n)!, english: said(item?.english, 1, 14_000), questions: seat(n, questions) });
    });
  };
  /** Once for each text: what a reader stumbled on, put right where it stands. */
  const mend = async (n: number, problem: string) => {
    if (mended.has(n)) return;
    mended.add(n);
    const text = texts.get(n)!;
    try {
      const next = applyMend(text.text, mendSchema.parse(parseClosedJson(await call(mendPrompt(text, problem), "repairing"))));
      written.set(n, { ...written.get(n)!, text: next });
      texts.set(n, { ...text, text: next });
    } catch { /* The text stands as it was written. */ }
  };

  const all = SET_SHAPE.map((_, index) => index + 1);
  await Promise.all(WRITTEN.map(write));
  let left: string[] = [];
  for (let round = 0; ; round++) {
    const lost = all.filter((n) => !texts.has(n));
    if (lost.length && round) await Promise.all(lost.map((n) => write([n])));
    const faults = new Map<number, Faults>();
    for (const [n, text] of texts) faults.set(n, textFaults(text, n, request.level));
    // Two readers who never see the key: one with the texts, one without. Only what is new is read again.
    const open = (n: number) => texts.has(n) && !faults.get(n)!.text.length && texts.get(n)!.questions.some((question, index) => !faults.get(n)!.questions.has(index) && !ok.has(print(n, question)));
    const groups = READ.map((group) => group.filter(open)).filter((group) => group.length).map((group) => group.map((n) => ({ n, text: texts.get(n)! })));
    if (groups.length) {
      const read = <T,>(prompt: string, schema: z.ZodType<T>) => generateValidatedJson(prompt, (text) => call(text, "solving"), (value) => schema.parse(value), undefined, { maxAttempts: 2, closeMissing: true });
      const [blind, ...solved] = await Promise.all([read(blindPrompt(groups.flat()), blindSchema).catch(() => ({ questions: [] })), ...groups.map((group) => read(solvePrompt(group), solvedSchema))]);
      const answers = new Map(solved.flatMap(({ questions }) => questions.map((item) => [item.id, item] as const)));
      const guesses = new Map(blind.questions.map((item) => [item.id, item] as const));
      for (const { n, problem } of solved.flatMap((item) => item.texts)) if (problem.trim() && texts.has(n)) {
        await mend(n, problem.trim());
        // A proof that stood in the words put right no longer proves anything.
        texts.get(n)!.questions.forEach((question, index) => { if (!quoteInDocument(question.proof, texts.get(n)!.text)) faults.get(n)!.questions.set(index, ["proof n’est plus dans le texte"]); });
      }
      for (const { n, text } of groups.flat())
        text.questions.forEach((question, index) => {
          const own = faults.get(n)!.questions, key = print(n, question);
          if (own.has(index) || ok.has(key)) return;
          const flag = (fault: string) => own.set(index, [...(own.get(index) ?? []), fault]);
          const found = answers.get(`${n}.${index}`), guess = guesses.get(`${n}.${index}`);
          if (!found) flag("cette question n’a pas pu être relue");
          else {
            if ([...new Set(found.valid)].sort().join() !== String(question.correct))
              flag(`un lecteur sans corrigé accepte ${found.valid.length ? found.valid.map((at) => `« ${question.options[at]} »`).join(" et ") : "aucune option"}, la clé dit « ${question.options[question.correct]} »`);
            if (found.problem.trim()) flag(found.problem.trim());
          }
          if (guess && guess.pick === question.correct) flag(`se devine sans lire le texte (${guess.clue || "indice de forme"})`);
          if (!own.has(index)) ok.add(key);
        });
    }
    const good = (n: number) => { const text = texts.get(n), own = faults.get(n); return !text || !own || own.text.length ? [] : text.questions.filter((_, index) => !own.questions.has(index)); };
    const total = all.reduce((sum, n) => sum + good(n).length, 0);
    const last = round >= READING_SET_ROUNDS - 1;
    // Two rounds aim at the whole set; after that, enough good questions beat more waiting.
    const full = all.every((n) => good(n).length >= SET_SHAPE[n - 1].questions);
    const enough = total >= SET_LEAST && all.every((n) => good(n).length >= SET_SHAPE[n - 1].least);
    if (full || (enough && round >= 2)) return { title, mission, texts: all.map((n) => ({ ...texts.get(n)!, questions: good(n) })) };
    left = [...faults].flatMap(([n, own]) => [...own.text, ...[...own.questions.values()].flat()].map((fault) => `texte ${n} : ${fault}`));
    if (last) throw new NonRetryableValidationError(`La lecture n’a pas pu être validée : ${left.slice(0, 4).join(" ; ")}`);
    await Promise.all(
      all.filter((n) => texts.has(n)).map(async (n) => {
        const text = texts.get(n)!, own = faults.get(n)!, missing = SET_SHAPE[n - 1].questions - text.questions.length;
        const questions = [...own.questions].map(([index, list]) => ({ index, faults: list }));
        // A text that lost a broken question in the reply, or its translation, is asked for whole again.
        if (!own.text.length && !questions.length && missing <= 0) return;
        if (own.text.length || !questions.length) return write([n]);
        const reply = await call(repairPrompt(request, text, n, { questions }), "repairing");
        try {
          const value = parseClosedJson(reply) as { questions?: unknown } | null;
          const fresh = readable(value?.questions);
          const next = text.questions.map((question, index) => { const at = questions.findIndex((item) => item.index === index); return at < 0 || !fresh[at] ? question : seated(fresh[at], question.correct); });
          texts.set(n, { ...text, questions: next });
        } catch {
          /* An unreadable repair changes nothing: the next round asks again. */
        }
      }),
    );
  }
}
