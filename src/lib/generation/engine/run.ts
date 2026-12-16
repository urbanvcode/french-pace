// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { callAI } from "@/lib/ai/gateway";
import type { CodexReasoning, GenerationProviderId } from "../config";
import { ProviderIncompleteError, ProviderTruncatedError } from "../providers/errors";
import type { CompletionRequest } from "../providers/types";
import { RunnerInterrupt } from "../runner/jobs";
import {
  PartFailedError,
  abortable,
  registerGenerationRecipe,
  type GenerationJobContext,
  type GenerationRecipeRun,
} from "../runner/worker";
import { PartDefectError, hasCritical, toDefects, type Defect } from "./defects";
import { droppableItems, mergeItems, repairTargets, withoutItems } from "./items";
import {
  ASSEMBLE_KEY,
  validateRecipe,
  type ChangedItems,
  type GenerationRecipe,
  type PartRepair,
  type RecipePart,
} from "./recipe";

/** First repair, then the one escalation. */
export const REPAIR_REASONING: readonly CodexReasoning[] = ["low", "high"];
const MAX_SPLIT_DEPTH = 2;
const DEFAULT_DEADLINE_RESERVE_MS = 60_000;

/** One try at a part. Finished rows replay; provider receipts also bound repeat calls. */
type Saved = {
  ok: boolean;
  value: unknown;
  defects: Defect[];
  truncated?: boolean;
  /** A soft repair that didn't work out. The output it would replace still ships. */
  discarded?: boolean;
  /** An item-level repair: the items it really replaced. */
  changed?: string[];
};
type Outcome = Saved & {
  rowKey: string;
  /** Notes on items removed so far. Worked out again on replay, so never saved in the row. */
  dropped?: Defect[];
};
type Attempt = {
  repair?: PartRepair | null;
  reasoning?: CodexReasoning;
  /** This try is optional: anything going wrong discards it instead of failing the job. */
  softOnly?: boolean;
  depth?: number;
  /** What an item-level repair starts from. Defects on items it doesn't replace stay. */
  carry?: Pick<Outcome, "defects" | "dropped">;
  /** An audit rerun: the items to re-check, and its findings on all the others. */
  recheck?: { changed: ChangedItems; keep: Defect[] };
};

const unique = (defects: Defect[]) => [...new Map(defects.map((defect) => [JSON.stringify(defect), defect])).values()];

