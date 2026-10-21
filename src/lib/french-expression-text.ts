import { COMMON_FRENCH_CONNECTORS } from "./connectors";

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
].filter((text) => /\s/.test(text));

/** Short, stable glosses make the hover useful before a learner saves a phrase. */
export const commonFrenchExpressionGlosses: Record<string, string> = {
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
};

export function tokenizeExpressionText(
  text: string,
  expressions: string[] = commonFrenchExpressions,
): string[] {
  return createExpressionTokenizer(expressions)(text);
}

export function isFrenchLookupToken(text: string) {
  return /^[\p{L}\p{M}]+(?:(?:[-'’‘]|\s+)[\p{L}\p{M}]+)*$/u.test(text.trim());
}

export function createExpressionTokenizer(
  expressions: string[] = commonFrenchExpressions,
) {
  const phrases = [
    ...new Set(
      expressions.map(cleanLexicalText).filter((value) => /\s/.test(value)),
    ),
  ].sort((a, b) => b.length - a.length);
  const patterns = phrases.map((phrase) =>
    phrase
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/'/g, "['’‘]")
      .replace(/ /g, "\\s+")
      .replace(/[\u00c0-\u017f]/g, (character) =>
        character.normalize("NFD") === character
          ? character
          : `(?:${character}|${character.normalize("NFD")})`,
      ),
  );
  const expression = patterns.length
    ? `(?<![\\p{L}\\p{M}\\p{N}])(?:${patterns.join("|")})(?![\\p{L}\\p{M}\\p{N}])|`
    : "";
  const pattern = new RegExp(
    `${expression}[\\p{L}\\p{M}\\p{N}]+(?:[-'’][\\p{L}\\p{M}\\p{N}]+)*|[^\\p{L}\\p{M}\\p{N}'’-]+|.`,
    "giu",
  );
  return (text: string): string[] => {
    pattern.lastIndex = 0;
    return text.match(pattern) || [];
  };
}
