// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk H.1: word hover sends the word's own sentence, keeps pronominal verbs and expressions
// whole, reads forms the likely way, keeps the saved cards between hovers.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";
import { findWord, hoveredSentence, sentenceAt, sentenceContext } from "../src/lib/hover-sentence";
import { frenchHoverParts, reflexiveVerbLookup } from "../src/lib/french-elision";
import { createExpressionTokenizer, commonFrenchExpressionGlosses } from "../src/lib/french-expression-text";
import { likelyFrenchAnalyses, rankFrenchAnalyses } from "../src/lib/french-likely-reading";
import { analyzeFrenchForm } from "../src/lib/french-morphology";
import { frenchFunctionGloss } from "../src/lib/french-function-gloss";

const block =
  "Les cours de la Bourse de Sao Paulo s'envolent de 8 %. Les professeurs diffusent des cours en ligne. Le prix Nobel de la paix a été remis à la fin du journal, enfin.";

test("the hovered word's own sentence, from its position, not its first match", () => {
  const second = block.indexOf("cours", block.indexOf("cours") + 1);
  assert.equal(
    hoveredSentence({ rendered: block, offset: second, token: "cours" }),
    "Les professeurs diffusent des cours en ligne",
  );
  const first = block.indexOf("cours");
  assert.equal(
    hoveredSentence({ rendered: block, offset: first, token: "cours" }),
    "Les cours de la Bourse de Sao Paulo s'envolent de 8 %",
  );
  // A piece of a wider text (a dialogue turn) is completed from that text.
  const piece = "des cours en ligne.";
  assert.equal(
    hoveredSentence({ rendered: piece, offset: 4, token: "cours", context: block }),
    "Les professeurs diffusent des cours en ligne",
  );
});

test("without a position, whole words only: « a » isn't found in « la », nor « fin » in « enfin »", () => {
  const text = "Il fallait la voir. Elle a gagné. Enfin, la fin.";
  assert.equal(findWord(text, "a"), text.indexOf(" a ") + 1);
  assert.equal(sentenceContext(text, "a"), "Elle a gagné");
  assert.equal(sentenceContext(text, "fin"), "Enfin, la fin");
  assert.equal(findWord("enfin", "fin"), -1);
  assert.equal(findWord("l'or brille", "or"), 2);
  assert.equal(sentenceAt("Un. Deux trois! Quatre", 6), "Deux trois");
});

test("pronominal verbs are looked up with their « se »", () => {
  const lookups = (text: string) => {
    const parts = createExpressionTokenizer([])(text).flatMap((token) => frenchHoverParts(token));
    return parts.map((part, index) => reflexiveVerbLookup(parts, index) ?? null).filter(Boolean);
  };
  assert.deepEqual(lookups("Il s'agit d'une diplomate."), ["s'agit"]);
  assert.deepEqual(lookups("Je ne sais pas ce qui se passe."), ["se passe"]);
  assert.deepEqual(lookups("Elle s'est levée."), []);
  assert.deepEqual(lookups("Il s'en va."), []);
  assert.deepEqual(lookups("Il me plaît."), []);
});

test("fixed expressions stay whole and « bien » after « voir » isn't « bien que »", () => {
  const tokenize = createExpressionTokenizer();
  const words = (text: string) => tokenize(text).filter((token) => /\p{L}/u.test(token));
  for (const text of [
    "La liberté était en train de disparaître.",
    "C'est, quand même, un peu faible.",
    "Il va peu à peu nous raconter.",
    "Finalisez avant le 30, faute de quoi les fichiers seront purgés.",
    "Donc, on est loin du compte.",
  ]) {
    const phrase = words(text).find((token) => /\s/u.test(token));
    assert.ok(phrase && commonFrenchExpressionGlosses[phrase.toLocaleLowerCase("fr")], `${text}: ${phrase}`);
  }
  assert.deepEqual(words("On voit bien que la famille est mobilisée.").slice(0, 4), ["On", "voit", "bien", "que"]);
  assert.ok(words("Bien que la porte ferme mal, il signe.").includes("Bien que"));
  assert.ok(words("Il viendra, bien que fatigué.").includes("bien que"));
  // The tokens still rebuild the text, so karaoke and highlights count the same words.
  for (const text of ["On voit bien que tout va mal.", "C'est quand même ça, il y a peu à peu."])
    assert.equal(tokenize(text).join(""), text);
});

