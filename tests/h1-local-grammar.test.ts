// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// H.1 part 4: the local grammar knowledge behind word hover (src/lib/french-local-grammar.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { EXPRESSIONS, expressionKind, functionWordInContext, aroundOf, properNounLabel } from "../src/lib/french-local-grammar";
import { frenchFunctionGloss } from "../src/lib/french-function-gloss";
import { createExpressionTokenizer, expressionGloss, isFrenchLookupToken } from "../src/lib/french-expression-text";
import { contextualPartOfSpeech } from "../src/lib/lexical-context";
import { likelyFrenchAnalyses } from "../src/lib/french-likely-reading";
import { analyzeFrenchForm } from "../src/lib/french-morphology";

/** The label of `word` at its `nth` whole-word place in `sentence`. */
function label(sentence: string, word: string, nth = 0) {
  let at = -1;
  for (let found = 0, from = 0; found <= nth; found++) {
    const end = word.endsWith("'") ? "" : "(?![\\p{L}])";
    const re = new RegExp(`(?<![\\p{L}])${word.replace(/'/g, "['’]")}${end}`, "giu");
    re.lastIndex = from;
    const match = re.exec(sentence);
    if (!match) return undefined;
    at = match.index;
    from = at + 1;
  }
  return frenchFunctionGloss(word, sentence, aroundOf(sentence.slice(0, at), sentence.slice(at + word.length)))?.label;
}

test("le, la, les, l', leur: article or determiner, or object pronoun after a subject", () => {
  assert.match(label("Le chat dort sur le canapé.", "le", 1)!, /^article défini/u);
  assert.match(label("Je le vois tous les jours.", "le")!, /^pronom/u);
  assert.match(label("Il ne la regarde pas.", "la")!, /^pronom/u);
  assert.match(label("Les enfants jouent.", "les")!, /^article/u);
  assert.match(label("Je les ai rencontrés.", "les")!, /^pronom/u);
  assert.match(label("L'as-tu appelé hier ?", "l'")!, /^pronom/u);
  assert.match(label("L'école ferme tôt.", "l'")!, /^article/u);
  assert.match(label("C'est en la matière un expert.", "la")!, /^article/u);
  assert.match(label("Je leur ai donné les clés.", "leur")!, /^pronom/u);
  assert.match(label("Ils promènent leur chien.", "leur")!, /^déterminant possessif/u);
});

test("ce, un, des, du, de: what the sentence makes of them", () => {
  assert.match(label("Ce que tu dis est vrai.", "ce")!, /^pronom/u);
  assert.match(label("Ce livre est passionnant.", "ce")!, /^déterminant/u);
  assert.match(label("Un homme attend.", "un")!, /^article indéfini/u);
  assert.match(label("Combien ? Un, s'il vous plaît.", "un")!, /^nombre/u);
  assert.match(label("L'un des deux viendra.", "un")!, /^nombre ou pronom/u);
  assert.match(label("J'ai acheté des pommes.", "des")!, /^article indéfini/u);
  assert.match(label("Le prix des billets a augmenté.", "des")!, /^article contracté/u);
  assert.match(label("Je voudrais du pain.", "du")!, /^article partitif/u);
  assert.match(label("Il revient du travail.", "du")!, /^article contracté/u);
  assert.match(label("Il n'a pas de voiture.", "de")!, /négation/u);
  assert.match(label("Elle a de beaux yeux.", "de")!, /devant un adjectif/u);
  assert.match(label("Il boit de la bière.", "de")!, /partitif/u);
  assert.match(label("La fin de la guerre.", "de")!, /^préposition/u);
  assert.match(label("Il parle de la guerre.", "de")!, /^préposition/u);
});

