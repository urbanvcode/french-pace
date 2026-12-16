// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { normalizePracticeAnswer } from "@/lib/interactive-practice";
import { requiresSameWord } from "@/lib/quiz-quality";
import { quoteInDocument } from "./checks";
import { pointsAtOptions, shuffledBlocks } from "./positions";

/**
 * Keeps the length of an option from pointing at the answer, without a model call.
 *
 * Models write a correct answer a little longer than the rest (median 3–5% over the next option,
 * longest 58% of the time). A prompt line alone never fixed that, not even one naming the place of
 * each key. A repair would fix it but costs a call, and reading and listening are already over their
 * call targets. So each question comes with prepared extras: `keyShort`, the same answer in fewer
 * words, and `spare`, one more wrong option, longer than the key, or shorter when the key is already
 * the shortest. Two spares reached a little further and made the questions call about 30% slower, so
 * there is one.
 *
 * Code then gives each question of a set a rank (how many wrong options are shorter than the key),
 * the one least used so far among the ranks its wordings can reach, so that over a set the key is
 * longest about one time in four and shortest about one time in four, whichever way the model leaned.
 * For that rank it ships what the model wrote first whenever it can. This runs before the checks and
 * the AI review, so they read what will ship. It never raises a defect: a question it can't fit ships
 * as written, recorded in `LengthFit`. Lengths are never made equal, which would be its own signal.
 */

export type LengthFit = {
  id: string;
  /** Wrong options shorter than the key: as shipped and as written. 3 is the longest, 0 the shortest. */
  rank: number;
  writtenRank: number;
  /** The ranks its wordings could reach. */
  reachable: number[];
  /** Why this question was left as written, when it was. */
  skipped?: "dictation" | "same_word" | "points_at_options" | "not_four_options";
  /** Extras the model sent and code would not use, with the reason. */
  refused: string[];
  hadShort: boolean;
  hadSpare: boolean;
  /** The key as the model first wrote it, when the short wording shipped instead. */
  keyFrom?: string;
  /** The wrong option the spare replaced, with its explanation, and the spare, when it did. */
  droppedOption?: string;
  droppedWhy?: string;
  spareShipped?: string;
  /** The lengths shipped, the key first. */
  lengths: number[];
};

type Raw = {
  id?: unknown;
  kind?: unknown;
  prompt?: { text?: unknown };
  options?: unknown;
  optionsEnglish?: unknown;
  correctIndex?: unknown;
  targets?: { skill?: unknown };
  rationale?: { perOption?: { answer?: unknown; why?: unknown }[] };
  lengthOptions?: { keyShort?: unknown; spare?: { answer?: unknown; why?: unknown } | null } | null;
};

/** The shortest explanation the checks accept for an option. */
const MIN_WHY = 12;
/** A spare this far from every other option would be the odd one out: padded, or too thin to tempt. */
const MAX_LONG_SPARE = 1.5;
const MAX_SHORT_SPARE = 1.7;
/** A spare repeating this much of an option word for word is that option with a bit added or cut. */
const MAX_SPARE_SHARE_OF_OPTION = 0.6;

const same = (a: string, b: string) => normalizePracticeAnswer(a) === normalizePracticeAnswer(b);
const endOf = (text: string) => text.trim().match(/[.!?…]$/u)?.[0] ?? "";
const rankOf = (key: string, others: string[]) => others.filter((option) => option.length < key.length).length;
/** The first word, however it is capitalised or accented: the opening the options of a set share. */
export const openingOf = (text: string) => normalizePracticeAnswer(text).split(" ")[0] ?? "";

/** Whether the short wording may stand in for the key, or why not. */
function refusalOfShort(short: string, key: string, options: string[], document: string) {
  if (short.length >= key.length) return "short_not_shorter";
  if (options.some((option) => same(option, short))) return "short_repeats_option";
  if (endOf(short) !== endOf(key)) return "short_other_shape";
  // « Les résultats permettront… » beside three « Parce que… » points at the answer by itself.
  if (openingOf(short) !== openingOf(key) && options.every((option) => openingOf(option) === openingOf(key))) return "short_loses_opening";
  // A key copied from the document is the point of the question: only a copy can replace it.
  if (quoteInDocument(key, document) && !quoteInDocument(short, document)) return "short_not_a_quote";
  return null;
}

/** How much of `option`, as an unbroken run of its words, `other` repeats. */
function sharedRun(option: string, other: string) {
  const wordsOf = (text: string) => normalizePracticeAnswer(text).split(" ").filter(Boolean);
  const wanted = wordsOf(option);
  const inOther = ` ${wordsOf(other).join(" ")} `;
  for (let length = wanted.length; length > 0; length--)
    for (let at = 0; at + length <= wanted.length; at++)
      if (inOther.includes(` ${wanted.slice(at, at + length).join(" ")} `)) return length / wanted.length;
  return 0;
}

