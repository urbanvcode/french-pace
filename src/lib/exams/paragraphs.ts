// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Paragraphs of an exam document or answer (13.7). Documents can hold real paragraph breaks; sets
 * made by the old path can hold a literal backslash-n instead, which is read as a break and never
 * shown.
 */
export function paragraphs(text: string) {
  return text
    .replace(/\n/g, "\n")
    .split(/\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}
