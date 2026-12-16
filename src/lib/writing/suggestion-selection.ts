// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { suggestionKey, type WritingSuggestion } from "./suggestions";
import { exactKey } from "./typo-match";
export function suggestionCategory(item: WritingSuggestion) {
  return item.category || (/\s/.test(item.text.trim()) ? "expression" : "word");
}
/** Saved is a source, not a relevance category. Keep useful alternatives and different heads. */
export function selectWritingSuggestions(items: WritingSuggestion[]) {
  const unique = new Map<string, WritingSuggestion>();
  for (const item of items) {
    const key = exactKey(item.text);
    if (!unique.has(key) || unique.get(key)!.score < item.score)
      unique.set(key, item);
  }
  const ordered = [...unique.values()].sort(
    (a, b) => b.score - a.score || a.text.localeCompare(b.text, "fr"),
  );
  const sorted = ordered.filter(
    (item) => item.score >= (ordered[0]?.score || 0) - 45,
  );
  const selected: WritingSuggestion[] = [];
  const families = new Set<string>();
  const generalAvailable = sorted.some((item) => item.kind !== "saved");
  function add(item: WritingSuggestion) {
    if (selected.includes(item) || selected.length === 5) return;
    if (
      generalAvailable &&
      item.kind === "saved" &&
      selected.filter((x) => x.kind === "saved").length >= 2
    )
      return;
    const family = `${suggestionCategory(item)}:${suggestionCategory(item) === "construction" && !/\s/.test(item.text) ? "form:" : ""}${item.family || suggestionKey(item.text).split(/\s/)[0]}`;
    if (families.has(family)) return;
    selected.push(item);
    families.add(family);
  }
  // Reserve useful dictionary and expression alternatives rather than filling every slot with a saved card.
  for (const category of ["word", "expression", "construction"] as const) {
    for (const item of sorted.filter(
      (item) => suggestionCategory(item) === category,
    )) {
      const count = selected.length;
      add(item);
      if (selected.length > count) break;
    }
  }
  for (const item of sorted) add(item);
  // Keep visible groups contiguous and keyboard order identical to display order.
  const categories = [
    ...new Set(
      selected
        .slice()
        .sort((a, b) => b.score - a.score)
        .map(suggestionCategory),
    ),
  ];
  return selected.sort(
    (a, b) =>
      categories.indexOf(suggestionCategory(a)) -
        categories.indexOf(suggestionCategory(b)) ||
      b.score - a.score ||
      a.text.localeCompare(b.text, "fr"),
  );
}
