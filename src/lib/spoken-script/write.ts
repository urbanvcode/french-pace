// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { NonRetryableValidationError, generateValidatedJson, parseClosedJson } from "@/lib/ai/validated-json";
import { communicationModes, emotionLabels } from "@/lib/listening-scene";
import { quoteInDocument, snapQuote } from "@/lib/quiz/quote";
import { blindPrompt, solvePrompt } from "@/lib/reading-set/prompt";
import { countWords } from "@/lib/reading-set/shape";
import { blindSchema, hash, readable, seated, solvedSchema, type SetQuestion, type SetText } from "@/lib/reading-set/write";
import { listeningSimilarity } from "@/lib/schedule/listening-quality";
import { normalize } from "@/lib/schedule/vocabulary-ladder";
import { earPrompt, questionsPrompt, scriptAgainPrompt, scriptPrompt, type ScriptRequest } from "./prompt";

/** « script » is the one request that may cost the stronger model; everything else is the usual one's. */
export type ScriptCall = (prompt: string, phase: "script" | "ear" | "questions" | "solving") => Promise<string>;

const line = (max: number) => z.string().trim().min(1).max(max);
export const scriptSchema = z.object({
  title: line(180).pipe(z.string().min(3)),
  situation: line(600).pipe(z.string().min(10)),
  place: line(40).catch("studio"),
  placeNote: line(180).pipe(z.string().min(3)).catch("Un endroit calme."),
  mode: z.enum(communicationModes).catch("in_person"),
  key: z.string().trim().max(400).catch(""),
  speakers: z.array(z.object({ id: line(40), name: line(80), gender: z.enum(["female", "male"]), role: line(250).pipe(z.string().min(5)).catch("Une personne de la scène."), wants: line(250).pipe(z.string().min(5)).catch("Se faire comprendre."), channel: z.enum(["direct", "phone", "voicemail", "loudspeaker"]).catch("direct") })).min(1).max(4),
  turns: z.array(z.object({ who: line(40), text: line(2000) })).min(1).max(60),
});
export type SpokenScript = z.infer<typeof scriptSchema>;
const intents = ["question", "reassure", "propose", "disagree", "decide", "reflect", "acknowledge", "narrate"] as const;
const emotions = Object.keys(emotionLabels) as [keyof typeof emotionLabels, ...(keyof typeof emotionLabels)[]];
export const earSchema = z.object({
  lines: z.array(z.object({ n: z.number().int(), emotion: z.enum(emotions).catch("neutral"), intent: z.enum(intents).catch("narrate") })).max(80).catch([]),
  fixes: z.array(z.object({ n: z.number().int(), why: z.string().max(400).catch(""), better: line(2000) })).max(8).catch([]),
});
export type Played = { emotion: z.infer<typeof earSchema>["lines"][number]["emotion"]; intent: (typeof intents)[number] };
export type HeardQuestion = SetQuestion & { turn: number };
export type WrittenListening = { script: SpokenScript; played: Played[]; mission: string; questions: HeardQuestion[]; order: { text: string; proof: string }[] };

/** The most turns an audio holds. */
const MOST_TURNS = 40;

/** What code can prove about a script. Its French is never judged here. */
export function scriptFaults(script: SpokenScript, words: ScriptRequest["words"]) {
  const faults: string[] = [], ids = new Set(script.speakers.map(({ id }) => id)), count = countWords(script.turns.map(({ text }) => text).join(" "));
  if (count < words.min * 0.8 || count > words.max * 1.3) faults.push(`${count} mots, il en faut ${words.min} à ${words.max}`);
  if (script.turns.length > MOST_TURNS) faults.push(`${script.turns.length} répliques, ${MOST_TURNS} au plus`);
  if (script.turns.some(({ who }) => !ids.has(who))) faults.push("une réplique n’appartient à aucune des personnes de speakers");
  if (new Set(script.speakers.map(({ name }) => normalize(name))).size < script.speakers.length) faults.push("deux personnes portent le même prénom");
  return faults;
}

/** A name used instead of its id, and people who never speak: put right here, never asked again. */
export function tidyScript(script: SpokenScript): SpokenScript {
  const byName = new Map(script.speakers.map(({ id, name }) => [normalize(name), id]));
  const known = new Set(script.speakers.map(({ id }) => id));
  const turns = script.turns.map((turn) => ({ ...turn, who: known.has(turn.who) ? turn.who : (byName.get(normalize(turn.who)) ?? turn.who) }));
  return { ...script, turns, speakers: script.speakers.filter(({ id }) => turns.some(({ who }) => who === id)) };
}

