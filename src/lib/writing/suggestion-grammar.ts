// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ContextWord } from "./suggestion-context";

/** Small, explicit French grammar rules used to decide what the next word must be. */
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ");
export type Agreement = {
  gender?: "masculin" | "féminin";
  number?: "singulier" | "pluriel";
  /** The writer or the object may be either gender, or either number. */
  loose?: boolean;
};
export const DETERMINERS: Record<string, Agreement> = {
  un: { gender: "masculin", number: "singulier" },
  une: { gender: "féminin", number: "singulier" },
  le: { gender: "masculin", number: "singulier" },
  la: { gender: "féminin", number: "singulier" },
  les: { number: "pluriel" },
  des: { number: "pluriel" },
  ces: { number: "pluriel" },
  ce: { gender: "masculin", number: "singulier" },
  cet: { gender: "masculin", number: "singulier" },
  cette: { gender: "féminin", number: "singulier" },
  mon: { number: "singulier" },
  ma: { gender: "féminin", number: "singulier" },
  mes: { number: "pluriel" },
  ton: { number: "singulier" },
  ta: { gender: "féminin", number: "singulier" },
  tes: { number: "pluriel" },
  son: { number: "singulier" },
  sa: { gender: "féminin", number: "singulier" },
  ses: { number: "pluriel" },
  notre: { number: "singulier" },
  nos: { number: "pluriel" },
  votre: { number: "singulier" },
  vos: { number: "pluriel" },
  leur: { number: "singulier" },
  leurs: { number: "pluriel" },
  plusieurs: { number: "pluriel" },
  quelques: { number: "pluriel" },
  certains: { gender: "masculin", number: "pluriel" },
  certaines: { gender: "féminin", number: "pluriel" },
  l: { number: "singulier" },
  chaque: { number: "singulier" },
  nombreux: { gender: "masculin", number: "pluriel" },
  nombreuses: { gender: "féminin", number: "pluriel" },
  autres: { number: "pluriel" },
  tous: { gender: "masculin", number: "pluriel" },
  toutes: { gender: "féminin", number: "pluriel" },
  divers: { gender: "masculin", number: "pluriel" },
  diverses: { gender: "féminin", number: "pluriel" },
  deux: { number: "pluriel" },
  trois: { number: "pluriel" },
  quatre: { number: "pluriel" },
  cinq: { number: "pluriel" },
  six: { number: "pluriel" },
  dix: { number: "pluriel" },
};
const SUBJECT_PRONOUNS: Record<string, Agreement> = {
  je: { number: "singulier" },
  j: { number: "singulier" },
  tu: { number: "singulier" },
  il: { gender: "masculin", number: "singulier" },
  elle: { gender: "féminin", number: "singulier" },
  on: { number: "singulier", loose: true },
  nous: { number: "pluriel" },
  vous: { number: "pluriel", loose: true },
  ils: { gender: "masculin", number: "pluriel" },
  elles: { gender: "féminin", number: "pluriel" },
  ce: { gender: "masculin", number: "singulier" },
  c: { gender: "masculin", number: "singulier" },
};
/** First names common in learner letters, enough to settle the gender of a named subject. */
const FEMININE_NAMES = new Set(
  "marie julie sophie camille claire emma lea laura anna sarah nathalie isabelle catherine sylvie celine aurelie manon chloe clara lucie alice charlotte amelie pauline juliette ines fatima nadia amina leila yasmine maria sandra monique christine valerie veronique helene elodie".split(
    " ",
  ),
);
const MASCULINE_NAMES = new Set(
  "paul pierre jean marc luc louis thomas nicolas antoine julien david alexandre mathieu matthieu lucas hugo arthur maxime kevin karim ahmed omar mohamed youssef morris michel philippe francois olivier laurent eric patrick bruno vincent stephane sebastien guillaume romain adrien victor".split(
    " ",
  ),
);
/** Pronouns and small adverbs that stand between a governing word and the word being typed. */
const SKIPPED = new Set(
  "me te se nous vous lui leur y en m t s ne n pas plus jamais vraiment encore bien mieux toujours souvent deja aussi trop tres assez enfin vite rarement tout si peu".split(
    " ",
  ),
);
const AUX_AVOIR = new Set(
  "ai as a avons avez ont avais avait avions aviez avaient aurai auras aura aurons aurez auront aurais aurait aurions auriez auraient aie aies ait ayons ayez aient".split(
    " ",
  ),
);
const AUX_ETRE = new Set(
  "suis es est sommes etes sont etais etait etions etiez etaient serai seras sera serons serez seront serais serait serions seriez seraient sois soit soyons soyez soient".split(
    " ",
  ),
);
const COPULA_LEMMAS = new Set(
  "sembler paraître devenir rester demeurer".split(" ").map(fold),
);
const lemmaSet = (text: string) => new Set(text.split(" ").map(fold));
/** Any form of these verbs is followed by an infinitive. */
const INFINITIVE_VERBS = lemmaSet(
  "vouloir pouvoir devoir savoir aimer adorer détester préférer désirer souhaiter espérer oser falloir aller sembler paraître compter venir",
);
/** Surface forms of the same verbs, for callers that give no dictionary analysis of the previous words. */
const INFINITIVE_FORMS = new Set(
  "peux peut pouvons pouvez peuvent pourrais pourrait pourrions pourriez pourraient pouvait pouvaient pouvoir pu veux veut voulons voulez veulent voudrais voudrait voudrions voudriez voudraient voulait voulaient vouloir voulu dois doit devons devez doivent devrais devrait devrions devriez devraient devait devaient devoir du sais sait savons savez savent saurais saurait saurions sauriez sauraient savoir su aime aimes aimons aimez aiment aimerais aimerait aimerions aimeriez aimeraient aimer adore adorons adorez adorent detestons detestez detestent prefere preferes preferons preferez preferent preferais preferait preferer souhaite souhaites souhaitons souhaitez souhaitent souhaiterais souhaiterait souhaiter espere esperes esperons esperez esperent faut faudrait vais vas va allons allez vont allais allait allions alliez allaient irais irait irions iriez iraient aller sembler semble semblent semblait parait paraissent osons osez osent ose compte comptes comptons comptez comptent viens vient venons venez viennent".split(
    " ",
  ),
);
/** "de" after these verbs introduces an infinitive. */
const DE_VERBS = lemmaSet(
  "décider essayer éviter refuser accepter arrêter cesser oublier promettre regretter tenter risquer empêcher finir proposer permettre offrir conseiller continuer terminer craindre prévoir projeter rêver venir",
);
/** "à" after these verbs introduces an infinitive. */
const A_VERBS = lemmaSet(
  "apprendre réussir commencer continuer hésiter aider inviter arriver chercher consister servir parvenir tarder renoncer",
);
const DE_ADJECTIVES = new Set(
  "content contente contents heureux heureuse ravi ravie desole desolee fier fiere capable incapable oblige obligee libre pret prete triste fatigue soulage important importante necessaire possible utile essentiel difficile facile interdit inutile normal dommage preferable obligatoire indispensable urgent agreable impossible genant raisonnable prudent interessant bon mieux".split(
    " ",
  ),
);
/** Verbs whose object is "à quelqu'un": their participle never agrees with "m'", "t'", "nous". */
export const INDIRECT_OBJECT_VERBS = lemmaSet(
  "demander dire répondre téléphoner parler donner écrire offrir envoyer proposer conseiller promettre plaire sourire ressembler manquer appartenir prêter apporter montrer expliquer suggérer interdire permettre autoriser reprocher recommander indiquer",
);
/** Adjectives that stand before the noun: a noun is what comes next. */
const PRENOMINAL = new Set(
  "petit petite petits petites grand grande grands grandes beau belle beaux belles nouveau nouvelle nouveaux nouvelles bon bonne bons bonnes mauvais mauvaise mauvaises jeune jeunes vieux vieille long longue joli jolie gros grosse premier premiere premiers premieres dernier derniere derniers dernieres autre autres meme memes nombreux nombreuses divers diverses meilleur meilleure meilleurs meilleures haut haute".split(" "),
);
const hasVerbLemma = (word: ContextWord | undefined, lemmas: Set<string>) =>
  !!word?.analyses.some(
    (a) => a.part === "verbe" && lemmas.has(fold(a.lemma || "")),
  );
