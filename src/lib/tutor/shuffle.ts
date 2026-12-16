// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** For the tutor's word order and matching pairs. Safe in the browser and in tests. */
/** The same mix every time for the same words, never the right order itself. */
export function shuffled<T>(items: readonly T[], key: (item: T) => string): number[] {
  const order = items.map((_, index) => index);
  let seed = [...items.map(key).join("|")].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);
  for (let index = order.length - 1; index > 0; index--) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const other = seed % (index + 1);
    [order[index], order[other]] = [order[other], order[index]];
  }
  // Still in order (or every item the same): turn it by one.
  if (order.every((item, index) => item === index)) order.push(order.shift()!);
  return order;
}
