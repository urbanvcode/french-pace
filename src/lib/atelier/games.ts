// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { loneAuxiliary } from "./giveaways";
import type { AtelierStage } from "./planned-words";
import type { Atelier, AtelierMove, AtelierStep } from "./schema";

/**
 * The fifteen games. Each gives the writer its contract, says what its steps must look like, and
 * tells the learner in one line how to play. The player draws the board from `board`.
 */
export type GameBoard = "film" | "twins" | "message" | "cards" | "audio" | "case" | "witnesses" | "grow" | "locks";
type Kind = AtelierMove["kind"];
export type AtelierGame = {
  id: string;
  skill: "grammar" | "vocabulary";
  label: string;
  how: string;
  board: GameBoard;
  /** The kinds of the moves of every turn, in order. */
  moves: Kind[];
  steps: { full: number; short: number };
  /** `label` is a person and `text` what they say: they get a face. */
  speaks?: boolean;
  /** Only for points about when things happen. */
  timeOnly?: boolean;
  contract: string;
  check?: (atelier: Atelier) => string[];
};

const inText = (step: AtelierStep) => /_{2,}/u.test(step.text);
const needGap = (atelier: Atelier) =>
  atelier.play.steps.filter((step) => !inText(step)).map((step) => `play.steps[${step.id}].text doit contenir un trou ___`);

