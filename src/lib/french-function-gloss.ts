// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { aroundInContext, functionWordInContext, type Around, type Gloss } from "./french-local-grammar";
// Built-in language help is independent of the learner's saved dictionary.
const entries: Record<string, [string, string]> = {
  je: ["pronom sujet · 1re personne du singulier", "I"],
  tu: ["pronom sujet · 2e personne du singulier", "you (informal singular)"],
  il: ["pronom sujet · masculin singulier", "he / it"],
  elle: ["pronom sujet · féminin singulier", "she / it"],
  on: ["pronom sujet", "we (informal) / one / people"],
  nous: ["pronom personnel · sujet ou complément", "we / us / ourselves"],
  vous: ["pronom personnel · pluriel ou vouvoiement", "you / yourself / yourselves"],
  ils: ["pronom sujet · masculin ou groupe mixte", "they"],
  elles: ["pronom sujet · féminin pluriel", "they"],
  me: ["pronom personnel complément, parfois réfléchi", "me / to me / myself"],
  te: ["pronom personnel complément, parfois réfléchi", "you / to you / yourself (informal singular)"],
  se: ["pronom réfléchi · verbe pronominal", "himself / herself / itself / themselves"],
  soi: ["pronom réfléchi tonique", "oneself"],
  moi: ["pronom personnel tonique", "me / myself"],
  toi: ["pronom personnel tonique", "you / yourself"],
  lui: ["pronom personnel · complément indirect ou forme tonique", "to him / to her; him (stressed form)"],
  eux: ["pronom personnel tonique · masculin pluriel", "them"],
  leur: ["pronom complément indirect ou déterminant possessif", "to them / their (before a singular noun)"],
  leurs: ["déterminant possessif · nom pluriel", "their"],
  mon: ["déterminant possessif", "my (masculine noun, or feminine before a vowel)"],
  ma: ["déterminant possessif · nom féminin singulier", "my"],
  mes: ["déterminant possessif · nom pluriel", "my"],
  ton: ["déterminant possessif", "your (informal singular possessor)"],
  ta: ["déterminant possessif · nom féminin singulier", "your (informal)"],
  tes: ["déterminant possessif · nom pluriel", "your (informal)"],
  son: ["déterminant possessif", "his / her / its (agrees with the thing possessed)"],
  sa: ["déterminant possessif · nom féminin singulier", "his / her / its (agrees with the noun, not the owner)"],
  ses: ["déterminant possessif · nom pluriel", "his / her / its"],
  notre: ["déterminant possessif · nom singulier", "our"],
  nos: ["déterminant possessif · nom pluriel", "our"],
  votre: ["déterminant possessif · nom singulier", "your (plural or formal)"],
  vos: ["déterminant possessif · nom pluriel", "your (plural or formal)"],
  ce: ["déterminant démonstratif ou pronom démonstratif neutre", "this / that; it (as in ce sera)"],
  cet: ["déterminant démonstratif · masculin devant voyelle ou h muet", "this / that"],
  cette: ["déterminant démonstratif · féminin singulier", "this / that"],
  ces: ["déterminant démonstratif · pluriel", "these / those"],
  ça: ["pronom démonstratif · forme courante de cela", "that / this / it"],
  cela: ["pronom démonstratif neutre", "that / it"],
  ceci: ["pronom démonstratif neutre", "this"],
  "c'est": ["ce + est · pronom démonstratif et verbe être", "it is / this is / that is"],
  "s'est": ["se + est · verbe pronominal au passé composé", "reflexive pronoun + is/has (e.g. s’est levé: got up)"],
  "ce sont": ["ce + sont · présentation au pluriel", "these are / those are / they are"],
  "j'ai": ["je + ai · verbe avoir au présent", "I have; I + past-tense auxiliary"],
  "t'es": ["tu es · élision familière", "you are (informal spoken form)"],
  le: ["article défini ou pronom complément direct", "the / him / it"],
  la: ["article défini ou pronom complément direct", "the / her / it"],
  les: ["article défini ou pronom complément direct · pluriel", "the / them"],
  un: ["article indéfini ou nombre", "a / an / one"],
  une: ["article indéfini ou nombre · féminin", "a / an / one"],
  des: ["article indéfini pluriel ou contraction de + les", "some / of the / from the"],
  du: ["article partitif ou contraction de + le", "some / of the / from the"],
  au: ["contraction de à + le", "to the / at the"],
  aux: ["contraction de à + les", "to the / at the (plural)"],
  de: ["préposition", "of / from; links nouns and verb complements"],
  à: ["préposition", "to / at / in; depends on the construction"],
  a: ["avoir · indicatif présent · 3e personne du singulier", "has (distinct from à: to/at)"],
  et: ["conjonction de coordination", "and"],
  est: ["être · indicatif présent · 3e personne du singulier", "is (distinct from et: and)"],
  es: ["être · indicatif présent · 2e personne du singulier", "you are"],
  suis: ["être ou suivre · indicatif présent, selon le contexte", "I am / I follow / you follow"],
  sommes: ["être · indicatif présent · 1re personne du pluriel", "we are"],
  êtes: ["être · indicatif présent · 2e personne du pluriel", "you are (plural or formal)"],
  sont: ["être · indicatif présent · 3e personne du pluriel", "they are"],
  ai: ["avoir · indicatif présent · 1re personne du singulier", "I have"],
  as: ["avoir · indicatif présent · 2e personne du singulier", "you have"],
  avons: ["avoir · indicatif présent · 1re personne du pluriel", "we have"],
  avez: ["avoir · indicatif présent · 2e personne du pluriel", "you have (plural or formal)"],
  ont: ["avoir · indicatif présent · 3e personne du pluriel", "they have"],
  en: ["préposition ou pronom adverbial", "in / by; some / of it / of them, depending on the sentence"],
  y: ["pronom adverbial", "there / to it / about it (replaces a place or certain à complements)"],
  ne: ["élément de négation", "used with pas, plus, jamais, etc.; ne…que means only"],
  pas: ["adverbe de négation", "not (usually ne…pas)"],
  que: ["conjonction ou pronom relatif/interrogatif", "that / what / whom; depends on the sentence"],
  qui: ["pronom relatif ou interrogatif", "who / which / that (often the subject)"],
  dont: ["pronom relatif · remplace un complément en de", "whose / of whom / about which"],
  où: ["adverbe ou pronom relatif · lieu ou temps", "where / when"],
  ou: ["conjonction de coordination", "or (distinct from où: where)"],
  si: ["conjonction ou adverbe", "if / whether / so; yes in response to a negative question"],
  mais: ["conjonction de coordination", "but"],
  pour: ["préposition", "for / in order to"],
  par: ["préposition", "by / through / per"],
  avec: ["préposition", "with"],
  sans: ["préposition", "without"],
  dans: ["préposition", "in / inside / in a period of time"],
  sur: ["préposition", "on / about"],
  vers: ["préposition de direction ou de temps", "toward; around (before an approximate time)"],
  tiens: ["forme de tenir ou interjection, selon le contexte", "you hold/keep; hold!/here!/oh! (as an interjection)"],
  car: ["conjonction de coordination · introduit une explication", "because / for"],
  or: ["conjonction de coordination · introduit une objection ou l’étape suivante", "yet / however / now"],
};
// The lexicon only lists the nouns « car » (a coach) and « or » (gold): keep them after a
// determiner, « de » or « en ».
const nounAfter = (canonical: string) =>
  new RegExp(
    `(?:^|[^\\p{L}])(?:l['’]|d['’]|(?:un|le|du|ce|cet|mon|ton|son|notre|votre|leur|en|de|au)\\s+)${canonical}(?![\\p{L}])`,
    "iu",
  );
