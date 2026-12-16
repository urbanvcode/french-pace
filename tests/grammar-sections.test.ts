// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { validateActivityExercise } from "../src/lib/schedule/activity-content";
import {
  answerGiveaways,
  checkGrammarSection,
  grammarSectionCount,
  grammarSectionPlan,
  repeatedSentences,
} from "../src/lib/schedule/grammar-sections";
import { depthLadderGuidance } from "../src/lib/schedule/depth-ladder";
import type { Activity } from "../src/lib/schedule/planner";

const mcq = (id: string, questionType: string, sourceText: string, options: string[], extra: Record<string, unknown> = {}) => ({
  id,
  questionType,
  question: `Consigne. ${sourceText}`,
  sourceText,
  practiceFormat: "choice",
  responseType: "choice",
  options,
  correctIndex: 0,
  explanation: "Explication de la bonne forme.",
  ...extra,
});
const exercise = (questions: unknown[]) =>
  validateActivityExercise({ format: "interactive", title: "Conseils", instructions: "Répondez aux questions.", hints: [], questions });

test("about one part per ten minutes, between two and four", () => {
  assert.equal(grammarSectionCount(10), 2);
  assert.equal(grammarSectionCount(40), 4);
  assert.equal(grammarSectionCount(90), 4);
});

test("the plan follows the mission's steps, then changes with each version", () => {
  const today = {
    minutes: 40,
    steps: ["Complétez les conseils à trous sans modèle.", "Réordonnez les propositions mélangées.", "Créez un conseil pour chaque option."],
  };
  const first = grammarSectionPlan(today);
  assert.equal(first.length, 4);
  assert.ok(first.includes("form") && first.includes("dialogue"), "steps about gaps and advice are honoured");
  const second = grammarSectionPlan(today, 1, first);
  assert.equal(second.length, 4);
  assert.notDeepEqual(second, first);
  // Only the mission's main step is kept; the rest avoids the previous mix.
  assert.ok(second.filter((kind) => !first.includes(kind)).length >= 2);
});

test("a reworded instruction around the same sentence is still a copy", () => {
  const before = exercise([
    mcq("q1", "form_choice", "Si le dossier de Léo est complet lundi, il pourra prendre les clés le 15.", ["est", "sera", "était", "serait"]),
    mcq("q2", "form_choice", "Si Léo choisit la colocation, il économisera 140 euros chaque mois.", ["économisera", "économiserait", "économisait", "a économisé"]),
    mcq("q3", "form_choice", "Si Léo avait plus de temps, il visiterait encore trois studios.", ["avait", "aurait", "a", "aura"]),
  ]);
  const after = exercise([
    mcq("q1", "form_choice", "Si le dossier de Léo est complet lundi, il pourra prendre les clés le 15.", ["est", "sera", "était", "serait"], { question: "Une toute nouvelle consigne." }),
    mcq("q2", "form_choice", "Si Nadia trouve un garant avant vendredi, elle signera le bail du deux-pièces.", ["trouve", "trouvait", "trouvera", "trouverait"]),
    mcq("q3", "form_choice", "Si les charges baissaient l’hiver prochain, la colocation deviendrait vraiment intéressante.", ["baissaient", "baissent", "baisseront", "baisseraient"]),
  ]);
  assert.deepEqual(repeatedSentences(after, [before]), ["Si le dossier de Léo est complet lundi, il pourra prendre les clés le 15."]);
});

test("a correction whose answer is shown elsewhere is a give-away", () => {
  const leaking = exercise([
    mcq("q1", "contrast_choice", "Si le dossier de Léo est complet lundi, il pourra prendre les clés le 15.", ["Condition encore possible", "Fait passé", "Hypothèse irréelle", "Certitude absolue"]),
    mcq("q2", "sentence_correction", "Si le dossier de Léo sera complet lundi, il pourra prendre les clés le 15.", ["est", "était", "serait", "a été"], { errorSpan: "sera" }),
    mcq("q3", "form_choice", "Si Léo ___ plus de temps, il visiterait encore trois studios.", ["avait", "aurait", "a", "aura"]),
  ]);
  assert.deepEqual(answerGiveaways(leaking).map((leak) => leak.id), ["q2"]);
});

