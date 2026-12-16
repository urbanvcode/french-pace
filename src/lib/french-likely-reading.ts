// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// The likely reading of a form in running text. The lexicon lists every reading a form can
// have; a learner reading a sentence needs the one it has there: « agit » is far more often
// present than passé simple, « plus » in « à plus de 800 km » isn't plaire, « vit » is vivre.
import { analyzeFrenchForm } from "./french-morphology";
import { findWord } from "./hover-sentence";

type Reading = { lemma: string; partOfSpeech: string; features: string[] };

/** Rare or vulgar noun readings that the verb homograph almost always outweighs. */
const rareNouns = new Set(["vit"]);
const subjects = new Set("je j' tu il elle on nous vous ils elles qui".split(" "));

function verbScore(reading: Reading) {
  const features = new Set(reading.features);
  if (features.has("passé simple") || (features.has("subjonctif") && features.has("imparfait"))) return 3;
  if (features.has("présent") && features.has("indicatif")) return 0;
  if (features.has("présent")) return 1;
  return 2;
}

/** Verb readings in order of likelihood; other readings keep their places. */
export function rankFrenchAnalyses<T extends Reading>(analyses: T[]): T[] {
  const verbs = analyses
    .map((reading, index) => ({ reading, index }))
    .filter(({ reading }) => reading.partOfSpeech === "verbe")
    .sort((a, b) => verbScore(a.reading) - verbScore(b.reading) || a.index - b.index)
    .map(({ reading }) => reading);
  let next = 0;
  return analyses.map((reading) => (reading.partOfSpeech === "verbe" ? verbs[next++] : reading));
}

