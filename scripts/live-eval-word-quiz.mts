// Chunk V.2 live run: the 5.9 review on word card quizzes, without writing any card. It reads the
// cards in saved reports and asks: what does it block on the quizzes as written (for reading by
// hand), and which seeded faults does it catch? Started by scripts/live-eval-word-card.mjs with
// --quiz-replay <report.json,...>. Spends one or two calls per word, per pass.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

const args = process.argv.slice(2);
const arg = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const files = (arg("--quiz-replay") ?? "").split(",").filter(Boolean);
const jobs = Number(arg("--jobs") ?? 3);
const maxCalls = Number(arg("--max-calls") ?? 200);
const seedOnly = arg("--seed-from");

isolatedTestEnvironment();
const reportDirectory = process.env.FRENCHPREP_EVAL_REPORT_DIR;
if (!reportDirectory) throw new Error("FRENCHPREP_EVAL_REPORT_DIR is required.");

const [{ questionReviewPart }, cards, providers, { isLimitError }, { normalizeWord }] = await Promise.all([
  import("../src/lib/generation/recipes/question-review"),
  import("../src/lib/generation/recipes/word-card"),
  import("../src/lib/generation/providers"),
  import("../src/lib/generation/providers/errors"),
  import("../src/lib/vocabulary"),
]);

type Card = Record<string, any>;
type Entry = { id: string; word: Card; family: Card[] };
const entries = new Map<string, Entry>();
for (const file of files) {
  const report = JSON.parse(readFileSync(file, "utf8")) as { results?: { id: string; word?: Card; family?: Card[]; reused?: string[] }[]; outcomes?: { id: string; cards?: Card[] }[] };
  const fromJobs = (report.outcomes ?? []).flatMap((job) => (job.cards ?? []).map((word) => ({ id: `${job.id}/${word.french}`, word, family: (word.familyPreviews ?? []).map((preview: Card) => preview.details), reused: [] as string[] })));
  for (const result of [...(report.results ?? []), ...fromJobs]) {
    if (!result.word) continue;
    const key = `${path.basename(file).replace(/^word-(card-recipe|series-engine)-/u, "").slice(0, 19)}:${result.id}`;
    entries.set(key, { id: key, word: result.word, family: (result.family ?? []).filter((card) => !result.reused?.includes(card.french)) });
  }
}

// --only a,b --repeat N: the same sets read N times, to see how far one reading can be trusted.
const onlyIds = arg("--only")?.split(",");
const repeats = Number(arg("--repeat") ?? 1);
if (onlyIds)
  for (const [key, entry] of [...entries]) {
    entries.delete(key);
    if (onlyIds.some((id) => key.endsWith(id))) for (let at = 0; at < repeats; at++) entries.set(`${key}#${at}`, entry);
  }

const provider = providers.GENERATION_PROVIDERS["codex-cli"];
let sent = 0;
let stopReason = "";
const part = questionReviewPart({ target: "quizzes", read: (output) => (output as { slots: Parameters<typeof cards.asQuizItem>[0][] }).slots.map(cards.asQuizItem), allowedKinds: () => ["choice"], ...(args.includes("--all-block") ? {} : { asNotes: cards.WORD_QUIZ_NOTES }) });
const slotsOf = ({ word, family }: Entry): Parameters<typeof cards.asQuizItem>[0][] => [
  { id: "q1", cardId: normalizeWord(word.french), own: true, exercise: word.exercise },
  ...family.map((card, at) => ({ id: `q${at + 2}`, cardId: normalizeWord(card.french), own: false, exercise: card.exercise })),
];

type Defect = { code: string; severity: string; path: string; message: string };
async function review(entry: Entry, slots = slotsOf(entry)) {
  const startedAt = Date.now();
  let calls = 0;
  const document = cards.quizDocument(entry.word.french, [entry.word, ...entry.family]);
  const defects = (await part.run({
    input: {},
    deps: { document, quizzes: { slots } },
    jobInput: {},
    signal: new AbortController().signal,
    repair: null,
    complete: async (request) => {
      if (stopReason) throw new Error(stopReason);
      if (sent >= maxCalls) throw new Error((stopReason = `Call budget reached (${sent}/${maxCalls}).`));
      sent += 1;
      calls += 1;
      try {
        return await provider.complete({ stage: "review", ...request, signal: new AbortController().signal });
      } catch (error) {
        if (isLimitError(error)) stopReason = `Usage-limit error: ${(error as Error).message}`;
        throw error;
      }
    },
  })) as Defect[];
  return { defects, calls, ms: Date.now() - startedAt };
}