test("parts untangle linked dialogue gaps and reject a named tense and a transformation that copies its source", () => {
  const dialogue = exercise([
    {
      id: "q1", questionType: "dialogue_completion", question: "Complétez le dialogue.", practiceFormat: "conversation_gaps", responseType: "conversation", speakerNames: { A: "Léo", B: "Samira" },
      options: [], correctIndex: 0, explanation: "Chaque forme suit la condition.",
      turns: [
        { speaker: "A", french: "Si tu {{g1}} une chambre près du bureau, tu {{g2}} du temps.", english: "If you rent a room, you will save time." },
        { speaker: "B", french: "Oui, je {{g3}} les annonces ce soir.", english: "Yes, I am looking tonight." },
      ],
      gaps: [
        { id: "g1", options: ["loues", "louais", "louerais", "louer"], correctIndex: 0 },
        { id: "g2", options: ["gagneras", "gagnerais", "gagnes", "gagner"], correctIndex: 0 },
        { id: "g3", options: ["regarde", "regardais", "regarderais", "regarder"], correctIndex: 0 },
      ],
    },
    mcq("q2", "contextual_use", "Léo : Je ne sais pas si mon salaire suffira pour un studio.", ["Réplique A", "Réplique B", "Réplique C", "Réplique D"]),
    mcq("q3", "contextual_use", "Samira : Le propriétaire accepte enfin mon dossier complet.", ["Réplique E", "Réplique F", "Réplique G", "Réplique H"]),
  ]);
  // Two linked gaps admit two correct pairs: the later one is written out,
  // so the written « gagneras » now decides the remaining gap.
  checkGrammarSection("dialogue", dialogue);
  const untangled = dialogue.format === "interactive" ? dialogue.questions[0] : undefined;
  assert.equal(untangled?.turns?.[0].french, "Si tu {{g1}} une chambre près du bureau, tu gagneras du temps.");
  assert.deepEqual(untangled?.gaps?.map((gap) => gap.id), ["g1", "g3"]);

  const named = exercise(
    [1, 2, 3, 4].map((i) =>
      mcq(`q${i}`, "form_choice", `S’il ___ une chambre en colocation, il économisera ${i} euros.`, ["loue", "louait", "louerait", "a loué"], {
        instruction: i === 2 ? "Complétez avec le présent après « si »." : "Complétez la phrase.",
      }),
    ),
  );
  assert.throws(() => checkGrammarSection("form", named), /questions\[id=q2\] : la consigne nomme la forme ou la construction attendue/);

  const copying = exercise([
    mcq("q1", "contrast_choice", "Si Malik partageait le loyer, il pourrait financer sa formation.", ["Sens A", "Sens B", "Sens C", "Sens D"]),
    mcq("q2", "contrast_choice", "Si Lina loue près du travail, elle réduira ses trajets.", ["Sens E", "Sens F", "Sens G", "Sens H"]),
    mcq("q3", "transformation", "Une chambre partagée coûte moins cher. Sami pourrait ainsi épargner pour sa caution.", ["Si Sami louait une chambre partagée, il épargnerait pour sa caution.", "Phrase B fausse ici.", "Phrase C fausse ici.", "Phrase D fausse ici."]),
    mcq("q4", "transformation", "Inès pourra obtenir une réponse avant son départ si elle remet son dossier à temps.", ["Si Inès remet son dossier à temps, elle pourra obtenir une réponse avant son départ.", "Phrase F fausse ici.", "Phrase G fausse ici.", "Phrase H fausse ici."]),
  ]);
  assert.throws(() => checkGrammarSection("meaning", copying), /questions\[id=q4\] : sourceText emploie déjà la construction/);
});

test("grammar versions climb a grammar ladder, not the reading one", () => {
  const grammar = { skill: "grammar", minutes: 40 } as Activity;
  const done = {
    exercise: exercise([1, 2, 3].map((i) => mcq(`q${i}`, "form_choice", `Si Léo ___ plus de temps, il visiterait encore ${i} studios.`, ["avait", "aurait", "a", "aura"]))),
  };
  const second = depthLadderGuidance(grammar, [done]);
  assert.match(second, /APPROFONDISSEMENT DE GRAMMAIRE/);
  assert.match(second, /CONTRASTE/);
  assert.doesNotMatch(second, /document|Texte/);
  assert.match(depthLadderGuidance(grammar, [done, done]), /CAS LIMITES/);
  assert.match(depthLadderGuidance(grammar, [done, done, done]), /INTÉGRATION/);
});

