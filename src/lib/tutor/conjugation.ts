// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * A conjugated form split for display: the pronoun, an auxiliary or reflexive word, and the verb with
 * the part that changes marked. The stem comes from the infinitive (« arriver » → « arriv »): a form
 * that starts with it shows its ending in colour (« arriv|é(e) »); one that doesn't is irregular, and
 * the whole verb is marked (« vais »). No AI, no dictionary. Safe in the browser and in tests.
 */
export type ConjugatedForm = {
  pronoun: string;
  /** Auxiliary or reflexive words between the pronoun and the verb: « suis », « me », « me suis ». */
  helper: string;
  stem: string;
  /** What changes: the ending, or the whole verb when the form is irregular. */
  ending: string;
  irregular: boolean;
};

const PRONOUN = /^(?:(?:que\s+|qu['’]\s*))?(?:j['’]|je|tu|il\/elle|il|elle|on|nous|vous|ils\/elles|ils|elles)(?:\s+|(?<=['’]))/iu;

/** « arriver » → « arriv », « finir » → « fin », « se lever » → « lev », « prendre » → « prend ». */
export function stemOf(infinitive: string) {
  const verb = infinitive
    .trim()
    .replace(/^(?:se\s+|s['’])/iu, "")
    .split(/\s+/u)[0];
  const stem = verb.replace(/(?:oir|er|ir|re)$/iu, "");
  return stem.length >= 2 && stem !== verb ? stem : "";
}

export function splitForm(form: string, stem: string): ConjugatedForm {
  const clean = form.replace(/\s+/gu, " ").trim();
  const pronoun = clean.match(PRONOUN)?.[0] ?? "";
  const rest = clean.slice(pronoun.length).trim();
  const words = rest.split(" ");
  const verb = words.pop() ?? "";
  const helper = words.join(" ");
  const starts = !!stem && verb.toLocaleLowerCase("fr").startsWith(stem.toLocaleLowerCase("fr")) && verb.length > stem.length;
  return starts
    ? { pronoun: pronoun.trim(), helper, stem: verb.slice(0, stem.length), ending: verb.slice(stem.length), irregular: false }
    : { pronoun: pronoun.trim(), helper, stem: "", ending: verb, irregular: true };
}
