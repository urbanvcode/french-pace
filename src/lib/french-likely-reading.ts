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
  return rankFrenchAnalyses(kept.length ? kept : analyses);
}