const nounFeatures = (word?: ContextWord) =>
  word?.analyses.filter((a) => a.part === "nom").flatMap((a) => a.features) || [];
function nounAgreement(word: ContextWord | undefined, determiner?: Agreement): Agreement | undefined {
  const features = nounFeatures(word);
  if (!word || !features.length) return undefined;
  const fem = features.includes("féminin"), masc = features.includes("masculin");
  const sing = features.includes("singulier"), plur = features.includes("pluriel");
  return {
    gender: determiner?.gender || (fem && !masc ? "féminin" : masc && !fem ? "masculin" : undefined),
    number: determiner?.number || (plur && !sing ? "pluriel" : sing && !plur ? "singulier" : undefined),
  };
}
const tokensOf = (text: string) => text.match(/[\p{L}\p{M}-]+/gu) || [];
export type ClauseGrammar = {
  pronoun?: string;
  infinitive: boolean;
  infinitiveSoft: boolean;
  quantified: boolean;
  /** The clause opens with a determiner: the noun phrase is its subject. */
  nominalSubject: boolean;
  nounAgreementBefore?: Agreement;
  prenominal: boolean;
  auxiliary?: "avoir" | "être";
  agreement?: Agreement;
  subject?: Agreement;
};
export function analyseClause(
  completedRaw: string,
  words: ContextWord[],
): ClauseGrammar {
  const sentenceRaw = completedRaw.split(/[.!?;\n]/).pop() || "";
  const folded = words.map((w) => fold(w.text));
  // Adverbs ("beaucoup", "malheureusement") stand between auxiliary and participle without changing anything.
  const adverb = words.map(
    (w) => w.analyses.length > 0 && w.analyses.every((a) => a.part === "adverbe"),
  );
  const SKIP = (i: number) => SKIPPED.has(folded[i]) || adverb[i];
  // Last word that governs what comes next, skipping object pronouns and small adverbs.
  let g = words.length - 1;
  while (g >= 0 && SKIP(g)) g--;
  const governor = folded[g] || "";
  const governorWord = words[g];
  const beforeGovernor = words[g - 1];
  const beforeText = folded[g - 1] || "";
  const modal =
    (hasVerbLemma(governorWord, INFINITIVE_VERBS) || INFINITIVE_FORMS.has(governor)) &&
    !AUX_AVOIR.has(governor) &&
    !AUX_ETRE.has(governor);
  const deInfinitive =
    governor === "de" || governor === "d"
      ? hasVerbLemma(beforeGovernor, DE_VERBS) ||
        DE_ADJECTIVES.has(beforeText) ||
        beforeText === "afin" ||
        beforeText === "train" ||
        beforeText === "point" ||
        beforeText === "avant" ||
        beforeText === "lieu" ||
        beforeText === "force"
      : false;
  const aInfinitive = governor === "a" && hasVerbLemma(beforeGovernor, A_VERBS);
  const infinitive = modal || deInfinitive || aInfinitive;
  const infinitiveSoft =
    !infinitive &&
    (governor === "pour" ||
      governor === "sans" ||
      ((governor === "de" || governor === "d") &&
        /^(?:besoin|envie|peur|honte|hate|habitude|intention|chance|droit|possibilite|occasion|temps|moyen|raison)$/.test(beforeText)));
  // --- subject pronoun, found directly before the word being typed ---
  let pronoun: string | undefined;
  {
    const isPronoun = (w: string) => !!SUBJECT_PRONOUNS[w] && w !== "ce" && w !== "c";
    let j = words.length - 1;
    while (j >= 0 && (SKIP(j) || isPronoun(folded[j]))) j--;
    // The subject is the first pronoun of the chain ("je vous", "nous nous"); "pour vous" is an object.
    for (let i = j + 1; i < words.length; i++) {
      const w = folded[i];
      if (!isPronoun(w)) continue;
      if ((w === "nous" || w === "vous") && /^(?:de|d|a|pour|sans|avant|chez|avec|par|vers|en|sur|dans|contre|entre|envers|apres)$/.test(folded[i - 1] || ""))
        continue;
      pronoun = w === "j" ? "je" : w;
      break;
    }
  }
  // --- auxiliary or copula just before the word being typed ---
  let auxiliary: "avoir" | "être" | undefined;
  let a = words.length - 1;
  while (a >= 0 && SKIP(a) && folded[a] !== "a") a--;
  const auxWord = folded[a] || "";
  if (AUX_ETRE.has(auxWord)) auxiliary = "être";
  else if (AUX_AVOIR.has(auxWord)) {
    if (auxWord !== "a") auxiliary = "avoir";
    else {
      // A bare "a" is usually "à" unless a subject stands before it: "il a", "elle l'a", "Marie a".
      let p = a - 1;
      const raw = words[a].text;
      while (p >= 0 && SKIP(p) && folded[p] !== "y") p--;
      const subjectWord = folded[p] || "";
      const subjectLike =
        raw === "a" &&
        folded[a - 1] !== "y" &&
        (/^(?:il|elle|on|qui|ce|c|ca|qu)$/.test(subjectWord) ||
          FEMININE_NAMES.has(subjectWord) ||
          MASCULINE_NAMES.has(subjectWord) ||
          (p === a - 1 && !!words[p]?.analyses.some((x) => x.part === "nom")) ||
          (a > 0 && ["l", "m", "t", "s", "n", "en"].includes(folded[a - 1])));
      if (subjectLike) auxiliary = "avoir";
    }
  }
  // "sembler", "devenir", "se sentir": an adjective follows, agreeing with the subject like after être.
  const copulaWord = words[a];
  const copula =
    !auxiliary &&
    !!copulaWord &&
    (hasVerbLemma(copulaWord, COPULA_LEMMAS) ||
      (hasVerbLemma(copulaWord, lemmaSet("sentir")) &&
        /^(?:me|te|se|nous|vous|m|t|s)$/.test(folded[a - 1] || "")));
  if (copula) auxiliary = "être";
  // --- subject agreement for être, copulas and passive ---
  let subject: Agreement | undefined;
  let nominalSubject = false;
  {
    let start = 0;
    for (let i = 0; i < words.length; i++)
      if (/^(?:que|qu|quand|lorsque|puisque|car|donc|mais|comme|dont|qui|si)$/.test(folded[i])) start = i + 1;
      else if (
        /^(?:et|ou|puis)$/.test(folded[i]) &&
        ((SUBJECT_PRONOUNS[folded[i + 1] || ""] && folded[i + 1] !== "ce") ||
          DETERMINERS[folded[i + 1] || ""]) &&
        // "Mon voisin et moi" is one subject; after a finished clause with its own verb, "et" opens a new one.
        words.slice(start, i).some((w) =>
          w.analyses.some(
            (a) =>
              a.part === "verbe" &&
              a.features.some((f) => ["indicatif", "conditionnel", "subjonctif"].includes(f)) &&
              !a.features.includes("participe"),
          ) && !w.analyses.every((a) => a.part !== "verbe"),
        )
      )
        start = i + 1;
    const commaIndex = (() => {
      // Commas are not tokens: find the number of tokens before the last comma.
      const commas = [...sentenceRaw.matchAll(/[,:]/g)];
      if (!commas.length) return 0;
      return tokensOf(sentenceRaw.slice(0, commas.at(-1)!.index)).length;
    })();
    start = Math.max(start, commaIndex);
    const segment = words.slice(Math.min(start, words.length));
    const first = folded[start] || "";
    if (SUBJECT_PRONOUNS[first]) subject = SUBJECT_PRONOUNS[first];
    else if (DETERMINERS[first]) {
      nominalSubject = true;
      const head = segment.slice(1).find((w) => nounFeatures(w).length);
      const compound = segment.some((w, i) => i > 1 && fold(w.text) === "et");
      const noun = nounAgreement(head, DETERMINERS[first]);
      subject = compound
        ? { number: "pluriel" }
        : { gender: noun?.gender, number: noun?.number || DETERMINERS[first].number };
    } else if (segment[0] && /^\p{Lu}/u.test(segment[0].text)) {
      if (FEMININE_NAMES.has(first)) subject = { gender: "féminin", number: "singulier" };
      else if (MASCULINE_NAMES.has(first)) subject = { gender: "masculin", number: "singulier" };
    }
  }
  // --- object before a participle conjugated with avoir ---
  let objectAgreement: Agreement | undefined;
  if (auxiliary === "avoir") {
    const idx = a - 1;
    let k = idx;
    while (k >= 0 && ["ne", "n", "pas", "plus", "jamais", "deja", "tout"].includes(folded[k])) k--;
    // "tu m'as", "je les ai", "elle l'a": the object stands before the auxiliary, the subject before it.
    // "nous" and "vous" are objects only when a subject stands before them: "il nous a", not "nous avons".
    const subjectBefore = /^(?:je|j|tu|il|elle|on|ils|elles|que|qu)$/.test(folded[k - 1] || "") || !!words[k - 1]?.analyses.some((x) => x.part === "nom");
    const objectWord = ["les", "la", "m", "t", "l", "me", "te"].includes(folded[k])
      ? folded[k]
      : ["nous", "vous"].includes(folded[k]) && subjectBefore
        ? folded[k]
        : undefined;
    if (objectWord === "les") objectAgreement = { number: "pluriel" };
    else if (objectWord === "la") objectAgreement = { gender: "féminin", number: "singulier" };
    else if (objectWord) objectAgreement = { loose: true };
    else {
      // Relative "que": "les lettres que j'ai écrit" agrees with "lettres".
      for (let q = Math.max(0, a - 4); q < a; q++) {
        if (folded[q] === "que" || folded[q] === "qu") {
          const antecedent = words[q - 1];
          if (antecedent && !antecedent.analyses.some((x) => x.part === "verbe") && nounFeatures(antecedent).length) {
            objectAgreement = nounAgreement(antecedent, DETERMINERS[folded[q - 2] || ""]);
          }
          break;
        }
      }
    }
  }
  const agreement =
    auxiliary === "être" || copula
      ? subject
      : auxiliary === "avoir"
        ? objectAgreement ?? { gender: "masculin", number: "singulier" }
        : undefined;
  // After "beaucoup de", "trop de", "un manque de": a noun without article is next.
  const quantified =
    (governor === "de" || governor === "d") &&
    /^(?:beaucoup|trop|peu|assez|plus|moins|tant|autant|combien|nombre|manque|total|partie|reste|plupart|majorite|minorite|groupe|ensemble|serie|liste|quantite|variete)$/.test(beforeText);
  // An adjective follows the noun it describes: "des plats traditi…" wants a masculine plural.
  const previousWord = words.at(-1);
  const nounAgreementBefore = (() => {
    if (!previousWord || auxiliary || infinitive || DETERMINERS[folded.at(-1) || ""]) return undefined;
    const nouns = previousWord.analyses.filter((x) => x.part === "nom");
    // "espaces" or "porte" may be verbs, but not when a pronoun stands before them ("il porte").
    const verbUse = /^(?:je|j|tu|il|elle|on|nous|vous|ils|elles|ne|n|me|m|te|t|se|s|y|en|l|qui)$/.test(folded.at(-2) || "");
    // "content" is also a noun, but only a determiner before it makes it one: "très content de".
    const adjectiveUse =
      previousWord.analyses.some((x) => x.part === "adjectif") &&
      !folded.slice(-3, -1).some((word) => DETERMINERS[word]);
    if (!nouns.length || verbUse || adjectiveUse) return undefined;
    const agreementOf = nounAgreement(previousWord, DETERMINERS[folded.at(-2) || ""]);
    return agreementOf?.gender || agreementOf?.number ? agreementOf : undefined;
  })();
  const prenominal = !!previousWord && PRENOMINAL.has(folded.at(-1) || "");
  return { pronoun, infinitive, infinitiveSoft, auxiliary, agreement, subject, quantified, nounAgreementBefore, prenominal, nominalSubject };
}