test("form questions with the same instruction but different sentences are not repeats", async () => {
  const { validateQuizQuality } = await import("../src/lib/quiz-quality");
  // As in the live reset: every question read « Complétez la phrase. ».
  const form = (id: string, sourceText: string) => ({
    id, question: "Complétez la phrase.", sourceText, responseType: "choice",
    options: ["loue", "louait", "louerait", "louera"], correctIndex: 0,
  });
  await validateQuizQuality([form("q1", "Si Léo ___ une chambre, il économisera."), form("q2", "Si Léo ___ seul, il serait plus calme.")]);
});

test("listening questions with the same wording but different sentences are not repeats", async () => {
  const { validateQuizQuality } = await import("../src/lib/quiz-quality");
  const listen = (id: string, audioText: string) => ({
    id, question: "Écoutez et choisissez la phrase entendue.", audioText, responseType: "choice",
    options: [audioText, `${audioText} bis`, `${audioText} ter`, `${audioText} quater`], correctIndex: 0,
  });
  await validateQuizQuality([listen("q1", "Si je trouve un studio, je le louerai."), listen("q2", "Si je gagnais plus, je pourrais vivre seul.")]);
  await assert.rejects(validateQuizQuality([listen("q1", "Si je trouve un studio."), listen("q2", "Si je trouve un studio.")]), /énoncé répété/);
});

test("a reply question needs the line it answers and must not name the construction", () => {
  const dialogue = (reply: Record<string, unknown>) =>
    exercise([
      {
        id: "q1", questionType: "dialogue_completion", question: "Complétez le dialogue.", practiceFormat: "conversation_gaps", responseType: "conversation", speakerNames: { A: "Léo", B: "Samira" },
        options: [], correctIndex: 0, explanation: "Chaque forme suit la condition.",
        turns: [
          { speaker: "A", french: "Si tu {{g1}} le studio, tu paierais plus.", english: "If you took the studio, you would pay more." },
          { speaker: "B", french: "Je {{g2}} demain si le dossier est prêt.", english: "I will sign tomorrow if the file is ready." },
        ],
        gaps: [
          { id: "g1", options: ["prenais", "prends", "prendrais", "prendras"], correctIndex: 0 },
          { id: "g2", options: ["signerai", "signerais", "signais", "signe"], correctIndex: 0 },
        ],
      },
      mcq("q2", "contextual_use", "Samira : Tu as déjà comparé les deux loyers ?", ["Réplique A", "Réplique B", "Réplique C", "Réplique D"]),
      { ...mcq("q3", "contextual_use", "", ["Réplique E", "Réplique F", "Réplique G", "Réplique H"]), ...reply },
    ]);
  // As in the live activity: « B imagine… » names nobody the learner can see.
  assert.throws(
    () => checkGrammarSection("dialogue", dialogue({ question: "B imagine que le calme compte davantage. Quelle réponse exprime correctement cette hypothèse ?", instruction: "Choisissez la réponse de Léo." })),
    /appelle les personnes par leur prénom/,
  );
  // And the situation was only described, with no line to answer.
  assert.throws(
    () => checkGrammarSection("dialogue", dialogue({ question: "Samira se demande ce qui compte le plus pour Léo. Que répond-il ?", instruction: "Choisissez la réponse de Léo." })),
    /sourceText doit contenir la réplique/,
  );
  assert.throws(
    () => checkGrammarSection("dialogue", dialogue({ sourceText: "Samira : Le calme compte plus que le prix pour toi ?", question: "Quelle réponse exprime cette hypothèse ?", instruction: "Choisissez la réponse de Léo." })),
    /nomme la forme ou la construction/,
  );
  checkGrammarSection("dialogue", dialogue({ sourceText: "Samira : Le calme compte plus que le prix pour toi ?", question: "Que répond Léo ? Je te présente sa réponse.", instruction: "Choisissez la réponse de Léo." }));
});

