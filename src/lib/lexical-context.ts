import { analyzeFrenchForm } from "./french-morphology";
import { likelyFrenchAnalyses } from "./french-likely-reading";
import { lexicalKey } from "./lexical-match";

export function lookupSurfaceForm(query: string) {
  return query.replace(
    /^(?:que\s+(?:(?:je|tu|il|elle|on|nous|vous|ils|elles)\s+|j['’])?|qu['’](?:il|elle|on|ils|elles)\s+)/iu,
    "",
  );
}

const determiners = new Set(
  "le la les l' un une des du ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs chaque plusieurs quelques aucun aucune certains certaines quel quels quelle quelles".split(
    " ",
  ),
);
const gerundClitics = new Set(
  "me m' te t' se s' le la les l' lui leur nous vous y en".split(" "),
);
const subjects = new Set("je j' tu il elle on nous vous ils elles".split(" "));
const verbModifiers = new Set(
  "ne n' me m' te t' se s' le la les l' lui leur nous vous y en souvent toujours déjà encore bien vraiment parfois".split(
    " ",
  ),
);

/** Select a category only when the local grammatical cues agree for the queried occurrences. */
export async function contextualPartOfSpeech(
  query: string,
  context: string,
): Promise<"nom" | "verbe" | "préposition" | undefined> {
  const form = lexicalKey(lookupSurfaceForm(query));
  if (!context || !/^[\p{L}\p{M}]+$/u.test(form)) return undefined;
  // Readings the sentence rules out (« plus » as plaire after « ne soit ») don't count.
  const analyses = await likelyFrenchAnalyses(form, await analyzeFrenchForm(form), context);
  const supported = new Set(analyses.map((entry) => entry.partOfSpeech));
  const contextKey = lexicalKey(context);
  const tokens = [...contextKey.matchAll(/[\p{L}\p{M}]+(?:')?/gu)];
  const choices: ("nom" | "verbe" | "préposition" | undefined)[] = [];
  for (let index = 0; index < tokens.length; index++) {
    if (tokens[index][0] !== form) continue;
    const before: string[] = [];
    for (
      let previous = index - 1;
      previous >= 0 && before.length < 6;
      previous--
    ) {
      const gap = contextKey.slice(
        tokens[previous].index! + tokens[previous][0].length,
        tokens[previous + 1].index,
      );
      if (/[^\s]/u.test(gap)) break;
      before.unshift(tokens[previous][0]);
    }
    let category: "nom" | "verbe" | "préposition" | undefined;
    // Compound tenses: an attested past participle follows avoir/être,
    // possibly separated by negation, clitics and adverbs. Use morphology
    // rather than a list of auxiliary spellings so all tenses work.
    if (
      analyses.some(
        (entry) =>
          entry.partOfSpeech === "verbe" &&
          entry.features.includes("participe") &&
          entry.features.includes("passé"),
      )
    ) {
      for (let previous = before.length - 1; previous >= 0; previous--) {
        const token = before[previous];
        const entries = await analyzeFrenchForm(token);
        if (
          entries.some(
            (entry) =>
              entry.partOfSpeech === "verbe" &&
              ["avoir", "être"].includes(entry.lemma),
          )
        ) {
          category = "verbe";
          break;
        }
        if (
          !verbModifiers.has(token) &&
          !["pas", "plus", "jamais", "guère", "point", "rien"].includes(
            token,
          ) &&
          !entries.some((entry) => entry.partOfSpeech === "adverbe")
        )
          break;
      }
    }
    // The gérondif: « en » + a participe présent, clitics between (« en courant », « en se levant »).
    if (
      !category &&
      analyses.some(
        (entry) =>
          entry.partOfSpeech === "verbe" &&
          entry.features.includes("participe") &&
          entry.features.includes("présent"),
      )
    ) {
      let previous = before.length - 1;
      while (previous > 0 && gerundClitics.has(before[previous])) previous--;
      if (before[previous] === "en") category = "verbe";
    }
    // Subject + optional negation, pronouns or common adverbs: “tu les dépenses”.
    for (let start = before.length - 1; !category && start >= 0; start--) {
      if (
        subjects.has(before[start]) &&
        before.slice(start + 1).every((token) => verbModifiers.has(token))
      ) {
        category = "verbe";
        break;
      }
    }
    // Determiner + optional attested adjectives: “des dépenses”, “de grandes dépenses”.
    if (!category) {
      for (
        let distance = 1;
        distance <= Math.min(3, before.length);
        distance++
      ) {
        const determiner = before[before.length - distance];
        if (
          !determiners.has(determiner) &&
          !(distance > 1 && determiner === "de")
        )
          continue;
        const modifiers = before.slice(before.length - distance + 1);
        if (
          (await Promise.all(modifiers.map(analyzeFrenchForm))).every(
            (entries) =>
              entries.some((entry) => entry.partOfSpeech === "adjectif"),
          )
        ) {
          category = "nom";
          break;
        }
      }
    }
    // Keep homographs such as « vers » in their prepositional sense when the
    // sentence supplies an object, instead of selecting a noun analysis first.
    if (!category && supported.has("préposition")) {
      const after = tokens[index + 1]?.[0];
      const afterNext = tokens[index + 2]?.[0];
      const pronounObjects = new Set(
        "moi toi lui elle eux elles nous vous soi qui quoi lequel laquelle lesquels lesquelles ceci cela ça".split(
          " ",
        ),
      );
      const numberWords = new Set(
        "un une deux trois quatre cinq six sept huit neuf dix onze douze midi minuit".split(
          " ",
        ),
      );
      const objectAfterDeterminer =
        !!after &&
        determiners.has(after) &&
        !!afterNext &&
        (await analyzeFrenchForm(afterNext)).some(
          (entry) => entry.partOfSpeech === "nom",
        );
      const directObject =
        !!after &&
        (pronounObjects.has(after) ||
          numberWords.has(after) ||
          /^\d/u.test(after) ||
          (await analyzeFrenchForm(after)).some(
            (entry) =>
              entry.partOfSpeech === "nom" || entry.partOfSpeech === "adverbe",
          ));
      if (objectAfterDeterminer || directObject) category = "préposition";
    }
    choices.push(category && supported.has(category) ? category : undefined);
  }
  return choices.length &&
    choices[0] &&
    choices.every((choice) => choice === choices[0])
    ? choices[0]
    : undefined;
}