/**
 * A function word's part of speech and gloss. `around` is the hovered occurrence's
 * neighbours; without it, the first whole-word occurrence in `context` is used.
 */
export function frenchFunctionGloss(word: string, context = "", around?: Around): Gloss | undefined {
  let canonical = word.normalize("NFC").toLocaleLowerCase("fr").replace(/[’‘]/g, "'").trim();
  const aliases: Record<string, string> = { ca: "ça", "cést": "c'est", "cest": "c'est", "m'": "me", "t'": "te", "s'": "se", "n'": "ne", "j'": "je", "qu'": "que" };
  canonical = aliases[canonical] || canonical;
  // The sentence settles what the word is doing (H.1, french-local-grammar.ts).
  const nearby = around ?? aroundInContext(context, canonical);
  const local = nearby && functionWordInContext(canonical, nearby);
  if (local) return local;
  if (canonical === "l'") return { canonical: "l’", label: "forme élidée de le ou la · article ou pronom selon la phrase", english: "the / him / her / it (depends on the sentence)" };
  const entry = entries[canonical];
  if (!entry) return undefined;
  if (canonical === "vers") {
    // Keep the homographic poetry noun available in phrases such as « un vers ».
    if (/\b(?:un|le|les|des|ce|ces|quelques|plusieurs|mes|tes|ses)\s+vers\b/iu.test(context))
      return undefined;
    // A following destination or time expression makes « vers » a preposition.
    if (!/\bvers\s+(?:l['’]|le\b|la\b|les\b|un\b|une\b|des\b|du\b|au\b|aux\b|ce\b|cet\b|cette\b|ces\b|mon\b|ma\b|mes\b|ton\b|ta\b|tes\b|son\b|sa\b|ses\b|notre\b|nos\b|votre\b|vos\b|leur\b|leurs\b|midi\b|minuit\b|demain\b|soir\b|matin\b|\d|[\p{L}]{3,})/iu.test(context))
      return undefined;
    const approximateTime = /\bvers\s+(?:\d|midi\b|minuit\b|demain\b|(?:six|sept|huit|neuf|dix|onze|douze)\s+heures?\b)/iu.test(context);
    return {
      canonical,
      label: "préposition",
      english: approximateTime ? "around (an approximate time)" : "toward / in the direction of",
    };
  }
  if ((canonical === "car" || canonical === "or") && nounAfter(canonical).test(context)) return undefined;
  if (canonical === "suis" &&/\bje\s+suis\b/iu.test(context))
    return { canonical: "suis", label: "être ou suivre · indicatif présent · 1re personne du singulier", english: "I am / I follow (depends on the complement)" };
  if (canonical === "tiens" && /\btu\s+tiens\b/iu.test(context))
    return { canonical: "tenir", label: "indicatif présent · 2e personne du singulier", english: /\btu\s+tiens\s+à(?=\s|$)/iu.test(context) ? "you care about / you insist on" : "you hold / keep" };
  return { canonical, label: entry[0], english: entry[1] };
}