async function execute(recipe: GenerationRecipe, nodes: Map<string, RecipePart>, job: GenerationJobContext) {
  const softStop = new AbortController();
  const soft = softStop.signal;
  const reserve = recipe.deadlineReserveMs ?? DEFAULT_DEADLINE_RESERVE_MS;
  const cancelSoftStop = job.beforeDeadline(reserve, () =>
    softStop.abort(new Error("Soft repairs stopped near the deadline.")),
  );

  let provider = recipe.provider;
  const complete = async (node: RecipePart, request: CompletionRequest, reasoning: CodexReasoning | undefined, signal: AbortSignal) => {
    provider ??= (await import("../providers")).GENERATION_PROVIDERS[job.provider as GenerationProviderId];
    if (!provider) throw new Error(`Unknown provider ${job.provider}.`);
    return provider.complete({ stage: node.stage, reasoning, ...request, signal });
  };

  const tryOnce = async (
    node: RecipePart,
    rowKey: string,
    input: unknown,
    deps: Record<string, unknown>,
    { repair = null, reasoning, softOnly, carry, recheck }: Attempt,
  ): Promise<Outcome> => {
    // The hash covers deps and the job input, not just the part's own input, so a Retry
    // after an upstream part was remade (or a changed job input) can't replay a stale row.
    const hashed = { input, deps, jobInput: job.input, repair, reasoning, changed: recheck?.changed };
    const saved = await job.part<Saved>(rowKey, hashed, async (signal, report, call) => {
      const discarded: Saved = { ok: false, value: null, defects: [], discarded: true };
      if (softOnly && soft.aborted) return discarded;
      const stop = softOnly ? AbortSignal.any([signal, soft]) : signal;
      try {
        const work = node.run({
          input,
          deps,
          jobInput: job.input,
          signal: stop,
          repair,
          ...(recheck ? { changed: recheck.changed } : {}),
          complete: (request) => {
            const { signal: _signal, onActivity: _activity, ...identity } = request;
            const providerId = recipe.provider?.id ?? job.provider;
            return callAI(
              {
                feature: `recipe:${recipe.name}`,
                provider: providerId,
                job: job.jobId,
                stage: request.stage ?? node.stage,
                part: rowKey,
                task: request.task,
                ...(request.reasoning ?? reasoning ? { reasoning: request.reasoning ?? reasoning } : {}),
                promptChars: request.prompt.length,
              },
              (pass) =>
                call(
                  { provider: providerId, stage: node.stage, reasoning, ...identity },
                  async () => {
                    const result = await complete(node, request, reasoning, stop);
                    pass.identify({ model: result.model });
                    return result;
                  },
                  (work) =>
                    pass.turn(
                      {
                        signal: stop,
                        background: job.background,
                        beforeTry: () => job.checkControls(),
                        onPhase: job.trackTurn(),
                      },
                      work,
                    ),
                ),
            );
          },
        });
        const value = (await (softOnly ? abortable(work, soft) : work)) ?? null;
        if (node.audit) {
          const found = toDefects(node.key, value as Defect[]);
          report(found);
          return { ok: true, value: unique([...(recheck?.keep ?? []), ...found]), defects: [] };
        }
        const own = toDefects(node.key, node.check?.(value, deps) ?? []);
        if (repair?.targets && node.items) {
          const list = node.items.read(repair.previous) as unknown[];
          const { merged, replaced } = mergeItems(list, node.items.read(value), repair.targets);
          const fit = toDefects(node.key, (await node.items.fit?.(merged, replaced, deps, job.input)) ?? []);
          const kept = (carry?.defects ?? []).filter((defect) => !replaced.includes(defect.path));
          const defects = unique([...kept, ...own, ...fit]);
          report(defects);
          return { ok: true, value: node.items.write(repair.previous, merged), defects, changed: replaced };
        }
        report(own);
        return { ok: true, value, defects: own };
      } catch (error) {
        if (signal.aborted || error instanceof RunnerInterrupt) throw error;
        if (softOnly) return discarded;
        let result: Saved;
        if (error instanceof PartDefectError)
          result = { ok: false, value: null, defects: toDefects(node.key, error.defects) };
        else if (error instanceof ProviderTruncatedError || error instanceof ProviderIncompleteError)
          // Only a real cut-off is split. An early exit with partial output (incomplete)
          // is a plain critical defect and goes to the ordinary repair.
          result = {
            ok: false,
            value: null,
            ...(error instanceof ProviderTruncatedError ? { truncated: true } : {}),
            defects: toDefects(node.key, [
              {
                code: error instanceof ProviderTruncatedError ? "truncated" : "incomplete",
                severity: "critical",
                message: (error as Error).message,
              },
            ]),
          };
        else throw error;
        report(result.defects);
        return result;
      }
    });
    // A soft repair given up only because the time reserve began isn't a finished result.
    // Mark its row failed so a Retry with a fresh budget can still make it.
    if (softOnly && saved.discarded && soft.aborted) await job.failPart(rowKey, []);
    return { ...saved, rowKey, ...(repair?.targets && carry?.dropped ? { dropped: carry.dropped } : {}) };
  };

  /** What to send back for these defects: only the items they name, if they all name one. */
  const repairOf = (node: RecipePart, outcome: Outcome, defects = outcome.defects): PartRepair => {
    const targets = outcome.ok ? repairTargets(node.items, outcome.value, defects) : null;
    return { defects, previous: outcome.ok ? outcome.value : null, ...(targets ? { targets } : {}) };
  };

  /** An item-level try with an unusable reply changes nothing: the good items stay and the
   * next try is item-level too, instead of regenerating the whole part from nothing. */
  const holdPrevious = (attempt: Attempt, outcome: Outcome): Outcome =>
    !outcome.ok && attempt.repair?.targets
      ? {
          rowKey: outcome.rowKey,
          ok: true,
          value: attempt.repair.previous,
          defects: unique([...(attempt.carry?.defects ?? []), ...attempt.repair.defects]),
          dropped: attempt.carry?.dropped,
          changed: [],
        }
      : outcome;

  /** Past the repair budget: removes the items with these critical defects if enough
   * remain. Null means it can't, and the part fails. */
  const dropItems = async (
    node: RecipePart,
    outcome: Outcome,
    critical: Defect[],
    deps: Record<string, unknown>,
    least?: number,
  ): Promise<Outcome | null> => {
    const ids = outcome.ok ? droppableItems(node.items, outcome.value, critical, job.input, least) : null;
    if (!ids || !node.items) return null;
    const notes = toDefects(
      node.key,
      ids.map((id) => ({
        code: "item_dropped",
        severity: "soft" as const,
        path: id,
        message: `Élément retiré après réparation : ${critical.find((defect) => defect.path === id)!.message}`,
      })),
    );
    const { read, write } = node.items;
    const value = write(outcome.value, withoutItems(read(outcome.value) as unknown[], ids));
    const saved = await tryOnce(
      { key: node.key, run: async () => value, check: () => notes },
      `${outcome.rowKey}~drop`,
      { drop: ids, from: outcome.value },
      deps,
      {},
    );
    return {
      ...saved,
      defects: outcome.defects.filter((defect) => defect.severity !== "critical" && !ids.includes(defect.path)),
      dropped: [...(outcome.dropped ?? []), ...notes],
      changed: [],
    };
  };

  const fail = async ({ rowKey, defects }: Pick<Outcome, "rowKey" | "defects">, partKey: string) => {
    await job.failPart(rowKey, defects);
    const worst = defects.find((defect) => defect.severity === "critical");
    return new PartFailedError(partKey, worst?.message ?? "Génération impossible.");
  };

  /** One part through to a shippable output: splits, then repairs. Throws if it can't get there. */
  const settle = async (
    node: RecipePart,
    base: string,
    deps: Record<string, unknown>,
    first: Attempt = {},
  ): Promise<Outcome> => {
    const depth = first.depth ?? 0;
    const input = node.input ? node.input(deps) : deps;
    const once = async (rowKey: string, attempt: Attempt): Promise<Outcome> => {
      const outcome = await tryOnce(node, rowKey, input, deps, attempt);
      if (!outcome.truncated || attempt.softOnly || attempt.repair?.targets || !node.split || depth >= MAX_SPLIT_DEPTH)
        return outcome;
      const slices = node.split(input);
      if (slices.length < 2) return outcome;
      const pieces = await Promise.all(
        slices.map((slice, index) =>
          settle({ ...node, check: undefined, items: undefined, input: () => slice }, `${rowKey}/${index}`, deps, {
            repair: attempt.repair,
            reasoning: attempt.reasoning,
            depth: depth + 1,
          }),
        ),
      );
      const value = node.merge!(pieces.map((piece) => piece.value));
      return { rowKey, ok: true, value, defects: toDefects(node.key, node.check?.(value, deps) ?? []) };
    };

    if (first.softOnly) {
      const outcome = await once(base, first);
      return !outcome.ok || hasCritical(outcome.defects) ? { ...outcome, discarded: true } : outcome;
    }
    let current = holdPrevious(first, await once(base, first));
    // An audit round's rerun already carries one repair at its own reasoning level, so
    // escalation continues above it instead of starting over: one escalation per part.
    const floor = first.repair ? REPAIR_REASONING.indexOf(first.reasoning as CodexReasoning) : -1;
    for (const [index, reasoning] of REPAIR_REASONING.entries()) {
      if (index <= floor) continue;
      if (!current.defects.length) break;
      const critical = hasCritical(current.defects);
      // Soft defects get one repair, and none once the deadline is close.
      if (!critical && (index > 0 || soft.aborted)) break;
      const attempt: Attempt = {
        repair: repairOf(node, current),
        reasoning,
        softOnly: !critical,
        carry: current,
        // An audit that has to try again still only looks at what changed.
        ...(first.recheck ? { recheck: first.recheck } : {}),
      };
      const next = await once(`${base}~r${index + 1}`, attempt);
      if (!critical && (next.discarded || !next.ok || hasCritical(next.defects))) break;
      current = holdPrevious(attempt, next);
    }
    if (hasCritical(current.defects)) {
      const critical = current.defects.filter((defect) => defect.severity === "critical");
      const dropped = await dropItems(node, current, critical, deps);
      if (dropped) return dropped;
      throw await fail(current, node.key);
    }
    return current;
  };

  const latest = new Map<string, Outcome>();
  let failure: unknown;
  const depsOf = (node: RecipePart) =>
    Object.fromEntries((node.needs ?? []).map((need) => [need, latest.get(need)!.value]));

  /** An audit rerun looks only at what item-level repairs changed. Any rerun part that was
   * remade whole means it has to look at everything. */
  const recheckOf = (key: string, needs: string[], keys: Set<string>) => {
    const changed: ChangedItems = {};
    for (const need of needs) {
      if (!keys.has(need)) continue;
      const items = latest.get(need)!.changed;
      if (!items) return undefined;
      changed[need] = items;
    }
    const gone = (defect: Defect) =>
      !!changed[defect.partKey]?.includes(defect.path) ||
      !!latest.get(defect.partKey)?.dropped?.some((note) => note.path === defect.path);
    return { changed, keep: (latest.get(key)!.value as Defect[]).filter((defect) => !gone(defect)) };
  };

  /** Runs these parts in dependency order, in parallel where they can be. Once one fails
   * nothing new starts. True if a soft round was abandoned. */
  const runSet = async (
    keys: Set<string>,
    suffix: string,
    repairs: Map<string, Attempt>,
    softOnly = false,
  ) => {
    const started = new Map<string, Promise<void>>();
    let discarded = false;
    const go = async (key: string) => {
      const node = nodes.get(key)!;
      const needs = node.needs ?? [];
      await Promise.all(needs.filter((need) => keys.has(need)).map(visit));
      if (failure) throw failure;
      if (discarded) return;
      const deps = depsOf(node);
      const recheck = node.audit && suffix ? recheckOf(key, needs, keys) : undefined;
      // Nothing changed for it to look at, so a paid re-check would learn nothing.
      if (recheck && !Object.values(recheck.changed).flat().length) {
        latest.set(key, { ...latest.get(key)!, value: recheck.keep });
        return;
      }
      try {
        const outcome = await settle(node, `${key}${suffix}`, deps, {
          ...repairs.get(key),
          softOnly,
          ...(recheck ? { recheck } : {}),
        });
        if (outcome.discarded) discarded = true;
        else latest.set(key, outcome);
      } catch (error) {
        failure ??= error;
        throw error;
      }
    };
    const visit = (key: string) => {
      const known = started.get(key);
      if (known) return known;
      const work = go(key);
      started.set(key, work);
      return work;
    };
    await Promise.all([...keys].map(visit));
    return discarded;
  };

  const audits = [...nodes.values()].filter((node) => node.audit).map((node) => node.key);
  const auditDefects = () => audits.flatMap((key) => latest.get(key)!.value as Defect[]);
  const repairable = (defect: Defect) => {
    const target = nodes.get(defect.partKey);
    return !!target && !target.audit;
  };
  /** The target, everything built from it (it read the old version) and the audits. */
  const rerunSet = (targets: Iterable<string>) => {
    const keys = new Set([...targets, ...audits]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const node of nodes.values())
        if (!keys.has(node.key) && (node.needs ?? []).some((need) => keys.has(need) && !audits.includes(need))) {
          keys.add(node.key);
          grew = true;
        }
    }
    return keys;
  };

  try {
    await runSet(new Set(nodes.keys()), "", new Map());

    for (let round = 1; ; round += 1) {
      // Notes are only recorded: they ship with the result and start no repair.
      const defects = auditDefects().filter((defect) => defect.severity !== "note");
      if (!defects.length) break;
      const critical = defects.filter((defect) => defect.severity === "critical");
      const stuck = critical.find((defect) => !repairable(defect));
      if (stuck) {
        const reporter = audits.find((key) => (latest.get(key)!.value as Defect[]).includes(stuck))!;
        throw await fail({ rowKey: latest.get(reporter)!.rowKey, defects: critical }, stuck.partKey);
      }
      const outOfRounds = round > REPAIR_REASONING.length;
      if (critical.length && (outOfRounds || (recipe.auditRepairRounds !== undefined && round > recipe.auditRepairRounds))) {
        const blamed = [...new Set(critical.map((defect) => defect.partKey))];
        const mineOf = (key: string) => critical.filter((defect) => defect.partKey === key);
        const leastOf = (key: string) => (outOfRounds ? undefined : nodes.get(key)!.items?.earlyMinimum?.(job.input));
        const canDrop = blamed.every((key) =>
          droppableItems(nodes.get(key)!.items, latest.get(key)!.value, mineOf(key), job.input, leastOf(key)),
        );
        if (canDrop) {
          for (const key of blamed) {
            const node = nodes.get(key)!;
            const smaller = (await dropItems(node, latest.get(key)!, mineOf(key), depsOf(node), leastOf(key)))!;
            latest.set(key, smaller);
            // What the audits said about removed items no longer applies.
            for (const audit of audits) {
              const report = latest.get(audit)!;
              latest.set(audit, {
                ...report,
                value: (report.value as Defect[]).filter(
                  (defect) => defect.partKey !== key || !smaller.dropped!.some((note) => note.path === defect.path),
                ),
              });
            }
          }
          // Removing items gives the audits nothing new to read, but anything built from
          // the part read the old list. Then the audits have to read that too.
          const stale = rerunSet(blamed);
          for (const key of blamed) stale.delete(key);
          if ([...stale].some((key) => !audits.includes(key))) await runSet(stale, `~a${round}`, new Map());
          continue;
        }
        if (outOfRounds) {
          let error: unknown;
          for (const key of blamed)
            error ??= await fail({ rowKey: latest.get(key)!.rowKey, defects: mineOf(key) }, key);
          throw error;
        }
      }
      if (!critical.length && (round > 1 || soft.aborted)) break;

      const targets = new Map<string, Defect[]>();
      for (const defect of critical.length && round > 1 ? critical : defects) {
        if (!repairable(defect)) continue;
        targets.set(defect.partKey, [...(targets.get(defect.partKey) ?? []), defect]);
      }
      if (!targets.size) break;
      const repairs = new Map<string, Attempt>(
        [...targets].map(([key, found]) => [
          key,
          {
            repair: repairOf(nodes.get(key)!, latest.get(key)!, found),
            reasoning: REPAIR_REASONING[round - 1],
            carry: latest.get(key)!,
          },
        ]),
      );
      const before = new Map(latest);
      const softOnly = !critical.length;
      if (await runSet(rerunSet(targets.keys()), `~a${round}`, repairs, softOnly)) {
        // A soft round that didn't finish: everything stays as the audits last saw it.
        for (const [key, outcome] of before) latest.set(key, outcome);
        break;
      }
    }

    const shipping = unique([
      ...[...latest.values()].flatMap((outcome) => [...outcome.defects, ...(outcome.dropped ?? [])]),
      ...auditDefects(),
    ]);
    const outputs = Object.fromEntries(
      [...latest].filter(([key]) => !audits.includes(key)).map(([key, outcome]) => [key, outcome.value]),
    );
    const assembled = await tryOnce(
      {
        key: ASSEMBLE_KEY,
        run: async ({ signal }) => ({
          result: await recipe.assemble.run({ outputs, defects: shipping, audited: audits, signal }),
          defects: shipping,
        }),
        check: (output) => recipe.assemble.check?.((output as { result: unknown }).result) ?? [],
      },
      ASSEMBLE_KEY,
      { outputs, defects: shipping },
      {},
      {},
    );
    if (!assembled.ok || hasCritical(assembled.defects)) throw await fail(assembled, ASSEMBLE_KEY);
  } finally {
    cancelSoftStop();
  }
}

