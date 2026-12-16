// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Where a word of the day sits in its sentence, even inflected: « se former » finds « se forme ». */
export function findWord(sentence: string, label: string): [number, number] | null {
  // « une » before « un », and a whole word: « un » took « une borne » to « e borne » (the user, 11 Dec 2026).
  const core = label.replace(/^(?:(?:les|la|le|une|un|des|du)\s+|l[’'])/iu, "").trim().toLocaleLowerCase("fr");
  const lower = sentence.toLocaleLowerCase("fr");
  for (let cut = 0; cut <= 3 && core.length - cut >= 4; cut += 1) {
    const at = lower.indexOf(core.slice(0, core.length - cut));
    if (at < 0) continue;
    let end = at + core.length - cut;
    while (end < sentence.length && /[\p{L}]/u.test(sentence[end])) end += 1;
    return [at, end];
  }
  return null;
}
