// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * How the bottom row's lists fold similar rows together (generations, notifications, and messages
 * later). The app records a job's kind and time, not which activity a step served, so the two rules
 * work from those (the user's picks, 11 Nov):
 * - « kind »: rows of the same kind on the same day, each no more than KIND_GAP_MS from the next one
 *   of that kind, even when other kinds ran in between (an activity's Relecture and Correction
 *   alternate);
 * - « session »: one burst of work, whatever its kinds: rows on the same day with no gap over
 *   SESSION_GAP_MS.
 * A group needs two rows; one row stays a row.
 */
export type GroupMode = "kind" | "session";

export const KIND_GAP_MS = 30 * 60_000;
export const SESSION_GAP_MS = 10 * 60_000;

export type RowGroup<T> = {
  /** Stable while its rows stay: the newest row's key and the rule. */
  key: string;
  /** The shared kind, in « kind » mode. */
  kind?: string;
  /** Newest first, as the list. */
  items: T[];
  /** The oldest and newest times, in ms. */
  from: number;
  to: number;
};

const dayOf = (time: number) => {
  const date = new Date(time);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

/**
 * Folds a list into groups and single rows, keeping the list's order (newest first). Rows without a
 * time never group. `keyOf` names a row; `kindOf` says what sort of row it is.
 */
export function groupRows<T>(
  items: T[],
  {
    mode,
    keyOf,
    kindOf,
    timeOf,
  }: {
    mode: GroupMode;
    keyOf: (item: T) => string;
    kindOf: (item: T) => string;
    timeOf: (item: T) => number | undefined;
  },
): RowGroup<T>[] {
  const groups: RowGroup<T>[] = [];
  // The group each kind (or the one session) is filling now, and its oldest time.
  const open = new Map<string, RowGroup<T>>();
  const gap = mode === "kind" ? KIND_GAP_MS : SESSION_GAP_MS;
  for (const item of items) {
    const time = timeOf(item);
    const single = (): RowGroup<T> => ({
      key: `${mode}:${keyOf(item)}`,
      ...(mode === "kind" ? { kind: kindOf(item) } : {}),
      items: [item],
      from: time ?? 0,
      to: time ?? 0,
    });
    if (time === undefined || !Number.isFinite(time)) {
      groups.push(single());
      continue;
    }
    const slot = mode === "kind" ? kindOf(item) : "";
    const current = open.get(slot);
    // Lists are newest first by when a job began, but times are when it ended, so a row may be a
    // little out of order: it joins when it falls within the gap of the group's span.
    if (
      current &&
      dayOf(current.from) === dayOf(time) &&
      time >= current.from - gap &&
      time <= current.to + gap
    ) {
      current.items.push(item);
      current.from = Math.min(current.from, time);
      current.to = Math.max(current.to, time);
      continue;
    }
    const group = single();
    open.set(slot, group);
    groups.push(group);
  }
  return groups;
}

/** A group's time span, « 06:14–06:30 », or one time when it's all in the same minute. */
export function spanLabel(group: { from: number; to: number }) {
  const time = (value: number) =>
    new Date(value).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const from = time(group.from);
  const to = time(group.to);
  return from === to ? from : `${from}–${to}`;
}