test("forms read the likely way: present before passé simple, « plus » the adverb, « vit » vivre", async () => {
  const agit = rankFrenchAnalyses(await analyzeFrenchForm("agit"));
  assert.ok(agit[0].features.includes("présent"));
  const plus = await likelyFrenchAnalyses("plus", await analyzeFrenchForm("plus"), "Il pourra frapper à plus de 800 kilomètres.");
  assert.ok(!plus.some((reading) => reading.lemma === "plaire"));
  const notAnyMore = await likelyFrenchAnalyses("plus", await analyzeFrenchForm("plus"), "Que le vote ne soit plus respecté.");
  assert.ok(!notAnyMore.some((reading) => reading.lemma === "plaire"));
  const pleased = await likelyFrenchAnalyses("plus", await analyzeFrenchForm("plus"), "Je plus à tout le monde.");
  assert.ok(pleased.some((reading) => reading.lemma === "plaire"));
  const voulu = await likelyFrenchAnalyses("voulu", await analyzeFrenchForm("voulu"), "Un changement de parcours, voulu par la préfecture.");
  assert.ok(voulu.some((reading) => reading.lemma === "vouloir" && reading.partOfSpeech === "verbe"));
  const vit = await likelyFrenchAnalyses("vit", await analyzeFrenchForm("vit"), "Le sanctuaire vit au rythme d'une occupation.");
  assert.equal(vit[0].lemma, "vivre");
  assert.ok(!vit.some((reading) => reading.partOfSpeech === "nom"));
});

test("« car » and « or » are conjunctions unless a determiner makes them nouns", () => {
  assert.equal(frenchFunctionGloss("car", "Car, au-delà d'une agence, c'est une banque.")?.english, "because / for");
  assert.equal(frenchFunctionGloss("car", "Le car est parti."), undefined);
  assert.equal(frenchFunctionGloss("or", "Or, cette éducation se heurte à la rapidité.")?.english, "yet / however / now");
  assert.equal(frenchFunctionGloss("or", "Une bague en or."), undefined);
  assert.equal(frenchFunctionGloss("or", "Le prix de l'or monte."), undefined);
});

