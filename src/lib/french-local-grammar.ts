// Local grammar knowledge for word hover (H.1, 10 Nov 2026): the part of speech of function
// words in their sentence, and the kind of every fixed expression. Written by hand for this app
// from ordinary French grammar; no dictionary data was copied. Content words' meanings still
// come from the learner's own cards and « Vérifier le sens »: this file only says what a little
// word is doing in its sentence, and gives the short gloss a learner needs for it.
//
// To extend: add a phrase to EXPRESSIONS (with its kind and gloss), or a word to the rules in
// functionWordInContext. tests/h1-local-grammar.test.ts covers every rule.

export type Gloss = { canonical: string; label: string; english: string };

/** The words around the hovered one in its sentence, lower-cased, nearest first. */
export type Around = { before: string[]; after: string; afterIsEnd: boolean; next: string[]; afterToken: string };

const wordPattern = /[\p{L}\p{M}\p{N}]+(?:['’](?=[\p{L}])|['’](?![\p{L}]))?/gu;
/** Split the text before and after the hovered word into nearby words. */
export function aroundOf(before: string, after: string): Around {
  const clean = (text: string) => text.toLocaleLowerCase("fr").replace(/[’‘]/gu, "'");
  const words = (text: string) => clean(text).match(wordPattern) ?? [];
  const afterText = clean(after);
  return {
    before: words(before).reverse(),
    after: words(afterText)[0] ?? "",
    next: words(afterText).slice(0, 3),
    afterIsEnd: /^\s*(?:[.,;:!?»)…]|$)/u.test(afterText),
    // The next word with its hyphens: « as-tu », « a-t-il ».
    afterToken: afterText.match(/^\s*([\p{L}\p{M}'-]+)/u)?.[1] ?? "",
  };
}

const subjects = new Set(["je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles"]);
const articles = new Set(["le", "la", "les", "l'", "un", "une", "des", "du", "au", "aux"]);
const determiners = new Set([...articles, "ce", "cet", "cette", "ces", "mon", "ma", "mes", "ton", "ta", "tes", "son", "sa", "ses", "notre", "nos", "votre", "vos", "leur", "leurs", "quel", "quelle", "quels", "quelles", "chaque", "plusieurs", "quelques", "aucun", "aucune", "tout", "toute", "tous", "toutes"]);
const negations = new Set(["pas", "plus", "jamais", "guère", "point"]);
/** Adjectives that come before the noun: « de beaux yeux », « un bon début ». */
export const PRENOMINAL_ADJECTIVES = new Set(
  "beau bel belle beaux belles bon bonne bons bonnes grand grande grands grandes petit petite petits petites jeune jeunes vieux vieil vieille vieilles nouveau nouvel nouvelle nouveaux nouvelles mauvais mauvaise mauvaises joli jolie jolis jolies gros grosse grosses long longue longs longues haut haute hauts hautes dernier dernière derniers dernières premier première premiers premières même mêmes seul seule seuls seules autre autres meilleur meilleure meilleurs meilleures prochain prochaine prochains prochaines ancien ancienne anciens anciennes vrai vraie vrais vraies cher chère chers chères".split(" "),
);
/** Verbs built with « de », after which « du, des, de la » are « de » + article: « il revient du travail ». */
const takesDe = /^(?:vien|vienn|venu|venir|revien|revienn|revenu|revenir|sor[st]?|sortent|sortir|sorti|par[st]|partent|partir|parti|parl|souvien|occup|profit|dépend|rêv|discut|chang|manqu|approch|éloign|méfi|moqu)/u;

const gloss = (canonical: string, label: string, english: string): Gloss => ({ canonical, label, english });

/** The words around the first whole-word occurrence of `word` in `context`; undefined when it isn't there. */
export function aroundInContext(context: string, word: string): Around | undefined {
  const lower = context.toLocaleLowerCase("fr").replace(/[’‘]/gu, "'");
  const needle = word.toLocaleLowerCase("fr");
  let at = -1;
  for (let from = lower.indexOf(needle); from >= 0; from = lower.indexOf(needle, from + 1)) {
    const before = lower[from - 1];
    const after = lower[from + needle.length];
    const letter = /[\p{L}\p{M}\p{N}]/u;
    if ((!before || !letter.test(before) || before === "'") && (needle.endsWith("'") || !after || !letter.test(after))) {
      at = from;
      break;
    }
  }
  return at < 0 ? undefined : aroundOf(context.slice(0, at), context.slice(at + word.length));
}

/**
 * The part of speech of a function word where the sentence settles it, with a short gloss.
 * Undefined where it doesn't, so the caller falls back to its general entry.
 */
export function functionWordInContext(word: string, around: Around): Gloss | undefined {
  const [previous = "", earlier = ""] = around.before;
  const after = around.after;
  // An object pronoun follows a subject, « ne » or another object pronoun: « je le vois », « il ne les a pas ».
  const pronounTrigger = new Set([...subjects, "ne", "n'", "me", "m'", "te", "t'", "se", "s'", "nous", "vous"]);
  const afterSubjectOrClitic = pronounTrigger.has(previous);
  const verbAfterHyphen = /^[\p{L}]+-(?:t-)?(?:il|elle|on|ils|elles|tu|vous|nous|je)$/u.test(around.afterToken);
  switch (word) {
    case "le":
    case "la":
    case "les":
    case "l'": {
      const english = { le: "him / it", la: "her / it", les: "them", "l'": "him / her / it" }[word];
      if (afterSubjectOrClitic || verbAfterHyphen)
        return gloss(word, "pronom personnel complément d'objet direct", english);
      const gender = { le: "masculin singulier", la: "féminin singulier", les: "pluriel", "l'": "élidé devant une voyelle" }[word];
      return gloss(word, `article défini · ${gender}`, "the");
    }
    case "leur":
      return pronounTrigger.has(previous)
        ? gloss("leur", "pronom personnel complément indirect", "(to) them")
        : gloss("leur", "déterminant possessif · nom singulier", "their");
    case "ce":
      if (/^(?:que|qu'|qui|dont|est|sont|sera|serait|seront|fut|était|étaient|soit|sont|doit|peut|semble)$/u.test(after))
        return gloss("ce", "pronom démonstratif neutre", "it / that / what (ce que, ce qui)");
      return gloss("ce", "déterminant démonstratif · masculin singulier", "this / that");
    case "un":
    case "une":
      if (around.afterIsEnd || previous === "l'" || after === "sur" || after === "des" || after === "d'entre")
        return gloss(word, "nombre ou pronom indéfini", "one");
      return gloss(word, `article indéfini · ${word === "un" ? "masculin" : "féminin"} singulier`, "a / an");
    case "des":
      if (articles.has(earlier) || determiners.has(earlier) || takesDe.test(previous))
        return gloss("des", "article contracté · de + les", "of the / from the");
      return gloss("des", "article indéfini pluriel", "some (often not translated)");
    case "du":
      if (articles.has(earlier) || determiners.has(earlier) || takesDe.test(previous))
        return gloss("du", "article contracté · de + le", "of the / from the");
      return gloss("du", "article partitif · masculin", "some (an amount of)");
    case "de":
    case "d'":
      if (negations.has(previous))
        return gloss("de", "article indéfini · de après une négation", "any / no (after a negative)");
      if (PRENOMINAL_ADJECTIVES.has(after))
        return gloss("de", "article indéfini pluriel · de devant un adjectif", "some");
      if ((after === "la" || after === "l'") && !articles.has(earlier) && !determiners.has(earlier) && !takesDe.test(previous))
        return gloss("de", "article partitif · de la, de l'", "some (an amount of)");
      return gloss("de", "préposition", "of / from; links nouns and verb complements");
    case "en":
      if (subjects.has(previous) || previous === "ne" || previous === "n'" || previous === "y" || /^(?:m|t|s|l)'$/u.test(previous))
        return gloss("en", "pronom adverbial", "some / of it / of them; from there");
      if (/ant$/u.test(after) && after.length > 4)
        return gloss("en", "préposition · introduit le gérondif (en + participe présent)", "while / by (+ -ing)");
      return gloss("en", "préposition", "in / to / by / made of");
    case "si":
      if (subjects.has(after) || articles.has(after) || determiners.has(after) || /^(?:c'|ça|cela|tout|rien|personne|quelqu'un)$/u.test(after))
        return gloss("si", "conjonction de subordination · condition ou opposition", "if / whereas");
      return undefined;
    case "personne":
      if (/^n(?:e|')$/u.test(after) || around.before.slice(0, 3).some((entry) => entry === "ne" || entry === "n'"))
        return gloss("personne", "pronom indéfini · avec ne", "nobody / no one");
      return undefined;
    case "bien":
      if (articles.has(previous) || determiners.has(previous)) return undefined;
      return gloss("bien", "adverbe", "well; really, clearly (bien + verbe)");
    case "tout":
    case "toute":
    case "tous":
    case "toutes":
      if (determiners.has(after) || articles.has(after))
        return gloss(word, "déterminant indéfini", "all (the) / the whole");
      if (around.afterIsEnd || /^(?:est|était|sera|va|a|semble|reste|ce|ça|cela)$/u.test(after) || subjects.has(previous))
        return gloss(word, "pronom indéfini", "everything / all");
      return word === "tout" ? gloss("tout", "adverbe d'intensité (tout petit)", "quite / very / completely") : undefined;
    case "même":
    case "mêmes":
      if (articles.has(previous)) return gloss(word, "adjectif indéfini", "same");
      return gloss(word, "adverbe", "even");
    case "est":
      if (previous === "l'" && /^(?:de|d'|à|vers|dans)$/u.test(earlier)) return gloss("est", "nom masculin · point cardinal", "the east");
      return undefined;
    case "devant":
    case "derrière":
      if (around.afterIsEnd) return gloss(word, "adverbe", word === "devant" ? "in front, ahead" : "behind");
      return gloss(word, "préposition", word === "devant" ? "in front of" : "behind");
    case "puisque":
      return gloss("puisque", "conjonction de subordination · cause", "since / as");
    case "lorsque":
      return gloss("lorsque", "conjonction de subordination · temps", "when");
    case "quand":
      return gloss("quand", "conjonction ou adverbe interrogatif", "when");
    case "jusque":
    case "jusqu'":
      return gloss("jusque", "préposition · limite (jusqu'à, jusqu'en)", "until / as far as / up to");
    case "dès":
      return gloss("dès", "préposition · point de départ", "from / as early as (dès demain: from tomorrow)");
    default:
      return EMPHATIC_PRONOUNS[word] ? gloss(word, "pronom personnel renforcé", EMPHATIC_PRONOUNS[word]) : undefined;
  }
}

const EMPHATIC_PRONOUNS: Record<string, string> = {
  "moi-même": "myself", "toi-même": "yourself", "lui-même": "himself / itself", "elle-même": "herself / itself",
  "soi-même": "oneself", "nous-mêmes": "ourselves", "vous-même": "yourself", "vous-mêmes": "yourselves",
  "eux-mêmes": "themselves", "elles-mêmes": "themselves",
};

export type ExpressionKind = "locution verbale" | "locution prépositive" | "locution conjonctive" | "locution adverbiale" | "locution nominale";
/**
 * Fixed expressions added for H.1 part 4, kept whole on hover, each with its kind and a gloss
 * (English · short French note). Merged into the tokenizer's list and glosses.
 */
export const EXPRESSIONS: Record<string, [ExpressionKind, string]> = {
  "près de": ["locution prépositive", "near · proximité"],
  "loin de": ["locution prépositive", "far from · éloignement"],
  "afin de": ["locution prépositive", "in order to · but"],
  "à côté de": ["locution prépositive", "next to · proximité"],
  "en face de": ["locution prépositive", "opposite · position"],
  "au-dessus de": ["locution prépositive", "above · position"],
  "au-dessous de": ["locution prépositive", "below · position"],
  "autour de": ["locution prépositive", "around · position"],
  "auprès de": ["locution prépositive", "with / near · relation ou proximité"],
  "le long de": ["locution prépositive", "along · position"],
  "à partir de": ["locution prépositive", "from · point de départ"],
  "au cours de": ["locution prépositive", "during · durée"],
  "au sein de": ["locution prépositive", "within · appartenance"],
  "au milieu de": ["locution prépositive", "in the middle of · position"],
  "en raison de": ["locution prépositive", "because of · cause (registre soutenu)"],
  "à l'égard de": ["locution prépositive", "towards / regarding · relation"],
  "vis-à-vis de": ["locution prépositive", "towards / regarding · relation"],
  "eu égard à": ["locution prépositive", "in view of · considération"],
  "face à": ["locution prépositive", "faced with · confrontation"],
  "lors de": ["locution prépositive", "during / at the time of · moment"],
  "à travers": ["locution prépositive", "through / across · passage"],
  "depuis que": ["locution conjonctive", "since (the time when) · temps"],
  "pour que": ["locution conjonctive", "so that · but, suivi du subjonctif"],
  "parce que": ["locution conjonctive", "because · cause"],
  "alors que": ["locution conjonctive", "while / whereas · temps ou opposition"],
  "afin que": ["locution conjonctive", "so that · but, suivi du subjonctif"],
  "avant que": ["locution conjonctive", "before · suivi du subjonctif"],
  "après que": ["locution conjonctive", "after · temps"],
  "dès que": ["locution conjonctive", "as soon as · temps"],
  "tandis que": ["locution conjonctive", "while / whereas · temps ou opposition"],
  "pendant que": ["locution conjonctive", "while · simultanéité"],
  "sans que": ["locution conjonctive", "without · suivi du subjonctif"],
  "à condition que": ["locution conjonctive", "provided that · condition, suivi du subjonctif"],
  "de sorte que": ["locution conjonctive", "so that · conséquence ou but"],
  "d'autant plus que": ["locution conjonctive", "all the more so as · cause renforcée"],
  "même si": ["locution conjonctive", "even if · concession"],
  "comme si": ["locution conjonctive", "as if · comparaison hypothétique"],
  "d'abord": ["locution adverbiale", "first, first of all · ordre"],
  "tout d'abord": ["locution adverbiale", "first of all · ordre"],
  "à peine": ["locution adverbiale", "hardly, barely · quantité ou temps"],
  "tout à coup": ["locution adverbiale", "suddenly · action soudaine"],
  "peu à peu": ["locution adverbiale", "little by little, gradually · progression lente"],
  "en effet": ["locution adverbiale", "indeed · confirme ou explique ce qui précède"],
  "en fait": ["locution adverbiale", "actually / in fact · précise ou corrige une idée"],
  "en tout cas": ["locution adverbiale", "in any case · quoi qu'il en soit"],
  "de plus en plus": ["locution adverbiale", "more and more · progression"],
  "de moins en moins": ["locution adverbiale", "less and less · diminution"],
  "à nouveau": ["locution adverbiale", "again · encore une fois"],
  "de nouveau": ["locution adverbiale", "again · encore une fois"],
  "tout de même": ["locution adverbiale", "all the same, still · concession"],
  "à la fois": ["locution adverbiale", "at the same time · deux éléments sont vrais ensemble"],
  "par contre": ["locution adverbiale", "on the other hand · opposition (courant)"],
  "en revanche": ["locution adverbiale", "on the other hand · introduit une opposition"],
  "par ailleurs": ["locution adverbiale", "besides, moreover · ajoute un élément"],
  "en outre": ["locution adverbiale", "moreover · ajoute un élément"],
  "sans doute": ["locution adverbiale", "probably · forte probabilité, pas une certitude"],
  "bien sûr": ["locution adverbiale", "of course · confirme une évidence"],
  "quand même": ["locution adverbiale", "all the same / still / really · nuance une affirmation ou marque la surprise"],
  "en train de": ["locution verbale", "in the middle of (doing) · action en cours"],
  "il y a": ["locution verbale", "there is / there are; ago (before a length of time) · présente ce qui existe, ou situe dans le passé"],
  "avoir lieu": ["locution verbale", "to take place · signifie qu'un événement se déroule"],
  "faute de quoi": ["locution adverbiale", "otherwise, failing which · annonce la conséquence si la condition n'est pas remplie"],
  "loin du compte": ["locution adverbiale", "far short of the mark · le résultat n'est pas suffisant"],
  "c'est-à-dire": ["locution conjonctive", "that is, in other words · introduit une précision"],
  "d'ailleurs": ["locution adverbiale", "besides, incidentally · ajoute une remarque"],
};

/** The kind of a fixed expression: listed, or read from its shape. */
export function expressionKind(phrase: string): ExpressionKind | undefined {
  const key = phrase.toLocaleLowerCase("fr").replace(/[’‘]/gu, "'").trim().replace(/qu'$/u, "que");
  if (EXPRESSIONS[key]) return EXPRESSIONS[key][0];
  if (!/[\s-]/u.test(key)) return undefined;
  if (/^(?:avoir|être|faire|se |s'|prendre|tenir|mettre|rendre)\b/u.test(key)) return "locution verbale";
  if (/(?:^| )(?:que|qu')$/u.test(key)) return "locution conjonctive";
  if (/ (?:de|d'|à|du|des|au|aux)$/u.test(key) || /^(?:grâce|quant|face|jusqu'|faute) /u.test(key)) return "locution prépositive";
  if (/^(?:point|cadre|coût) /u.test(key)) return "locution nominale";
  return "locution adverbiale";
}

/**
 * « Lula », « RN », « l'Élysée »: a capitalised word that isn't the first of its sentence, or
 * an acronym, is a proper noun when nothing else says what it is.
 */
export function properNounLabel(token: string, atSentenceStart: boolean) {
  const word = token.replace(/^[ldLD]['’]/u, "");
  if (/^[\p{Lu}]{2,}$/u.test(word)) return "nom propre · sigle";
  if (!atSentenceStart && /^[\p{Lu}]/u.test(word)) return "nom propre";
  return undefined;
}