test("en, si, personne, bien, tout, même, est, devant: pronoun or preposition, and the rest", () => {
  assert.match(label("J'en ai acheté trois.", "en")!, /^pronom/u);
  assert.match(label("Il en a été autrement.", "en")!, /^pronom/u);
  assert.match(label("Il habite en France.", "en")!, /^préposition$/u);
  assert.match(label("Il part en courant.", "en")!, /gérondif/u);
  assert.match(label("Si la pluie cesse, on sort.", "si")!, /^conjonction/u);
  // « si » before an adjective isn't settled here: the general entry stays (« conjonction ou adverbe »).
  assert.equal(functionWordInContext("si", aroundOf("Il est ", " grand.")), undefined);
  assert.match(label("Personne n'est venu.", "personne")!, /^pronom/u);
  assert.equal(label("Une personne attend.", "personne"), undefined);
  assert.match(label("Elle chante bien.", "bien")!, /^adverbe/u);
  assert.equal(label("Un bien précieux.", "bien"), undefined);
  assert.match(label("Il a mangé tout le gâteau.", "tout")!, /^déterminant/u);
  assert.match(label("Tout est prêt.", "tout")!, /^pronom/u);
  assert.match(label("Il est tout petit.", "tout")!, /^adverbe/u);
  assert.match(label("Ils ont le même âge.", "même")!, /^adjectif/u);
  assert.match(label("Même les enfants ont compris.", "même")!, /^adverbe/u);
  assert.match(label("Le vent souffle de l'est.", "est")!, /^nom/u);
  assert.match(label("Le musée est ouvert.", "est")!, /être/u);
  assert.match(label("Passe devant, je te suis.", "devant")!, /^adverbe/u);
  assert.match(label("Il attend devant la gare.", "devant")!, /^préposition/u);
  assert.match(frenchFunctionGloss("lui-même", "Il l'a lui-même annoncé.")!.label, /^pronom/u);
});

test("without a sentence, function words keep their open label", () => {
  assert.match(frenchFunctionGloss("le")!.label, /article.*pronom/u);
  assert.equal(functionWordInContext("personne", aroundOf("", "")), undefined);
});

test("expressions are kept whole with their kind, « qu' » included", () => {
  const tokenize = createExpressionTokenizer();
  const tokens = tokenize("Depuis qu'il est parti, il reste près de la gare parce qu'il attend.");
  for (const phrase of ["Depuis qu'", "près de", "parce qu'"]) assert.ok(tokens.includes(phrase), phrase);
  assert.equal(tokens.join(""), "Depuis qu'il est parti, il reste près de la gare parce qu'il attend.");
  assert.ok(isFrenchLookupToken("parce qu'"));
  assert.equal(expressionKind("parce qu'"), "locution conjonctive");
  assert.match(expressionGloss("parce qu'")!, /because/u);
  assert.equal(expressionKind("à cause de"), "locution prépositive");
  assert.equal(expressionKind("avoir lieu"), "locution verbale");
  assert.equal(expressionKind("de temps en temps"), "locution adverbiale");
  assert.equal(expressionKind("point de vue"), "locution nominale");
  for (const [phrase, [kind, gloss]] of Object.entries(EXPRESSIONS)) {
    assert.ok(kind.startsWith("locution"), phrase);
    assert.match(gloss, /^[^·]+ · .+/u, phrase);
  }
});

test("a capitalised word inside a sentence, or an acronym, is a proper noun", () => {
  assert.equal(properNounLabel("Lula", false), "nom propre");
  assert.equal(properNounLabel("l'Élysée", false), "nom propre");
  assert.equal(properNounLabel("RN", true), "nom propre · sigle");
  assert.equal(properNounLabel("Alors", true), undefined);
});

test("part of speech from the construction: copula, prenominal adjective, noun + participle, verb + infinitive", async () => {
  assert.equal(await contextualPartOfSpeech("ferme", "Le ton du ministre est resté ferme"), "adjectif");
  assert.equal(await contextualPartOfSpeech("heureuse", "Elle est très heureuse de son travail"), "adjectif");
  assert.equal(await contextualPartOfSpeech("dernière", "La dernière attaque a visé un immeuble"), "adjectif");
  assert.equal(await contextualPartOfSpeech("compte", "Donald Trump compte téléphoner à Poutine"), "verbe");
  assert.notEqual(await contextualPartOfSpeech("parti", "Il est parti hier"), "adjectif");
  assert.notEqual(await contextualPartOfSpeech("réveillé", "Le pays s'est réveillé tôt"), "adjectif");
  assert.notEqual(await contextualPartOfSpeech("signé", "Le contrat avait été signé en avril"), "adjectif");
});