test("saved cards are kept between hovers and re-read when they change; pronominal verbs find their own card", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-h1-hover-"));
  const schema = path.join(dir, "schema.prisma");
  const url = `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "isolated.db"), "");
  writeFileSync(schema, readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url));
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", schema, "--skip-generate"], { stdio: "pipe" });
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const { findSavedLexicalMatches, forgetSavedWordSnapshot } = await import("../src/lib/lexical-lookup");
  const { GET } = await import("../src/app/api/vocabulary/search/route");
  const search = async (query: string, context: string) =>
    (await (await GET(new Request(`http://127.0.0.1/api/vocabulary/search?${new URLSearchParams({ query, context })}`))).json()) as Record<string, any>;
  try {
    forgetSavedWordSnapshot();
    await db.vocabularyItem.create({ data: { french: "avocat", english: "lawyer", partOfSpeech: "nom", saved: true, normalizedKey: "avocat" } });
    assert.equal((await findSavedLexicalMatches("avocat", undefined, false, true))[0]?.english, "lawyer");
    // An edit through Prisma touches no timestamp: the kept cards still see it.
    await db.vocabularyItem.updateMany({ where: { french: "avocat" }, data: { english: "lawyer; avocado" } });
    assert.equal((await findSavedLexicalMatches("avocat", undefined, false, true))[0]?.english, "lawyer; avocado");
    await db.vocabularyItem.create({ data: { french: "juge", english: "judge", partOfSpeech: "nom", saved: true, normalizedKey: "juge" } });
    assert.equal((await findSavedLexicalMatches("juge", undefined, false, true))[0]?.english, "judge");

    // « s'agit » with only « agir » saved: agir's meaning, said to be agir's, and no saved card.
    await db.vocabularyItem.create({ data: { french: "agir", english: "to act", partOfSpeech: "verbe", saved: true, normalizedKey: "agir" } });
    const sentence = "Il s'agit d'une diplomate arrivée par avion";
    const without = await search("s'agit", sentence);
    assert.equal(without.word, null);
    assert.equal(without.formAnalysis.canonical, "s'agir");
    assert.match(without.formAnalysis.label, /présent/u);
    assert.equal(without.contextualWord?.english, "to act");
    assert.match(without.formAnalysis.note, /Sens de votre fiche « agir »\. « s'agir » n’est pas encore dans votre dictionnaire/u);
    await db.vocabularyItem.create({ data: { french: "s'agir", english: "to be about, to concern", partOfSpeech: "verbe", saved: true, normalizedKey: "s'agir" } });
    const own = await search("s'agit", sentence);
    assert.equal(own.word?.english, "to be about, to concern");
    assert.equal(own.formAnalysis.note, undefined);
    assert.equal(own.contextualWord, null);
    // « plus » isn't plaire, even with plaire saved.
    await db.vocabularyItem.create({ data: { french: "plaire", english: "to please", partOfSpeech: "verbe", saved: true, normalizedKey: "plaire" } });
    const more = await search("plus", "Il pourra frapper à plus de 800 kilomètres");
    assert.notEqual(more.word?.french, "plaire");
    // « Décision prise »: labelled as the adjective it is, with its verb's card for the meaning.
    await db.vocabularyItem.create({ data: { french: "prendre", english: "to take", partOfSpeech: "verbe", saved: true, normalizedKey: "prendre" } });
    const taken = await search("prise", "Décision prise aujourd'hui par les chefs de la diplomatie");
    assert.equal(taken.formAnalysis?.partOfSpeech, "adjectif");
    assert.match(taken.contextualWord?.english ?? "", /^taken/u);
    assert.match(taken.formAnalysis?.note ?? "", /Participe passé de « prendre »/u);
    const noLonger = await search("plus", "Que l'acte de vote ne soit plus respecté, ça veut dire beaucoup");
    assert.notEqual(noLonger.word?.french, "plaire");
    assert.notEqual(noLonger.formAnalysis?.canonical, "plaire");
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("kept card details are re-read when a card's details change", async () => {
  const { lexicalMatches } = await import("../src/lib/lexical-match");
  const card = { french: "vivre", partOfSpeech: "verbe", detailsJson: JSON.stringify({ inflections: [{ form: "vit" }] }) };
  assert.deepEqual(lexicalMatches("vit", [card]), [card]);
  card.detailsJson = JSON.stringify({ inflections: [{ form: "vécu" }] });
  assert.deepEqual(lexicalMatches("vit", [card]), []);
  assert.deepEqual(lexicalMatches("vécu", [card]), [card]);
});

test("the person is the subject right before the verb, a noun subject is 3rd person, and « en » + -ant is the verb", async () => {
  const { frenchFormLabel } = await import("../src/lib/french-morphology");
  const { contextualPartOfSpeech } = await import("../src/lib/lexical-context");
  const fassent = (await analyzeFrenchForm("fassent")).find((reading) => reading.partOfSpeech === "verbe")!;
  assert.match(frenchFormLabel(fassent.features, "je suis content que les jeunes se fassent entendre", "fassent"), /3e personne du pluriel/u);
  // « puisse » is two readings in the lexicon, 1st and 3rd person: the sentence picks one.
  const label = async (sentence: string) => {
    const [reading] = await likelyFrenchAnalyses("puisse", await analyzeFrenchForm("puisse"), sentence);
    return frenchFormLabel(reading.features, sentence, "puisse");
  };
  assert.match(await label("Il s'inquiète que le RN puisse exercer le pouvoir"), /3e personne du singulier/u);
  assert.match(await label("Il faut que je puisse partir"), /1re personne du singulier/u);
  assert.match(await label("Il faut que je ne le puisse pas"), /1re personne/u);
  // One reading listing both persons (as « passe » does): a noun subject makes it the 3rd.
  assert.match(frenchFormLabel(["subjonctif", "présent", "1re personne", "3e personne", "singulier"], "Je veux que le train passe vite", "passe"), /3e personne du singulier/u);
  assert.equal(await contextualPartOfSpeech("courant", "Ils s'enfuient en courant vers la gare"), "verbe");
  assert.notEqual(await contextualPartOfSpeech("courant", "Le courant passe mal"), "verbe");
});
