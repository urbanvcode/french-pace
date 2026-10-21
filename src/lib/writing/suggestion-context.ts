import {
  activitySignals,
  type WritingActivityContext,
} from "./activity-context";
import type { LexicalSuggestion } from "./suggestions";
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ");
export const WRITING_TOPICS = {
  environment:
    "environment nature environnement ecologie ecologique pollution polluer climat climatique biodiversite durable recyclage recycler dechets energie proteger nature planete empreinte carbone transports mobilite",
  work: "work travail travailler entreprise emploi professionnel professionnelle collegue bureau reunion candidature recrutement embauche salaire metier",
  education:
    "education studies etudes ecole universite etude etudier apprendre cours professeur formation etudiant etudiante education examen connaissance",
  health:
    "health sante soin soigner hopital medecin medical malade maladie alimentation exercice bien-etre sommeil",
  travel:
    "travel transport voyages deplacements voyage voyager vacances train avion bus deplacement transport billet gare aeroport touristique tourisme sejour",
  housing:
    "housing logement appartement maison loyer quartier locataire voisin habitation demenagement immobilier",
  culture:
    "culture culturel culturelle festival musique concert cinema film livre bibliotheque theatre exposition musee",
  technology:
    "technology technologie informatique numerique ordinateur internet logiciel application reseaux sociaux donnees securite",
} as const;
export type WritingTopic = keyof typeof WRITING_TOPICS;
export function writingTopics(text: string): WritingTopic[] {
  const words = new Set(fold(text).match(/[a-z]+(?:-[a-z]+)*/g) || []);
  return (Object.keys(WRITING_TOPICS) as WritingTopic[]).filter((topic) =>
    WRITING_TOPICS[topic].split(" ").some((word) => words.has(word)),
  );
}
export type ContextWord = {
  text: string;
  analyses: LexicalSuggestion["analyses"];
};
export function writingContext(
  before: string,
  contextWords: ContextWord[] = [],
  activity?: WritingActivityContext,
) {
  const prefix = before.match(/[\p{L}\p{M}-]+$/u)?.[0] || "";
  const completed = fold(before.slice(0, before.length - prefix.length));
  const clause = completed
    .split(/[.!?;\n]/)
    .pop()!
    .trimEnd();
  const personMatch = clause.match(
    /(?:^|[\s,'])(je|j'|tu|il|elle|on|nous|vous|ils|elles)\s*(?:(?:ne|n'|me|m'|te|t'|se|s'|nous|vous|le|la|les|lui|leur|en|y|souvent|toujours|bien|vraiment|deja|aussi)\s*){0,5}$/,
  );
  const pronoun = personMatch?.[1];
  let person =
    pronoun && ["je", "j'", "nous"].includes(pronoun)
      ? "1re personne"
      : pronoun && ["tu", "vous"].includes(pronoun)
        ? "2e personne"
        : pronoun
          ? "3e personne"
          : undefined;
  let number = pronoun
    ? ["nous", "vous", "ils", "elles"].includes(pronoun)
      ? "pluriel"
      : "singulier"
    : undefined;
  const infinitive =
    /(?:\b(?:reussi|reussis|reussit|reussissons|reussissez|reussissent|appris|apprends|apprend|apprenons|apprenez|apprennent|commence|commences|commencons|commencez|commencent|continue|continues|continuons|continuez|continuent|arrive|arrivons|arrivez|arrivent) a|\b(?:afin|avant|essayer|essaye|essayons|essayez|essaie|essaies|essaient|decide|decidons|decidez|decident|evite|evitons|evitez|evitent|permet|permettent|permettons|permettez|propose|proposons|proposez|refuse|refusons|refusez|accepte|acceptons|acceptez) de|\b(?:peux|peut|pouvons|pouvez|peuvent|veux|veut|voulons|voulez|veulent|dois|doit|devons|devez|doivent|vais|vas|va|allons|allez|vont)(?: (?:pas|plus|jamais|vraiment|encore))?)$/u.test(
      clause,
    );
  const subjunctive =
    /(?:il faut|bien|pour|afin|a condition|avant|sans|a moins|je veux|nous voulons|je souhaite|il est important|craignent|craint|crains|craignions|craignais) qu(?:e |')[^.!?;]{0,90}$/u.test(
      clause,
    );
  const participle =
    /(?:\b(?:ai|as|a|avons|avez|ont|avais|avait|avions|aviez|avaient)|\b(?:suis|es|est|sommes|etes|sont|etais|etait|etions|etiez|etaient))(?: (?:pas|plus|jamais|deja|bien|toujours))?$/u.test(
      clause,
    );
  const determinant = clause.match(
    /(?:^|\s)(un|une|le|la|les|des|ces|mes|tes|ses|nos|vos|leurs|ce|cet|cette)(?:\s+(?:tres|vraiment|assez))?(?:\s+[a-z-]+){0,2}$/u,
  )?.[1];
  const immediatelyAfterDeterminer =
    /(?:^|\s)(?:un|une|le|la|les|des|ces|mes|tes|ses|nos|vos|leurs|ce|cet|cette)$/u.test(
      clause,
    );
  const gender =
    determinant && ["une", "la", "cette"].includes(determinant)
      ? "féminin"
      : determinant && ["un", "le", "ce", "cet"].includes(determinant)
        ? "masculin"
        : undefined;
  const nominalNumber = determinant
    ? ["un", "une", "le", "la", "ce", "cet", "cette"].includes(determinant)
      ? "singulier"
      : "pluriel"
    : undefined;
  // Validate intervening words before extending a determiner's agreement cue.
  const trailing = contextWords.slice(-3);
  const adjectiveBridge =
    !!determinant &&
    trailing.length > 0 &&
    trailing.every(
      (word) =>
        word.analyses.some((a) =>
          ["adjectif", "adverbe", "nom"].includes(a.part),
        ) ||
        /^(?:un|une|le|la|les|des|ces|mes|tes|ses|nos|vos|leurs|ce|cet|cette)$/.test(
          fold(word.text),
        ),
    );
  if (!person && trailing.length && !infinitive && !participle) {
    const noun = trailing[trailing.length - 1].analyses.filter(
      (a) => a.part === "nom",
    );
    const numbers = new Set(
      noun.flatMap((a) =>
        a.features.filter((f) => f === "singulier" || f === "pluriel"),
      ),
    );
    if (
      (determinant || subjunctive) &&
      noun.length &&
      !trailing[trailing.length - 1].analyses.some((a) => a.part === "adjectif")
    ) {
      person = "3e personne";
      number =
        nominalNumber || (numbers.size === 1 ? [...numbers][0] : undefined);
    }
  }
  const assignment = activitySignals(activity);
  const temporal = clause
    .match(/\b(demain|bientot|autrefois|maintenant|actuellement)\b/g)
    ?.at(-1);
  const tense = temporal
    ? /demain|bientot/.test(temporal)
      ? "futur"
      : /autrefois/.test(temporal)
        ? "imparfait"
        : "présent"
    : assignment.tense || "présent";
  const formal =
    assignment.formal ||
    /(?:madame|monsieur|cordialement|je vous|votre demande|veuillez|candidature)/i.test(
      before,
    );
  const everyday = /(?:salut|coucou|je te|ton |ta |tu )/i.test(before);
  return {
    prefix,
    clause,
    tense,
    conditional: assignment.conditional && !temporal,
    person,
    number,
    infinitive,
    subjunctive,
    participle,
    gender: immediatelyAfterDeterminer || adjectiveBridge ? gender : undefined,
    nominalNumber:
      immediatelyAfterDeterminer || adjectiveBridge ? nominalNumber : undefined,
    nominal: immediatelyAfterDeterminer,
    formal,
    everyday,
    topics: writingTopics(before + " " + assignment.text),
  };
}
export type WritingContext = ReturnType<typeof writingContext>;
export function contextualWordFit(
  word: LexicalSuggestion,
  context: WritingContext,
) {
  let best = word.analyses.length ? -100 : 0;
  for (const analysis of word.analyses) {
    const { part, features } = analysis;
    let score = 0;
    if (context.infinitive)
      score += part === "verbe" && features.includes("infinitif") ? 60 : -55;
    else if (context.participle)
      score +=
        part === "verbe" &&
        features.includes("participe") &&
        features.includes("passé")
          ? 48
          : part === "adjectif"
            ? 8
            : -20;
    else if (context.person) {
      score += part === "verbe" ? 5 : -15;
      if (part === "verbe") {
        score += features.includes(context.person) ? 25 : -30;
        if (context.number)
          score += features.includes(context.number) ? 14 : -18;
        if (context.subjunctive)
          score += features.includes("subjonctif") ? 38 : -45;
        else if (context.conditional)
          score += features.includes("conditionnel") ? 30 : -20;
        else if (features.includes("indicatif")) score += 6;
        if (features.includes(context.subjunctive ? "présent" : context.tense))
          score += context.tense === "présent" || context.subjunctive ? 8 : 20;
      }
    }
    if (context.nominal) score += ["nom", "adjectif"].includes(part) ? 12 : -25;
    if (["nom", "adjectif"].includes(part)) {
      if (context.gender)
        score += features.includes(context.gender)
          ? 18
          : features.some((f) => ["masculin", "féminin"].includes(f))
            ? -22
            : 0;
      if (context.nominalNumber)
        score += features.includes(context.nominalNumber)
          ? 14
          : features.some((f) => ["singulier", "pluriel"].includes(f))
            ? -18
            : 0;
    }
    best = Math.max(best, score);
  }
  return best;
}
export function contextHint(context: WritingContext) {
  if (context.infinitive) return "Cette construction appelle un infinitif.";
  if (context.subjunctive && context.person)
    return "Cette construction appelle le subjonctif, accordé avec le sujet.";
  if (context.participle)
    return "Après l’auxiliaire, un participe passé peut convenir.";
  return undefined;
}
export const CONTEXT_CONTINUATIONS: Array<{
  match: RegExp;
  choices: string[];
  hint: string;
}> = [
  {
    match: /(?:besoin|envie|l'habitude|intention) d(?:e|'?) ?$/,
    choices: [
      "comprendre",
      "prendre le temps de réfléchir",
      "temps",
      "conseils",
      "faire des progrès",
    ],
    hint: "Cette expression se construit avec de + nom ou infinitif.",
  },
  {
    match: /(?:reussi|appris|commence|continue|arrive) a$/,
    choices: [
      "comprendre",
      "résoudre le problème",
      "travailler ensemble",
      "améliorer",
      "mieux communiquer",
      "communiquer",
    ],
    hint: "À est suivi ici d’un infinitif.",
  },
  {
    match: /(?:afin|avant|essayer|decide|evite|permet|propose) de$/,
    choices: [
      "réduire",
      "améliorer",
      "comprendre",
      "prendre une décision",
      "trouver une solution",
    ],
    hint: "De est suivi ici d’un infinitif.",
  },
];
