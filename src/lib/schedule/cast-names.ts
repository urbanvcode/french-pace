// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The people of generated activities. Left alone, the model reuses a few
 * favourite first names (Nadia, Samira, Lina…) as different people from one
 * day to the next. Each activity instead gets a few names drawn from this
 * list, never one used in the last two weeks, so nobody comes back as
 * someone else.
 */
export type CastGender = "f" | "m";
export type CastName = { name: string; gender: CastGender };

const women =
  "Adèle Agathe Aïcha Alice Amandine Ambre Anaïs Anouk Apolline Ariane Assia Aurore Axelle Bérénice Blanche Capucine Céleste Céline Charlotte Clémence Coralie Delphine Diane Dounia Élise Éloïse Estelle Fanny Fatou Flavie Gaëlle Garance Hélène Héloïse Iman Irène Isaure Jade Jeanne Joséphine Julie Juliette Kenza Laure Leïla Lou Louise Lucie Lyna Maëlle Mahault Mallory Margaux Marion Mathilde Mélanie Mona Nawel Noémie Océane Ophélie Pauline Rachida Romane Rose Salma Sandrine Solène Sonia Suzanne Thaïs Valentine Victoire Yaëlle Yasmine Zineb".split(" ");
const men =
  "Abdel Achille Adrien Alban Alexis Amaury Anis Armand Arthur Aurélien Axel Baptiste Basile Benoît Bilal Brice Cédric Charles Clément Corentin Damien Daniel Didier Dylan Edouard Élias Émile Ethan Étienne Fabien Félix Florian Gaël Gaspard Gilles Grégoire Guillaume Hamza Henri Idriss Ilyes Jérémie Joachim Jules Kévin Laurent Loïc Louis Lucien Marius Mathis Maxime Mohamed Nathan Nicolas Noé Olivier Oscar Pascal Pierre Quentin Raphaël Rayan Rémi Samuel Simon Soufiane Tanguy Théo Timothée Tristan Valentin Victor Vincent Wassim Xavier Yanis Younès".split(" ");

export const CAST_NAMES: CastName[] = [
  ...women.map((name) => ({ name, gender: "f" as const })),
  ...men.map((name) => ({ name, gender: "m" as const })),
];

export const CAST_SURNAMES =
  "Arnaud Barbier Benali Bertin Blanc Bonnet Boyer Brun Carpentier Chevalier Colin Da Silva Delmas Diallo Dumont Dupuis Fabre Faure Fontaine Garnier Gauthier Gérard Giraud Guérin Haddad Hamon Joly Lacroix Lambert Leclerc Lefèvre Legrand Lemoine Leroy Lopez Marchand Masson Mathieu Mercier Meyer Morel Nguyen Ouattara Perrin Picard Renaud Robin Roche Rousseau Roy Schmitt Traoré Vidal".split(" ");

/** Names the model used to reach for; also looked for in recent activities. */
const OLD_FAVOURITES =
  "Nadia Samira Lina Léa Malik Maya Marc Camille Julien Nora Sophie Karim Zoé Luc Inès Samir Salomé Claire Hugo Thomas Emma Lucas Sarah Chloé Antoine Amina Paul Mehdi Omar Youssef Manon".split(" ");

const KNOWN = [...new Set([...CAST_NAMES.map((n) => n.name), ...OLD_FAVOURITES])];
const KNOWN_PATTERN = new RegExp(`(?<![\\p{L}])(${KNOWN.join("|")})(?![\\p{L}])`, "gu");

/** The known first names a text mentions. */
export function castNamesIn(text: string): Set<string> {
  return new Set(text.match(KNOWN_PATTERN) || []);
}

function seeded(seed: string) {
  let state = 0;
  for (const character of seed) state = (state * 31 + character.charCodeAt(0)) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/**
 * Names for one activity: an even mix of women and men, none in `avoid`,
 * stable for one seed. Falls back to the whole list when two weeks used it up.
 */
export function castFor(seed: string, avoid: Set<string>, count = 4) {
  const random = seeded(seed);
  const pick = <T,>(items: T[], n: number) => {
    const pool = [...items];
    const out: T[] = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    return out;
  };
  const fresh = (gender: CastGender) => {
    const all = CAST_NAMES.filter((n) => n.gender === gender);
    const unused = all.filter((n) => !avoid.has(n.name));
    return unused.length >= count ? unused : all;
  };
  const people = [...pick(fresh("f"), Math.ceil(count / 2)), ...pick(fresh("m"), Math.floor(count / 2))];
  return { people: pick(people, people.length), surnames: pick(CAST_SURNAMES, 2) };
}

/** The prompt line that hands an activity its people. */
export function castPrompt(cast: ReturnType<typeof castFor>, avoid: Set<string>) {
  const listed = cast.people.map((p) => `${p.name} (${p.gender === "f" ? "femme" : "homme"})`).join(", ");
  const banned = [...avoid].filter((name) => !cast.people.some((p) => p.name === name)).slice(0, 40);
  return `\nPERSONNES DE CETTE ACTIVITÉ (données) : pour nommer les personnes, utilise uniquement ces prénoms, dans l’ordre utile : ${listed}. Noms de famille possibles : ${cast.surnames.join(", ")}. N’invente aucun autre prénom${banned.length ? ` et n’emploie jamais ces prénoms déjà utilisés récemment pour d’autres personnes : ${banned.join(", ")}` : ""}. Seule exception : une nouvelle version de cette même activité qui continue son histoire garde ses personnes.`;
}
