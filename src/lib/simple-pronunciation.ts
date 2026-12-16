// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** A readable fallback for older cards that only stored IPA. New cards store an AI-written respelling. */
export function cleanPronunciation(value?: string | null): string {
  return value?.trim().replace(/^\/+|\/+$/g, "").trim() || "";
}

export function simplifyIpa(ipa: string): string {
  const source = cleanPronunciation(ipa);
  if (!source) return "";
  return source
    .replace(/[ˈˌ]/g, "")
    .replace(/ɑ̃/g, "an")
    .replace(/ɛ̃/g, "in")
    .replace(/œ̃/g, "un")
    .replace(/ɔ̃/g, "on")
    .replace(/ɥ/g, "u")
    .replace(/ɲ/g, "gn")
    .replace(/ʁ/g, "r")
    .replace(/ʒ/g, "zh")
    .replace(/ʃ/g, "sh")
    .replace(/ə/g, "e")
    .replace(/[øœ]/g, "eu")
    .replace(/ɛ/g, "è")
    .replace(/ɔ/g, "o")
    .replace(/ɑ/g, "a")
    .replace(/ɡ/g, "g")
    .replace(/j/g, "y")
    .replace(/w/g, "ou")
    .replace(/u/g, "ou")
    .replace(/y/g, "u")
    .replace(/e/g, "é")
    .replace(/\./g, "-")
    .replace(/[^a-zA-Zà-ÿ-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
}