test("plans always include texts to complete, and never two stories", () => {
  for (let worked = 0; worked < 6; worked++) {
    const plan = grammarSectionPlan({ minutes: 40, steps: [] }, worked);
    assert.equal(plan.length, 4);
    assert.ok(plan.filter((kind) => ["dialogue", "message", "story_gaps", "notice", "words"].includes(kind)).length >= 2, `version ${worked + 1}: ${plan}`);
    assert.ok(!(plan.includes("story") && plan.includes("story_gaps")), `version ${worked + 1}: ${plan}`);
  }
  const short = grammarSectionPlan({ minutes: 15, steps: [] });
  assert.equal(short.length, 2);
  assert.ok(short.some((kind) => ["dialogue", "message", "story_gaps", "notice", "words"].includes(kind)));
  // A step about writing a message brings the message part.
  assert.ok(grammarSectionPlan({ minutes: 40, steps: ["Écrivez un message à la propriétaire."] }).includes("message"));
});

test("a question that quotes a gap's sentence filled in is rejected", () => {
  const story = exercise([
    {
      id: "q1", questionType: "phrase_completion", question: "Complétez le récit.", practiceFormat: "conversation_gaps", responseType: "conversation",
      textLayout: "text", textTitle: "Le choix de Nora", options: [], correctIndex: 0, explanation: "Chaque forme suit la condition.",
      turns: [
        { speaker: "A", french: "Si Nora {{g1}} une chambre près du travail, elle gagnerait une heure chaque jour.", english: "If Nora found a room near work, she would save an hour a day." },
        { speaker: "A", french: "Si le propriétaire accepte son dossier, elle {{g2}} en juin.", english: "If the landlord accepts her file, she will move in June." },
      ],
      gaps: [
        { id: "g1", options: ["trouvait", "trouve", "trouverait", "trouvera"], correctIndex: 0 },
        { id: "g2", options: ["déménagera", "déménagerait", "déménageait", "déménage"], correctIndex: 0 },
      ],
    },
    mcq("q2", "contrast_choice", "Si Nora trouvait une chambre près du travail, elle gagnerait une heure chaque jour.", ["Sens A", "Sens B", "Sens C", "Sens D"]),
    mcq("q3", "contrast_choice", "Nora relit l’annonce deux fois avant d’appeler l’agence.", ["Sens E", "Sens F", "Sens G", "Sens H"]),
  ]);
  // Only checks the give-away: q2 quotes the first sentence with its gap filled.
  assert.throws(() => checkGrammarSection("story_gaps", { ...story, questions: story.format === "interactive" ? story.questions : [] } as never), /montre une phrase du texte avec son trou rempli/);
});

test("a gap text counts as answered only when every gap is chosen, and reads as words", async () => {
  const { listeningAnswerComplete, listeningResponseText } = await import("../src/lib/listening-tasks");
  const text = { responseType: "conversation", gaps: [{ id: "g1" }, { id: "g3" }] };
  // As in the live correction: only the first gap was chosen.
  const partial = JSON.stringify([{ id: "g1", answer: "calculais" }]);
  assert.equal(listeningAnswerComplete(text, partial), false);
  assert.equal(listeningResponseText(text, partial), "Lacune 1 : calculais · Lacune 2 : —");
  assert.equal(listeningAnswerComplete(text, JSON.stringify([{ id: "g1", answer: "calcules" }, { id: "g3", answer: "cherchais" }])), true);
});