/** Whether the spare may stand in for a wrong option, or why not. */
function refusalOfSpare(answer: string, why: string, key: string, options: string[]) {
  if (why.trim().length < MIN_WHY) return "spare_without_why";
  if (options.some((option) => same(option, answer))) return "spare_repeats_option";
  // Near twins: of the key, and the learner knows it is one of the two; of another, and neither tempts.
  if (sharedRun(key, answer) >= MAX_SPARE_SHARE_OF_OPTION) return "spare_copies_key";
  if (options.some((option) => sharedRun(option, answer) >= MAX_SPARE_SHARE_OF_OPTION)) return "spare_copies_option";
  if (endOf(answer) !== endOf(options[0])) return "spare_other_shape";
  const lengths = options.map((option) => option.length);
  if (answer.length > Math.max(...lengths) * MAX_LONG_SPARE) return "spare_too_long";
  if (answer.length * MAX_SHORT_SPARE < Math.min(...lengths)) return "spare_too_short";
  return null;
}

type Wording = { key: string; others: string[] };

/**
 * The best wording for each rank the question can reach. Best: no exact tie with the key, then the
 * model's own key, then its own wrong options, then the options closest in length.
 */
function wordingsByRank(key: string, short: string | null, wrong: string[], spare: string | null) {
  const sets = [wrong, ...(spare ? wrong.map((_, at) => wrong.map((option, index) => (index === at ? spare : option))) : [])];
  const score = ({ key: candidate, others }: Wording) => {
    const lengths = [candidate, ...others].map((option) => option.length);
    return [
      others.some((option) => option.length === candidate.length) ? 1 : 0,
      candidate === key ? 0 : 1,
      others === wrong ? 0 : 1,
      (Math.max(...lengths) - Math.min(...lengths)) / Math.max(...lengths),
    ];
  };
  const better = (a: Wording, b: Wording) => {
    const [first, second] = [score(a), score(b)];
    const at = first.findIndex((value, index) => value !== second[index]);
    return at >= 0 && first[at] < second[at];
  };
  const best = new Map<number, Wording>();
  for (const candidate of short ? [key, short] : [key])
    for (const others of sets) {
      const wording = { key: candidate, others };
      const rank = rankOf(candidate, others);
      const held = best.get(rank);
      if (!held || better(wording, held)) best.set(rank, wording);
    }
  return best;
}

const clean = ({ lengthOptions: _extras, ...item }: Raw) => item;
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

type Prepared = {
  raw: Raw;
  key: string;
  options: string[];
  wrong: string[];
  spare: string | null;
  spareWhy: string;
  keyEntry: number;
  base: Omit<LengthFit, "rank" | "reachable"> & { rank: number };
  byRank: Map<number, Wording>;
};

/** A question's four options and extras, ready to choose from, or why it stays as written. */
function prepare(raw: Raw, document: string) {
  const options = raw.options;
  const at = raw.correctIndex;
  if (!Array.isArray(options) || typeof at !== "number" || !options.every((option) => typeof option === "string") || typeof options[at] !== "string") return null;
  const key = options[at] as string;
  const wrong = (options as string[]).filter((_, index) => index !== at);
  const writtenShort = text(raw.lengthOptions?.keyShort);
  const writtenSpare = text(raw.lengthOptions?.spare?.answer);
  const spareWhy = text(raw.lengthOptions?.spare?.why);
  const writtenRank = rankOf(key, wrong);
  const base = {
    id: typeof raw.id === "string" ? raw.id : "",
    rank: writtenRank,
    writtenRank,
    refused: [] as string[],
    hadShort: !!writtenShort,
    hadSpare: !!writtenSpare,
    lengths: [key, ...wrong].map((option) => option.length),
  };
  const skipped =
    options.length !== 4 ? ("not_four_options" as const)
    : raw.targets?.skill === "dictation" ? ("dictation" as const)
    : requiresSameWord(text(raw.prompt?.text)) ? ("same_word" as const)
    : pointsAtOptions(options as string[]) ? ("points_at_options" as const)
    : null;
  if (skipped) return { skipped: { ...base, reachable: [writtenRank], skipped } satisfies LengthFit };
  const perOption = raw.rationale?.perOption;
  const keyEntry = Array.isArray(perOption) ? perOption.findIndex((entry) => typeof entry?.answer === "string" && same(entry.answer, key)) : -1;
  let short: string | null = writtenShort || null;
  if (short) {
    const refusal = keyEntry < 0 ? "short_key_unexplained" : refusalOfShort(short, key, options as string[], document);
    if (refusal) {
      base.refused.push(refusal);
      short = null;
    }
  }
  let spare: string | null = writtenSpare || null;
  if (spare) {
    const refusal = !Array.isArray(perOption) ? "spare_without_why" : refusalOfSpare(spare, spareWhy, key, options as string[]);
    if (refusal) {
      base.refused.push(refusal);
      spare = null;
    }
  }
  return { prepared: { raw, key, options: options as string[], wrong, spare, spareWhy, keyEntry, base, byRank: wordingsByRank(key, short, wrong, spare) } satisfies Prepared };
}

