import { analyzeFrenchForm } from "./french-morphology";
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
): Promise<"nom" | "verbe" | undefined> {
  const form = lexicalKey(lookupSurfaceForm(query));
  if (!context || !/^[\p{L}\p{M}]+$/u.test(form)) return undefined;
  const analyses = await analyzeFrenchForm(form);
  const supported = new Set(analyses.map((entry) => entry.partOfSpeech));
  const tokens = [...lexicalKey(context).matchAll(/[\p{L}\p{M}]+(?:')?/gu)];
  const choices: ("nom" | "verbe" | undefined)[] = [];
  for (let index = 0; index < tokens.length; index++) {
    if (tokens[index][0] !== form) continue;
    const before: string[] = [];
    for (
      let previous = index - 1;
      previous >= 0 && before.length < 6;
      previous--
    ) {
      const gap = lexicalKey(context).slice(
        tokens[previous].index! + tokens[previous][0].length,
        tokens[previous + 1].index,
      );
      if (/[^\s]/u.test(gap)) break;
      before.unshift(tokens[previous][0]);
    }
    let category: "nom" | "verbe" | undefined;
    // Subject + optional negation, pronouns or common adverbs: “tu les dépenses”.
    for (let start = before.length - 1; start >= 0; start--) {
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
    choices.push(category && supported.has(category) ? category : undefined);
  }
  return choices.length &&
    choices[0] &&
    choices.every((choice) => choice === choices[0])
    ? choices[0]
    : undefined;
}