async function eachOf<T>(items: T[], work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: jobs }, async () => { for (let item = queue.shift(); item && !stopReason; item = queue.shift()) await work(item); }));
}

// ---------- the seeded faults ----------

type Seed = { code: string; on: (exercise: Card, word: Card) => Card | null };
const wrongAt = (exercise: Card) => (exercise.correctIndex + 1) % exercise.options.length;
const seeds: Seed[] = [
  { code: "wrong_key", on: (exercise) => ({ ...exercise, correctIndex: wrongAt(exercise) }) },
  {
    code: "garbled_option",
    on: (exercise) => {
      const at = wrongAt(exercise);
      const option = String(exercise.options[at]);
      const word = option.split(/\s+/u).sort((a, b) => b.length - a.length)[0];
      if (word.length < 5) return null;
      const options = [...exercise.options];
      options[at] = option.replace(word, `${word.slice(0, Math.ceil(word.length / 2))} ${word.slice(Math.ceil(word.length / 2))}`);
      return { ...exercise, options };
    },
  },
  {
    code: "second_answer",
    // A word the card itself calls a synonym, offered as a wrong answer: both can be right.
    on: (exercise, word) => {
      const synonym = (word.synonyms ?? []).find((entry: Card) => !exercise.options.includes(entry.form))?.form;
      if (!synonym) return null;
      const options = [...exercise.options];
      options[wrongAt(exercise)] = synonym;
      return { ...exercise, options };
    },
  },
  {
    code: "bad_explanation",
    on: (exercise) => ({ ...exercise, explanation: `La bonne réponse est « ${exercise.options[wrongAt(exercise)]} », parce que c’est le seul choix possible ici.` }),
  },
  {
    code: "french_error",
    on: (exercise) => {
      const question = String(exercise.question);
      const swapped = question.replace(/\b(le|la|un|une|les|des)\b/iu, (article) => ({ le: "la", la: "le", un: "une", une: "un", les: "le", des: "un" })[article.toLowerCase()] ?? article);
      return swapped === question ? null : { ...exercise, question: swapped };
    },
  },
];

// ---------- the runs ----------

mkdirSync(reportDirectory, { recursive: true });
const stem = path.join(reportDirectory, `word-quiz-review-${new Date().toISOString().replace(/[:.]/g, "-")}`);

const asWritten: { id: string; word: string; slots: unknown[]; blocking: Defect[]; notes: Defect[]; calls: number; ms: number; error?: string }[] = [];
if (!seedOnly)
  await eachOf([...entries.values()], async (entry) => {
    try {
      const { defects, calls, ms } = await review(entry);
      asWritten.push({ id: entry.id, word: entry.word.french, slots: slotsOf(entry), blocking: defects.filter((defect) => defect.severity !== "note"), notes: defects.filter((defect) => defect.severity === "note"), calls, ms });
      console.log(`[${asWritten.length}/${entries.size}] ${entry.id}: ${defects.filter((defect) => defect.severity !== "note").length} blocking, ${calls} call(s), ${(ms / 1000).toFixed(1)}s`);
    } catch (error) {
      asWritten.push({ id: entry.id, word: entry.word.french, slots: slotsOf(entry), blocking: [], notes: [], calls: 0, ms: 0, error: (error as Error).message.slice(0, 300) });
      console.log(`${entry.id}: ${(error as Error).message.slice(0, 200)}`);
    }
  });

// Seeds go only on quizzes the review passed as written, so a block on one is the seed's doing.
const clean = seedOnly
  ? (JSON.parse(readFileSync(seedOnly, "utf8")).asWritten as typeof asWritten).filter((entry) => !entry.blocking.length && !entry.error).map((entry) => entry.id)
  : asWritten.filter((entry) => !entry.blocking.length && !entry.error).map((entry) => entry.id);
