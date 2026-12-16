// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export function vocabularyProgressPercent(
  completed: number,
  total?: number,
  words?: number,
) {
  if (!total || total <= 0) return undefined;
  const cards = Math.min(total, Math.max(0, completed));
  if (words === undefined) return Math.round((cards / total) * 100);
  const roots = Math.min(total, Math.max(0, words));
  return Math.round(((roots + cards) / (2 * total)) * 100);
}
