// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * How French builds each tense. The rule sheet reads it here, not from the AI: a written formula had
 * glued two tenses together, « march- -ait avait préparé » (the user, 21 Dec 2026).
 */
export type TenseForm = { pieces: string[]; model: string };

const AUX = (tense: string) => `avoir ou être ${tense}`;
const PP = "participe passé";
const FORMS: Record<string, TenseForm> = {
  "passé composé": { pieces: [AUX("au présent"), PP], model: "j’ai parlé" },
  imparfait: { pieces: ["radical de « nous » au présent", "-ais, -ait, -ions, -iez, -aient"], model: "je parlais" },
  "plus-que-parfait": { pieces: [AUX("à l’imparfait"), PP], model: "j’avais parlé" },
  "passé antérieur": { pieces: [AUX("au passé simple"), PP], model: "il eut parlé" },
  "passé récent": { pieces: ["venir de, au présent", "infinitif"], model: "je viens de parler" },
  "futur simple": { pieces: ["infinitif ou radical du futur", "-ai, -as, -a, -ons, -ez, -ont"], model: "je parlerai" },
  "futur proche": { pieces: ["aller au présent", "infinitif"], model: "je vais parler" },
  "futur antérieur": { pieces: [AUX("au futur"), PP], model: "j’aurai parlé" },
  "conditionnel présent": { pieces: ["radical du futur", "-ais, -ait, -ions, -iez, -aient"], model: "je parlerais" },
  "conditionnel passé": { pieces: [AUX("au conditionnel"), PP], model: "j’aurais parlé" },
  "subjonctif présent": { pieces: ["radical de « ils » au présent", "-e, -es, -e, -ions, -iez, -ent"], model: "que je parle" },
  "subjonctif passé": { pieces: [AUX("au subjonctif"), PP], model: "que j’aie parlé" },
  gérondif: { pieces: ["en", "radical de « nous » au présent", "-ant"], model: "en parlant" },
  "participe présent": { pieces: ["radical de « nous » au présent", "-ant"], model: "parlant" },
  passif: { pieces: ["être au temps voulu", "participe passé accordé"], model: "elle est invitée" },
};
const ALIASES: Record<string, string> = { futur: "futur simple", conditionnel: "conditionnel présent", subjonctif: "subjonctif présent", "voix passive": "passif", "forme passive": "passif" };

/** Null for anything that isn't exactly one known tense: nothing is better than a wrong recipe. */
export function tenseForm(name?: string): TenseForm | null {
  const key = (name ?? "").normalize("NFC").toLocaleLowerCase("fr").replace(/’/gu, "'").replace(/^(?:l'|le |la )/u, "").trim();
  return FORMS[ALIASES[key] ?? key] ?? null;
}

/** An AI-written formula for a notion that isn't a tense: its parts, and what they make together. */
export function writtenForm(pieces?: { label: string; sample: string }[]): TenseForm | null {
  if (!pieces || pieces.length < 2) return null;
  const join = (list: string[]) => list.reduce((made, next) => (/-$/u.test(made) && /^-/u.test(next) ? made.slice(0, -1) + next.slice(1) : `${made} ${next}`));
  const samples = pieces.map((piece) => piece.sample.trim());
  // Some give the finished form as a last « part »: it is the result, not a part.
  const finished = pieces.length > 2 && join(samples.slice(0, -1)).toLocaleLowerCase("fr") === samples.at(-1)!.toLocaleLowerCase("fr");
  const parts = finished ? pieces.slice(0, -1) : pieces;
  return { pieces: parts.map((piece) => piece.label), model: join(parts.map((piece) => piece.sample.trim())) };
}

/** « L’action en cours (imparfait) » beside its own title « Imparfait » says the tense twice. */
export const withoutForm = (label: string, form?: string) =>
  label.replace(/\s*\(([^()]*)\)\s*$/u, (whole, inside: string) => (form && inside.trim().toLocaleLowerCase("fr") === form.trim().toLocaleLowerCase("fr") ? "" : whole));