test("the construction orders verb readings: participle after an auxiliary, imperative at the start", async () => {
  const verb = async (form: string, sentence: string) =>
    (await likelyFrenchAnalyses(form, await analyzeFrenchForm(form), sentence)).filter((reading) => reading.partOfSpeech === "verbe");
  const [remis] = await verb("remis", "Le prix a été remis à Navi Pillay");
  assert.ok(remis.features.includes("participe"));
  const [partis] = await verb("partis", "Nous étions déjà partis quand il a appelé");
  assert.ok(partis.features.includes("participe"));
  const [prenez] = await verb("prenez", "Prenez la deuxième rue à gauche");
  assert.ok(prenez.features.includes("impératif"));
  const [explique] = await verb("explique", "Nous avons mis en place ce système, explique Pierre");
  assert.ok(!explique.features.includes("impératif") || explique.features.includes("indicatif"));
});

test("object pronouns: y, en, lui, leur, me, te, se, nous, vous — COD, COI, reflexive, stressed, subject", () => {
  const read = (sentence: string, word: string) => {
    const at = sentence.toLocaleLowerCase("fr").search(new RegExp(`(?<![\p{L}])${word.replace(/'/g, "['’]")}${word.endsWith("'") ? "" : "(?![\p{L}])"}`, "u"));
    return frenchFunctionGloss(word, sentence, aroundOf(sentence.slice(0, at), sentence.slice(at + word.length)));
  };
  const label = (sentence: string, word: string) => read(sentence, word)?.label ?? "";
  // y and en, with what they stand for.
  assert.equal(label("J'y vais demain.", "y"), "pronom adverbial");
  assert.match(read("Il y pense souvent.", "y")!.note!, /à \+ une chose, ou un lieu/u);
  assert.match(read("J'en veux encore.", "en")!.note!, /de \+/u);
  // lui and leur: COI before a verb, stressed after a preposition, after c'est, alone or with aussi.
  assert.match(label("Je lui parle chaque semaine.", "lui"), /COI/u);
  assert.match(label("Cela lui a souvent réussi.", "lui"), /COI/u);
  assert.match(label("Je pars avec lui.", "lui"), /tonique/u);
  assert.match(label("C'est lui qui a gagné.", "lui"), /tonique/u);
  assert.match(label("Lui, il ne dit rien.", "lui"), /tonique/u);
  assert.match(label("Il a été élu, lui aussi, député.", "lui"), /tonique/u);
  assert.match(label("Il leur répond tout de suite.", "leur"), /COI/u);
  assert.match(label("Leur maison est grande.", "leur"), /déterminant possessif/u);
  // me, te, nous, vous: COI with a verb built with à, COD with a direct verb, honest otherwise.
  assert.match(label("Il me parle doucement.", "me"), /\(COI\)/u);
  assert.match(label("Elle me regarde sans rien dire.", "me"), /\(COD\)/u);
  assert.match(label("Il m'a téléphoné hier.", "m'"), /\(COI\)/u);
  assert.match(label("Je t'attends devant la gare.", "t'"), /\(COD\)/u);
  assert.match(label("Il me pèse.", "me"), /COD ou COI/u);
  assert.match(label("Je me lave.", "me"), /réfléchi/u);
  assert.match(label("Il se lave les mains.", "se"), /réfléchi/u);
  assert.match(label("Elle s'habille vite.", "s'"), /réfléchi/u);
  assert.match(label("Nous partons demain.", "nous"), /sujet/u);
  assert.match(label("Il nous écrit une lettre.", "nous"), /\(COI\)/u);
  assert.match(label("Frédéric Charles nous appelle de Tokyo.", "nous"), /\(COD\)/u);
  assert.match(label("Je ne veux rien ; vous avez trop parlé.", "vous"), /sujet/u);
  assert.match(label("On vous attend.", "vous"), /\(COD\)/u);
  assert.match(label("Nous nous levons tôt.", "nous"), /sujet/u);
  assert.match(label("Il part sans nous.", "nous"), /tonique/u);
  // le, la, les after a name inside the sentence; not after a preposition, nor before a date.
  assert.match(label("Hier, Marie le voit encore.", "le"), /complément d'objet direct/u);
  assert.match(label("Il arrive à Paris le 14 juillet.", "le"), /^article/u);
  assert.match(label("Paul prend le train.", "le"), /^article/u);
});
