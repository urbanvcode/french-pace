// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Splits attested conjugated forms so the hover can tie their endings to the
// tense pill. Irregular forms without a useful stem stay whole.

const persons = [
  "1re personne du singulier",
  "2e personne du singulier",
  "3e personne du singulier",
  "1re personne du pluriel",
  "2e personne du pluriel",
  "3e personne du pluriel",
];
const imperfectEndings = ["ais", "ais", "ait", "ions", "iez", "aient"];
const endings: Array<[RegExp, (string | null)[]]> = [
  [/^conditionnel présent/, imperfectEndings],
  [/^indicatif imparfait/, imperfectEndings],
  [/^indicatif futur simple/, ["ai", "as", "a", "ons", "ez", "ont"]],
  [/^indicatif présent/, [null, null, null, "ons", "ez", null]],
];

const pronouns = ["je", "tu", "il / elle / on", "nous", "vous", "ils / elles"];

export function frenchPersonPronoun(label: string) {
  const index = persons.findIndex((person) => label.includes(person));
  return index >= 0 ? pronouns[index] : undefined;
}

export function frenchEnding(form: string, label: string | undefined, canonical?: string) {
  if (!label) return undefined;
  label = label.normalize("NFC").toLocaleLowerCase("fr").trim();
  const lower = form.normalize("NFC").toLocaleLowerCase("fr");
  // Suppletive forms cannot usefully be explained by a coloured suffix.
  if (/^(?:suis|es|est|sommes|êtes|sont|ai|as|a|ont|vais|va|vas|vont|font|faites|dites|fut|fus)$/u.test(lower)) return undefined;
  const person = persons.findIndex((value) => label.includes(value));
  let ending =
    person >= 0
      ? endings.find(([pattern]) => pattern.test(label))?.[1][person]
      : null;
  if (person >= 0 && /^(?:indicatif présent|subjonctif présent|impératif présent)/u.test(label)) {
    const subjunctive = label.startsWith("subjonctif");
    const regularIr = canonical?.toLocaleLowerCase("fr").endsWith("ir") &&
      lower.startsWith(canonical.toLocaleLowerCase("fr").slice(0, -2));
    const candidates = subjunctive
      ? [["e"], ["es"], ["e"], ["ions"], ["iez"], ["ent"]]
      : regularIr
        ? [["is"], ["is"], ["it"], ["issons"], ["issez"], ["issent"]]
        : [["e", "s", "x"], ["es", "s", "x", "e"], ["e", "t", "d"], ["ons"], ["ez"], ["ent"]];
    ending = candidates[person].find((candidate) => lower.endsWith(candidate));
  }
  if (person >= 0 && label.startsWith("indicatif passé simple")) {
    const candidates = [["ai", "is", "us", "ins"], ["as", "is", "us", "ins"], ["a", "it", "ut", "int"], ["âmes", "îmes", "ûmes", "înmes"], ["âtes", "îtes", "ûtes", "întes"], ["èrent", "irent", "urent", "inrent"]];
    ending = candidates[person].find((candidate) => lower.endsWith(candidate));
  }
  // Lookup can select one of several homographic analyses (for example avais
  // or choisis). The visible spelling still determines the suffix to show.
  if (!ending || !lower.endsWith(ending)) {
    const tenseEndings = endings.find(([pattern]) => pattern.test(label))?.[1] || [];
    const alternatives = [...tenseEndings.filter((value): value is string => !!value)];
    if (/^indicatif présent/u.test(label) && canonical?.endsWith("ir")) alternatives.push("is", "it", "issons", "issez", "issent");
    ending = alternatives.sort((a, b) => b.length - a.length).find((value) => lower.endsWith(value));
  }
  if (!ending || !lower.endsWith(ending)) return undefined;
  const stem = form.slice(0, form.length - ending.length);
  // « sommes », « faites » and one-letter stems are not stem + regular ending.
  return stem.length >= 2 && /\p{L}$/u.test(stem)
    ? { stem, ending: form.slice(stem.length) }
    : undefined;
}
