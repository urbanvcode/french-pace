// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** A lone reading text keeps no "Texte A —" prefix: there is no Texte B to tell it from. */
export function readingPassageTitle(title: string, passageCount: number): string {
  if (passageCount !== 1) return title;
  return title.replace(/^\s*Texte\s+[A-D]\s*[—–:\-·]\s*/u, "").trim() || title;
}
