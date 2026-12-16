// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { COMMON_FRENCH_CONNECTORS } from "./connectors";
import { EXPRESSIONS } from "./french-local-grammar";

/** Remove presentation copied from a lesson without removing meaningful accents. */
export function cleanLexicalText(text: string) {
  return text
    .normalize("NFC")
    .replace(/&(?:nbsp|#160|#x0*a0|#32|#x0*20);/gi, " ")
    .replace(/&(?:apos|#39|#x0*27);/gi, "'")
    .replace(/\*\*|__/g, "")
    .replace(/^`+|`+$/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export const commonFrenchExpressions = [
  ...COMMON_FRENCH_CONNECTORS.map((item) => item.connector),
  "tout à fait",
  "avoir besoin de",
  "avoir beau",
  "prendre en compte",
  "avoir envie de",
  "avoir hâte de",
  "avoir peur de",
  "avoir raison",
  "avoir tort",
  "avoir l'air",
  "avoir lieu",
  "être en train de",
  "faire attention à",
  "faire partie de",
  "faire face à",
  "faire appel à",
  "se rendre compte de",
  "se rendre compte que",
  "prendre soin de",
  "tenir compte de",
  "mettre en place",
  "mettre fin à",
  "se servir de",
  "se passer de",
  "au fur et à mesure",
  "tout à l'heure",
  "tout de suite",
  "en ce moment",
  "de temps en temps",
  "en fin de compte",
  "à la fois",
  "au lieu de",
  "à la place de",
  "à la suite de",
  "en cas de",
  "à l'aide de",
  "à propos de",
  "d'accord",
  "pas du tout",
  "en général",
  "en fait",
  "par exemple",
  "tel que",
  "telle que",
  "tels que",
  "telles que",
  "quant à",
  "point de vue",
  "cadre de vie",
  "coût de la vie",
  "accès à",
  "besoin de",
  "envie de",
  "en faveur de",
  "par rapport à",
  "grâce à",
  "à cause de",
  "par suite de",
  "par suite",
  // Added for H.1: everyday expressions a word-by-word lookup gets wrong.
  "en train de",
  "quand même",
  "peu à peu",
  "faute de quoi",
  "faute de",
  "loin du compte",
  "bien sûr",
  "il y a",
  "au moins",
  "en effet",
  "à peu près",
  "de plus en plus",
  "en tout cas",
  "tout à coup",
  "en revanche",
  "par ailleurs",
  "sans doute",
  "à nouveau",
  "de nouveau",
  // H.1 part 4: locutions with their kind, in french-local-grammar.ts.
  ...Object.keys(EXPRESSIONS),
].filter((text, index, all) => /\s/.test(text) && all.indexOf(text) === index);

/** Short, stable glosses make the hover useful before a learner saves a phrase. */
export const commonFrenchExpressionGlosses: Record<string, string> = {
  ...Object.fromEntries(Object.entries(EXPRESSIONS).map(([phrase, [, gloss]]) => [phrase, gloss])),
  "avoir beau": "to do something in vain / even though · avoir beau + infinitif exprime un effort sans résultat ou une concession",
  "avoir besoin de": "to need · exprime un besoin nécessaire",
  "avoir envie de": "to feel like · exprime un souhait",
  "avoir hâte de":
    "to look forward to · attendre quelque chose avec impatience",
  "avoir peur de": "to be afraid of · exprime une crainte",
  "avoir raison": "to be right · indique qu'une personne a le bon avis",
  "avoir tort": "to be wrong · indique qu'une personne se trompe",
  "avoir l'air": "to seem · décrit une impression",
  "avoir lieu": "to take place · signifie qu'un événement se déroule",
  "être en train de": "to be in the middle of · action en cours",
  "faire attention à":
    "to pay attention to · invite à être prudent ou attentif",
  "faire partie de": "to be part of · indique l'appartenance à un groupe",
  "faire face à": "to face · affronter une difficulté",
  "faire appel à": "to call on · demander l'aide ou les services de quelqu'un",
  "se rendre compte de": "to realize · comprendre un fait",
  "se rendre compte que": "to realize that · introduit une prise de conscience",
  "prendre soin de":
    "to take care of · veiller au bien-être de quelqu'un ou quelque chose",
  "tenir compte de":
    "to take into account · considérer un élément avant de décider",
  "mettre en place": "to set up · organiser ou instaurer quelque chose",
  "mettre fin à": "to put an end to · arrêter une situation",
  "se servir de": "to use · employer quelque chose comme moyen",
  "se passer de": "to do without · continuer sans quelque chose",
  "au fur et à mesure": "gradually · progression qui se fait étape par étape",
  "tout à l'heure": "earlier / later · le moment exact dépend du contexte",
  "tout de suite": "right away · sans attendre",
  "en ce moment": "at the moment · période actuelle",
  "de temps en temps": "from time to time · occasionnellement",
  "en fin de compte": "in the end · conclusion après réflexion ou événements",
  "à la fois": "at the same time · deux éléments sont vrais ensemble",
  "au lieu de": "instead of · présente une alternative",
  "à la place de": "in place of · remplace une personne ou une chose",
  "à la suite de": "following · indique ce qui vient après un événement",
  "en cas de": "in case of · présente une situation possible",
  "à l'aide de": "using / with the help of · indique un moyen",
  "à propos de": "about · introduit le sujet dont on parle",
  "pas du tout": "not at all · négation renforcée",
  "en général": "generally · décrit ce qui est habituel",
  "en fait": "actually / in fact · précise ou corrige une idée",
  "par exemple": "for example · introduit un cas concret",
  "tel que": "such as / as · introduit un exemple ou une comparaison ; tel s’accorde avec le nom",
  "telle que": "such as / as · forme féminine singulière de tel que",
  "tels que": "such as / as · forme masculine plurielle de tel que",
  "telles que": "such as / as · forme féminine plurielle de tel que",
  "quant à": "as for · annonce le sujet suivant",
  "point de vue": "point of view · manière de considérer un sujet",
  "cadre de vie":
    "living environment · conditions et lieux de la vie quotidienne",
  "coût de la vie": "cost of living · dépenses nécessaires au quotidien",
  "par rapport à":
    "compared with / about · comparaison ou relation selon la phrase",
  "grâce à": "thanks to · cause favorable",
  "à cause de": "because of · cause souvent négative ou neutre",
  "par suite": "consequently · introduit le résultat de ce qui précède",
  "par suite de": "as a result of · introduit la cause d'un résultat",
  "en train de": "in the middle of (doing) · action en cours : « était en train de disparaître », was disappearing",
  "quand même": "all the same / still / really · nuance une affirmation ou marque la surprise",
  "peu à peu": "little by little, gradually · progression lente",
  "faute de quoi": "otherwise, failing which · annonce la conséquence si la condition n’est pas remplie",
  "faute de": "for lack of · indique ce qui manque",
  "loin du compte": "far short of the mark · le résultat n’est pas suffisant",
  "bien sûr": "of course · confirme une évidence",
  "il y a": "there is / there are; ago (before a length of time)",
  "au moins": "at least · indique un minimum",
  "en effet": "indeed · confirme ou explique ce qui précède",
  "à peu près": "about, roughly · indique une approximation",
  "de plus en plus": "more and more · progression",
  "en tout cas": "in any case · quoi qu’il en soit",
  "tout à coup": "suddenly · action soudaine",
  "en revanche": "on the other hand · introduit une opposition",
  "par ailleurs": "besides, moreover · ajoute un élément",
  "sans doute": "probably · forte probabilité, pas une certitude",
  "à nouveau": "again · encore une fois",
  "de nouveau": "again · encore une fois",
  "c'est-à-dire": "that is, in other words · introduit une précision",
  "d'ailleurs": "besides, incidentally · ajoute une remarque",
};

/** The gloss of an expression as hovered: « parce qu' » is « parce que ». */
export function expressionGloss(phrase: string) {
  const key = cleanLexicalText(phrase).toLocaleLowerCase("fr");
  return commonFrenchExpressionGlosses[key] ?? commonFrenchExpressionGlosses[key.replace(/qu'$/u, "que")];
}

export function tokenizeExpressionText(
  text: string,
  expressions: string[] = commonFrenchExpressions,
): string[] {
  return createExpressionTokenizer(expressions)(text);
}

export function isFrenchLookupToken(text: string) {
  // « parce qu' »: an expression may end on its elided « que ».
  return /^[\p{L}\p{M}]+(?:(?:[-'’‘]|\s+)[\p{L}\p{M}]+)*(?:\s+qu['’‘])?$/iu.test(text.trim());
}

const adverbBienAfter =
  /^(?:vois|voit|voient|voyons|voyez|voyait|voyaient|vu|sais|sait|savons|savez|savent|savait|savaient|su|sens|sent|sentons|sentez|sentent|sentait|senti|comprends|comprend|comprenons|comprenez|comprennent|comprenait|compris|dis|dit|disons|dites|disent|disait|pense|penses|pensons|pensez|pensent|pensait|pensé|crois|croit|croyons|croyez|croient|croyait|cru|rappelle|rappelles|rappelons|rappelez|rappellent|remarque|remarques|remarquons|remarquez|remarquent|constate|constates|constatons|constatez|constatent|montre|montrent|montrait)$/iu;
/**
 * The tokenizers already built, by their list of expressions. Speed pass (11 Nov): every
 * interactive text built its own from the same few hundred expressions, a large pattern each
 * time; a list of 391 activities built 782 of them. A tokenizer is pure, so texts with the same
 * expressions share one. The few most recent lists are kept.
 */
const tokenizers = new Map<string, (text: string) => string[]>();
const KEPT_TOKENIZERS = 24;
export function createExpressionTokenizer(
  expressions: string[] = commonFrenchExpressions,
) {
  const key = expressions.join("");
  const known = tokenizers.get(key);
  if (known) return known;
  const tokenizer = buildExpressionTokenizer(expressions);
  if (tokenizers.size >= KEPT_TOKENIZERS) tokenizers.delete(tokenizers.keys().next().value!);
  tokenizers.set(key, tokenizer);
  return tokenizer;
}
function buildExpressionTokenizer(expressions: string[]) {
  const phrases = [
    ...new Set(
      expressions
        .map(cleanLexicalText)
        .filter((value) => /\s/.test(value))
        // « parce qu'il », « depuis qu'elle »: the elided « que » belongs to the expression.
        .flatMap((value) =>
          / que$/u.test(value) ? [value, value.replace(/que$/u, "qu'")] : [value],
        ),
    ),
  ].sort((a, b) => b.length - a.length);
  const patterns = phrases.map(
    (phrase) =>
      phrase
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(/'/g, "['’‘]")
        .replace(/ /g, "\\s+")
        .replace(/[À-ſ]/g, (character) =>
          character.normalize("NFD") === character
            ? character
            : `(?:${character}|${character.normalize("NFD")})`,
        ) +
      // A phrase ending on an apostrophe is followed by a letter: « qu'il ».
      (phrase.endsWith("'") ? "" : "(?![\\p{L}\\p{M}\\p{N}])"),
  );
  const expression = patterns.length
    ? `(?<![\\p{L}\\p{M}\\p{N}])(?:${patterns.join("|")})|`
    : "";
  const pattern = new RegExp(
    `${expression}[\\p{L}\\p{M}\\p{N}]+(?:[-'’][\\p{L}\\p{M}\\p{N}]+)*|[^\\p{L}\\p{M}\\p{N}'’-]+|.`,
    "giu",
  );
  return (text: string): string[] => {
    pattern.lastIndex = 0;
    const tokens = text.match(pattern) || [];
    // « On voit bien que… », « il sait bien que… »: bien is the adverb there, not « bien que ».
    return tokens.flatMap((token, index) => {
      const pair = token.match(/^(bien)(\s+)(que)$/iu);
      if (!pair) return [token];
      const previous = index >= 2 && /^\s+$/u.test(tokens[index - 1]) ? tokens[index - 2] : "";
      return adverbBienAfter.test(previous) ? [pair[1], pair[2], pair[3]] : [token];
    });
  };
}