test("a key with the future or conditional after a condition « si » is caught", async () => {
  const { siClauseErrors } = await import("../src/lib/schedule/grammar-sections");
  const text = (french: string, options: string[], correctIndex: number) =>
    ({ id: "q1", question: "", responseType: "conversation", options: [], correctIndex: 0, turns: [{ speaker: "A", french, english: "" }], gaps: [{ id: "g1", options, correctIndex }] }) as never;
  const flagged = (french: string, options: string[], key: number) => siClauseErrors([text(french, options, key)]).length > 0;
  // Both wrong keys from today's live activities.
  assert.equal(flagged("Si vous {{g1}} souvent tard, vous pourriez rentrer facilement.", ["rentrez", "rentrerez", "rentreriez", "rentriez"], 2), true);
  assert.equal(flagged("Si tu {{g1}} les dépenses, tu prévoiras ton budget.", ["calculais", "calculeras", "calculerais", "as calculé"], 1), true);
  assert.equal(flagged("Si j’{{g1}} plus d’argent, je louerais le studio.", ["avais", "aurais", "aurai", "ai"], 1), true);
  // Right keys, including verbs whose stem ends in r, the consequence, and « si » meaning whether.
  assert.equal(flagged("Si vous {{g1}} souvent tard, vous pourriez rentrer facilement.", ["rentrez", "rentrerez", "rentreriez", "rentriez"], 3), false);
  assert.equal(flagged("Si vous {{g1}} le bouton, la porte s’ouvre.", ["tirez", "tirerez", "tireriez", "tiriez"], 0), false);
  assert.equal(flagged("Si tu {{g1}} vite, tu attraperais le bus.", ["courais", "courrais", "courras", "cours"], 0), false);
  assert.equal(flagged("Si tu choisissais un logement seul, tu {{g1}} plus de calme.", ["avais", "auras", "aurais", "as"], 2), false);
  assert.equal(flagged("Je ne sais pas si tu {{g1}} demain.", ["viendras", "viens", "venais", "viendrais"], 0), false);
});

test("a key that does not agree with « vous » or « nous » is caught", async () => {
  const { siClauseErrors } = await import("../src/lib/schedule/grammar-sections");
  const text = (french: string, options: string[], correctIndex: number) =>
    ({ id: "q1", question: "", responseType: "conversation", options: [], correctIndex: 0, turns: [{ speaker: "A", french, english: "" }], gaps: [{ id: "g1", options, correctIndex }] }) as never;
  const flagged = (french: string, options: string[], key: number) => siClauseErrors([text(french, options, key)]).length > 0;
  // From today's notice: every option was the wrong person for « vous ».
  assert.equal(flagged("Si vous {{g1}} vivre dans un logement propre, vous vous sentirez bien ici.", ["aime", "aimait", "aimerait", "aimera"], 0), true);
  assert.equal(flagged("Si vous {{g1}} vivre dans un logement propre, vous vous sentirez bien ici.", ["aimez", "aimiez", "aimeriez", "aimerez"], 0), false);
  assert.equal(flagged("Si nous {{g1}} les dépenses, chacun paiera moins.", ["partageons", "partagions", "partagerions", "partagerons"], 0), false);
  assert.equal(flagged("Vous {{g1}} la chambre avant vendredi.", ["visitez", "visite", "visitiez", "visiterez"], 0), false);
  // « vous » as an object is not the subject.
  assert.equal(flagged("Le propriétaire vous {{g1}} demain.", ["appellera", "appelle", "appelait", "appellerait"], 0), false);
});

test("learned words are recognised in any form, and a words part must offer them", async () => {
  const { isLearnedWord } = await import("../src/lib/schedule/grammar-sections");
  const learned = ["louer", "déménager", "une caution", "économiser", "réduire", "durable"];
  for (const option of ["loue", "louerait", "louais", "déménagera", "une caution", "la caution", "économisions", "réduisait", "durables"])
    assert.equal(isLearnedWord(option, learned), true, option);
  for (const option of ["achète", "un garant", "voyagerait"]) assert.equal(isLearnedWord(option, learned), false, option);

  const words = (options: string[]) =>
    exercise([
      {
        id: "q1", questionType: "phrase_completion", question: "Complétez le texte.", practiceFormat: "conversation_gaps", responseType: "conversation",
        textLayout: "text", textTitle: "Le choix de Nora", options: [], correctIndex: 0, explanation: "Chaque mot convient au sens.",
        turns: [
          { speaker: "A", french: "Si Nora {{g1}} une chambre près du travail, elle gagnerait du temps.", english: "If Nora rented a room near work, she would save time." },
          { speaker: "A", french: "Elle {{g2}} une partie de son salaire chaque mois.", english: "She saves part of her salary every month." },
        ],
        gaps: [
          { id: "g1", options, correctIndex: 0 },
          { id: "g2", options: ["économise", "déménage", "loue", "réduit"], correctIndex: 0 },
        ],
      },
      mcq("q2", "contextual_use", "Le propriétaire demande ___ de deux mois.", ["une caution", "un loyer", "un bail", "une charge"]),
      mcq("q3", "contextual_use", "Pour moins polluer, la famille ___ ses déchets.", ["réduit", "loue", "déménage", "économise"]),
    ]);
  checkGrammarSection("words", words(["louait", "déménageait", "économisait", "réduisait"]), learned);
  // The right word and one distractor at least come from the learned list.
  checkGrammarSection("words", words(["louait", "achetait", "déménageait", "partait"]), learned);
  assert.throws(() => checkGrammarSection("words", words(["achetait", "voyageait", "louait", "partait"]), learned), /doivent venir de MOTS APPRIS/);
  assert.throws(() => checkGrammarSection("words", words(["louait", "achetait", "voyageait", "partait"]), learned), /doivent venir de MOTS APPRIS/);
});

