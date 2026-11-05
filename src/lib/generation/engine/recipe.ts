import type { GenerationStage } from "../config";
import type { CompletionRequest, CompletionResult, GenerationProvider } from "../providers/types";
import type { Defect, DefectDraft } from "./defects";

export type PartRepair = {
  defects: Defect[];
  /** The rejected output. Null if the reply was unusable. */
  previous: unknown;
};

export type PartRunContext = {
  /** The part's own input, or a slice of it after a split. */
  input: unknown;
  /** Outputs of the parts in `needs`. */
  deps: Record<string, unknown>;
  /** The input the job was enqueued with. It is part of the saved hash, so a changed job
   * input reruns the part on Retry instead of replaying a stale result. */
  jobInput: unknown;
  signal: AbortSignal;
  /** Null on a first try. */
  repair: PartRepair | null;
  /** Calls the job's provider with this part's stage, reasoning and signal. */
  complete(request: CompletionRequest): Promise<CompletionResult>;
};

export type RecipePart = {
  key: string;
  stage?: GenerationStage;
  /** Parts whose outputs this one reads. Everything else runs in parallel with it. */
  needs?: string[];
  /** Defaults to the outputs of `needs`. A change here reruns the part on Retry. The
   * saved hash also covers every dependency's output and the job input, whatever this
   * returns. */
  input?(deps: Record<string, unknown>): unknown;
  run(context: PartRunContext): Promise<unknown>;
  /** Defects in this part's own output. */
  check?(output: unknown, deps: Record<string, unknown>): DefectDraft[];
  /** Cross-part check: `run` returns defects, whose `partKey` says which part to repair. */
  audit?: boolean;
  /** Divides the input when a reply is cut off. Fewer than two slices means it can't. */
  split?(input: unknown): unknown[];
  merge?(outputs: unknown[]): unknown;
};

export type AssembleContext = {
  outputs: Record<string, unknown>;
  /** The soft defects that are shipping. */
  defects: Defect[];
  signal: AbortSignal;
};

export type GenerationRecipe = {
  name: string;
  parts: RecipePart[];
  assemble: {
    run(context: AssembleContext): Promise<unknown>;
    /** Critical defects here fail the job. There's no model call to repair. */
    check?(result: unknown): DefectDraft[];
  };
  /** Soft repairs stop this long before the deadline, so the job can still ship. */
  deadlineReserveMs?: number;
  /** Test seam. Defaults to the job's provider. */
  provider?: GenerationProvider;
};

export const ASSEMBLE_KEY = "assemble";

/** Rejects a recipe that could never run: a bad key, an unknown need or a cycle. */
export function validateRecipe(recipe: GenerationRecipe) {
  const keys = new Set<string>();
  for (const part of recipe.parts) {
    // Row keys are built from part keys with ~ and /.
    if (!part.key || /[~/]/u.test(part.key) || part.key === ASSEMBLE_KEY)
      throw new Error(`Recipe ${recipe.name}: invalid part key "${part.key}".`);
    if (keys.has(part.key)) throw new Error(`Recipe ${recipe.name}: part "${part.key}" is defined twice.`);
    if (part.split && !part.merge) throw new Error(`Recipe ${recipe.name}: part "${part.key}" splits without merge.`);
    keys.add(part.key);
  }
  const byKey = new Map(recipe.parts.map((part) => [part.key, part]));
  const finished = new Set<string>();
  const visiting = new Set<string>();
  const visit = (key: string) => {
    if (finished.has(key)) return;
    if (visiting.has(key)) throw new Error(`Recipe ${recipe.name}: "${key}" is part of a cycle.`);
    visiting.add(key);
    for (const need of byKey.get(key)!.needs ?? []) {
      if (!keys.has(need)) throw new Error(`Recipe ${recipe.name}: "${key}" needs unknown part "${need}".`);
      visit(need);
    }
    visiting.delete(key);
    finished.add(key);
  };
  for (const key of keys) visit(key);
  return byKey;
}