/** Turns a recipe into what the runner executes. Throws now if the recipe is malformed. */
export function compileGenerationRecipe(recipe: GenerationRecipe): GenerationRecipeRun {
  const nodes = validateRecipe(recipe);
  return (job) => execute(recipe, nodes, job);
}

export function registerRecipe(recipe: GenerationRecipe) {
  registerGenerationRecipe(recipe.name, compileGenerationRecipe(recipe));
}

export type GenerationResult = { value: unknown; defects: Defect[] };

/** The shipped result. Null until the job has completed, so nothing unfinished or with a
 * critical defect can be read. */
export async function readGenerationResult(jobId: string): Promise<GenerationResult | null> {
  const job = await db.generationJob.findUnique({ where: { id: jobId } });
  if (job?.status !== "completed") return null;
  return readAssembledResult(jobId);
}

/** For the job itself, after its recipe has run and before the job counts as completed. */
export async function readAssembledResult(jobId: string): Promise<GenerationResult | null> {
  const row = await db.generationPart.findUnique({ where: { jobId_key: { jobId, key: ASSEMBLE_KEY } } });
  if (row?.status !== "completed" || !row.outputJson) return null;
  const saved = JSON.parse(row.outputJson) as { value: { result: unknown; defects: Defect[] }; defects: Defect[] };
  return { value: saved.value.result, defects: [...saved.value.defects, ...saved.defects] };
}
