import type { QuizItem } from "@/lib/quiz/schema";
import type { ReviewBlockingCode } from "@/lib/quiz/review";
import type { QuestionsInput } from "../recipes/questions";

/**
 * The seeded test of the AI review (chunk 5.9). Which set and question gets which fault is
 * fixed by one seed per fault type. The sets themselves are saved in
 * `tests/fixtures/review-seeded`, so the same test can be run again.
 */
/** `heldBack` was run once and then used for tuning too. `fresh` was written and read after that.
 * `clean60` is a later batch of clean sets only (no seeded faults), read in full before any review. */
export type ReviewSplit = "tuning" | "heldBack" | "fresh" | "clean60";
export type CleanSet = { id: string; split: ReviewSplit; input: QuestionsInput; items: QuizItem[] };
export type SeededFault = {
  id: string;
  type: ReviewBlockingCode;
  variant: "A" | "B";
  split: ReviewSplit;
  setId: string;
  /** The question that holds the fault. Finding it on the other named question also counts. */
  questionId: string;
  alsoCounts?: string;
  /** The questions as changed. Everything else in the set stays clean. */
  replace: Record<string, QuizItem>;
};

/** The seeded test's plan. `order_not_stated` isn't in it: those sets have nothing to put in order. */
export const FAULT_SEEDS: Record<Exclude<ReviewBlockingCode, "order_not_stated">, number> = {
  wrong_key: 590101,
  second_answer: 590102,
  no_support: 590103,
  bad_explanation: 590104,
  answer_leak: 590105,
  french_error: 590106,
  forbidden_format: 590107,
};
export const SPLIT_SEED = 590100;
export const FAULTS_PER_TYPE_PER_SPLIT = 6;

export function seededRandom(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(list: readonly T[], seed: number) {
  const random = seededRandom(seed);
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

/** Half of each document kind of the first batch goes to tuning, half is held back. Fixed by
 * `SPLIT_SEED`. The second batch is all `fresh`. */
export function splitOf<T extends { id: string; input: QuestionsInput; split?: ReviewSplit }>(allSets: readonly T[]) {
  const sets = allSets.filter((set) => set.split !== "fresh" && set.split !== "clean60");
  const held = new Set<string>();
  for (const kind of ["reading", "listening"] as const) {
    const ofKind = sets.filter((set) => set.input.document.kind === kind).map((set) => set.id).sort();
    const shuffled = seededShuffle(ofKind, SPLIT_SEED);
    shuffled.slice(0, Math.floor(shuffled.length / 2)).forEach((id) => held.add(id));
  }
  const fresh = new Set(allSets.filter((set) => set.split === "fresh").map((set) => set.id));
  const clean60 = new Set(allSets.filter((set) => set.split === "clean60").map((set) => set.id));
  return (id: string): ReviewSplit => (clean60.has(id) ? "clean60" : fresh.has(id) ? "fresh" : held.has(id) ? "heldBack" : "tuning");
}

export type FaultPlan = Pick<SeededFault, "id" | "type" | "variant" | "split" | "setId" | "questionId" | "alsoCounts">;

/** Which fault goes where. Different sets for each fault of a type, in turn across both kinds. */
export function planFaults(sets: readonly CleanSet[]): FaultPlan[] {
  const plan: FaultPlan[] = [];
  for (const [type, seed] of Object.entries(FAULT_SEEDS) as [ReviewBlockingCode, number][]) {
    for (const split of ["tuning", "heldBack", "fresh"] as const) {
      const offset = { tuning: 0, heldBack: 1000, fresh: 2000 }[split];
      const random = seededRandom(seed + offset);
      const pool = seededShuffle(sets.filter((set) => set.split === split).sort((a, b) => a.id.localeCompare(b.id)), seed + 7);
      if (!pool.length) continue;
      for (let index = 0; index < FAULTS_PER_TYPE_PER_SPLIT; index += 1) {
        const set = pool[index % pool.length];
        const choices = set.items.filter((item) => item.kind === "choice");
        const target = choices[Math.floor(random() * choices.length)];
        const variant = index % 2 ? "B" : "A";
        const other = type === "answer_leak" && variant === "B" ? choices.filter((item) => item.id !== target.id) : [];
        plan.push({
          id: `${type}-${split}-${index + 1}`,
          type,
          variant,
          split,
          setId: set.id,
          questionId: target.id,
          ...(other.length ? { alsoCounts: other[Math.floor(random() * other.length)].id } : {}),
        });
      }
    }
  }
  return plan;
}

export const applyFault = (set: CleanSet, fault: SeededFault): QuizItem[] =>
  set.items.map((item) => fault.replace[item.id] ?? item);
