// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { analyzeFrenchForm } from "./french-morphology";
import { likelyFrenchAnalyses } from "./french-likely-reading";
import { PRENOMINAL_ADJECTIVES } from "./french-local-grammar";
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
const copulas = new Set(
  "suis es est sommes êtes sont étais était étions étiez étaient serai seras sera serons serez seront serais serait seraient sois soit soyons soyez soient fus fut furent reste restes restent restait restaient resté restée restés restées rester devient deviennent devenait devenu devenue devenus devenues semble semblent semblait semblaient paraît paraissent paraissait".split(" "),
);
const copulaAdverbs = new Set("très si trop plus moins assez bien vraiment toujours déjà pas encore aussi tout tellement particulièrement plutôt".split(" "));
/** Verbs whose compound past takes être: « est parti » is a verb, not an adjective. */
const etreVerbs = new Set(
  "aller arriver descendre devenir entrer monter mourir naître partir passer rester retourner sortir tomber venir revenir rentrer repartir redescendre remonter ressortir intervenir parvenir survenir décéder apparaître".split(" "),
);
const gerundClitics = new Set(
  "me m' te t' se s' le la les l' lui leur nous vous y".split(" "),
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
): Promise<"nom" | "verbe" | "préposition" | "adjectif" | undefined> {
  const form = lexicalKey(lookupSurfaceForm(query));
  if (!context || !/^[\p{L}\p{M}]+$/u.test(form)) return undefined;
  // Readings the sentence rules out (« plus » as plaire after « ne soit ») don't count.
  const analyses = await likelyFrenchAnalyses(form, await analyzeFrenchForm(form), context);
  const supported = new Set(analyses.map((entry) => entry.partOfSpeech));
  const contextKey = lexicalKey(context);
  const tokens = [...contextKey.matchAll(/[\p{L}\p{M}]+(?:')?/gu)];
  const choices: ("nom" | "verbe" | "préposition" | "adjectif" | undefined)[] = [];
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
    let category: "nom" | "verbe" | "préposition" | "adjectif" | undefined;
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
    const next = tokens[index + 1];
    const nextWord =
      next &&
      !/[^\s]/u.test(
        contextKey.slice(tokens[index].index! + tokens[index][0].length, next.index),
      )
        ? next[0]
        : undefined;
    // After être, rester, devenir, sembler, paraître (adverbs between): an adjective, as in
    // « est resté ferme », « est très heureuse ». Not after « été » (« a été signé » is a
    // passive), not in a pronominal past (« s'est réveillé »), not for a verb whose past
    // takes être (« est parti »).
    if (!category && supported.has("adjectif")) {
      let previous = before.length - 1;
      while (previous >= 0 && copulaAdverbs.has(before[previous])) previous--;
      const reflexive = previous > 0 && /^(?:se|s'|me|m'|te|t'|nous|vous)$/u.test(before[previous - 1]);
      const etreVerb = analyses.some(
        (entry) => entry.partOfSpeech === "verbe" && etreVerbs.has(entry.lemma),
      );
      if (previous >= 0 && copulas.has(before[previous]) && !reflexive && !etreVerb)
        category = "adjectif";
    }
    // Determiner, a prenominal adjective, a noun: « la dernière attaque », « un bon début ».
    if (
      !category &&
      supported.has("adjectif") &&
      PRENOMINAL_ADJECTIVES.has(form) &&
      determiners.has(before.at(-1) ?? "") &&
      nextWord &&
      (await analyzeFrenchForm(nextWord)).some((entry) => entry.partOfSpeech === "nom")
    )
      category = "adjectif";
    // A noun and its participle: « les policiers engagés », « décision prise ».
    if (
      !category &&
      supported.has("adjectif") &&
      analyses.some((entry) => entry.features.includes("participe") && entry.features.includes("passé")) &&
      before.length &&
      // « un rendu précis »: the lexicon lists « un » as a noun too; a determiner isn't one here.
      !determiners.has(before.at(-1)!)
    ) {
      const readings = await analyzeFrenchForm(before.at(-1)!);
      if (readings.length && readings.every((entry) => entry.partOfSpeech === "nom"))
        category = "adjectif";
    }
    // A verb followed by an infinitive: « Trump compte téléphoner ».
    if (!category && supported.has("verbe") && nextWord) {
      const readings = await analyzeFrenchForm(nextWord);
      if (
        readings.length &&
        readings.every(
          (entry) => entry.partOfSpeech === "verbe" && entry.features.includes("infinitif"),
        )
      )
        category = "verbe";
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
