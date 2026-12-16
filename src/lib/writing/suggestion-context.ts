// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  activitySignals,
  type WritingActivityContext,
} from "./activity-context";
import type { LexicalSuggestion } from "./suggestions";
import {
  analyseClause,
  DETERMINERS,
  fold,
  INDIRECT_OBJECT_VERBS,
} from "./suggestion-grammar";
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
  const completedRaw = before.slice(0, before.length - prefix.length);
  const completed = fold(completedRaw);
  const clause = completed
    .split(/[.!?;\n]/)
    .pop()!
    .trimEnd();
  // Callers without analysed words still get the surface rules (pronouns, auxiliaries, determiners).
  const sentenceWords: ContextWord[] =
    contextWords.length || !completed.trim()
      ? contextWords
      : (
          (completedRaw.split(/[.!?;\n]/).pop() || "").match(
            /[\p{L}\p{M}-]+/gu,
          ) || []
        )
          .slice(-14)
          .map((text) => ({ text, analyses: [] }));
  contextWords = sentenceWords;
  const grammar = analyseClause(completedRaw, contextWords);
  const {
    pronoun,
    infinitive,
    infinitiveSoft,
    auxiliary,
    agreement,
    quantified,
    nounAgreementBefore,
    prenominal,
    nominalSubject,
  } = grammar;
  let personFromNoun = false;
  const participle = !!auxiliary;
  let person =
    pronoun && ["je", "nous"].includes(pronoun)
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
  const subjunctive = new RegExp(
    "(?:il faut|faudrait|il vaut mieux|il est (?:important|necessaire|essentiel|possible|dommage|preferable|normal|utile|temps|souhaitable|indispensable|urgent|etonnant|surprenant|regrettable|impossible|improbable)|bien|quoi|pour|afin|a condition|avant|sans|a moins|jusqu'a ce|pourvu|de sorte|de peur|veux|veut|voulons|voulez|veulent|voudrais|voudrait|voudrions|souhait\\w*|desir\\w*|prefer\\w*|exig\\w*|doute\\w*|craign\\w*|craint\\w*|crain\\w*|regrett\\w*|(?:ne )?(?:pense|crois|trouve|penses|pensez|croyez|pensons) pas|j'ai peur|content|contente|contents|heureux|heureuse|ravi|ravie|desole|desolee|triste|surpris|surprise|fier|fiere|etonne|etonnee|furieux|furieuse|inquiet|inquiete|choque|choquee|il se peut|ordonn\\w*|interdi\\w*) qu(?:e |')[^.!?;]{0,90}$",
    "u",
  ).test(clause);
  const determinantMatch = clause.match(
    new RegExp(
      `(?:^|\\s)(${Object.keys(DETERMINERS).join("|")})(?:\\s+(?:tres|vraiment|assez))?(?:\\s+[a-z'-]+){0,2}$`,
      "u",
    ),
  );
  // The nearest determiner within the last words sets gender and number.
  const clauseWords = clause.split(/\s+/).filter(Boolean);
  const determinant =
    determinantMatch &&
    [1, 2, 3, 4]
      .map((back) => clauseWords[clauseWords.length - back])
      .find((word) => word && DETERMINERS[word]);
  const immediatelyAfterDeterminer = new RegExp(
    `(?:^|\\s)(?:${Object.keys(DETERMINERS).join("|")})$`,
    "u",
  ).test(clause);
  // "les nouveaux étudi…": an adjective already typed settles gender and number.
  const lastTyped = contextWords.at(-1);
  const adjectiveAgreement = (() => {
    const readings =
      lastTyped?.analyses.filter((a) => a.part === "adjectif") || [];
    if (!readings.length) return undefined;
    const f = readings.flatMap((a) => a.features);
    const feminine = f.includes("féminin"),
      masculine = f.includes("masculin");
    const plural = f.includes("pluriel"),
      singular = f.includes("singulier");
    return {
      gender:
        feminine !== masculine
          ? feminine
            ? ("féminin" as const)
            : ("masculin" as const)
          : undefined,
      number:
        plural !== singular
          ? plural
            ? ("pluriel" as const)
            : ("singulier" as const)
          : undefined,
    };
  })();
  const gender = determinant
    ? (adjectiveAgreement?.gender ?? DETERMINERS[determinant].gender)
    : undefined;
  const nominalNumber = determinant
    ? (adjectiveAgreement?.number ?? DETERMINERS[determinant].number)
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
        ) || !!DETERMINERS[fold(word.text)],
    );
  if (
    !person &&
    trailing.length &&
    !infinitive &&
    !participle &&
    !immediatelyAfterDeterminer
  ) {
    const noun = trailing[trailing.length - 1].analyses.filter(
      (a) => a.part === "nom",
    );
    const numbers = new Set(
      noun.flatMap((a) =>
        a.features.filter((f) => f === "singulier" || f === "pluriel"),
      ),
    );
    if (
      ((determinant && nominalSubject) || subjunctive) &&
      noun.length &&
      !trailing[trailing.length - 1].analyses.some((a) => a.part === "adjectif")
    ) {
      person = "3e personne";
      personFromNoun = true;
      number =
        nominalNumber || (numbers.size === 1 ? [...numbers][0] : undefined);
    }
  }
  const assignment = activitySignals(activity);
  const temporal = clause
    .match(/\b(demain|bientot|autrefois|maintenant|actuellement)\b/g)
    ?.at(-1);
  const futureMarker =
    /\b(?:demain|bientot|prochain|prochaine|prochains|prochaines)\b|\bdans (?:\d+|un|une|deux|trois|quelques) (?:jour|jours|semaine|semaines|mois|an|ans|heure|heures)\b/.test(
      clause,
    );
  const pastMarker =
    /\b(?:hier|autrefois|dernier|derniere|derniers|dernieres|quand j'etais|a l'epoque|lorsque j'etais|il y a (?:\d+|un|une|deux|trois|quelques|longtemps))\b/.test(
      clause,
    );
  // An imparfait earlier in the sentence ("quand j'étais petit, …") keeps the story in the past.
  const earlierImparfait = contextWords.some(
    (w) =>
      /(?:ais|ait|ions|iez|aient)$/.test(fold(w.text)) &&
      w.analyses.some(
        (a) =>
          a.part === "verbe" &&
          a.features.includes("imparfait") &&
          a.features.includes("indicatif"),
      ),
  );
  // "Si + imparfait, …" asks for the conditionnel in the main clause.
  const sentenceHasComma = /,/.test(completedRaw.split(/[.!?;\n]/).pop() || "");
  const siApodosis =
    /(?:^|\s)si\s/.test(clause) && earlierImparfait && sentenceHasComma;
  const tense = temporal
    ? /demain|bientot/.test(temporal)
      ? "futur"
      : /autrefois/.test(temporal)
        ? "imparfait"
        : "présent"
    : futureMarker
      ? "futur"
      : pastMarker || (earlierImparfait && !siApodosis)
        ? "imparfait"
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
    conditional:
      (assignment.conditional && !temporal) || (siApodosis && !futureMarker),
    person,
    number,
    infinitive,
    infinitiveSoft,
    subjunctive,
    participle,
    auxiliary,
    agreement,
    gender: immediatelyAfterDeterminer || adjectiveBridge ? gender : undefined,
    nominalNumber:
      immediatelyAfterDeterminer || adjectiveBridge ? nominalNumber : undefined,
    nominal: immediatelyAfterDeterminer || quantified,
    nounAgreementBefore,
    personFromNoun,
    prenominal,
    formal,
    everyday,
    topics: writingTopics(before + " " + assignment.text),
  };
}
export type WritingContext = ReturnType<typeof writingContext>;
/** How badly a participle or adjective disagrees with what it must agree with. */
function agreementPenalty(
  features: string[],
  lemma: string,
  context: WritingContext,
  form: string,
) {
  const { agreement, auxiliary } = context;
  if (!agreement) return 0;
  const feminine = features.includes("féminin");
  const masculine = features.includes("masculin");
  const singular = features.includes("singulier");
  const plural = features.includes("pluriel");
  // The object of a verb taking "à quelqu'un" never makes the participle agree.
  const strict =
    auxiliary === "avoir" &&
    (!agreement.loose || INDIRECT_OBJECT_VERBS.has(fold(lemma)));
  const target = strict
    ? {
        gender: agreement.gender ?? "masculin",
        number: agreement.number ?? "singulier",
        loose: false,
      }
    : agreement;
  let penalty = 0;
  if (target.gender === "masculin" && feminine && !masculine) penalty -= 70;
  if (target.gender === "féminin" && masculine && !feminine) penalty -= 70;
  if (!target.loose) {
    if (target.number === "pluriel" && singular && !plural) penalty -= 70;
    // A form with no number mark ("élevé", "ouvert") is singular unless it ends in s or x.
    if (target.number === "pluriel" && !singular && !plural && !/[sx]$/.test(fold(form)))
      penalty -= 70;
    if (target.number === "singulier" && plural && !singular) penalty -= 70;
  }
  // An open object may still agree, but the plain form comes first.
  if (!strict && target.loose && auxiliary === "avoir" && (feminine || plural))
    penalty -= 10;
  // Unknown writer gender: masculine singular first, feminine right behind.
  if (!target.gender && !strict && feminine && !masculine) penalty -= 2;
  return penalty;
}
export function contextualWordFit(
  word: LexicalSuggestion,
  context: WritingContext,
) {
  return contextualWordMatch(word, context).fit;
}
/** The best-fitting reading of a form in this context, with its score. */
export function contextualWordMatch(
  word: LexicalSuggestion,
  context: WritingContext,
) {
  let best = word.analyses.length ? -100 : 0;
  const scored: Array<[LexicalSuggestion["analyses"][number], number]> = [];
  for (const analysis of word.analyses) {
    const { part, features } = analysis;
    let score = 0;
    const participle =
      part === "verbe" &&
      features.includes("participe") &&
      features.includes("passé");
    if (context.infinitive)
      score += part === "verbe" && features.includes("infinitif") ? 60 : -55;
    else if (context.infinitiveSoft)
      score +=
        part === "verbe" && features.includes("infinitif")
          ? 30
          : part === "verbe"
            ? -35
            : -4;
    else if (context.participle) {
      const penalty = agreementPenalty(features, analysis.lemma || "", context, word.form);
      if (participle) score += (context.auxiliary === "être" ? 44 : 48) + penalty;
      else if (part === "adjectif")
        score += context.auxiliary === "être" ? 46 + penalty : -10;
      else if (part === "nom") score += context.auxiliary === "avoir" ? -8 : -6;
      else if (part === "adverbe") score += 5;
      else score += -20;
    } else if (context.person) {
      score += part === "verbe" ? 5 : context.personFromNoun && part === "adjectif" ? 0 : -15;
      if (part === "verbe") {
        // A conjugated form for another person or number cannot follow this subject.
        if (!features.includes(context.person)) continue;
        if (context.number && !features.includes(context.number)) continue;
        score += 25 + (context.number ? 14 : 0);
        if (context.subjunctive)
          score += features.includes("subjonctif") ? 38 : -45;
        else if (context.conditional)
          score += features.includes("conditionnel") ? 30 : -20;
        else if (features.includes("indicatif")) score += 6;
        if (features.includes(context.subjunctive ? "présent" : context.tense))
          score += context.tense === "présent" || context.subjunctive ? 8 : 20;
        // A sentence set in the future or the past rules out the other tense.
        else if (
          !context.subjunctive &&
          !context.conditional &&
          features.includes("indicatif") &&
          ((context.tense === "futur" && features.includes("imparfait")) ||
            (context.tense === "imparfait" && features.includes("présent")) ||
            (context.tense === "imparfait" && features.includes("futur")))
        )
          score -= 30;
        // Literary tenses and bare imperatives are not what a learner needs after a subject.
        if (
          features.includes("passé simple") ||
          (features.includes("subjonctif") && features.includes("imparfait"))
        )
          score -= 40;
        if (features.includes("impératif") && !features.includes("indicatif"))
          score -= 30;
      }
    }
    if (context.nominal) score += ["nom", "adjectif"].includes(part) ? 12 : -25;
    // A participle used as an adjective does not stand right after a determiner or an adjective like "beau".
    if ((context.nominal || context.prenominal) &&
      part === "adjectif" &&
      (features.includes("participe") || /(?:é|ée|és|ées)$/.test(word.form)))
      score -= 30;
    // A noun is next after an adjective that stands before nouns ("de nombreuses activ…").
    if (context.prenominal && !context.participle && !context.person)
      score += part === "nom" ? 8 : 0;
    // An adjective after a noun agrees with it ("des plats traditionnels").
    if (part === "adjectif" && context.nounAgreementBefore && !context.participle) {
      const want = context.nounAgreementBefore;
      const mismatch =
        (want.gender === "masculin" && features.includes("féminin") && !features.includes("masculin")) ||
        (want.gender === "féminin" && features.includes("masculin") && !features.includes("féminin")) ||
        (want.number === "pluriel" && features.includes("singulier") && !features.includes("pluriel")) ||
        (want.number === "singulier" && features.includes("pluriel") && !features.includes("singulier"));
      score += mismatch ? -45 : 16;
    }
    if (["nom", "adjectif"].includes(part)) {
      if (context.gender)
        score += features.includes(context.gender)
          ? 18
          : features.some((f) => ["masculin", "féminin"].includes(f))
            ? -45
            : 0;
      if (context.nominalNumber)
        score += features.includes(context.nominalNumber)
          ? 14
          : features.some((f) => ["singulier", "pluriel"].includes(f))
            ? -45
            : 7; // a form with no number mark ("français") fits either number
    }
    scored.push([analysis, score]);
    best = Math.max(best, score);
  }
  // Every reading that fits as well as the best one (homographs tie: "faut" is falloir and faillir).
  return {
    fit: best,
    readings: scored.filter(([, score]) => score === best).map(([a]) => a),
  };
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
    match:
      /\b(?:suis|es|est|sommes|etes|sont|etais|etait)(?: (?:pas|tout a fait|du tout|vraiment|tout|bien|plutot|entierement|completement|pleinement|toujours|aussi|pas du tout)){0,4} d'$/,
    choices: ["accord"],
    hint: "Être d’accord avec quelqu’un.",
  },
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