export const ATELIER_GAMES: AtelierGame[] = [
  // ---------- grammaire ----------
  {
    id: "film", skill: "grammar", label: "Le film", board: "film", moves: ["choice", "choice"], steps: { full: 7, short: 4 }, timeOnly: true,
    how: "Placez chaque plan au bon endroit du film, puis choisissez la forme qui va avec.",
    contract: `LE FILM. Une seule histoire continue, racontée plan par plan. play.lanes = deux ou trois pistes qui disent le RÔLE de l’action en mots simples (par exemple « Déjà fini avant », « Ce qui se passe, l’un après l’autre », « Le décor, en cours »), jamais un nom de temps. Chaque step : text = la phrase du plan avec un trou ___ et l’infinitif entre parenthèses ; move 1 = choice dont options reprend EXACTEMENT play.lanes dans le même ordre (« Où va ce plan ? ») ; move 2 = choice de la forme (3 options du même verbe à la même personne). La phrase ou la précédente donne l’indice du rôle ; jamais deux plans de suite avec la même réponse de piste trois fois.`,
    check: (atelier) => {
      const lanes = atelier.play.lanes;
      if (!lanes) return ["play.lanes manque"];
      const issues = atelier.play.steps
        .filter((step) => step.moves[0].kind !== "choice" || step.moves[0].options.join("|") !== lanes.join("|"))
        .map((step) => `play.steps[${step.id}].moves[0].options doit reprendre exactement play.lanes`);
      return [...issues, ...needGap(atelier)];
    },
  },
  {
    id: "deux-sens", skill: "grammar", label: "Une phrase, deux sens", board: "twins", moves: ["choice", "choice"], steps: { full: 5, short: 3 },
    how: "Deux phrases presque identiques. Trouvez ce que chacune veut dire, puis la bonne pour une nouvelle situation.",
    contract: `UNE PHRASE, DEUX SENS. Chaque step : text = deux phrases presque identiques, sur deux lignes séparées par \\n, qui ne diffèrent que par la forme étudiée (« Quand il est arrivé, elle partait. » / « Quand il est arrivé, elle est partie. »). move 1 = choice « Que veut dire la première phrase ? » ou « la deuxième » (alterne) avec deux ou trois interprétations concrètes en français simple. move 2 = choice : une NOUVELLE petite situation (dans ask : une ou deux phrases courtes, 8 à 18 mots, puis « Quelle phrase convient ? ») et deux ou trois phrases complètes et courtes ; une seule convient. result = la phrase correcte de la nouvelle situation.`,
    check: (atelier) => atelier.play.steps.filter((step) => step.text.split("\n").filter((l) => l.trim()).length !== 2).map((step) => `play.steps[${step.id}].text doit contenir deux phrases sur deux lignes`),
  },
  {
    id: "reparer", skill: "grammar", label: "Réparer mon texte", board: "message", moves: ["spot", "type"], steps: { full: 6, short: 4 },
    how: "Un message écrit trop vite. Touchez les mots qui ne vont pas, puis choisissez ce qui les remplace.",
    contract: `RÉPARER MON TEXTE. Les steps mis bout à bout forment UN message naturel (courriel, message à une amie…). Chaque step = une phrase de ce message qui contient UNE faute, celle que ferait un élève B1 sur la notion. text = la phrase fautive entière. move 1 = spot : parts découpe text en 5 à 9 morceaux de deux ou trois mots, dont chaque AUTRE verbe conjugué forme son propre morceau, et dont la concaténation redonne exactement text (espaces compris dans les morceaux) ; correct = le seul morceau fautif, et ce morceau ne contient que la forme à changer. move 2 = type : answer = ce morceau corrigé ; choices = la forme corrigée et deux autres formes plausibles, jamais la forme fautive de text : l’élève sait déjà qu’elle est fausse. La phrase a au moins DEUX verbes conjugués, et la faute change de place d’un step à l’autre. result = la phrase corrigée. Le reste de la phrase est irréprochable. Une faute est une vraie faute dans ce contexte, pas une préférence de style.`,
    check: (atelier) =>
      atelier.play.steps.flatMap((step) => {
        const [spot, fix] = step.moves;
        if (spot?.kind !== "spot" || fix?.kind !== "type") return [];
        const squash = (value: string) => value.replace(/\s+/gu, " ").trim();
        if (fix.choices.some((choice) => squash(choice).toLocaleLowerCase("fr") === squash(spot.parts[spot.correct] ?? "").toLocaleLowerCase("fr"))) return [`play.steps[${step.id}] : les choix proposent encore la forme fautive ; mets-y une autre forme rivale`];
        if (loneAuxiliary(spot.parts[spot.correct] ?? "")) return [`play.steps[${step.id}] : le morceau fautif doit garder l’auxiliaire ET le participe (« a imprimé », « a déjà imprimé »), et answer comme choices donnent la forme entière`];
        if (squash(spot.parts.join("")) !== squash(step.text)) return [`play.steps[${step.id}] : parts mis bout à bout doit redonner exactement text`];
        const repaired = spot.parts.map((part, index) => (index === spot.correct ? part.replace(part.trim(), fix.answer) : part)).join("");
        const letters = (value: string) => squash(value).toLocaleLowerCase("fr").replace(/[’']\s*/gu, "'").replace(/\s+([.,!?;:])/gu, "$1");
        return letters(repaired) === letters(step.result) ? [] : [`play.steps[${step.id}] : remplacer le morceau fautif par answer doit donner exactement result (obtenu : « ${squash(repaired)} »)`];
      }),
  },
  {
    id: "pourquoi", skill: "grammar", label: "Pourquoi pas l’autre ?", board: "cards", moves: ["choice", "choice"], steps: { full: 6, short: 4 },
    how: "La forme, puis la vraie raison. Savoir pourquoi l’autre ne va pas, c’est ne plus hésiter.",
    contract: `POURQUOI PAS L’AUTRE ? Chaque step : text = une ou deux phrases avec un trou ___ et l’infinitif (ou les mots à employer) entre parenthèses. move 1 = choice entre DEUX formes rivales. move 2 = choice « Pourquoi pas … ? » qui nomme la forme écartée : trois raisons courtes, en mots de tous les jours, dont une seule explique CE cas à partir d’un indice de la phrase ; les deux autres sont des raisons vraies ailleurs ou des confusions fréquentes. Varie la forme gagnante.`,
    check: needGap,
  },
  {
    id: "dictee", skill: "grammar", label: "La dictée à trous", board: "audio", moves: ["type"], steps: { full: 8, short: 4 },
    how: "Écoutez la phrase et écrivez ce qui manque. À l’oreille, plusieurs formes se ressemblent : la phrase décide.",
    contract: `LA DICTÉE À TROUS. Chaque step : audio = la phrase entière, naturelle, 7 à 16 mots ; text = la même phrase avec la forme étudiée remplacée par ___ ; move unique = type : answer = exactement ce qui manque. choices = la bonne forme, une forme du MÊME verbe à un autre temps ou emploi étudié qui ressemble à l’oreille (posait / a posé ; avait noté / a noté), et une forme qui s’écrit autrement mais s’entend presque pareil (posait / posaient) ; toutes se conjuguent, jamais un participe seul. La phrase entière fait comprendre POURQUOI ce temps, et why donne cette raison d’abord, puis ce qui distingue l’écrit. result = audio. Cette règle des choices ne vaut QUE pour cette manche.`,
    check: (atelier) => [
      ...needGap(atelier),
      ...atelier.play.steps.filter((step) => !step.audio).map((step) => `play.steps[${step.id}].audio manque`),
    ],
  },
  {
    id: "enquete", skill: "grammar", label: "L’enquête", board: "case", moves: ["choice", "choice"], steps: { full: 6, short: 4 },
    how: "Chaque déposition cache un indice dans sa grammaire. Réunissez-les pour trouver qui a fait quoi.",
    contract: `L’ENQUÊTE. Une petite énigme quotidienne, sans violence (un gâteau disparu, une clé échangée). instructions présente l’énigme et les trois personnes possibles. Chaque step sauf le dernier : label = « Indice 1 : déposition de … » ; text = la phrase entendue, SANS trou ; move 1 = choice « Qu’est-ce que cela prouve ? » : trois conclusions, une seule découle de la FORME employée (temps, mode, accord, pronom) ; move 2 = choice d’une phrase qui rapporte correctement ce fait dans le carnet (trois formes rivales). Le dernier step réunit les indices : move 1 = qui est responsable (les trois personnes) ; move 2 = la phrase de conclusion correcte. Les indices mènent logiquement à une seule personne.`,
  },
  {
    id: "temoins", skill: "grammar", label: "Les deux témoins", board: "witnesses", moves: ["choice", "choice"], steps: { full: 6, short: 4 }, timeOnly: true,
    how: "Deux personnes racontent le même moment. Trouvez qui parle, puis complétez son récit.",
    contract: `LES DEUX TÉMOINS. Deux personnes ont vécu le même moment mais pas de la même façon (l’une est arrivée au milieu, l’autre était là depuis le début ; l’une raconte une habitude, l’autre un événement unique). play.start = leurs deux prénoms séparés par « | ». instructions dit clairement ce que chacune a vécu. Chaque step : text = une phrase SANS trou qu’une seule des deux peut dire, d’après ce que chacune a VÉCU ; elle ne nomme JAMAIS l’une des deux et aucun accord ne trahit qui parle ; move 1 = choice « Qui peut dire cela ? » avec exactement les deux prénoms ; move 2 = choice : ce que dirait L’AUTRE sur le même moment (trois phrases, une seule possible). result = la phrase de l’autre.`,
    check: (atelier) => {
      const names = (atelier.play.start || "").split("|").map((name) => name.trim()).filter(Boolean);
      if (names.length !== 2) return ["play.start doit contenir deux prénoms séparés par |"];
      const named = atelier.play.steps.filter((step) => names.some((name) => step.text.includes(name))).map((step) => `play.steps[${step.id}].text nomme un des deux témoins : on sait donc qui parle sans réfléchir`);
      return [...named, ...atelier.play.steps
        .filter((step) => step.moves[0].kind !== "choice" || [...step.moves[0].options].sort().join() !== [...names].sort().join())
        .map((step) => `play.steps[${step.id}].moves[0].options doit être les deux prénoms`)];
    },
  },
  // ---------- vocabulaire ----------
  {
    id: "phrase-grandit", skill: "vocabulary", label: "La phrase qui grandit", board: "grow", moves: ["choice"], steps: { full: 7, short: 4 },
    how: "Une petite phrase au départ. À chaque tour, ajoutez le morceau qui convient : elle devient une vraie phrase B2.",
    contract: `LA PHRASE QUI GRANDIT. play.start = une phrase de départ très simple (4 à 7 mots). Tour après tour, elle devient UNE seule phrase longue et naturelle (30 à 45 mots), ou deux phrases liées si c’est plus naturel : cause, condition, opposition, but, précision. Chaque step ajoute un morceau de 3 à 8 mots, au début, au milieu ou à la fin. text = la phrase obtenue jusqu’ici avec ___ à l’endroit du nouveau morceau ; move unique = choice : ask dit l’idée à ajouter (« Dites pourquoi », « Précisez à quelle condition ») ; options = trois façons de dire CETTE MÊME idée avec le mot visé ou son domaine ; une seule est du bon français : les autres ont la mauvaise préposition, un verbe qui ne va pas avec le mot, un calque de l’anglais, ou un mot voisin qui dit autre chose. result = la phrase avec exactement le morceau choisi. Le text du step suivant = ce result avec un nouveau trou.
Exemple : « Marc cherche un logement. » → « Marc cherche un logement ___. » (Dites où) : « à proximité de son travail » / « en proximité de son travail » / « à proximité à son travail » → « ___, Marc cherche un logement à proximité de son travail. » (Dites pourquoi) : « Comme son bail arrive à échéance » / « Comme son bail arrive à l’échéant » / « Comme son bail vient à fin ».`,
    check: (atelier) => [...(atelier.play.start ? [] : ["play.start manque"]), ...needGap(atelier)],
  },
  {
    id: "ensemble", skill: "vocabulary", label: "Les mots qui vont ensemble", board: "cards", moves: ["multi", "type"], steps: { full: 6, short: 4 },
    how: "Un mot ne vit jamais seul. Trouvez celui qui manque, puis gardez tout ce qui va avec lui.",
    contract: `LES MOTS QUI VONT ENSEMBLE. Chaque step : label = le mot visé ; text = une phrase naturelle avec un trou ___ à la place du MOT VISÉ lui-même ; elle contient un mot qui l’accompagne souvent. move 1 = multi « Lesquels vont avec … ? » : cinq combinaisons qui contiennent TOUTES le mot visé (« négocier un tarif », « fixer un tarif », « construire un tarif »), dont deux ou trois vraiment courantes ; les autres sont des calques de l’anglais ou des associations impossibles (jamais seulement rares). move 2 = type : answer = le mot visé, à la forme voulue par text, jamais le mot qui l’accompagne ; choices = trois mots du même domaine dont un seul convient ; la phrase n’en admet qu’un. result = la phrase complète.`,
    check: needGap,
  },
  {
    id: "traduire", skill: "vocabulary", label: "Traduire l’idée", board: "twins", moves: ["choice", "type"], steps: { full: 6, short: 4 },
    how: "On ne traduit pas les mots, on traduit l’idée. Choisissez la façon française de la dire, puis écrivez-la.",
    contract: `TRADUIRE L’IDÉE. Chaque step : label = « L’idée » ; text = ce que l’élève veut dire, en anglais courant, une phrase de 8 à 18 mots. move 1 = choice « Comment le dit-on en français ? » : trois phrases françaises qui emploient TOUTES le mot visé (le trou du move 2 le donne déjà, donc il ne doit rien départager) ; une seule l’emploie bien et dit l’idée ; les autres le construisent mal (mauvaise préposition ou complément, calque de l’anglais) ou lui font dire autre chose que l’idée. move 2 = type : ask = une AUTRE phrase française courte avec un trou ___ où le même mot visé (ou son expression) manque, et son sens en anglais entre parenthèses ; answer = la forme exacte. result = la phrase du move 2 complète.`,
    check: (atelier) => atelier.play.steps.filter((step) => !/_{2,}/u.test(step.moves[1]?.ask || "")).map((step) => `play.steps[${step.id}].moves[1].ask doit contenir un trou ___`),
  },
  {
    id: "dire-mieux", skill: "vocabulary", label: "Dire mieux", board: "cards", moves: ["choice", "type"], steps: { full: 6, short: 4 },
    how: "Une phrase correcte, mais plate. Remplacez le mot passe-partout par celui qui dit vraiment la chose.",
    contract: `DIRE MIEUX. Chaque step : text = une phrase juste mais vague, avec un mot passe-partout (faire, avoir, chose, bien, gens, il y a). move 1 = choice « Laquelle dit la même chose, en plus précis ? » : trois réécritures qui emploient TOUTES le mot visé (le trou du move 2 le donne déjà, donc il ne doit rien départager) ; une seule l’emploie bien sans changer le sens ; les autres changent le sens de la phrase de départ (autre objet, autre but) ou se construisent mal (mauvaise préposition ou complément). move 2 = type : ask = une autre phrase avec un trou ___ où le même mot visé s’impose, l’idée vague étant rappelée entre parenthèses ; answer = la forme exacte. result = la phrase du move 2 complète.`,
    check: (atelier) => atelier.play.steps.filter((step) => !/_{2,}/u.test(step.moves[1]?.ask || "")).map((step) => `play.steps[${step.id}].moves[1].ask doit contenir un trou ___`),
  },
  {
    id: "famille", skill: "vocabulary", label: "La famille du mot", board: "cards", moves: ["choice", "type"], steps: { full: 6, short: 4 },
    how: "Un mot appris en donne trois. Choisissez le membre de la famille qu’il faut, puis écrivez-le au bon endroit.",
    contract: `LA FAMILLE DU MOT. Chaque step : label = le mot visé ; text = une phrase avec un trou ___ qui demande un AUTRE membre de sa famille (nom, verbe, adjectif, personne, contraire). move 1 = choice « De quoi la phrase a-t-elle besoin ? » : trois natures avec leur sens (« le nom : le résultat de l’action »). move 2 = type : answer = le mot de la famille à la bonne forme ; choices = trois membres de la famille, ou un mot inventé plausible. N’utilise que des mots qui existent et sont courants. result = la phrase complète.`,
    check: needGap,
  },
  {
    id: "sans-le-mot", skill: "vocabulary", label: "Expliquer sans le mot", board: "cards", speaks: true, moves: ["type", "choice"], steps: { full: 6, short: 4 },
    how: "Devinez le mot qu’on vous explique, puis trouvez la meilleure façon de l’expliquer à quelqu’un.",
    contract: `EXPLIQUER SANS LE MOT. Chaque step : label = un prénom ; text = ce que cette personne dit pour faire deviner le mot visé sans le prononcer (deux phrases concrètes, sans mot de la même famille). move 1 = type « De quoi parle … ? » : answer = le mot visé, accepted = le même avec ou sans article ; choices = trois mots du même domaine. move 2 = choice « Et pour l’expliquer à quelqu’un d’autre ? » : trois explications d’une phrase ; une seule est juste et suffisante, les autres décrivent un mot voisin. result = le mot visé dans une phrase.`,
    check: (atelier) =>
      atelier.play.steps.flatMap((step) => {
        const guess = step.moves[0];
        if (guess?.kind !== "type") return [];
        const stem = guess.answer.replace(/^(?:une?|des|les?|la|se|s['’]|l['’])\s*/iu, "").toLocaleLowerCase("fr");
        return stem.length > 3 && step.text.toLocaleLowerCase("fr").includes(stem) ? [`play.steps[${step.id}].text contient le mot à deviner`] : [];
      }),
  },
  {
    id: "mission", skill: "vocabulary", label: "Mission à débloquer", board: "locks", speaks: true, moves: ["choice"], steps: { full: 7, short: 4 },
    how: "Une démarche à mener jusqu’au bout. La bonne réplique ouvre l’étape suivante.",
    contract: `MISSION À DÉBLOQUER. play.start = le but de la mission en une phrase (« Obtenir le remboursement du billet »). Une conversation continue avec une personne qui résiste un peu. Chaque step : label = qui parle ; text = sa réplique ; move unique = choice « Que répondez-vous ? » : trois répliques complètes et polies ; une seule emploie correctement le mot visé ET fait avancer la mission ; dans les autres le mot visé ou un voisin est mal employé, ou la réponse passe à côté. result = la bonne réplique. Le step suivant réagit à cette bonne réplique. Le dernier step conclut la mission.`,
    check: (atelier) => (atelier.play.start ? [] : ["play.start manque"]),
  },
  {
    id: "intrus", skill: "vocabulary", label: "L’intrus expliqué", board: "cards", moves: ["choice", "choice"], steps: { full: 6, short: 4 },
    how: "Trouvez le mot de trop. Le point n’est gagné qu’avec la bonne raison.",
    contract: `L’INTRUS EXPLIQUÉ. Chaque step : text = une courte situation qui donne le point commun recherché sans le nommer (« Léa prépare son déménagement et fait la liste de ce qu’elle doit payer. »). move 1 = choice « Quel mot n’a rien à faire dans sa liste ? » : quatre mots, dont le mot visé parmi les trois qui vont ensemble ; un seul intrus, sans discussion possible. move 2 = choice « Pourquoi ? » : trois raisons ; une seule est vraie et explique le point commun des autres. result = une phrase qui emploie le mot visé dans cette situation.`,
  },
];

/** A recall's games. « Expliquer sans le mot » is left out: it asks what the recall's first round just asked. */
const RECALL_GAMES = new Set(["ensemble", "traduire", "phrase-grandit", "mission"]);
/** Games about a mistake: they belong to the plan's correction sets. */
const CORRECTION_GAMES = new Set(["reparer", "pourquoi"]);
const suits = (game: AtelierGame, stage?: AtelierStage) =>
  !stage || (game.skill === "vocabulary" ? RECALL_GAMES.has(game.id) === (stage === "recall") : CORRECTION_GAMES.has(game.id) === (stage === "correction"));

export const gameById = (id: string) => ATELIER_GAMES.find((game) => game.id === id);
const TIME = /pass[ée]|imparfait|futur|plus-que|ant[ée]rieur|conditionnel|pr[ée]sent|temps|concordance|chronolog|dur[ée]e|depuis|pendant/iu;

/**
 * The next game: the one played longest ago, never one this activity already used while another is
 * left, and never the last one played. The two vocabulary sets of a day draw from different games, so they
 * can't meet even when both are prepared at once. `played` is newest first. New games come in the order above.
 */
export function pickGame(input: { skill: "grammar" | "vocabulary"; topic: string; played: { game: string; activityId: string }[]; activityId: string; stage?: AtelierStage }) {
  const fitting = ATELIER_GAMES.filter((game) => game.skill === input.skill && (!game.timeOnly || TIME.test(input.topic)) && suits(game, input.stage));
  const mine = new Set(input.played.filter((row) => row.activityId === input.activityId).map((row) => row.game));
  const last = input.played.find((row) => fitting.some((game) => game.id === row.game))?.game;
  const fresh = fitting.filter((game) => !mine.has(game.id));
  const pool = (fresh.length ? fresh : fitting).filter((game, _, all) => all.length === 1 || game.id !== last);
  const age = (game: AtelierGame) => {
    const index = input.played.findIndex((row) => row.game === game.id);
    return index < 0 ? Infinity : index;
  };
  return pool.reduce((best, game) => (age(game) > age(best) ? game : best));
}

/** Boards whose turns stand alone: a second game can't bring its own start, lanes or story. */
const ALONE = new Set<GameBoard>(["cards", "twins", "audio", "message"]);
/** The other game of a long set (the user, 24 Dec 2026): of the same kind of set, the one played longest ago. */
export function secondGame(input: { first: AtelierGame; stage?: AtelierStage; played: { game: string }[] }) {
  const age = (game: AtelierGame) => {
    const index = input.played.findIndex((row) => row.game === game.id);
    return index < 0 ? Infinity : index;
  };
  const pool = ATELIER_GAMES.filter((game) => game.skill === input.first.skill && game.id !== input.first.id && ALONE.has(game.board) && suits(game, input.stage));
  return pool.length ? pool.reduce((best, game) => (age(game) > age(best) ? game : best)) : undefined;
}
/** The game a step belongs to. */
export const gameOf = (atelier: { game: string }, step: { game?: string }) => gameById(step.game ?? atelier.game) ?? gameById(atelier.game)!;
