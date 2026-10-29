// Splits a conjugated form into stem and ending for tenses whose endings are
// the same for every verb, so the hover can tint « ser·ait » and tie the ending
// to its tense. Présent and passé simple endings vary too much to mark safely.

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

export function frenchEnding(form: string, label: string | undefined) {
  if (!label) return undefined;
  const person = persons.findIndex((value) => label.includes(value));
  const ending =
    person >= 0
      ? endings.find(([pattern]) => pattern.test(label))?.[1][person]
      : null;
  if (!ending || !form.toLocaleLowerCase("fr").endsWith(ending)) return undefined;
  const stem = form.slice(0, form.length - ending.length);
  // « sommes », « faites » and one-letter stems are not stem + regular ending.
  return stem.length >= 2 && /\p{L}$/u.test(stem)
    ? { stem, ending: form.slice(stem.length) }
    : undefined;
}