/** At most three lines may change, and only a little: a correction that rewrites a line is a teacher's, so it is left out. */
export function applyFixes(script: SpokenScript, fixes: { n: number; better: string }[]): SpokenScript {
  const turns = [...script.turns];
  for (const { n, better } of fixes.slice(0, 3)) {
    const old = turns[n];
    if (!old || /^\s*[\p{Lu}][\p{L}-]+\s:\s/u.test(better)) continue;
    const before = countWords(old.text), after = countWords(better);
    if (after <= before + 14 && after >= before * 0.5 && !/[;]|\bcependant\b|\btoutefois\b|\bafin de\b/iu.test(better)) turns[n] = { ...old, text: better };
  }
  return { ...script, turns };
}

/** How each line is said; one that was left out is read plainly. */
export function playedLines(script: SpokenScript, ear: z.infer<typeof earSchema>["lines"]): Played[] {
  const lines = new Map(ear.map((item) => [item.n, item]));
  return script.turns.map(({ text }, n) => ({ emotion: lines.get(n)?.emotion ?? "neutral", intent: lines.get(n)?.intent ?? (/\?\s*$/u.test(text) ? "question" : "narrate") }));
}

export const transcriptOf = (script: SpokenScript) => script.turns.map(({ who, text }) => `${script.speakers.find(({ id }) => id === who)?.name ?? who} : ${text}`).join("\n");

/** Where a proof was said; -1 when nobody says it. The proof is put back to the exact words. */
export function heardAt(question: SetQuestion, script: SpokenScript) {
  for (let at = 0; at < script.turns.length; at++) {
    if (script.turns[at].text.includes(question.proof)) return at;
    const snapped = snapQuote(question.proof, script.turns[at].text);
    if (quoteInDocument(snapped, script.turns[at].text)) {
      question.proof = snapped;
      return at;
    }
  }
  return -1;
}

export function questionFaults(questions: SetQuestion[], script: SpokenScript) {
  const faults = new Map<number, string[]>(), said = normalize(script.turns.map(({ text }) => text).join(" ")), proofs: string[] = [];
  const flag = (index: number, fault: string) => faults.set(index, [...(faults.get(index) ?? []), fault]);
  questions.forEach((question, index) => {
    const { options, correct } = question, key = options[correct], others = options.filter((_, at) => at !== correct);
    if (new Set(options.map((option) => normalize(option))).size < 4) flag(index, "deux options sont identiques");
    if (heardAt(question, script) < 0) flag(index, "proof ne cite pas exactement une seule réplique");
    else if (countWords(question.proof) > 35) flag(index, "proof est trop longue : seulement le morceau qui prouve");
    else if (proofs.some((proof) => normalize(proof) === normalize(question.proof))) flag(index, "la même preuve sert déjà à une autre question");
    proofs.push(question.proof);
    if (countWords(key) >= 4 && said.includes(normalize(key).replace(/[.!?]$/u, ""))) flag(index, "la bonne option recopie une réplique : reformule-la");
    const longest = Math.max(...others.map((option) => option.length));
    if (key.length > longest * 1.35 && key.length - longest > 12) flag(index, "la bonne option est nettement la plus longue");
    if (questions.slice(0, index).some((other) => listeningSimilarity(other.question, question.question) > 0.75)) flag(index, "cette question ressemble à une autre");
  });
  return faults;
}

const QUESTION_ROUNDS = 4;

/**
 * One audio, in three steps: the script from a short brief, in one request; a reading by ear that may touch
 * three lines; the questions, from what is really said. Only a weak question is ever written again. The
 * script itself is asked for a second time at most, and only if it can't be played.
 */
