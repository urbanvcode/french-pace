// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Defect } from "./defects";
import type { PartItems } from "./recipe";

/** Item-level repair: which items a repair covers, and merging its reply so nothing else moves. */

const idOf = (item: unknown) => {
  const id = (item as { id?: unknown } | null)?.id;
  return typeof id === "string" && id ? id : null;
};

/** The list's ids, or null if items can't be told apart. */
function itemIds(list: unknown) {
  if (!Array.isArray(list)) return null;
  const ids = list.map(idOf);
  return ids.every((id): id is string => id !== null) && new Set(ids).size === ids.length ? ids : null;
}

/** The items these defects name, or null if any of them needs the whole part looked at. */
export function repairTargets(items: PartItems | undefined, output: unknown, defects: Defect[]) {
  if (!items || !defects.length) return null;
  const ids = itemIds(items.read(output));
  if (!ids) return null;
  const targets = [...new Set(defects.map((defect) => defect.path))];
  return targets.every((target) => ids.includes(target)) ? targets : null;
}

/**
 * Lines a model's reply up with the items it was asked to replace. A reply naming an item
 * it wasn't asked about is ignored. One under a new id fills an open target, in order.
 */
export function alignItems(replies: unknown[], targets: string[], kept: string[]) {
  const open = new Set(targets);
  const aligned = new Map<string, unknown>();
  const spare: object[] = [];
  for (const reply of replies) {
    const id = idOf(reply);
    if (id && open.has(id)) {
      open.delete(id);
      aligned.set(id, reply);
    } else if (reply && typeof reply === "object" && !Array.isArray(reply) && !(id && (kept.includes(id) || targets.includes(id))))
      spare.push(reply);
  }
  for (const id of open) {
    const reply = spare.shift();
    if (reply) aligned.set(id, { ...reply, id });
  }
  return targets.flatMap((id) => (aligned.has(id) ? [aligned.get(id)] : []));
}

/** Only targets are replaced, in place. An item the reply left out stays as it was. */
export function mergeItems(list: unknown[], replies: unknown, targets: string[]) {
  const offered = new Map((Array.isArray(replies) ? replies : []).map((reply) => [idOf(reply), reply]));
  const replaced: string[] = [];
  const merged = list.map((item) => {
    const id = idOf(item)!;
    if (!targets.includes(id) || !offered.has(id)) return item;
    replaced.push(id);
    return offered.get(id);
  });
  return { merged, replaced };
}

/** The items to remove so these critical defects go, or null if that can't be done: a
 * defect isn't about one item, or too few would remain. */
export function droppableItems(items: PartItems | undefined, output: unknown, critical: Defect[], jobInput: unknown, least = items?.minimum(jobInput) ?? 0) {
  if (!items) return null;
  const targets = repairTargets(items, output, critical);
  if (!targets) return null;
  const count = (items.read(output) as unknown[]).length;
  return count - targets.length >= least ? targets : null;
}

export const withoutItems = (list: unknown[], ids: string[]) => list.filter((item) => !ids.includes(idOf(item)!));