/** The question with its chosen wording in place: same positions, and explanations that follow. */
function shipped({ raw, key, options, spare, spareWhy, keyEntry, wrong }: Prepared, chosen: Wording) {
  const item = clean(raw) as Raw;
  const dropped = wrong.find((option) => !chosen.others.includes(option));
  if (chosen.key === key && !dropped) return item;
  const perOption = raw.rationale!.perOption!;
  const swap = (option: string) => (option === key ? chosen.key : option === dropped ? spare! : option);
  // English options are written for the old wording, and nothing asks the model for new ones.
  const { optionsEnglish: _written, ...rest } = item;
  return {
    ...rest,
    options: options.map(swap),
    rationale: {
      ...item.rationale,
      perOption: perOption
        .filter((entry) => !(dropped && typeof entry?.answer === "string" && same(entry.answer, dropped)))
        .map((entry) => (chosen.key !== key && entry === perOption[keyEntry] ? { ...entry, answer: chosen.key } : entry))
        .concat(dropped ? [{ answer: spare!, why: spareWhy }] : []),
    },
  };
}

/** The rank each kept question already shipped at, so a repair balances against the rest of the set. */
function ranksOf(kept: unknown[]) {
  const counts = [0, 0, 0, 0];
  for (const raw of kept as Raw[]) {
    if (raw?.kind !== "choice" || !Array.isArray(raw.options) || raw.options.length !== 4 || typeof raw.correctIndex !== "number") continue;
    const key = raw.options[raw.correctIndex];
    if (typeof key === "string") counts[rankOf(key, (raw.options as string[]).filter((_, index) => index !== raw.correctIndex))] += 1;
  }
  return counts;
}

/**
 * Takes the extras off every question and, on four-option questions, ships the wordings that spread
 * the key's rank most evenly over the set. The least flexible questions choose first, since the
 * others can make room for them. `kept` are the questions a repair leaves alone. `items` that aren't
 * a list go through untouched, for the checks.
 */
export function fitOptionLengths(items: unknown, { seed, document, kept = [] }: { seed: string; document: string; kept?: unknown[] }) {
  if (!Array.isArray(items)) return { items, fit: [] as LengthFit[] };
  const draw = shuffledBlocks(`${seed}\nlength`);
  const records = new Map<number, LengthFit>();
  const open: { at: number; prepared: Prepared; order: number }[] = [];
  const out: unknown[] = (items as (Raw | null)[]).map((raw, at) => {
    if (!raw || typeof raw !== "object") return raw;
    if (raw.kind !== "choice") return clean(raw);
    const found = prepare(raw, document);
    if (!found) return clean(raw);
    if ("skipped" in found) {
      records.set(at, found.skipped!);
      return clean(raw);
    }
    open.push({ at, prepared: found.prepared!, order: draw() });
    return null;
  });
  const used = ranksOf(kept);
  const inTurn = [...open].sort((a, b) => a.prepared.byRank.size - b.prepared.byRank.size || a.order - b.order || a.at - b.at);
  for (const { at, prepared } of inTurn) {
    const reachable = [...prepared.byRank.keys()].sort((a, b) => a - b);
    const fewest = Math.min(...reachable.map((rank) => used[rank]));
    const free = reachable.filter((rank) => used[rank] === fewest);
    // The first use of a rank can keep what the model wrote. Past that it goes by draw, or the rank
    // models lean to would come up more often in every set of six or seven.
    const written = used[prepared.base.writtenRank] === 0 && free.includes(prepared.base.writtenRank);
    const rank = written ? prepared.base.writtenRank : free[draw() % free.length];
    used[rank] += 1;
    const chosen = prepared.byRank.get(rank)!;
    const dropped = prepared.wrong.find((option) => !chosen.others.includes(option));
    records.set(at, {
      ...prepared.base,
      rank,
      reachable,
      lengths: [chosen.key, ...chosen.others].map((option) => option.length),
      ...(chosen.key !== prepared.key ? { keyFrom: prepared.key } : {}),
      ...(dropped
        ? {
            droppedOption: dropped,
            spareShipped: prepared.spare!,
            droppedWhy: text(prepared.raw.rationale?.perOption?.find((entry) => typeof entry?.answer === "string" && same(entry.answer, dropped))?.why),
          }
        : {}),
    });
    out[at] = shipped(prepared, chosen);
  }
  return { items: out, fit: [...records.entries()].sort(([a], [b]) => a - b).map(([, record]) => record) };
}