test("a matching answer reads as clue → word, and counts once every clue is matched", async () => {
  const { listeningAnswerComplete, listeningResponseText } = await import("../src/lib/listening-tasks");
  const matching = { responseType: "matching", matchLeft: ["Partager un véhicule pour un trajet.", "Transformer des déchets en nouveaux objets."] };
  // As stored in today's vocabulary correction.
  const saved = JSON.stringify([
    { left: "Transformer des déchets en nouveaux objets.", right: "réduire" },
    { left: "Partager un véhicule pour un trajet.", right: "le covoiturage" },
  ]);
  assert.equal(listeningResponseText(matching, saved), "Partager un véhicule pour un trajet → le covoiturage ; Transformer des déchets en nouveaux objets → réduire");
  assert.equal(listeningAnswerComplete(matching, saved), true);
  assert.equal(listeningAnswerComplete(matching, JSON.stringify([{ left: "Partager un véhicule pour un trajet.", right: "le covoiturage" }])), false);
});

test("a learned-word gap with four forms of one verb is a tense question and is rejected", () => {
  const learned = ["louer", "déménager", "emprunter", "prêter"];
  const part = (options: string[]) =>
    exercise([
      {
        id: "q1", questionType: "phrase_completion", question: "Complétez le texte.", practiceFormat: "conversation_gaps", responseType: "conversation",
        textLayout: "text", textTitle: "Le studio", options: [], correctIndex: 0, explanation: "Chaque mot convient au sens.",
        turns: [
          { speaker: "A", french: "Nora {{g1}} un studio près de la gare depuis lundi.", english: "Nora has been renting a studio near the station since Monday." },
          { speaker: "A", french: "Son frère lui {{g2}} sa voiture pour le déménagement.", english: "Her brother lends her his car for the move." },
        ],
        gaps: [
          { id: "g1", options, correctIndex: 0 },
          { id: "g2", options: ["prête", "loue", "emprunte", "déménage"], correctIndex: 0 },
        ],
      },
      mcq("q2", "contextual_use", "Pour partir en vacances, Malik ___ une voiture à son voisin.", ["emprunte", "prête", "loue", "déménage"]),
      mcq("q3", "contextual_use", "Le propriétaire ___ l’appartement à des étudiants.", ["loue", "emprunte", "déménage", "prête"]),
    ]);
  // From a live attempt: four forms of « déménager ».
  assert.throws(() => checkGrammarSection("words", part(["déménage", "déménagerait", "déménageait", "déménagera"]), learned), /formes du même mot/);
  checkGrammarSection("words", part(["loue", "emprunte", "prête", "déménage"]), learned);
});

test("a paused part never appears in a plan", async () => {
  const { PAUSED_SECTION_KINDS } = await import("../src/lib/schedule/grammar-sections");
  assert.ok(PAUSED_SECTION_KINDS.includes("words"));
  for (let worked = 0; worked < 10; worked++)
    for (const minutes of [15, 30, 40])
      assert.ok(!grammarSectionPlan({ minutes, steps: ["Complétez le texte avec les mots appris."] }, worked).includes("words"));
});
