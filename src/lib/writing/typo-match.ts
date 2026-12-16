// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Accent-blind, case-blind key shared by the typing suggestions. */
export function foldKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ");
}
/** True when the typed word is one slip (a missing, extra, wrong or swapped letter) from the start of a word. */
export function nearWritingPrefix(typed: string, candidate: string) {
  return nearFoldedPrefix(foldKey(typed), foldKey(candidate));
}
/** The same test on keys that are already folded: used on whole dictionary scans. */
export function nearFoldedPrefix(a: string, full: string) {
  if (a.length < 4 || a.charCodeAt(0) !== full.charCodeAt(0) || a.charCodeAt(1) !== full.charCodeAt(1)) return false;
  function near(b: string) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (i === a.length && i === b.length) return true;
    if (a.length === b.length)
      return (
        a.slice(i + 1) === b.slice(i + 1) ||
        (a[i] === b[i + 1] &&
          a[i + 1] === b[i] &&
          a.slice(i + 2) === b.slice(i + 2))
      );
    return a.length > b.length
      ? a.slice(i + 1) === b.slice(i)
      : a.slice(i) === b.slice(i + 1);
  }
  return [a.length - 1, a.length, a.length + 1].some(
    (length) => length <= full.length && near(full.slice(0, length)),
  );
}
/** Exact identity of a suggestion: case-blind, but "calme" and "calmé" stay two words. */
export function exactKey(value: string) {
  return value
    .normalize("NFC")
    .toLocaleLowerCase("fr")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ");
}
