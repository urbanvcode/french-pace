// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Three whole workshops written for the tests: a film (two choices), words that go together (several, then a gap) and a letter to mend (find, then replace). */
const choice = (ask: string, options: string[], correct: number, why: string) => ({ kind: "choice", ask, options, correct, why });
const gap = (answer: string, choices: string[], why: string) => ({ kind: "type", ask: "Choisissez la forme qui convient.", answer, accepted: [answer], choices, why });
const step = (id: string, point: string, text: string, result: string, moves: object[], label?: string) => ({ id, point, text, result, moves, ...(label ? { label } : {}) });
const production = { prompt: "Racontez en trois phrases une sortie avec vos voisins.", checklist: ["Une phrase au passé", "Une phrase qui décrit le décor"], model: "Le jardin était calme et les enfants jouaient. Soudain, la pluie est tombée et nous avons couru vers la salle." };

const TENSES = [
  { id: "a", label: "Le décor, en cours", rule: "L’imparfait montre une action qui dure, sans dire quand elle finit.", example: "La pluie tombait sur le marché.", form: "imparfait", highlight: "tombait" },
  { id: "b", label: "Ce qui arrive", rule: "Le passé composé raconte une action terminée, à un moment du récit.", example: "Le vendeur a rangé ses cagettes.", form: "passé composé", highlight: "a rangé" },
];
const LANES = ["Le décor, en cours", "Ce qui arrive"];
const scene = (id: string, point: "a" | "b", text: string, right: string, other: string) =>
  step(id, point, text, text.replace(/___ \([^)]*\)/u, right), [choice("Où va ce plan ?", LANES, point === "a" ? 0 : 1, "Le moment du récit le montre."), choice("Quelle forme complète la phrase ?", [other, right], 1, "Le plan choisi appelle cette forme.")]);
const recall = (id: string, point: string, text: string, answer: string, others: string[]) => step(id, point, text, text.replace(/___( \([^)]*\))?/u, answer), [gap(answer, [others[0], answer, ...others.slice(1)], "Le sens de la phrase demande cette réponse.")]);
const tense = {
  format: "atelier", skill: "grammar", title: "Raconter un matin de marché",
  instructions: "Des voisins installent un petit marché dans leur rue et racontent leur matinée.",
  points: TENSES,
  discover: {
    steps: [
      step("d1", "a", "La rue dormait encore.\nLa rue s’est réveillée.", "La rue dormait encore.", [choice("Que montre la première phrase ?", ["Un décor qui dure.", "Un fait terminé."], 0, "Dormait décrit la rue sans fin précise.")]),
      step("d2", "b", "Le camion est arrivé.\nLe camion arrivait.", "Le camion est arrivé.", [choice("Que raconte la première phrase ?", ["Une action en cours.", "Une action finie."], 1, "Est arrivé donne un fait terminé.")]),
    ],
    summary: "Le décor à l’imparfait, les événements au passé composé.", trap: "",
  },
  use: {
    steps: [recall("u1", "a", "Les clients ___ (attendre) sous la tente.", "attendaient", ["ont attendu", "attendront"]), recall("u2", "b", "À midi, la mairie ___ (fermer) la rue.", "a fermé", ["fermait", "fermera"])],
    production,
  },
};
const WORDS = [["une annonce", "Un texte court qui propose un service ou un emploi."], ["un rendez-vous", "Une rencontre prévue à une heure choisie."], ["une adhésion", "Le fait de devenir membre d’une association."], ["un bénévole", "Une personne qui aide sans être payée."]] as const;
const partners: [string[], number[]][] = [
  [["publier une annonce", "boire une annonce", "lire une annonce", "dormir une annonce"], [0, 2]],
  [["prendre un rendez-vous", "cuire un rendez-vous", "annuler un rendez-vous", "chanter un rendez-vous"], [0, 2]],
  [["renouveler une adhésion", "arroser une adhésion", "payer une adhésion", "plier une adhésion"], [0, 2]],
  [["accueillir un bénévole", "repeindre un bénévole", "former un bénévole", "verser un bénévole"], [0, 2]],
];
const lines = ["Nadia rédige ___ pour trouver un professeur de guitare.", "Le directeur propose ___ mardi à dix heures.", "Pour voter à l’assemblée, il faut ___ à jour.", "Samedi, ___ aide les familles à remplir leurs papiers."];
const again = ["Marc a vu ___ sur la porte de la boulangerie.", "J’ai ___ chez le dentiste demain matin.", "Le club demande ___ avant le premier cours.", "L’association cherche ___ pour servir les repas."];
const bank = WORDS.map(([word]) => word);

const games = {
  film: { ...tense, game: "film", play: { lanes: LANES, steps: [scene("p1", "a", "Le soleil ___ (briller) sur les étals.", "brillait", "a brillé"), scene("p2", "b", "Soudain, un chien ___ (renverser) une cagette.", "a renversé", "renversait"), scene("p3", "a", "Les enfants ___ (regarder) la scène en silence.", "regardaient", "ont regardé")] } },
  reparer: {
    ...tense, game: "reparer",
    play: {
      steps: ([["p1", "a", ["Ce matin-là, ", "il ", "a fait ", "encore ", "nuit."], "faisait", "a fait"], ["p2", "b", ["Puis ", "le boulanger ", "ouvrait ", "sa porte ", "d’un coup."], "a ouvert", "ouvrait"], ["p3", "a", ["Une odeur ", "de pain ", "a flotté ", "dans la rue ", "déjà."], "flottait", "a flotté"]] as const).map(([id, point, parts, answer, wrong]) =>
        step(id, point, parts.join(""), parts.join("").replace(wrong, answer), [{ kind: "spot", ask: "Repérez le morceau à corriger.", parts: [...parts], correct: 2, why: "Le verbe ne va pas avec ce moment du récit." }, gap(answer, [wrong, answer, "fera"], "Cette forme convient au moment du récit.")])),
    },
  },
  ensemble: {
    format: "atelier", skill: "vocabulary", game: "ensemble", title: "La vie d’une association",
    instructions: "Une association de quartier prépare sa rentrée et cherche de nouveaux membres.",
    points: WORDS.map(([label, rule], index) => ({ id: `w${index}`, label, rule, example: `Voici ${label} pour la rentrée.`, english: "a word" })),
    discover: { steps: WORDS.map(([word, rule], index) => step(`d${index + 1}`, `w${index}`, `Voici ${word} pour la rentrée.`, `Voici ${word} pour la rentrée.`, [choice("Ici, ce mot veut dire…", [rule, "Un outil de jardin.", "Un plat du dimanche."], 0, "Le sens vient de la vie associative.")])), summary: "", trap: "" },
    play: { steps: lines.map((text, index) => step(`p${index + 1}`, `w${index}`, text, text.replace("___", bank[index]), [{ kind: "multi", ask: "Lesquelles se disent ?", options: partners[index][0], correct: partners[index][1], why: "Ce sont les expressions courantes." }, gap(bank[index], bank, "La situation décrit ce mot.")])) },
    use: { steps: again.map((text, index) => recall(`u${index + 1}`, `w${index}`, text, bank[index], bank.filter((_, at) => at !== index))), production },
  },
};
/** A long set: the film, then a second game with its own board. */
const long = { ...games.film, play: { ...games.film.play, steps: [...games.film.play.steps, ...games.reparer.play.steps.map((step, at) => ({ ...step, id: `q${at + 1}`, game: "reparer" }))] } };
export default { ...games, long };
