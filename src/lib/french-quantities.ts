// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { frenchInteger, speechInputText } from "./speech-text";

const pattern =
  /(?<![\p{L}\p{N}])(?:[€$£]\s*)?\d+(?:[ \u00a0\u202f]\d{3})*(?:[,.]\d+)?(?:\s*(?:h(?:\s*\d{1,2}(?:\s*min)?)?|heures?|minutes?|min|secondes?|s|euros?|dollars?(?:\s+canadiens?|\s+américains?)?|livres?(?:\s+sterling)?|EUR|CAD|USD|GBP|€|\$|£|%|pour cent|km\/h|km|cm|mm|mètres?|m|kg|grammes?|g|ml|litres?|l|°\s*C|jours?|semaines?|mois|ans?|personnes?|points?|fois))?(?![\p{L}\p{N}])/giu;
export type FrenchQuantity = { text: string; spoken: string; label: string };
const count = (value: string) => {
  const [integer, decimals] = value
    .replace(/[ \u00a0\u202f]/g, "")
    .split(/[,.]/);
  const number = Number(integer);
  if (!Number.isSafeInteger(number) || number >= 1_000_000) return null;
  return (
    frenchInteger(number) +
    (decimals
      ? ` virgule ${[...decimals].map((digit) => frenchInteger(Number(digit))).join(" ")}`
      : "")
  );
};
const numberWords: Record<string, number> = {
  zéro: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7,
  huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14,
  quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40,
  cinquante: 50, soixante: 60, cent: 100, cents: 100, mille: 1000,
};
/** « vingt-trois », « quatre-vingt-dix-sept », « trente-et-un » → their value. */
export function frenchNumberWords(text: string) {
  const parts = text
    .normalize("NFC")
    .toLocaleLowerCase("fr")
    .split(/[-\s]+/u)
    .filter((part) => part && part !== "et");
  if (parts.length < 2 || !parts.every((part) => part in numberWords)) return null;
  let total = 0;
  let current = 0;
  for (const part of parts) {
    const value = numberWords[part];
    if (value === 1000) {
      total += (current || 1) * 1000;
      current = 0;
    } else if (value === 100) current = (current || 1) * 100;
    else if (value === 20 && current % 100 === 4) current += 76; // quatre-vingt
    else current += value;
  }
  return total + current;
}

export function frenchQuantity(text: string): FrenchQuantity | null {
  const raw = text.trim();
  const match = raw.match(
    /^(?:([€$£])\s*)?(\d+(?:[ \u00a0\u202f]\d{3})*(?:[,.]\d+)?)\s*(.*?)$/u,
  );
  if (!match) {
    const value = /-/u.test(raw) ? frenchNumberWords(raw) : null;
    return value === null
      ? null
      : { text: raw, spoken: value.toLocaleString("fr-FR"), label: "Nombre écrit en lettres" };
  }
  const reading = count(match[2]);
  if (!reading) return null;
  const value = Number(
    match[2].replace(/[ \u00a0\u202f]/g, "").replace(",", "."),
  );
  const unit = (match[3] || match[1] || "").toLocaleLowerCase("fr");
  const plural = value > 1;
  const make = (spoken: string, label: string): FrenchQuantity => ({
    text: raw,
    spoken,
    label,
  });
  if (!unit) return make(reading, "Nombre");
  if (/^(?:€|eur|euros?)$/.test(unit))
    return make(speechInputText(`${match[2]} euros`), "Montant en euros");
  if (/^(?:\$|cad|usd|dollars?(?: canadiens?| américains?)?)$/.test(unit)) {
    const currency = /cad|canadien/.test(unit)
      ? "canadien"
      : /usd|américain/.test(unit)
        ? "américain"
        : "";
    return make(
      `${reading} dollar${plural ? "s" : ""}${currency ? ` ${currency}${plural ? "s" : ""}` : ""}`,
      currency ? "Montant" : "Montant · dollar, pays non précisé",
    );
  }
  if (/^(?:£|gbp|livres?(?: sterling)?)$/.test(unit))
    return make(
      `${reading.replace(/un$/, "une")} livre${plural ? "s" : ""} sterling`,
      "Montant en livres sterling",
    );
  const time = unit.match(/^h(?:\s*(\d{1,2})(?:\s*min)?)?$/);
  if (time || /^heures?$/.test(unit)) {
    const minutes = Number(time?.[1] || 0);
    if (minutes > 59) return null;
    return make(
      `${reading.replace(/un$/, "une")} heure${plural ? "s" : ""}${minutes ? ` ${frenchInteger(minutes)}` : ""}`,
      "Heure ou durée",
    );
  }
  const units: Record<string, [string, string]> = {
    "%": ["pour cent", "Pourcentage"],
    "pour cent": ["pour cent", "Pourcentage"],
    "km/h": ["kilomètre par heure", "Vitesse"],
    km: ["kilomètre", "Distance"],
    m: ["mètre", "Distance"],
    cm: ["centimètre", "Distance"],
    mm: ["millimètre", "Distance"],
    kg: ["kilogramme", "Masse"],
    g: ["gramme", "Masse"],
    l: ["litre", "Volume"],
    ml: ["millilitre", "Volume"],
    min: ["minute", "Durée"],
    s: ["seconde", "Durée"],
    "°c": ["degré Celsius", "Température"],
  };
  const normalized = unit.replace(/\s+/g, "");
  const mapped = units[unit] || units[normalized];
  if (mapped) {
    const [name, label] = mapped;
    const spokenUnit =
      name === "pour cent"
        ? name
        : name.replace(/^(\S+)/, `$1${plural ? "s" : ""}`);
    return make(
      `${/^(minute|seconde)/.test(name) ? reading.replace(/un$/, "une") : reading} ${spokenUnit}`,
      label,
    );
  }
  if (
    /^(?:minutes?|secondes?|jours?|semaines?|mois|ans?|mètres?|grammes?|litres?|personnes?|points?|fois)$/.test(
      unit,
    )
  )
    return make(`${reading} ${unit}`, "Quantité ou durée");
  return null;
}
export function splitFrenchQuantities(text: string) {
  const parts: { text: string; quantity?: FrenchQuantity }[] = [];
  let cursor = 0;
  for (const match of text.matchAll(new RegExp(pattern))) {
    const quantity = frenchQuantity(match[0]);
    if (!quantity) continue;
    if (match.index! > cursor)
      parts.push({ text: text.slice(cursor, match.index) });
    parts.push({ text: match[0], quantity });
    cursor = match.index! + match[0].length;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) });
  return parts;
}
