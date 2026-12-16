// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { WritingSuggestion } from "./suggestions";
import { writingTopics, type WritingTopic } from "./suggestion-context";
import type { WritingPhrase } from "./suggestion-phrases";
const suggestionKey = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ");

/** Complete a discourse move only when the writer has already chosen its connector. */
const moves: Array<{
  cue: RegExp;
  name: string;
  choices: Partial<Record<WritingTopic, string[]>>;
}> = [
  {
    cue: /(?:mais|cependant|pourtant|en revanche)\s+$/u,
    name: "Nuancer une idée",
    choices: {
      culture: [
        "son organisation pourrait être améliorée",
        "il faudrait aussi tenir compte des nuisances sonores",
      ],
      environment: ["il reste des efforts à faire pour réduire la pollution"],
      work: ["il faudrait aussi améliorer les conditions de travail"],
      education: ["il faut aussi laisser du temps pour pratiquer"],
      technology: ["il faut aussi protéger les données personnelles"],
      health: ["il faut aussi tenir compte des besoins de chaque personne"],
      travel: ["il faudrait aussi tenir compte du coût du trajet"],
      housing: ["il faudrait aussi tenir compte du montant du loyer"],
    },
  },
  {
    cue: /(?:parce que|car|en effet)\s+$/u,
    name: "Expliquer une raison",
    choices: {
      culture: ["la culture peut créer des liens entre les habitants"],
      environment: ["la pollution a des conséquences sur la santé"],
      work: ["de bonnes conditions de travail favorisent la motivation"],
      education: ["la pratique régulière permet de progresser"],
      technology: ["les données personnelles doivent être protégées"],
      health: ["le sommeil joue un rôle important dans la santé"],
      travel: ["le choix du transport peut changer le coût du voyage"],
      housing: ["le coût du logement pèse sur le budget"],
    },
  },
  {
    cue: /(?:par exemple|notamment)\s*[, :]?\s+$/u,
    name: "Donner un exemple",
    choices: {
      culture: ["on pourrait organiser un atelier ouvert aux habitants"],
      environment: ["on peut privilégier les transports en commun"],
      work: ["on pourrait proposer des horaires plus souples"],
      education: ["on peut réutiliser les mots appris dans un court récit"],
      technology: [
        "on peut choisir un mot de passe différent pour chaque compte",
      ],
      health: ["on peut prévoir un temps de repos dans la journée"],
      travel: ["on pourrait comparer les trajets en train et en bus"],
      housing: ["on pourrait comparer les loyers de plusieurs quartiers"],
    },
  },
  {
    cue: /(?:donc|par consequent|c'est pourquoi|en conclusion|pour conclure)\s*[, :]?\s+$/u,
    name: "Proposer une suite",
    choices: {
      culture: ["il serait utile de recueillir l’avis des habitants"],
      environment: ["il serait utile de réduire notre consommation d’énergie"],
      work: ["il serait utile de discuter de ces propositions avec l’équipe"],
      education: ["il serait utile de prévoir un temps de pratique régulier"],
      technology: [
        "il serait utile de vérifier les paramètres de confidentialité",
      ],
      health: ["il serait utile de prévoir un rythme adapté à ses besoins"],
      travel: [
        "il serait utile de comparer les différentes possibilités de transport",
      ],
      housing: [
        "il serait utile de définir un budget avant de chercher un logement",
      ],
    },
  },
] satisfies Array<{
  cue: RegExp;
  name: string;
  choices: Partial<Record<WritingTopic, string[]>>;
}>;

export function paragraphContinuations(
  before: string,
  after: string,
): WritingSuggestion[] {
  const prefix = before.match(/[\p{L}\p{M}-]+$/u)?.[0] || "";
  const completed = before.slice(0, before.length - prefix.length);
  const local = suggestionKey(completed.split(/[.!?;\n]/u).pop() || "");
  const move = moves.find((item) => item.cue.test(local));
  if (!move) return [];
  // Use the latest sentence's topic first; an older topic cannot overrule a topic shift.
  const topics =
    completed
      .trim()
      .split(/[.!?;\n]/u)
      .filter(Boolean)
      .slice(-3)
      .reverse()
      .map(writingTopics)
      .find((topics) => topics.length) || [];
  return topics
    .flatMap((topic) =>
      (move.choices[topic] || []).map((text) => ({
        text: /^\p{Lu}/u.test(prefix)
          ? text[0].toLocaleUpperCase("fr") + text.slice(1)
          : text,
        deleteBefore: prefix.length,
        deleteAfter: after.match(/^[\p{L}\p{M}-]+/u)?.[0].length || 0,
        kind: "phrase" as const,
        category: "expression" as const,
        family: `discourse:${topic}:${suggestionKey(text).split(" ")[0]}`,
        hint: `${move.name} : une piste à adapter à ce que vous voulez dire.`,
        score: 124,
      })),
    )
    .filter(
      (item) =>
        !prefix || suggestionKey(item.text).startsWith(suggestionKey(prefix)),
    );
}

/** Prefer alternatives to nearby repetition, without suppressing necessary function words. */
export function paragraphRelevance(before: string, item: WritingSuggestion) {
  const completed = suggestionKey(
    before.slice(0, before.length - item.deleteBefore),
  );
  const key = suggestionKey(item.text);
  const words = key.match(/[a-z]+/g) || [];
  if (
    key === "d'autre part" &&
    completed.includes("d'une part") &&
    !completed.includes(key)
  )
    return 16;
  if (words.length > 1 && completed.includes(key)) return -38;
  if (
    words.length === 1 &&
    key.length > 3 &&
    !/^(?:nous|vous|elles|leur|leurs|dans|avec|pour|sans|plus|moins|tout|tous|toute|toutes|cette|cela|etre|avoir|sont|avons|avez|etait|etaient)$/.test(
      key,
    )
  ) {
    const count = (completed.match(/[a-z]+/g) || []).filter(
      (word) => word === key,
    ).length;
    return -Math.min(count * 10, 25);
  }
  return 0;
}

/** Grammar and formula completions are insertable language, never diagnostic messages. */
export const GRAMMAR_FORMULAS: WritingPhrase[] = [
  ...[
    "bien que ce soit",
    "pour que ce soit",
    "afin que nous puissions",
    "à condition que nous soyons",
  ].map((text) => ({
    text,
    category: "construction" as const,
    hint: "Subjonctif présent après cette construction.",
  })),
  ...[
    "si j’avais le choix, je choisirais",
    "si nous avions le temps, nous pourrions",
    "si c’était possible, je voudrais",
  ].map((text) => ({
    text,
    category: "construction" as const,
    hint: "Hypothèse : si + imparfait, puis conditionnel présent.",
  })),
  ...[
    "ce dont nous avons besoin",
    "ce qui me semble important",
    "ce que je voudrais proposer",
    "la raison pour laquelle",
    "le sujet dont nous parlons",
  ].map((text) => ({
    text,
    category: "construction" as const,
    hint: "Proposition relative : le pronom relie les deux idées.",
  })),
  ...[
    "je vous serais reconnaissant de bien vouloir",
    "pourriez-vous me donner davantage de précisions",
    "serait-il possible de convenir d’un rendez-vous",
  ].map((text) => ({
    text,
    register: "formal" as const,
    hint: "Formule de demande polie au conditionnel.",
  })),
  {
    text: "d’une part",
    hint: "Présenter un premier aspect, puis un autre avec d’autre part.",
  },
  {
    text: "d’autre part",
    hint: "Ajouter un second aspect à une idée déjà présentée.",
  },
];
