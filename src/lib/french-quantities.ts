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
export function frenchQuantity(text: string): FrenchQuantity | null {
  const raw = text.trim();
  const match = raw.match(
    /^(?:([€$£])\s*)?(\d+(?:[ \u00a0\u202f]\d{3})*(?:[,.]\d+)?)\s*(.*?)$/u,
  );
  if (!match) return null;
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