/** The words just before and after the form's occurrence in the sentence. */
function neighbours(form: string, context: string) {
  const at = findWord(context, form);
  if (at < 0) return { before: "", after: "" };
  const lower = context.toLocaleLowerCase("fr").replace(/[’‘]/gu, "'");
  const before = lower.slice(0, at).match(/([\p{L}\p{M}]+'?)\s*$/u)?.[1] ?? "";
  const after = lower.slice(at + form.length).match(/^\s*([\p{L}\p{M}\p{N}]+'?)/u)?.[1] ?? "";
  return { before, after };
}

/**
 * Drop the readings the sentence rules out, then rank what's left. Nothing is dropped when
 * the sentence gives no evidence, or when every reading would go.
 */
export async function likelyFrenchAnalyses<T extends Reading>(form: string, analyses: T[], context = ""): Promise<T[]> {
  const key = form.toLocaleLowerCase("fr").trim();
  let kept = analyses;
  const hasVerb = kept.some((reading) => reading.partOfSpeech === "verbe");
  if (rareNouns.has(key) && hasVerb) kept = kept.filter((reading) => reading.partOfSpeech !== "nom");
  const verbs = kept.filter((reading) => reading.partOfSpeech === "verbe");
  const others = kept.filter((reading) => reading.partOfSpeech !== "verbe");
  // A verb reading that is only a passé simple or a participle, beside an everyday adverb
  // reading (« plus »), needs the sentence to support it. Not beside an adjective: a
  // participle is often used as one (« voulu par la préfecture »).
  if (context && verbs.length && others.some((reading) => reading.partOfSpeech === "adverbe") && verbs.every((reading) => verbScore(reading) === 3 || reading.features.includes("participe"))) {
    const { before, after } = neighbours(key, context);
    const afterReadings = after ? await analyzeFrenchForm(after) : [];
    const beforeReadings = before ? await analyzeFrenchForm(before) : [];
    const subjectBefore = subjects.has(before);
    const auxiliaryBefore = beforeReadings.some((reading) => reading.partOfSpeech === "verbe" && ["avoir", "être"].includes(reading.lemma));
    const followedLikeAnAdverb =
      /^(?:de|d'|que|qu'|\d)/u.test(after) ||
      afterReadings.some((reading) => reading.partOfSpeech === "verbe" && reading.features.includes("participe"));
    kept = kept.filter((reading) => {
      if (reading.partOfSpeech !== "verbe") return true;
      if (reading.features.includes("participe")) return auxiliaryBefore && !followedLikeAnAdverb;
      return subjectBefore;
    });
  }
  let ranked = rankFrenchAnalyses(kept.length ? kept : analyses);
  if (context) ranked = await byConstruction(key, ranked, context);
  // Readings that differ by person (lefff lists « puisse » as 1st and as 3rd): the one that
  // agrees with the subject before the form first; with no pronoun there, a noun, so 3rd.
  const person = context ? subjectPerson(key, context) : undefined;
  if (!person) return ranked;
  const agrees = (reading: T) => reading.partOfSpeech === "verbe" && reading.features.includes(person);
  const verbsInOrder = ranked.filter((reading) => reading.partOfSpeech === "verbe");
  if (!verbsInOrder.some(agrees) || verbsInOrder.every(agrees)) return ranked;
  const reordered = [...verbsInOrder.filter(agrees), ...verbsInOrder.filter((reading) => !agrees(reading))];
  let next = 0;
  return ranked.map((reading) => (reading.partOfSpeech === "verbe" ? reordered[next++] : reading));
}

const betweenAuxiliaryAndParticiple = new Set("ne n' pas plus jamais déjà encore bien tout très toujours souvent vraiment aussi même rien".split(" "));
/** Verb readings in the order the construction asks for; other readings keep their places. */
async function byConstruction<T extends Reading>(form: string, ranked: T[], context: string): Promise<T[]> {
  const verbs = ranked.filter((reading) => reading.partOfSpeech === "verbe");
  if (verbs.length < 2) return ranked;
  const at = findWord(context, form);
  if (at < 0) return ranked;
  const before = (context.slice(0, at).toLocaleLowerCase("fr").replace(/[’‘]/gu, "'").match(/[\p{L}\p{M}]+'?/gu) ?? []).reverse();
  // Sentence start only: after a comma, « …, explique Pierre » is an inverted 3rd person.
  const clauseStart = /(?:^|[.!?«\n])\s*$/u.test(context.slice(0, at));
  let first: ((reading: T) => boolean) | undefined;
  // « a été remis », « étions partis »: after avoir or être, the past participle.
  for (const word of before.slice(0, 4)) {
    if (betweenAuxiliaryAndParticiple.has(word)) continue;
    const readings = await analyzeFrenchForm(word.replace(/'$/u, ""));
    if (readings.some((reading) => reading.partOfSpeech === "verbe" && ["avoir", "être"].includes(reading.lemma)))
      first = (reading) => reading.features.includes("participe") && reading.features.includes("passé");
    break;
  }
  // « Prenez la deuxième rue »: a verb opening its clause with no subject is an imperative.
  if (!first && clauseStart) first = (reading) => reading.features.includes("impératif");
  if (!first || !verbs.some(first)) return ranked;
  const reordered = [...verbs.filter(first), ...verbs.filter((reading) => !first!(reading))];
  let next = 0;
  return ranked.map((reading) => (reading.partOfSpeech === "verbe" ? reordered[next++] : reading));
}

const personOf: Record<string, string> = { je: "1re personne", tu: "2e personne", il: "3e personne", elle: "3e personne", on: "3e personne", nous: "1re personne", vous: "2e personne", ils: "3e personne", elles: "3e personne" };
/** The person of the subject right before the form, clitics and « ne » between; a noun is 3rd. */
function subjectPerson(form: string, context: string) {
  const at = findWord(context, form);
  if (at < 0) return undefined;
  const before = context.slice(0, at).toLocaleLowerCase("fr").replace(/[’‘]/gu, "'").replace(/\bj'/gu, "je ");
  const pronoun = before.match(/(?:^|[^\p{L}])(je|tu|il|elle|on|nous|vous|ils|elles)(?:\s+(?:ne|me|te|se|le|la|les|lui|leur|y|en|nous|vous)|\s*[nmtsl]')*\s*$/u)?.[1];
  if (pronoun) return personOf[pronoun];
  // A word right before that isn't a clitic or « que »: take it as a noun subject.
  return /[\p{L}]\s*$/u.test(before) && !/(?:^|[^\p{L}])(?:que|qu'|ne|n'|se|s'|me|m'|te|t')\s*$/u.test(before) ? "3e personne" : undefined;
}
