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
      id: "q1", questionType: "dialogue_completion", question: "Complétez le dialogue.", practiceFormat: "conversation_gaps", responseType: "conversation",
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
    mcq("q2", "contextual_use", "A : Je ne sais pas si mon salaire suffira pour un studio.", ["Réplique A", "Réplique B", "Réplique C", "Réplique D"]),
    mcq("q3", "contextual_use", "A : Le propriétaire accepte enfin mon dossier complet.", ["Réplique E", "Réplique F", "Réplique G", "Réplique H"]),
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
  assert.throws(() => checkGrammarSection("form", named), /questions\[id=q2\] : la consigne nomme la forme attendue/);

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