export async function writeListening(request: ScriptRequest & { questions: number; least: number }, call: ScriptCall, seed: string): Promise<WrittenListening> {
  const prompt = scriptPrompt(request);
  let script: SpokenScript | null = null, faults: string[] = [];
  for (let attempt = 0; attempt < 2 && !script; attempt++) {
    const reply = await call(attempt ? scriptAgainPrompt(prompt, faults) : prompt, "script");
    let value: unknown = null;
    try { value = parseClosedJson(reply); } catch { faults = ["le JSON était incomplet"]; continue; }
    const read = scriptSchema.safeParse(value);
    if (!read.success) { faults = read.error.issues.slice(0, 3).map((issue) => `${issue.path.join(".")} : ${issue.message}`); continue; }
    const tidy = tidyScript(read.data);
    faults = scriptFaults(tidy, request.words);
    if (!faults.length) script = tidy;
  }
  if (!script) throw new NonRetryableValidationError(`Le dialogue n’a pas pu être écrit : ${faults.join(" ; ")}`);

  // Without this reading the audio still plays: its lines are then read plainly.
  const ear = await generateValidatedJson(earPrompt(script, request.level), (text) => call(text, "ear"), (value) => earSchema.parse(value), undefined, { maxAttempts: 2, closeMissing: true }).catch(() => ({ lines: [], fixes: [] }) as z.infer<typeof earSchema>);
  script = applyFixes(script, ear.fixes);
  const played = playedLines(script, ear.lines);

  const final = script, transcript = transcriptOf(final), wantsOrder = request.kind === "story";
  let mission = "", order: WrittenListening["order"] = [];
  const kept: SetQuestion[] = [];
  let refused: { question: string; why: string[] }[] = [];
  for (let round = 0; round < QUESTION_ROUNDS && kept.length < request.questions; round++) {
    // Enough good questions beat more waiting.
    if (round >= 2 && kept.length >= request.least) break;
    const reply = await call(questionsPrompt({ level: request.level, title: final.title, situation: final.situation, transcript, key: final.key, count: request.questions - kept.length, order: wantsOrder && !order.length && round === 0, kept, refused }), "questions");
    let value: { mission?: unknown; questions?: unknown; order?: unknown } | null;
    try { value = parseClosedJson(reply) as { mission?: unknown; questions?: unknown; order?: unknown } | null; } catch { continue; }
    if (!mission && typeof value?.mission === "string" && value.mission.trim().length >= 20) mission = value.mission.trim().slice(0, 400);
    if (wantsOrder && !order.length) order = readOrder(value?.order, final);
    const fresh = readable(value?.questions).slice(0, request.questions - kept.length).map((question, index) => seated(question, (hash(seed) + (kept.length + index) * 3 + Math.floor((kept.length + index) / 4)) % 4));
    if (!fresh.length) continue;
    const own = questionFaults([...kept, ...fresh], final), text: SetText = { genre: "Scène", title: final.title, text: transcript, english: transcript, questions: fresh };
    const read = <T,>(ask: string, schema: z.ZodType<T>) => generateValidatedJson(ask, (item) => call(item, "solving"), (item) => schema.parse(item), undefined, { maxAttempts: 2, closeMissing: true });
    const [guessed, solved] = await Promise.all([read(blindPrompt([{ n: 1, text }]), blindSchema).catch(() => ({ questions: [] })), read(solvePrompt([{ n: 1, text }]), solvedSchema)]);
    refused = [];
    const before = kept.length;
    fresh.forEach((question, index) => {
      const why = [...(own.get(before + index) ?? [])];
      const found = solved.questions.find(({ id }) => id === `1.${index}`), guess = guessed.questions.find(({ id }) => id === `1.${index}`);
      if (!found) why.push("cette question n’a pas pu être relue");
      else if ([...new Set(found.valid)].sort().join() !== String(question.correct)) why.push(`un lecteur sans corrigé accepte ${found.valid.length ? found.valid.map((at) => `« ${question.options[at]} »`).join(" et ") : "aucune option"}, la clé dit « ${question.options[question.correct]} »`);
      if (guess && guess.pick === question.correct) why.push(`se devine sans écouter (${guess.clue || "indice de forme"})`);
      if (why.length) refused.push({ question: question.question, why });
      else kept.push(question);
    });
  }
  if (kept.length < request.least) throw new NonRetryableValidationError(`Les questions n’ont pas pu être validées : ${refused.flatMap(({ why }) => why).slice(0, 3).join(" ; ") || "réponse illisible"}`);
  const questions = kept.map((question) => ({ ...question, turn: heardAt(question, final) })).sort((a, b) => a.turn - b.turn);
  return { script: final, played, mission: mission || `Écoutez ${final.speakers.map(({ name }) => name).join(" et ")}, puis répondez aux questions.`, questions, order };
}

/** The moments to put in order, when each was really said by somebody. */
function readOrder(value: unknown, script: SpokenScript): WrittenListening["order"] {
  const read = z.array(z.object({ text: line(300), proof: line(600) })).min(3).max(7).safeParse(value);
  if (!read.success) return [];
  const items = read.data.flatMap((item) => {
    for (const turn of script.turns) {
      const proof = turn.text.includes(item.proof) ? item.proof : snapQuote(item.proof, turn.text);
      if (quoteInDocument(proof, turn.text)) return [{ text: item.text, proof }];
    }
    return [];
  });
  return items.length >= 3 && items.length === read.data.length && new Set(items.map(({ text }) => normalize(text))).size === items.length ? items : [];
}
