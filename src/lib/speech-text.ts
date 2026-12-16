// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Keep French accents and punctuation while removing copied layout artifacts. */
export function normalizeSpeechText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00a0\u202f\u200b\t]/g, " ")
    .replace(/[\u00ad\u200c\u200d\u2060\ufeff]/g, "")
    .replace(/ +/g, " ")
    .trim();
}

export function frenchInteger(value: number, beforeMille = false): string {
  const small = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
  if (value < 17) return small[value];
  if (value < 20) return `dix-${small[value - 10]}`;
  if (value < 70) {
    const tens = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"][Math.floor(value / 10)];
    const rest = value % 10;
    return tens + (rest === 1 ? " et un" : rest ? `-${small[rest]}` : "");
  }
  if (value < 80) return value === 71 ? "soixante et onze" : `soixante-${frenchInteger(value - 60)}`;
  if (value < 100) return value === 80 ? `quatre-vingt${beforeMille ? "" : "s"}` : `quatre-vingt-${frenchInteger(value - 80)}`;
  if (value < 1000) {
    const hundreds = Math.floor(value / 100);
    const rest = value % 100;
    return `${hundreds === 1 ? "" : `${small[hundreds]} `}cent${hundreds > 1 && !rest && !beforeMille ? "s" : ""}${rest ? ` ${frenchInteger(rest, beforeMille)}` : ""}`;
  }
  const thousands = Math.floor(value / 1000);
  return `${thousands === 1 ? "" : `${frenchInteger(thousands, true)} `}mille${value % 1000 ? ` ${frenchInteger(value % 1000)}` : ""}`;
}

/** Spell out euro amounts for voices that skip digits; leave displayed text alone. */
export function speechInputText(text: string, language = "fr"): string {
  const clean = normalizeSpeechText(text);
  if (!language.toLowerCase().startsWith("fr")) return clean;
  return clean.replace(/(?<![\p{L}\p{N}.,])(?:\d{1,3}(?: \d{3})+|\d+)(?:[,.]\d{1,2})?\s*(?:euros?\b|€)/giu, (amount) => {
    const number = amount.replace(/\s*(?:euros?|€)$/iu, "").replaceAll(" ", "").replace(",", ".");
    const value = Number(number);
    if (!Number.isFinite(value) || value < 0 || value >= 1_000_000) return amount;
    const euros = Math.floor(value);
    const cents = Math.round((value - euros) * 100);
    const main = `${frenchInteger(euros)} euro${euros > 1 ? "s" : ""}`;
    return cents ? `${main} et ${frenchInteger(cents)} centime${cents > 1 ? "s" : ""}` : main;
  });
}

/** Multilingual Edge voices auto-detect isolated words; use a French-only voice. */
export function frenchPronunciationVoice(
  voice: string,
  text: string,
  language = "fr",
): string {
  const short = normalizeSpeechText(text);
  if (
    !language.toLowerCase().startsWith("fr") ||
    !short ||
    short.split(/\s+/).length > 4
  )
    return voice;
  if (voice === "fr-FR-RemyMultilingualNeural") return "fr-FR-HenriNeural";
  if (voice === "fr-FR-VivienneMultilingualNeural") return "fr-FR-DeniseNeural";
  return voice;
}