const seeded: { id: string; word: string; seed: string; caught: boolean; codes: string[]; finding: string; question: string; options: string[]; calls: number; ms: number }[] = [];
const plan = clean.flatMap((id) => seeds.map((seed) => ({ id, seed })));
// Each word carries one seed in turn, so seeds spread over the words and one word isn't read 5 times.
const oneEach = args.includes("--no-seeds") ? [] : clean.flatMap((id, at) => {
  const seed = seeds[at % seeds.length];
  const entry = entries.get(id);
  if (!entry) return [];
  const made = seed.on(entry.word.exercise, entry.word);
  if (made) return [{ id, seed, made }];
  const other = seeds.find((candidate) => candidate.on(entry.word.exercise, entry.word));
  return other ? [{ id, seed: other, made: other.on(entry.word.exercise, entry.word)! }] : [];
});
void plan;
await eachOf(oneEach, async ({ id, seed, made }) => {
  const entry = entries.get(id)!;
  const slots = slotsOf(entry).map((slot) => (slot.own ? { ...slot, exercise: made as never } : slot));
  try {
    const { defects, calls, ms } = await review(entry, slots);
    const own = defects.filter((defect) => defect.severity !== "note" && defect.path === "q1");
    seeded.push({ id, word: entry.word.french, seed: seed.code, caught: own.length > 0, codes: own.map((defect) => defect.code), finding: own[0]?.message ?? "", question: made.question, options: made.options, calls, ms });
    console.log(`seed ${seed.code} on ${entry.word.french}: ${own.length ? `caught (${own.map((defect) => defect.code).join(",")})` : "missed"}`);
  } catch (error) {
    console.log(`seed ${seed.code} on ${entry.word.french}: ${(error as Error).message.slice(0, 200)}`);
  }
});

const counts = (list: typeof seeded) => {
  const out: Record<string, { caught: number; of: number }> = {};
  for (const entry of list) {
    out[entry.seed] ??= { caught: 0, of: 0 };
    out[entry.seed].of += 1;
    if (entry.caught) out[entry.seed].caught += 1;
  }
  return out;
};
const summary = {
  words: entries.size,
  quizzes: [...entries.values()].reduce((sum, entry) => sum + slotsOf(entry).length, 0),
  blockedAsWritten: asWritten.filter((entry) => entry.blocking.length).length,
  errors: asWritten.filter((entry) => entry.error).length,
  calls: asWritten.reduce((sum, entry) => sum + entry.calls, 0),
  secondLooks: asWritten.filter((entry) => entry.calls > 1).length,
  seeded: counts(seeded),
  seededCaught: seeded.filter((entry) => entry.caught).length,
  seededTotal: seeded.length,
  sent,
  stopReason,
};
console.log(JSON.stringify(summary, null, 2));
writeFileSync(`${stem}.json`, JSON.stringify({ summary, asWritten, seeded }, null, 2));
const quizText = (slot: any) => `- ${slot.id} : ${slot.exercise.question} ${slot.exercise.options.map((option: string, at: number) => (at === slot.exercise.correctIndex ? `(${option})` : option)).join(" / ")} — ${slot.exercise.explanation}`;
writeFileSync(
  `${stem}.md`,
  [
    `# Review of word quizzes\n\n${JSON.stringify(summary)}\n`,
    ...asWritten.map((entry) => [`## ${entry.id}${entry.error ? ` ERROR ${entry.error}` : ""}`, ...entry.slots.map(quizText), ...entry.blocking.map((defect) => `**BLOCK ${defect.code} [${defect.path}]** ${defect.message}`), ...entry.notes.map((defect) => `note [${defect.path}] ${defect.message}`), ""].join("\n")),
    "# Seeds\n",
    ...seeded.map((entry) => `- ${entry.caught ? "CAUGHT" : "MISSED"} ${entry.seed} on ${entry.word} (${entry.codes.join(",")}): ${entry.question} ${entry.options.join(" / ")} — ${entry.finding}`),
  ].join("\n"),
);
console.log(`Report: ${stem}.json`);
process.exit(0);
